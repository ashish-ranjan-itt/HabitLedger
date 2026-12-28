using HabitLedger.Models;
using Microsoft.EntityFrameworkCore;
using System.Security.Cryptography;
using System.Text.Json;

internal sealed partial class LedgerSession(LedgerDb db, string owner)
{
    List<Habit> habits = [];
    List<WeeklyAvailability> weekly = [];
    List<AvailabilityOverride> overrides = [];
    List<DailyObligation> dues = [];
    List<ActivityLog> logs = [];
    List<ActivityCredit> credits = [];
    List<RecoveryAllocation> slots = [];

    public static async Task<LedgerSession> Load(LedgerDb db, string owner)
    {
        var ids = db.Habits.Where(h=>h.UserId==owner).SelectMany(h=>h.Activities).Select(a=>a.Id);
        var obligations = db.DailyObligations.Where(o=>ids.Contains(o.ActivityId));
        return new LedgerSession(db,owner) {
            habits = await new HabitService(db).Owned(owner).OrderBy(h=>h.Id).ToListAsync(),
            weekly = await db.WeeklyAvailability.Where(w=>w.UserId==owner).ToListAsync(),
            overrides = await db.AvailabilityOverrides.Where(w=>w.UserId==owner).ToListAsync(),
            dues = await obligations.ToListAsync(),
            logs = await db.ActivityLogs.Where(l=>ids.Contains(l.ActivityId)).ToListAsync(),
            credits = await db.ActivityCredits.Where(c=>ids.Contains(c.ActivityId)).ToListAsync(),
            slots = await db.RecoveryAllocations.Where(s=>obligations.Select(o=>o.Id).Contains(s.ObligationId)).ToListAsync()
        };
    }

    object State() => new {
        habits = habits.Select(h=>new {h.Id,h.Revision}),
        week = weekly.OrderBy(w=>w.Weekday).Select(w=>new {w.Weekday,w.Minutes,extra=w.MaxExtraMinutes,w.IsRestDay}),
        overrides = overrides.OrderBy(w=>w.Date).Select(w=>new {w.Date,w.Kind,w.Minutes,extra=w.MaxExtraMinutes}),
        dues = dues.OrderBy(o=>o.Id), logs = logs.OrderBy(l=>l.Id),
        credits = credits.OrderBy(c=>c.LogId).ThenBy(c=>c.ObligationId).ThenBy(c=>c.FirstPosition),
        slots = slots.OrderBy(s=>s.ScheduledFor).ThenBy(s=>s.ObligationId)
    };
    public string Revision() => Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(State())));
    public object Snapshot() => new {revision=Revision(),data=State()};

    static void Check(bool valid,string message)
    {
        if(!valid) throw new ArgumentException(message);
    }
    static void Validate(Budget b) => Check(b != null && Enum.IsDefined(b.Kind) &&
        b.Minutes is >=0 and <=1440 && b.Extra>=0 && b.Extra<=b.Minutes &&
        (b.Kind!=AvailabilityKind.Rest || b.Minutes==0),"Check available and extra minutes. Rest days must be zero.");

    void Capacity(LedgerAction input)
    {
        if(input.Action=="week")
        {
            Check(input.Week?.Length==7,"Enter seven days.");
            for(int i=0;i<7;i++)
            {
                var b=input.Week![i];
                Validate(b);
                var w=weekly.Find(w=>(int)w.Weekday==i);
                if(w==null){
                    w=new WeeklyAvailability{UserId=owner,Weekday=(DayOfWeek)i};
                    weekly.Add(w);
                    db.Add(w);
                }
                w.Minutes=b.Minutes;
                w.MaxExtraMinutes=b.Extra;
                w.IsRestDay=b.Kind==AvailabilityKind.Rest;
            }
            return;
        }
        var special=overrides.Find(w=>w.Date==input.Date);
        if(input.Special is not {} value){
            if(special!=null){ overrides.Remove(special); db.Remove(special); }
            return;
        }
        Validate(value);
        if(special==null){
            special=new AvailabilityOverride{UserId=owner,Date=input.Date};
            overrides.Add(special);
            db.Add(special);
        }
        special.Kind=value.Kind;
        special.Minutes=value.Minutes;
        special.MaxExtraMinutes=value.Extra;
    }

    static bool Scheduled(Habit h,DateOnly d) => h.Status==HabitStatus.Active && h.StartsOn<=d &&
        !(h.EndsOn<d) && h.Schedule.Any(s=>s.Weekday==d.DayOfWeek);

    decimal Available(DateOnly d)
    {
        var special=overrides.Find(w=>w.Date==d);
        var normal=weekly.Find(w=>w.Weekday==d.DayOfWeek);
        var minutes=special?.Minutes??normal?.Minutes??0;
        var extra=special?.MaxExtraMinutes??normal?.MaxExtraMinutes??0;
        var planned=habits.Where(h=>Scheduled(h,d)).SelectMany(h=>h.Activities).Sum(a=>(decimal)a.EstimatedMinutes);
        return Math.Max(0,Math.Min(minutes-planned,extra));
    }
}
