using HabitLedger.Models;
using Microsoft.EntityFrameworkCore;

internal sealed partial class LedgerSession
{
    public async Task Apply(LedgerAction input)
    {
        Check(input.Date.Year is >=1900 and <=9900 && input.Today.Year is >=1900 and <=9900 &&
            input.Extension is >=0 and <=365,"Check dates and extension.");
        var from=input.Today;
        switch(input.Action)
        {
            case "week": case "override":
                Capacity(input);
                break;
            case "log": case "close":
                Check(input.Date<=input.Today,"Future work cannot be logged.");
                await Record(input);
                from=input.Date==input.Today?input.Today.AddDays(1):input.Today;
                break;
            case "forgive":
                var due=dues.Find(o=>o.Id==input.Forgive && o.Disposition==Disposition.CarryForward)
                    ?? throw new ArgumentException("Choose outstanding work.");
                var parent=habits.Single(h=>h.Activities.Any(a=>a.Id==due.ActivityId));
                foreach(var part in dues.Where(o=>o.OriginalDate==due.OriginalDate && o.Disposition==Disposition.CarryForward &&
                    (o==due || parent.GroupMode!=GroupMode.Independent && parent.Activities.Any(a=>a.Id==o.ActivityId))))
                    part.Disposition=Disposition.Skipped;
                break;
            case "plan": break;
            default: throw new ArgumentException("Unknown ledger action.");
        }
        await Plan(from,input.Extension);
    }

    int? Start(Habit h,HabitActivity a,DateOnly date)
    {
        if(a.Kind!=ActivityKind.Sequential) return null;
        int days=date.DayNumber-h.StartsOn.DayNumber;
        int count=days/7*h.Schedule.Count;
        for(int i=0;i<days%7;i++)
            if(h.Schedule.Any(s=>s.Weekday==h.StartsOn.AddDays(i).DayOfWeek)) count++;
        decimal first=a.FirstPosition!.Value+count*a.Target;
        Check(first+a.Target-1<=int.MaxValue,"Range exceeds the supported bookmark.");
        return (int)first;
    }

    async Task Record(LedgerAction input)
    {
        var date=input.Date;
        var entries=input.Entries??[];
        Check(entries.Length>0 && entries.All(e=>e!=null) &&
            entries.DistinctBy(e=>e.ActivityId).Count()==entries.Length,"Choose unique activities.");
        var habit=habits.SingleOrDefault(h=>entries.All(e=>h.Activities.Any(a=>a.Id==e.ActivityId)))
            ?? throw new ArgumentException("Choose activities from one habit.");
        decimal? fraction=null;
        Disposition? decision=null;
        if(habit.GroupMode!=GroupMode.Independent)
            Check(entries.Length==habit.Activities.Count,"Log all parts together.");
        foreach(var e in entries)
        {
            var a=habit.Activities.Single(a=>a.Id==e.ActivityId);
            var today=dues.Find(o=>o.ActivityId==a.Id && o.OriginalDate==date);
            var makeup=(from s in slots where s.ScheduledFor==date
                        join o in dues on s.ObligationId equals o.Id
                        where o.ActivityId==a.Id orderby o.OriginalDate
                        select (Due:o,Amount:s.Quantity)).ToList();
            if(today==null && Scheduled(habit,date)){
                today=new DailyObligation{ActivityId=a.Id,OriginalDate=date,Quantity=a.Target,
                    Remaining=a.Target,FirstPosition=Start(habit,a,date)};
                dues.Add(today);
                db.Add(today);
            }
            Check(today!=null || makeup.Count>0,"No work scheduled for this date.");
            var target=(today?.Quantity??0)+makeup.Sum(m=>m.Amount);
            Check(e.Total>=0 && e.Total<=target && e.Total%a.MinimumChunk==0,"Enter whole chunks up to the planned total.");
            if(habit.GroupMode!=GroupMode.Independent){
                fraction??=e.Total/target;
                decision??=e.Decision;
                Check(fraction==e.Total/target && decision==e.Decision &&
                    (habit.GroupMode!=GroupMode.WholeSession || fraction==0 || fraction==1),
                    "Linked parts need equal progress and the same close-out choice. Whole sessions must be complete or zero.");
            }
            var log=logs.Find(l=>l.ActivityId==a.Id && l.CompletedOn==date);
            if(log==null){
                log=new ActivityLog{ActivityId=a.Id,CompletedOn=date};
                db.Add(log);
                logs.Add(log);
            } else {
                var old=credits.Where(c=>c.LogId==log.Id).ToArray();
                foreach(var c in old){
                    var origin=dues.Single(o=>o.Id==c.ObligationId);
                    origin.Remaining+=c.Quantity;
                    if(origin.Disposition==Disposition.Completed)
                        origin.Disposition=origin==today?Disposition.Open:Disposition.CarryForward;
                    credits.Remove(c);
                    db.Remove(c);
                }
            }
            log.Quantity=e.Total;
            await db.SaveChangesAsync();
            if(today!=null) makeup.Add((today,today.Quantity));
            var left=e.Total;
            foreach(var (origin,amount) in makeup)
            {
                var take=Math.Min(left,Math.Min(amount,origin.Remaining));
                if(take==0) continue;
                int first=0;
                if(origin.FirstPosition is int start){
                    first=start;
                    foreach(var prior in credits.Where(c=>c.ObligationId==origin.Id).OrderBy(c=>c.FirstPosition)){
                        if(prior.FirstPosition>first) break;
                        first=checked(first+(int)prior.Quantity);
                    }
                    Check((left!=e.Total || e.First==first) &&
                        !credits.Any(c=>c.ObligationId==origin.Id && c.FirstPosition>=first && c.FirstPosition<first+take),
                        $"Start at position {first}. Correct later overlapping ranges first.");
                }
                var credit=new ActivityCredit{ActivityId=a.Id,LogId=log.Id,ObligationId=origin.Id,
                    Quantity=take,FirstPosition=first};
                db.Add(credit);
                credits.Add(credit);
                origin.Remaining-=take;
                left-=take;
                if(origin.Remaining==0) origin.Disposition=Disposition.Completed;
            }
            Check(left==0,"Later credits conflict with this edit. Correct those entries first.");
            if(today==null) continue;
            if(input.Action=="close"){
                today.ClosedAt??=DateTimeOffset.UtcNow;
                if(today.Remaining>0){
                    Check(e.Decision is Disposition.Skipped or Disposition.Failed or Disposition.Expired or Disposition.CarryForward,
                        "Choose what to do with missed work.");
                    if(e.Decision==Disposition.CarryForward)
                        Check(a.Category is not (ActivityCategory.Hydration or ActivityCategory.Medication) &&
                            a.Recovery?.Policy==RecoveryPolicy.CarryForward,
                            "Set recovery limits and opt in through Edit habit before carrying work forward.");
                    today.Disposition=e.Decision;
                }
            } else Check(today.ClosedAt==null,"Use close-out to correct a closed day.");
        }
        await db.SaveChangesAsync();
    }
}
