using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;

namespace HabitLedger.Models;

public sealed class DailyObligation
{
    public long Id { get; set; }
    public long ActivityId { get; set; }
    public DateOnly OriginalDate { get; set; }
    [Precision(18,4)] public decimal Quantity { get; set; }
    [Precision(18,4)] public decimal Remaining { get; set; }
    public int? FirstPosition { get; set; }
    public Disposition Disposition { get; set; }
    public DateTimeOffset? ClosedAt { get; set; }
    [Timestamp] public byte[] Version { get; set; } = [];
}

public sealed class ActivityLog
{
    public long Id { get; set; }
    public long ActivityId { get; set; }
    public DateOnly CompletedOn { get; set; }
    [Precision(18,4)] public decimal Quantity { get; set; }
    [Timestamp] public byte[] Version { get; set; } = [];
}

public sealed class RecoveryAllocation
{
    public long ObligationId { get; set; }
    public DateOnly ScheduledFor { get; set; }
    [Precision(18,4)] public decimal Quantity { get; set; }
}

public sealed class ActivityCredit
{
    public long ActivityId { get; set; }
    public long LogId { get; set; }
    public long ObligationId { get; set; }
    // Zero denotes interchangeable units. Ordered segments start at one.
    public int FirstPosition { get; set; }
    [Precision(18,4)] public decimal Quantity { get; set; }
}
