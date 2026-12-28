import {useRouter,useSearchParams} from 'next/navigation'
import {route,type Section} from './sections'
import {useEffect,useRef,useState} from 'react'
import {localDay,type Habit} from './HabitEditor'
import {Capacity,type Budget,type Submit} from './Capacity'
import {ProgressPrompt} from './ProgressPrompt'

type Due={id:number,activityId:number,originalDate:string,quantity:number,remaining:number,disposition:number,firstPosition?:number,closedAt?:string}
type Data={
  week:Budget[],overrides:Budget[],dues:Due[],
  logs:{id:number,activityId:number,completedOn:string,quantity:number}[],
  slots:{obligationId:number,scheduledFor:string,quantity:number}[],
  credits:{logId:number,obligationId:number,firstPosition:number,quantity:number}[]
}
type Snapshot={data:Data,revision:string}
const dispositions=['Open','Completed','Make up','Skipped','Failed','Expired']
const weekday=(date:string)=>new Date(date+'T12:00').getDay()
const scheduled=(h:Habit,d:string)=>!h.status&&h.startsOn<=d&&(!h.endsOn||d<=h.endsOn)&&h.days.includes(weekday(d))
const sum=(rows:{quantity:number}[])=>Number(rows.reduce((n,r)=>n+r.quantity,0).toFixed(4))
const amount=(data:Data,id:number,date:string)=>data.logs.find(l=>l.activityId===id&&l.completedOn===date)
function dueSlots(data:Data,id:number,date:string){
  return data.slots.filter(s=>s.scheduledFor===date&&data.dues.some(o=>o.id===s.obligationId&&o.activityId===id))
}
function budget(data:Data,date:string){
  return data.overrides.find(v=>v.date===date)??data.week.find(w=>w.weekday===weekday(date))
}

function nextPosition(h:Habit,date:string,start:number,target:number){
  const first=new Date(h.startsOn+'T12:00')
  const days=Math.round((Date.parse(date)-Date.parse(h.startsOn))/86400000)
  let count=Math.floor(days/7)*h.days.length
  for(let i=0;i<days%7;i++)if(h.days.includes((first.getDay()+i)%7))count++
  return start+count*target
}

function Day({habits,data,date,today,submit}:{habits:Habit[],data:Data,date:string,today:string,submit:Submit}){
  const forms=habits.flatMap(h=>{
    const parts=h.activities.map(a=>{
      const id=a.id!
      const due=data.dues.find(o=>o.activityId===id&&o.originalDate===date)
      const slots=dueSlots(data,id,date)
      const base=due?.quantity??(scheduled(h,date)?a.target:0)
      const planned=Number((base+sum(slots)).toFixed(4))
      const log=amount(data,id,date)
      return {a,id,due,slots,base,planned,log}
    }).filter(p=>p.planned>0)
    if(!parts.length)return []
    const closed=parts.some(p=>p.due?.closedAt)
    return [<form id={'habit-'+h.id} key={h.id} onSubmit={e=>{
      e.preventDefault()
      const f=new FormData(e.currentTarget)
      const entries=parts.map(({id})=>({activityId:id,total:Number(f.get('total'+id)),
        decision:Number(f.get('choice'+id)??3),first:Number(f.get('first'+id))||null}))
      submit((e.nativeEvent as SubmitEvent).submitter?.getAttribute('value')??'log',{entries})
    }}>
      <h3>{h.name} {closed?'· Closed':''}</h3>
      {date<=today&&!closed&&<ProgressPrompt habit={h} parts={parts} submit={submit}/>}
      {h.groupMode>0&&<p>{h.groupMode===1?'Log equal proportions for linked rounds.':'Complete all parts together or enter zero.'}</p>}
      {parts.map(({a,id,due,slots,base,planned,log})=>{
        const credits=data.credits.filter(c=>c.logId===log?.id)
        const oldest=data.dues.filter(o=>slots.some(s=>s.obligationId===o.id)).sort((x,y)=>x.originalDate.localeCompare(y.originalDate))[0]
        const first=credits[0]?.firstPosition??(oldest?.firstPosition?oldest.firstPosition+oldest.quantity-oldest.remaining:
          due?.firstPosition??nextPosition(h,date,a.firstPosition??1,a.target))
        const choice=due&&due.disposition>=2?due.disposition:[0,5,2][a.policy]
        return <article key={id}>
          <strong>{a.name} · {planned} {a.unit}</strong>
          <p>{base} base {slots.map(s=>' + '+s.quantity+' from '+data.dues.find(o=>o.id===s.obligationId)?.originalDate)}
            {' · '}{log?log.quantity+' logged':'Unlogged'}{due?' · '+dispositions[due.disposition]:''}</p>
          {credits.map(c=><p key={c.obligationId}>{c.quantity} credited to {data.dues.find(o=>o.id===c.obligationId)?.originalDate}
            {c.firstPosition?' · '+c.firstPosition+'–'+(c.firstPosition+c.quantity-1):''}</p>)}
          {date<=today&&<div className="hours">
            <label>Actual total<input name={'total'+id} type="number" required min="0" max={planned} step={a.minimumChunk} defaultValue={log?.quantity}/></label>
            <button type="button" onClick={e=>{
              const field=e.currentTarget.form?.elements.namedItem('total'+id) as HTMLInputElement
              field.value=String(planned)
            }}>All done</button>
            {a.kind===1&&<label>First position<input name={'first'+id} type="number" min="1" defaultValue={first}/></label>}
            {base>0&&<label>If missed at close<select name={'choice'+id} defaultValue={choice}>
              <option value="0">Choose…</option>
              {a.policy===2&&<option value="2">Make up</option>}
              <option value="3">Skip</option><option value="4">Fail</option><option value="5">Expire</option>
            </select></label>}
          </div>}
          {a.policy===0&&<p>For automatic makeup, edit this habit and set carry-forward limits before close-out.</p>}
        </article>
      })}
      {date<=today&&<div className="actions">
        {!closed&&<button value="log">Save progress</button>}
        <button value="close" className="primary">{closed?'Correct close-out':'Close out'}</button>
      </div>}
    </form>]
  })
  return <>{forms.length?forms:<p>No scheduled work for this date.</p>}</>
}

