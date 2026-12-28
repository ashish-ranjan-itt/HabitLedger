using HabitLedger.Models;
using Microsoft.EntityFrameworkCore;

internal sealed partial class LedgerSession
{
    static decimal Gcd(decimal a, decimal b)
    {
        while(b!=0) (a,b)=(b,a%b);
        return a;
    }

    async Task Plan(DateOnly from,int extension)
    {
        var activities=habits.SelectMany(h=>h.Activities).ToDictionary(a=>a.Id);
        var origins=dues.ToDictionary(o=>o.Id);
        var recorded=logs.Select(l=>(l.ActivityId,l.CompletedOn)).ToHashSet();
        var movable=slots.Where(s=>s.ScheduledFor>=from &&
            !recorded.Contains((origins[s.ObligationId].ActivityId,s.ScheduledFor))).ToArray();
        foreach(var s in movable){slots.Remove(s);db.Remove(s);}
        if(movable.Length>0) await db.SaveChangesAsync();

        var used=new Dictionary<DateOnly,decimal>();
        var minutes=new Dictionary<(DateOnly,long),decimal>();
        var units=new Dictionary<(DateOnly,long),decimal>();
        var extra=new Dictionary<(DateOnly,long),decimal>();
        var reserved=new Dictionary<long,decimal>();
        void Reserve(RecoveryAllocation s)
        {
            var o=origins[s.ObligationId];
            var a=activities[o.ActivityId];
            var d=s.ScheduledFor;
            var key=(d,a.HabitId);
            var time=s.Quantity*a.EstimatedMinutes/a.Target;
            used[d]=used.GetValueOrDefault(d)+time;
            minutes[key]=minutes.GetValueOrDefault(key)+time;
            units[key]=units.GetValueOrDefault(key)+s.Quantity;
            extra[(d,a.Id)]=extra.GetValueOrDefault((d,a.Id))+s.Quantity;
            if(!recorded.Contains((a.Id,d)))
                reserved[o.Id]=reserved.GetValueOrDefault(o.Id)+s.Quantity;
        }
        foreach(var s in slots) Reserve(s);
        var groups=dues.Where(o=>o.Disposition==Disposition.CarryForward && o.Remaining>0)
            .OrderBy(o=>o.OriginalDate).ThenBy(o=>o.ActivityId)
            .GroupBy(o=>{
                var h=habits.Single(h=>h.Id==activities[o.ActivityId].HabitId);
                return (Habit:h,o.OriginalDate,Part:h.GroupMode==GroupMode.Independent?o.ActivityId:0);
            });
        foreach(var group in groups)
        {
            var h=group.Key.Habit;
            var parts=group.Select(o=>(Due:o,A:activities[o.ActivityId])).ToArray();
            if(h.Status!=HabitStatus.Active || (h.GroupMode!=GroupMode.Independent && parts.Length!=h.Activities.Count)
                || parts.Any(p=>p.A.Recovery?.Policy!=RecoveryPolicy.CarryForward ||
                p.A.Category is ActivityCategory.Medication or ActivityCategory.Hydration)) continue;
            var rounds=h.GroupMode==GroupMode.WholeSession?1:
                parts.Select(p=>p.Due.Quantity/p.A.MinimumChunk).Aggregate(Gcd);
            var batch=parts.Select(p=>(p.Due,p.A,Size:p.Due.Quantity/rounds)).ToArray();
            var left=batch.Min(p=>decimal.Floor((p.Due.Remaining-reserved.GetValueOrDefault(p.Due.Id))/p.Size));
            if(left<=0) continue;
            var time=batch.Sum(p=>p.Size*p.A.EstimatedMinutes/p.A.Target);
            var size=batch.Sum(p=>p.Size);
            var window=parts.Min(p=>p.A.Recovery!.WindowDays!.Value);
            var origin=group.Key.OriginalDate;
            var end=origin.AddDays(Math.Min(window,3650)+extension);
            var candidates=new List<(DateOnly Day,decimal Room)>();
            for(var d=from>origin?from:origin.AddDays(1);d<=end;d=d.AddDays(1))
            {
                if(batch.Any(p=>recorded.Contains((p.A.Id,d)) ||
                    (p.A.Recovery!.EligibleDays & (1<<(int)d.DayOfWeek))==0)) continue;
                var budget=Available(d);
                if(budget<=0) continue;
                var key=(d,h.Id);
                var room=batch.Min(p=>(p.A.Recovery!.MaxExtraUnits!.Value-extra.GetValueOrDefault((d,p.A.Id)))/p.Size);
                if(h.MaxExtraUnits is decimal cap) room=Math.Min(room,(cap-units.GetValueOrDefault(key))/size);
                if(time>0){
                    room=Math.Min(room,(budget-used.GetValueOrDefault(d))/time);
                    if(h.MaxExtraMinutes is int limit) room=Math.Min(room,(limit-minutes.GetValueOrDefault(key))/time);
                }
                if(room>=1) candidates.Add((d,decimal.Floor(room)));
            }
            var chosen=new Dictionary<DateOnly,decimal>();
            foreach(var (day,room) in candidates){
                var previous=batch.Min(p=>(movable.FirstOrDefault(s=>s.ObligationId==p.Due.Id && s.ScheduledFor==day)?.Quantity??0)/p.Size);
                var keep=Math.Min(left,Math.Min(room,decimal.Floor(previous)));
                if(keep>0){chosen[day]=keep;left-=keep;}
            }
            while(left>0){
                var free=candidates.Where(c=>c.Room>chosen.GetValueOrDefault(c.Day)).ToArray();
                if(free.Length==0) break;
                var share=Math.Max(1,decimal.Floor(left/free.Length));
                foreach(var (day,room) in (left<free.Length && chosen.Count>0?free.Reverse():free)){
                    var count=Math.Min(left,Math.Min(share,room-chosen.GetValueOrDefault(day)));
                    chosen[day]=chosen.GetValueOrDefault(day)+count;
                    left-=count;
                    if(left<=0) break;
                }
            }
            foreach(var (day,count) in chosen)
                foreach(var p in batch){
                    var slot=new RecoveryAllocation{ObligationId=p.Due.Id,ScheduledFor=day,Quantity=count*p.Size};
                    db.Add(slot);
                    slots.Add(slot);
                    Reserve(slot);
                }
        }
    }
}
