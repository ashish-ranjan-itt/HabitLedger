using HabitLedger.Models;

internal record HabitInput(string Name, DateOnly StartsOn, DateOnly? EndsOn, DayOfWeek[] Days,
    GroupMode GroupMode, int? MaxExtraMinutes, decimal? MaxExtraUnits, ActivityInput[] Activities, Guid? Revision);

internal record ActivityInput(long? Id, string Name, string Unit, ActivityKind Kind, ActivityCategory Category,
    decimal Target, decimal MinimumChunk, int EstimatedMinutes, int? FirstPosition,
    RecoveryPolicy Policy, int? WindowDays, decimal? MaxExtraUnits, int EligibleDays);

internal record StatusChange(HabitStatus? Status, Guid Revision);