function Recovery({data,habits,today,submit}:{data:Data,habits:Habit[],today:string,submit?:Submit}){
  const pending=data.dues.filter(o=>o.disposition===2&&o.remaining>0)
  return <>
    <h2>Recovery</h2>
    {!pending.length&&<p>No outstanding makeup.</p>}
    {pending.map(o=>{
      const a=habits.flatMap(h=>h.activities).find(a=>a.id===o.activityId)
      const future=data.slots.filter(s=>s.obligationId===o.id&&!amount(data,o.activityId,s.scheduledFor))
      const short=Number((o.remaining-sum(future)).toFixed(4))
      return <article key={o.id}>
        <strong>{a?.name} · {o.remaining} {a?.unit} left from {o.originalDate}</strong>
        {future.map(s=><p key={s.scheduledFor}>{s.scheduledFor} · {s.quantity} {a?.unit}{s.scheduledFor<today?' · awaiting log':''}</p>)}
        {short>0&&<p role="alert">{short} {a?.unit} do not fit. Extend the window, change limits or forgive the balance.</p>}
        {submit&&<button onClick={()=>submit('forgive',{forgive:o.id})}>Forgive remaining work</button>}
      </article>
    })}
    {submit&&pending.length>0&&<form onSubmit={e=>{
      e.preventDefault()
      submit('plan',{extension:Number(new FormData(e.currentTarget).get('extension'))})
    }}><label>Extend original windows by days<input type="number" min="0" max="365" required defaultValue="0" name="extension"/></label>
      <button className="primary">Preview redistribution</button></form>}
  </>
}

