import {useEffect,useRef,useState} from 'react'
import type {Habit} from './HabitEditor'
import type {Submit} from './Capacity'

type Part={a:Habit['activities'][number],id:number,planned:number,log?:{quantity:number}}
type Match={index:number,total:number}

export function ProgressPrompt({habit,parts,submit}:{habit:Habit,parts:Part[],submit:Submit}){
  const [text,write]=useState('')
  const [matches,show]=useState<Match[]>([])
  const [busy,wait]=useState(false)
  const [error,report]=useState('')
  const request=useRef<AbortController|null>(null)
  useEffect(()=>()=>request.current?.abort(),[])
  async function parse(){
    const message=text.trim()
    report('')
    wait(true)
    const controller=new AbortController()
    request.current=controller
    try{
      let rows:Match[]
      if(/^(all done|completed everything|all complete)[.!]?$/i.test(message)){
        rows=parts.map((p,i)=>({index:i+1,total:p.planned}))
      }else if(/^[0-9.,\s]+$/.test(message)){
        const list=message.split(',').map(s=>s.trim())
        if(list.length!==parts.length||list.some(s=>!/^\d+(\.\d+)?$/.test(s)))
          throw Error('Enter one number per activity, separated by commas, or describe the activities by name.')
        rows=list.map((s,i)=>({index:i+1,total:Number(s)}))
      }else{
        const r=await fetch('/api/habits/intake?mode=progress',{
          method:'POST',headers:{'Content-Type':'application/json','X-Ledger':'1'},signal:controller.signal,
          body:JSON.stringify({habitId:habit.id,ids:parts.map(p=>p.id),text:message})
        })
        const result=await r.json().catch(()=>null)
        if(!r.ok||!Array.isArray(result))throw Error(typeof result==='string'?result:'Unable to read progress. Restart the updated local backend or use a list of totals.')
        rows=result
      }
      if(!rows.length||new Set(rows.map(m=>m.index)).size!==rows.length)throw Error('Specify the total for each activity you want to log.')
      for(const m of rows){
        const p=parts[m.index-1]
        if(!p||!Number.isFinite(m.total)||m.total<0||m.total>p.planned||
          Math.abs(m.total/p.a.minimumChunk-Math.round(m.total/p.a.minimumChunk))>0.000001)
          throw Error('Check the totals against the scheduled targets and allowed chunks.')
      }
      if(habit.groupMode!==0&&rows.length!==parts.length)throw Error('This group requires a total for every activity.')
      show(rows)
    }catch(e){if(!controller.signal.aborted)report(e instanceof Error?e.message:'Please retry.')}
    finally{wait(false)}
  }
  return <div className="prompt-log">
    <label>Log with AI · {habit.name}
      <textarea rows={2} maxLength={2000} readOnly={busy} value={text}
        onChange={e=>{write(e.target.value);show([]);report('')}}
        placeholder={parts.length>1?'I did 3 sets of Exercise 1 and 2 sets of Exercise 2.':'Describe what you completed, or type “all done”.'}/>
    </label>
    <p>Enter daily totals, not extra amounts. Use “all done”{parts.length>1?' or list totals in order, separated by commas':''}. Free text uses local Ollama.</p>
    {parts.length>1&&<p>{parts.map(p=>p.a.name).join(' → ')}</p>}
    {error&&<p role="alert">{error}</p>}
    {!matches.length?<button type="button" disabled={!text.trim()||busy} onClick={parse}>{busy?'Reading progress…':'Review progress'}</button>:<>
      <div aria-live="polite">{matches.map(({index,total})=>{
        const p=parts[index-1]
        return <p key={index}><strong>{p.a.name}</strong> · {p.log?p.log.quantity+' → ':''}{total} / {p.planned} {p.a.unit}</p>
      })}</div>
      <p>These totals replace previous entries. Other activities stay unchanged.</p>
      <button type="button" className="primary" onClick={e=>{
        const form=e.currentTarget.form!
        submit('log',{entries:matches.map(({index,total})=>{
          const {id}=parts[index-1]
          const field=form.elements.namedItem('first'+id) as HTMLInputElement|null
          return {activityId:id,total,decision:0,first:Number(field?.value)||null}
        })})
      }}>Save these totals</button>
    </>}
  </div>
}
