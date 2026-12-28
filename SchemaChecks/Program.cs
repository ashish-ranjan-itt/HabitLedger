using HabitLedger.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Microsoft.Data.SqlClient;

foreach (bool upgrade in new[] { false, true })
{
    var connection = $@"Server=(localdb)\MSSQLLocalDB;Database=LedgerCheck_{Guid.NewGuid():N};Integrated Security=true;TrustServerCertificate=true";
    await using var db = new LedgerDb(new DbContextOptionsBuilder<LedgerDb>().UseSqlServer(connection).Options);
    var account = new IdentityUser("test@example.invalid");
    var hasher = new PasswordHasher<IdentityUser>();
    account.PasswordHash = hasher.HashPassword(account, "SchemaCheck123");
    try
    {
        if (upgrade)
        {
            await using var old = new IdentityDbContext<IdentityUser>(
                new DbContextOptionsBuilder<IdentityDbContext<IdentityUser>>().UseSqlServer(connection).Options);
            await old.Database.EnsureCreatedAsync();
            old.Users.Add(account);
            await old.SaveChangesAsync();
        }
        await db.Database.MigrateAsync();
        await db.Database.MigrateAsync();
        if (!upgrade)
        {
            db.Users.Add(account);
            await db.SaveChangesAsync();
        }
        var user = await db.Users.AsNoTracking().SingleAsync();
        if (hasher.VerifyHashedPassword(user, user.PasswordHash!, "SchemaCheck123") == PasswordVerificationResult.Failed)
            throw new Exception("Password verification failed");
        var day = new DateOnly(2026,12,21);
        var habit = new Habit { UserId = user.Id, Name = "Workout", StartsOn = day };
        foreach (var name in new[] { "Push-ups", "Squats" })
            habit.Activities.Add(new HabitActivity { Name = name, Unit = "sets", Target = 10, MinimumChunk = 1 });
        db.Add(habit);
        await db.SaveChangesAsync();
        var id = habit.Activities.First().Id;
        var due = new DailyObligation { ActivityId = id, OriginalDate = day, Quantity = 10, Remaining = 3 };
        var log = new ActivityLog { ActivityId = id, CompletedOn = day.AddDays(1), Quantity = 7 };
        db.AddRange(due, log);
        await db.SaveChangesAsync();
        db.Add(new RecoveryAllocation { ObligationId = due.Id, ScheduledFor = log.CompletedOn, Quantity = 1 });
        db.Add(new ActivityCredit { ActivityId = id, LogId = log.Id, ObligationId = due.Id, Quantity = 1 });
        due.Remaining--;
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        async Task Reject(object entity, params int[] codes)
        {
            db.Add(entity);
            try { await db.SaveChangesAsync(); }
            catch (DbUpdateException ex) when (ex.InnerException is SqlException sql && codes.Contains(sql.Number))
            {
                db.ChangeTracker.Clear();
                return;
            }
            throw new Exception("Expected database constraint violation");
        }
        await Reject(new ActivityLog { ActivityId = id, CompletedOn = log.CompletedOn }, 2601, 2627);
        await Reject(new DailyObligation { ActivityId = id, OriginalDate = day.AddDays(1), Quantity = 1, Remaining = 2 }, 547);
        await Reject(new ActivityCredit { ActivityId = habit.Activities.Last().Id, LogId = log.Id,
            ObligationId = due.Id, FirstPosition = 1, Quantity = 1 }, 547);
        Console.WriteLine(upgrade ? "Legacy account upgrade passed" : "Fresh installation passed");
    }
    finally
    {
        await db.Database.EnsureDeletedAsync();
    }
}