function Month({analytics,date,today,data,habits,select}:{analytics:boolean,date:string,today:string,data:Data,habits:Habit[],select:(d:string)=>void}){
  const first=new Date(date.slice(0,7)+'-01T12:00')
  const dates=Array.from({length:new Date(first.getFullYear(),first.getMonth()+1,0).getDate()},(_,i)=>
    date.slice(0,8)+String(i+1).padStart(2,'0'))
  const month=data.dues.filter(o=>dates.includes(o.originalDate))
  const onTime=month.filter(o=>sum(data.credits.filter(c=>c.obligationId===o.id&&data.logs.some(l=>l.id===c.logId&&l.completedOn===o.originalDate)))>=o.quantity)
  const counted=month.filter(o=>o.disposition!==3&&o.disposition!==0)
  let streak=0
  const cursor=new Date(today+'T12:00')
  for(let i=0;i<=data.logs.length;i++,cursor.setDate(cursor.getDate()-1)){
    const d=localDay(cursor)
    const planned=habits.flatMap(h=>h.activities.filter(a=>scheduled(h,d)||dueSlots(data,a.id!,d).length))
    if(!planned.length||planned.some(a=>{
      const due=data.dues.find(o=>o.activityId===a.id&&o.originalDate===d)
      const base=due?.quantity??(habits.some(h=>scheduled(h,d)&&h.activities.includes(a))?a.target:0)
      return (amount(data,a.id!,d)?.quantity??0)<base+sum(dueSlots(data,a.id!,d))
    }))break
    streak++
  }
  if(!analytics)return <section id="calendar">
    <h2>Choose a day to open its ledger</h2>
    <p>{first.toLocaleDateString('en-US',{month:'long',year:'numeric'})} · {streak} consecutive fully logged days through today</p>
    <div className="month">{'SMTWTFS'.split('').map((s,i)=><strong key={i}>{s}</strong>)}
      {dates.map((d,i)=>{
        const logged=data.logs.filter(l=>l.completedOn===d)
        const makeup=data.slots.some(s=>s.scheduledFor===d)
        return <button key={d} aria-pressed={date===d} style={i===0?{gridColumnStart:first.getDay()+1}:{}}
          onClick={()=>select(d)}>{i+1}<small>{logged.length?'●':habits.some(h=>scheduled(h,d))?'○':''}{makeup?' +':''}</small></button>
      })}
    </div>
    <p>○ Scheduled · ● Logged · + Makeup</p>
  </section>
  return <section id="analytics">
    <h2>Monthly progress</h2>
    <p>Current streak · {streak} days</p>
    <p>{counted.length?Math.round(100*onTime.length/counted.length)+'% on time · '+counted.filter(o=>o.remaining===0).length+' of '+counted.length+' completed':'No scored targets yet'}</p>
    <p>Open, unlogged and skipped targets are excluded. Actual work by completion date</p>
    {habits.flatMap(h=>h.activities.map(a=>{
      const actual=data.logs.filter(l=>l.activityId===a.id&&dates.includes(l.completedOn))
      return actual.length?<p key={a.id}>{h.name} / {a.name} · {sum(actual)} {a.unit} across {actual.length} logged days</p>:null
    }))}
  </section>
}

