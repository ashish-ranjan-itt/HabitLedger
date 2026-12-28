import {useEffect, useRef, useState, type FormEvent} from 'react'

type Activity = {
  id?:number, name:string, unit:string, kind:number, category:number, target?:number,
  minimumChunk:number, estimatedMinutes:number, firstPosition?:number,
  policy:number, windowDays?:number, maxExtraUnits?:number, eligibleDays:number
}
export type Draft = {
  name:string,days:number[],activities:(Pick<Activity,'name'|'unit'|'kind'|'category'|'estimatedMinutes'|'firstPosition'> & {target:number|null})[]
}
export type Habit = {
  id:number, revision:string, status:number, name:string, days:number[], startsOn:string,
  endsOn?:string, maxExtraMinutes?:number, maxExtraUnits?:number, groupMode:number, activities:(Activity & {target:number})[]
}

export function localDay(date:Date) {
  return [date.getFullYear().toString().padStart(4,'0'),String(date.getMonth()+1).padStart(2,'0'),
    String(date.getDate()).padStart(2,'0')].join('-')
}

const week = [1,2,3,4,5,6,0]
const labels = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
export function schedule(h:Habit) {
  return h.days.length===7 ? 'Every day' : week.filter(d=>h.days.includes(d)).map(d=>labels[d]).join(', ')
}

function Days({name,days}:{name:string,days:number[]}) {
  return <div className="choices">{week.map(d=><label key={d}>
    <input type="checkbox" name={name} value={d} defaultChecked={days.includes(d)}/>
    <span>{labels[d]}</span>
  </label>)}</div>
}

const presets = [
  ['Custom', '', 0, 0, 1],
  ['Exercise', 'sets', 0, 1, 1],
  ['Reading', 'pages', 1, 0, 1],
  ['Practice questions', 'questions', 0, 0, 1],
  ['Savings', '', 0, 0, 0.01],
  ['Whole session', 'sessions', 2, 0, 1],
  ['Medication', 'doses', 0, 2, 1],
  ['Daily hydration', 'glasses', 0, 3, 1]
] as const

function ActivitySetup(props:Parameters<typeof ActivityFields>[0]) {
  const [choice,choose] = useState<number>()
  if(props.item || choice!==undefined) return <ActivityFields {...props} preset={choice}/>
  return <fieldset>
    <legend>What are you tracking for activity {props.index+1}?</legend>
    <p>Choose a starting point. You can adjust the suggested values before saving.</p>
    <div className="choices">{presets.map(([name],i)=>
      <button type="button" key={name} onClick={()=>choose(i)}>{name}</button>)}</div>
    {props.remove && <button type="button" onClick={props.remove}>Remove activity</button>}
  </fieldset>
}

function ActivityFields({item, index, remove,preset=0,onCarry}:{onCarry:(enabled:boolean)=>void,preset?:number,item?:Activity,index:number,remove?:()=>void}) {
  const [template,unit,initialKind,initialCategory,chunk] = presets[preset]
  const [kind,setKind] = useState(item?.kind ?? initialKind)
  const [category,setCategory] = useState(item?.category ?? initialCategory)
  const [policy,setPolicy] = useState(item?.policy ?? (initialCategory>=2?1:0))
  const wholeUnits = kind===1 || (template==='Practice questions' && !item)
  const prefix = index+'.'
  return <fieldset>
    <legend>Activity {index+1}</legend>
    <div className="fields">
      <label>Activity name<input name={prefix+'name'} placeholder="Same as habit" maxLength={150}
        required={!!remove} defaultValue={item?.name}/></label>
      <label>Category<select name={prefix+'category'} value={category} onChange={e=>{
        const next=Number(e.target.value)
        setCategory(next)
        onCarry(false)
        if(next>=2 || policy===2) setPolicy(next>=2?1:0)
      }}>
        <option value="0">General</option><option value="1">Exercise</option>
        <option value="2">Medication</option><option value="3">Daily hydration</option>
      </select></label>
      <label>How do you log progress?<select name={prefix+'kind'} value={kind} onChange={e=>setKind(Number(e.target.value))}>
        <option value="0">In chunks</option><option value="1">In order (ranges)</option><option value="2">Only a whole session</option>
      </select></label>
      <label>{template==='Savings'?'Currency':'Unit'}<input required name={prefix+'unit'} maxLength={40} placeholder="e.g. pages" defaultValue={item?.unit ?? unit}/></label>
      <label>{remove?'Target for this activity':'Daily target'}<input required type="number" min={wholeUnits?1:0.0001} step={wholeUnits?1:0.0001}
        name={prefix+'target'} defaultValue={item ? item.target : (kind===2?1:undefined)}/></label>
      <label>Minutes per target<input required type="number" min="0" max="1440" name={prefix+'minutes'}
        defaultValue={item?.estimatedMinutes ?? 0}/></label>
      {kind!==2 && <label>Minimum chunk<input type="number" required min={wholeUnits?1:0.0001} step={wholeUnits?1:0.0001}
        name={prefix+'chunk'} defaultValue={item?.minimumChunk ?? chunk}/></label>}
      {kind===1 && <label>Start position<input required type="number" min="1" name={prefix+'first'} defaultValue={item?.firstPosition ?? 1}/></label>}
      <label>Missed work<select name={prefix+'policy'} value={policy} onChange={e=>{setPolicy(Number(e.target.value));onCarry(e.target.value==='2')}}>
        <option value="0">Ask at close-out</option><option value="1">Expire</option>
        {category<2 && <option value="2">Carry forward</option>}
      </select></label>
      {policy===2 && <>
        <label>Recovery window (days)<input type="number" required min="1" name={prefix+'window'} defaultValue={item?.windowDays ?? 7}/></label>
        <label>Max extra units per day<input type="number" required min="0.0001" step="0.0001"
          name={prefix+'limit'} defaultValue={item?.maxExtraUnits}/></label>
      </>}
    </div>
    {category>=2 && <p>Automatic carry-forward is unavailable for medication and daily hydration.</p>}
    {policy===2 && <>
      <h4>Which days allow extra work?</h4>
      <p>Leave rest days unchecked. {kind===2?'Only full targets can be recovered.':'Extra work uses the minimum chunk above.'}</p>
      <Days name={prefix+'eligible'} days={week.filter(d=>((item?.eligibleDays ?? 127)&(1<<d))!==0)}/>
      {category===1 && <label><input type="checkbox" required defaultChecked={item?.category===1 && item.policy===2}/> Allow extra exercise on recovery days</label>}
    </>}
    {remove && <button type="button" onClick={remove}>Remove activity</button>}
  </fieldset>
}

