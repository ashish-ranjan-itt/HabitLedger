using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;

namespace HabitLedger.Models;

public enum HabitStatus { Active, Paused, Archived }
public enum ActivityCategory { General, Exercise, Medication, Hydration }
public enum ActivityKind { Divisible, Sequential, Atomic }
public enum GroupMode { Independent, LinkedRounds, WholeSession }
public enum RecoveryPolicy { Ask, Expire, CarryForward }
public enum Disposition { Open, Completed, CarryForward, Skipped, Failed, Expired }
public enum AvailabilityKind { Normal, Busy, Free, Rest, Custom }

public sealed class Habit
{
    public long Id { get; set; }
    public required string UserId { get; set; }
    [MaxLength(150)] public required string Name { get; set; }
    [ConcurrencyCheck] public Guid Revision { get; set; } = Guid.NewGuid();
    public HabitStatus Status { get; set; }
    public GroupMode GroupMode { get; set; }
    public int? MaxExtraMinutes { get; set; }
    [Precision(18,4)] public decimal? MaxExtraUnits { get; set; }
    public DateOnly StartsOn { get; set; }
    public DateOnly? EndsOn { get; set; }
    public List<HabitActivity> Activities { get; } = [];
    public List<HabitSchedule> Schedule { get; } = [];
}

public sealed class HabitSchedule
{
    public long HabitId { get; set; }
    public DayOfWeek Weekday { get; set; }
}

public sealed class HabitActivity
{
    public long Id { get; set; }
    public long HabitId { get; set; }
    [MaxLength(150)] public required string Name { get; set; }
    [MaxLength(40)] public required string Unit { get; set; }
    public ActivityCategory Category { get; set; }
    public ActivityKind Kind { get; set; }
    [Precision(18,4)] public decimal Target { get; set; }
    [Precision(18,4)] public decimal MinimumChunk { get; set; }
    public int EstimatedMinutes { get; set; }
    public int? FirstPosition { get; set; }
    public RecoveryRule? Recovery { get; set; }
}

public sealed class RecoveryRule
{
    [Key] public long ActivityId { get; set; }
    public RecoveryPolicy Policy { get; set; }
    public int? WindowDays { get; set; }
    [Precision(18,4)] public decimal? MaxExtraUnits { get; set; }
    // Bit zero is Sunday, bit six is Saturday.
    public int EligibleDays { get; set; } = 127;
}

public sealed class WeeklyAvailability
{
    public required string UserId { get; set; }
    public DayOfWeek Weekday { get; set; }
    public int Minutes { get; set; }
    public int MaxExtraMinutes { get; set; }
    public bool IsRestDay { get; set; }
}

public sealed class AvailabilityOverride
{
    public required string UserId { get; set; }
    public DateOnly Date { get; set; }
    public AvailabilityKind Kind { get; set; }
    public int Minutes { get; set; }
    public int MaxExtraMinutes { get; set; }
}
