using HabitLedger.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

public sealed class LedgerDb(DbContextOptions<LedgerDb> options) : IdentityDbContext<IdentityUser>(options)
{
    public DbSet<Habit> Habits => Set<Habit>();
    public DbSet<HabitActivity> HabitActivities => Set<HabitActivity>();
    public DbSet<HabitSchedule> HabitSchedules => Set<HabitSchedule>();
    public DbSet<RecoveryRule> RecoveryRules => Set<RecoveryRule>();
    public DbSet<WeeklyAvailability> WeeklyAvailability => Set<WeeklyAvailability>();
    public DbSet<AvailabilityOverride> AvailabilityOverrides => Set<AvailabilityOverride>();
    public DbSet<DailyObligation> DailyObligations => Set<DailyObligation>();
    public DbSet<ActivityLog> ActivityLogs => Set<ActivityLog>();
    public DbSet<RecoveryAllocation> RecoveryAllocations => Set<RecoveryAllocation>();
    public DbSet<ActivityCredit> ActivityCredits => Set<ActivityCredit>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        base.OnModelCreating(model);
        var habit = model.Entity<Habit>();
        habit.HasOne<IdentityUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
        habit.HasIndex(x => new { x.UserId, x.Status });
        habit.HasMany(x => x.Activities).WithOne().HasForeignKey(x => x.HabitId);
        habit.HasMany(x => x.Schedule).WithOne().HasForeignKey(x => x.HabitId);
        habit.ToTable(t => t.HasCheckConstraint("CK_Habit", """
            [EndsOn] >= [StartsOn] AND [MaxExtraMinutes] BETWEEN 0 AND 1440
            AND [MaxExtraUnits] >= 0 AND [Status] BETWEEN 0 AND 2 AND [GroupMode] BETWEEN 0 AND 2
            """));
        model.Entity<HabitSchedule>().HasKey(x => new { x.HabitId, x.Weekday });
        model.Entity<HabitSchedule>().ToTable(t => t.HasCheckConstraint("CK_Schedule", "[Weekday] BETWEEN 0 AND 6"));

        var activity = model.Entity<HabitActivity>();
        activity.HasOne(x => x.Recovery).WithOne().HasForeignKey<RecoveryRule>(x => x.ActivityId);
        activity.ToTable(t => t.HasCheckConstraint("CK_Activity", """
            [Target] > 0 AND [MinimumChunk] > 0 AND [MinimumChunk] <= [Target]
            AND [EstimatedMinutes] BETWEEN 0 AND 1440 AND [Kind] BETWEEN 0 AND 2
            AND ([Kind] <> 2 OR [MinimumChunk] = [Target])
            AND ([Kind] <> 1 OR ([FirstPosition] IS NOT NULL AND [FirstPosition] > 0))
            """));
        model.Entity<RecoveryRule>().ToTable(t => t.HasCheckConstraint("CK_Recovery", """
            [Policy] BETWEEN 0 AND 2 AND [WindowDays] > 0 AND [MaxExtraUnits] >= 0
            AND [EligibleDays] BETWEEN 0 AND 127
            AND ([Policy] <> 2 OR ([WindowDays] IS NOT NULL AND [EligibleDays] > 0))
            """));

        const string capacity = "[Minutes] BETWEEN 0 AND 1440 AND [MaxExtraMinutes] BETWEEN 0 AND [Minutes]";
        var weekly = model.Entity<WeeklyAvailability>();
        weekly.HasKey(x => new { x.UserId, x.Weekday }).IsClustered(false);
        weekly.HasOne<IdentityUser>().WithMany().HasForeignKey(x => x.UserId);
        weekly.ToTable(t => t.HasCheckConstraint("CK_Weekly", capacity +
            " AND [Weekday] BETWEEN 0 AND 6 AND ([IsRestDay] = 0 OR [Minutes] = 0)"));
        var special = model.Entity<AvailabilityOverride>();
        special.HasKey(x => new { x.UserId, x.Date }).IsClustered(false);
        special.HasOne<IdentityUser>().WithMany().HasForeignKey(x => x.UserId);
        special.ToTable(t => t.HasCheckConstraint("CK_Override", capacity +
            " AND [Kind] BETWEEN 0 AND 4 AND ([Kind] <> 3 OR [Minutes] = 0)"));

        var due = model.Entity<DailyObligation>();
        due.HasOne<HabitActivity>().WithMany().HasForeignKey(x => x.ActivityId).OnDelete(DeleteBehavior.Restrict);
        due.HasIndex(x => new { x.ActivityId, x.OriginalDate }).IsUnique();
        due.ToTable(t => t.HasCheckConstraint("CK_Balance",
            "[Quantity] > 0 AND [Remaining] BETWEEN 0 AND [Quantity] AND [Disposition] BETWEEN 0 AND 5"));
        var log = model.Entity<ActivityLog>();
        log.HasOne<HabitActivity>().WithMany().HasForeignKey(x => x.ActivityId).OnDelete(DeleteBehavior.Restrict);
        log.HasIndex(x => new { x.ActivityId, x.CompletedOn }).IsUnique();
        log.ToTable(t => t.HasCheckConstraint("CK_Log", "[Quantity] >= 0"));

        var allocation = model.Entity<RecoveryAllocation>();
        allocation.HasKey(x => new { x.ObligationId, x.ScheduledFor });
        allocation.HasOne<DailyObligation>().WithMany().HasForeignKey(x => x.ObligationId);
        allocation.HasIndex(x => x.ScheduledFor);
        allocation.ToTable(t => t.HasCheckConstraint("CK_Allocation", "[Quantity] > 0"));

        // Both sides must belong to the same activity and therefore the same user.
        var credit = model.Entity<ActivityCredit>();
        credit.HasKey(x => new { x.LogId, x.ObligationId, x.FirstPosition });
        credit.HasOne<ActivityLog>().WithMany().HasForeignKey(x => new { x.LogId, x.ActivityId })
            .HasPrincipalKey(x => new { x.Id, x.ActivityId }).OnDelete(DeleteBehavior.Restrict);
        credit.HasOne<DailyObligation>().WithMany().HasForeignKey(x => new { x.ObligationId, x.ActivityId })
            .HasPrincipalKey(x => new { x.Id, x.ActivityId }).OnDelete(DeleteBehavior.Restrict);
        credit.ToTable(t => t.HasCheckConstraint("CK_Credit", "[Quantity] > 0 AND [FirstPosition] >= 0"));
    }
}