export function HabitEditor({habit,close,save,busy,error,draft,remaining,skip}:{
  draft?:Draft,remaining:number,skip:()=>void,
  habit?:Habit,close:()=>void,save:(data:unknown)=>void,busy:boolean,error:string
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const nextKey = useRef(0)
  const suggested=draft?.activities.map((part,key)=>({
    key,item:{...part,target:part.target??undefined,policy:0,eligibleDays:127,
      minimumChunk:part.kind===2?(part.target??1):1}
  }))
  const [rows,setRows] = useState<{key:number,item?:Activity,carry?:boolean}[]>(habit?.activities.map(item=>({key:item.id,item,carry:item.policy===2})) ?? suggested ?? [{key:0}])
  useEffect(()=>{dialog.current?.showModal()},[])
  const [review,setReview] = useState<string[]>()
  const [message,setMessage] = useState('')
  const carry = rows.some(row=>row.carry)
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const number = (key:string)=>form.get(key)?Number(form.get(key)):null
    const data = {
      revision:habit?.revision, name:form.get('name'), startsOn:form.get('start'), endsOn:form.get('end')||null,
      days:form.getAll('days').map(Number), groupMode:number('mode')??0,
      maxExtraMinutes:carry?number('minutes'):habit?.maxExtraMinutes??null,maxExtraUnits:carry?number('units'):habit?.maxExtraUnits??null,
      activities:rows.map(({item},i)=>{
        const p=i+'.'
        return {
          id:item?.id,name:form.get(p+'name')||form.get('name'),unit:form.get(p+'unit'),
          kind:number(p+'kind'),category:number(p+'category'),target:number(p+'target'),
          minimumChunk:number(p+'chunk')??number(p+'target'),estimatedMinutes:number(p+'minutes'),
          firstPosition:number(p+'first'),policy:number(p+'policy'),windowDays:number(p+'window'),
          maxExtraUnits:number(p+'limit'),eligibleDays:form.getAll(p+'eligible').reduce<number>((mask,d)=>mask|(1<<Number(d)),0)
        }
      })
    }
    if(review) return save(data)
    if(data.endsOn && String(data.endsOn)<String(data.startsOn)) return setMessage('The end date must be on or after the start date.')
    if(data.activities.some(a=>a.kind===null)) return setMessage('Choose a starting point for each activity.')
    if(!data.days.length) return setMessage('Select at least one scheduled day.')
    const summary = [String(data.name),week.filter(d=>data.days.includes(d)).map(d=>labels[d]).join(', ') + ' from ' + data.startsOn + (data.endsOn?' to '+data.endsOn:'')]
    if(rows.length>1) summary.push(['Independent activities','Linked rounds','Whole session'][data.groupMode])
    for(const a of data.activities){
      const amount = Math.round(Number(a.target)*10000)
      const chunk = Math.round(Number(a.minimumChunk)*10000)
      if(amount%chunk!==0) return setMessage(a.name+' needs a target divisible by its minimum chunk.')
      if(a.policy===2 && (!a.eligibleDays || Number(a.maxExtraUnits)<Number(a.minimumChunk)))
        return setMessage(a.name+' needs recovery days and room for at least one chunk.')
      const pattern = a.kind===2?'whole session':a.kind===1?'in order from '+a.firstPosition+', chunk '+a.minimumChunk:'chunk '+a.minimumChunk
      const recovery = a.policy===2
        ? 'Carry forward for '+a.windowDays+' days, up to '+a.maxExtraUnits+' extra on '+week.filter(d=>a.eligibleDays&(1<<d)).map(d=>labels[d]).join(', ')
        : a.policy===1?'Expire missed work':'Ask at close-out'
      summary.push(a.name+' ('+['General','Exercise','Medication','Daily hydration'][Number(a.category)]+') - '+a.target+' '+a.unit+' per scheduled day, '+pattern+', '+a.estimatedMinutes+' min. '+recovery+'.')
    }
    if(data.maxExtraMinutes!==null) summary.push('Daily extra minutes limit - '+data.maxExtraMinutes)
    if(data.maxExtraUnits!==null) summary.push('Daily extra units limit - '+data.maxExtraUnits)
    setMessage('')
    setReview(summary)
    dialog.current?.scrollTo(0,0)
  }
  return <dialog className="editor" ref={dialog} aria-labelledby={review?'review-title':'editor-title'}
    onCancel={e=>{e.preventDefault();if(!busy)close()}}>
    <form onSubmit={submit} onChange={()=>{setMessage('')}}>
      <div hidden={!!review}>
      <h2 id="editor-title">{habit?'Edit habit':'Add habit'}</h2>
      {draft&&<p>AI draft · {remaining} left to review. Check the days, amounts, units and time estimates.</p>}
      <label>Habit name<input name="name" required maxLength={150} placeholder="e.g. Morning workout" defaultValue={habit?.name??draft?.name}/></label>
      <div className="fields">
        <label>Starts on<input required type="date" name="start" defaultValue={habit?.startsOn??localDay(new Date())}/></label>
        <label>Ends on (optional)<input type="date" name="end" defaultValue={habit?.endsOn??''}/></label>
      </div>
      <h4>Scheduled days</h4>
      <Days name="days" days={habit?.days??draft?.days??week}/>
      {rows.length>1 && <label>How should these activities count?<select required name="mode" defaultValue={habit?.groupMode??''}>
        <option value="" disabled>Choose how to log this group</option>
        <option value="0">Independent activities</option><option value="1">Linked rounds</option><option value="2">Whole session</option>
      </select></label>}
      {rows.length>1 && <p>Enter a target for each activity. For a shared total, divide it between the activities below.</p>}
      {rows.map(({key,item},i)=> <ActivitySetup key={key} item={item} index={i}
        onCarry={enabled=>setRows(current=>current.map(r=>r.key===key?{...r,carry:enabled}:r))}
        remove={rows.length>1?()=>{setRows(rows.filter(r=>r.key!==key))}:undefined}/>)}
      <button type="button" onClick={()=>setRows([...rows,{key:--nextKey.current}])}>＋ Add activity to bundle</button>
      <fieldset hidden={!carry} disabled={!carry}><legend>Shared recovery limits</legend>
      <div className="fields">
        <label>Extra minutes per day (optional)<input type="number" name="minutes" min="0" max="1440" defaultValue={habit?.maxExtraMinutes}/></label>
        <label>Extra units per day (optional)<input type="number" name="units" min="0" step="0.0001" defaultValue={habit?.maxExtraUnits}/></label>
      </div>
      <p>These limits apply across the habit. Preview redistribution in Recovery after changing limits.</p>
      </fieldset>
      </div>
      {review && <section><h2 id="review-title">Review your habit</h2>
        <h3>{review[0]}</h3>
        {review.slice(1).map((line,i)=><p key={i}>{line}</p>)}
      </section>}
      <footer>
        {message && <div role="alert">{message}</div>}
        {review && <button type="button" disabled={busy} onClick={()=>setReview(undefined)}>Back to edit</button>}
        {error && <div role="alert">{error}</div>}
        {draft&&<button type="button" disabled={busy} onClick={skip}>Skip draft</button>}
        <button type="button" onClick={close} disabled={busy}>{draft?'Discard remaining':'Cancel'}</button>
        <button className="primary" disabled={busy}>{busy?'Saving…':review?'Save habit':'Review habit'}</button>
      </footer>
    </form>
  </dialog>
}
