using HabitLedger.Models;
using Microsoft.EntityFrameworkCore;

internal sealed class HabitService(LedgerDb db)
{
    public IQueryable<Habit> Owned(string userId) => db.Habits.Where(h => h.UserId == userId)
        .Include(h => h.Activities).ThenInclude(a => a.Recovery).Include(h => h.Schedule).AsSplitQuery();

    public static object View(Habit h) => new
    {
        h.Id, h.Name, h.Status, h.StartsOn, h.EndsOn, h.GroupMode, h.MaxExtraMinutes, h.MaxExtraUnits, h.Revision,
        Days = h.Schedule.Select(d => d.Weekday).Order(),
        Activities = h.Activities.OrderBy(a => a.Id).Select(a => new ActivityInput(
            a.Id, a.Name, a.Unit, a.Kind, a.Category, a.Target, a.MinimumChunk, a.EstimatedMinutes,
            a.FirstPosition, a.Recovery?.Policy ?? RecoveryPolicy.Ask, a.Recovery?.WindowDays,
            a.Recovery?.MaxExtraUnits, a.Recovery?.EligibleDays ?? 127))
    };

    static bool Amount(decimal n) => n >= 0 && n < 100000000000000m && decimal.Round(n, 4) == n;

    static string? Validate(HabitInput input)
    {
        if (string.IsNullOrWhiteSpace(input.Name) || input.Name.Length > 150)
            return "Enter a habit name up to 150 characters.";
        if (input.StartsOn == default || input.EndsOn < input.StartsOn)
            return "Choose valid start and end dates.";
        if (input.Days is not { Length: >= 1 and <= 7 } || input.Days.Any(d => !Enum.IsDefined(d))
            || input.Days.Distinct().Count() != input.Days.Length)
            return "Select at least one weekday without duplicates.";
        if (!Enum.IsDefined(input.GroupMode) || input.Activities is not { Length: > 0 }
            || input.Activities.Any(a => a is null))
            return "Choose a grouping and include at least one activity.";
        if (input.MaxExtraMinutes is < 0 or > 1440 || !Amount(input.MaxExtraUnits ?? 0))
            return "Check the shared recovery limits.";
        foreach (var a in input.Activities)
        {
            if (string.IsNullOrWhiteSpace(a.Name) || a.Name.Length > 150 ||
                string.IsNullOrWhiteSpace(a.Unit) || a.Unit.Length > 40)
                return "Enter an activity name and unit.";
            if (!Enum.IsDefined(a.Kind) || !Enum.IsDefined(a.Category) || !Enum.IsDefined(a.Policy))
                return "Choose an activity type, category and recovery policy.";
            if (!Amount(a.Target) || !Amount(a.MinimumChunk) || a.MinimumChunk <= 0 ||
                a.Target % a.MinimumChunk != 0 || a.EstimatedMinutes is < 0 or > 1440)
                return "Targets must be positive multiples of the minimum chunk. Use up to four decimal places and 0–1440 minutes.";
            if (a.Kind == ActivityKind.Atomic && a.MinimumChunk != a.Target)
                return "An atomic activity requires the whole target.";
            if (a.Kind == ActivityKind.Sequential && (a.FirstPosition is null or <= 0 ||
                a.MinimumChunk % 1 != 0 || a.Target + a.FirstPosition - 1 > int.MaxValue))
                return "Sequential activities need a positive starting position and whole units.";
            if (a.Policy != RecoveryPolicy.CarryForward) continue;
            if (a.Category is ActivityCategory.Medication or ActivityCategory.Hydration)
                return "Medication and daily hydration cannot carry forward automatically.";
            if (a.WindowDays is null or <= 0 || a.EligibleDays is < 1 or > 127 ||
                a.MaxExtraUnits is not decimal limit || !Amount(limit) || limit < a.MinimumChunk)
                return "Set a recovery window, eligible days and an extra limit of at least one chunk.";
        }
        return null;
    }

    public async Task<IResult> Save(string userId, long? id, HabitInput input)
    {
        if (Validate(input) is string error) return Results.BadRequest(error);
        Habit? habit = id.HasValue ? await Owned(userId).SingleOrDefaultAsync(h => h.Id == id)
            : new Habit { UserId = userId, Name = input.Name.Trim() };
        if (habit == null) return Results.NotFound();
        if (id.HasValue && input.Revision != habit.Revision) return Stale();
        var existing = habit.Activities.ToDictionary(a => a.Id);
        foreach (var a in input.Activities)
        {
            HabitActivity item;
            if (a.Id is long key)
            {
                if (!existing.Remove(key, out var found)) return Results.BadRequest("Invalid or repeated activity.");
                item = found;
            }
            else
            {
                item = new HabitActivity { Name = a.Name, Unit = a.Unit };
                habit.Activities.Add(item);
            }
            item.Name = a.Name.Trim();
            item.Unit = a.Unit.Trim();
            item.Kind = a.Kind;
            item.Category = a.Category;
            item.Target = a.Target;
            item.MinimumChunk = a.MinimumChunk;
            item.EstimatedMinutes = a.EstimatedMinutes;
            item.FirstPosition = a.Kind == ActivityKind.Sequential ? a.FirstPosition : null;
            var rule = item.Recovery ??= new RecoveryRule();
            rule.Policy = a.Policy;
            var carry = a.Policy == RecoveryPolicy.CarryForward;
            rule.WindowDays = carry ? a.WindowDays : null;
            rule.MaxExtraUnits = carry ? a.MaxExtraUnits : null;
            rule.EligibleDays = carry ? a.EligibleDays : 127;
        }
        var removed = existing.Keys.ToArray();
        if (removed.Length > 0 && (await db.ActivityLogs.AnyAsync(l => removed.Contains(l.ActivityId)) ||
            await db.DailyObligations.AnyAsync(o => removed.Contains(o.ActivityId))))
            return Results.Conflict("This activity has ledger history. Archive the habit instead.");
        habit.Activities.RemoveAll(a => existing.ContainsKey(a.Id));
        habit.Schedule.RemoveAll(s => !input.Days.Contains(s.Weekday));
        foreach (var day in input.Days.Except(habit.Schedule.Select(s => s.Weekday)).ToArray())
            habit.Schedule.Add(new HabitSchedule { Weekday = day });
        habit.Name = input.Name.Trim();
        habit.StartsOn = input.StartsOn;
        habit.EndsOn = input.EndsOn;
        habit.GroupMode = input.GroupMode;
        habit.MaxExtraMinutes = input.MaxExtraMinutes;
        habit.MaxExtraUnits = input.MaxExtraUnits;
        if (!id.HasValue) db.Add(habit);
        return await Commit(habit, !id.HasValue);
    }

    public async Task<IResult> ChangeStatus(string userId, long id, StatusChange change)
    {
        if (change.Status is not HabitStatus status || !Enum.IsDefined(status))
            return Results.BadRequest("Invalid habit status.");
        var habit = await Owned(userId).SingleOrDefaultAsync(h => h.Id == id);
        if (habit == null) return Results.NotFound();
        if (change.Revision != habit.Revision) return Stale();
        habit.Status = status;
        return await Commit(habit, false);
    }

    static IResult Stale() => Results.Conflict("This habit changed elsewhere. Refresh before trying again.");

    async Task<IResult> Commit(Habit habit, bool created)
    {
        habit.Revision = Guid.NewGuid();
        try { await db.SaveChangesAsync(); }
        catch (DbUpdateConcurrencyException) { return Stale(); }
        return created ? Results.Created($"/api/habits/{habit.Id}", View(habit)) : Results.Ok(View(habit));
    }
}