export function Ledger({active,habits,today,onBudget,onExtras}:{active:Section,habits:Habit[],today:string,onBudget:(v:string)=>void,onExtras:(v:Record<number,number>)=>void}){
  const router=useRouter()
  const query=useSearchParams().get('date')??''
  const valid=/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(query)&&query>='1900-01-01'&&query<='9900-12-31'&&localDay(new Date(query+'T12:00'))===query
  const [date,setDate]=useState(valid?query:today)
  const [snapshot,set]=useState<Snapshot>()
  const [preview,show]=useState<{result:Snapshot,body:object}>()
  const [error,report]=useState('')
  const [busy,wait]=useState(false)
  const dialog=useRef<HTMLDialogElement>(null)
  const loaded=!!snapshot
  useEffect(()=>{
    if(active==='daily'&&loaded&&/^#habit-\d+$/.test(location.hash))
      document.getElementById(location.hash.slice(1))?.scrollIntoView()
  },[active,loaded])
  useEffect(()=>{
    const controller=new AbortController()
    fetch('/api/ledger',{cache:'no-store',signal:controller.signal}).then(async r=>{
      if(r.status===401)return location.replace('/')
      if(!r.ok)throw Error()
      set(await r.json())
    }).catch(()=>{if(!controller.signal.aborted)report('Could not load ledger. Refresh to retry.')})
    return ()=>controller.abort()
  },[habits])
  useEffect(()=>{
    if(preview) dialog.current?.showModal()
  },[preview])
  useEffect(()=>{
    const b=snapshot&&budget(snapshot.data,today)
    onBudget(b?b.minutes+' min':'Not set')
    if(snapshot)onExtras(Object.fromEntries(habits.flatMap(h=>h.activities.map(a=>[a.id!,sum(dueSlots(snapshot.data,a.id!,today))]))))
  },[snapshot,today,onBudget,onExtras,habits])
  async function send(body:object,review:boolean){
    wait(true)
    report('')
    try{
      const r=await fetch('/api/ledger',{method:'POST',headers:{'Content-Type':'application/json','X-Ledger':'1'},body:JSON.stringify({...body,preview:review})})
      if(r.status===401)return location.replace('/')
      const result=await r.json().catch(()=>null)
      if(!r.ok||!result)throw Error(typeof result==='string'?result:'Could not update ledger. Refresh and try again.')
      if(review)show({result,body})
      else {set(result);show(undefined)}
    }catch(e){report(e instanceof Error?e.message:'Connection lost')}
    finally{wait(false)}
  }
  if(active==='top'&&!error)return null
  if(!snapshot)return <section>{error||'Loading ledger…'}</section>
  const data=snapshot.data
  const submit:Submit=(action,options)=>send({date,today,revision:snapshot.revision,action,...options},action!=='log')
  const select=(d:string)=>{if(d){setDate(d);report('')}}
  const b=budget(data,date)
  return <div className="tracking">
    {error&&!preview&&<p role="alert">{error}</p>}
    <fieldset disabled={busy} key={snapshot.revision+date}>
      {active==='daily'&&<section id="daily"><header><h2>Daily ledger</h2>
        <input type="date" aria-label="Ledger date" value={date} min="1900-01-01" max="9900-12-31" onChange={e=>select(e.target.value)}/>
        <button onClick={()=>select(today)}>Today</button></header>
        <p>{b?b.minutes+' min available · '+b.extra+' min extra cap':'Open Availability to schedule makeup.'}</p>
        <Day {...{habits,data,date,today,submit}}/>
      </section>}
      {active==='recovery'&&<section id="recovery"><Recovery {...{habits,data,today,submit}}/></section>}
      {(active==='calendar'||active==='analytics')&&<>
        <header><label>Month<input type="month" min="1900-01" max="9900-12" value={date.slice(0,7)}
          onChange={e=>{if(e.target.value)select(e.target.value+'-01')}}/></label>
          <button onClick={()=>select(today)}>This month</button></header>
        <Month analytics={active==='analytics'} {...{habits,date,today,data}}
          select={d=>router.push(route('daily')+'?date='+d)}/>
      </>}
      {active==='capacity'&&<>
        <label>Override date<input type="date" min="1900-01-01" max="9900-12-31" value={date} onChange={e=>select(e.target.value)}/></label>
        <Capacity {...{date,submit,week:data.week,overrides:data.overrides}}/>
      </>}
    </fieldset>
    {preview&&<dialog ref={dialog} onCancel={e=>{if(busy)e.preventDefault();else show(undefined)}} aria-label="Review changes">
      <h2>Review changes · {date}</h2>
      {error&&<p role="alert">{error}</p>}
      {preview.result.data.week.map(w=><p key={w.weekday}>{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][w.weekday!]} · {w.isRestDay?'Rest':w.minutes+' min, '+w.extra+' extra cap'}</p>)}
      {preview.result.data.overrides.filter(w=>w.date===date).map(w=><p key={date}>Override · {w.minutes} min, {w.extra} extra cap</p>)}
      {preview.result.data.dues.filter(o=>o.originalDate===date||data.dues.some(old=>old.id===o.id&&old.disposition!==o.disposition)).map(o=>
        <p key={o.id}>{habits.flatMap(h=>h.activities).find(a=>a.id===o.activityId)?.name} · {o.originalDate} · {dispositions[o.disposition]}</p>)}
      {preview.result.data.logs.filter(l=>l.completedOn===date).map(l=><article key={l.id}>
        <strong>{habits.flatMap(h=>h.activities).find(a=>a.id===l.activityId)?.name} · {l.quantity} logged</strong>
        {preview.result.data.credits.filter(c=>c.logId===l.id).map(c=><p key={c.obligationId}>{c.quantity} credited to {preview.result.data.dues.find(o=>o.id===c.obligationId)?.originalDate}</p>)}
      </article>)}
      <Recovery data={preview.result.data} habits={habits} today={today}/>
      <div className="actions"><button disabled={busy} onClick={()=>show(undefined)}>Back</button>
        <button className="primary" disabled={busy} onClick={()=>send(preview.body,false)}>Confirm changes</button></div>
    </dialog>}
  </div>
}
