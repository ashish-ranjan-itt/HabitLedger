import {useEffect,useState,type ReactNode} from 'react'
import {localDay,schedule,type Habit} from './HabitEditor'

export type Progress={step:number,state:'active'|'paused'|'skipped'|'completed',revision:string}
const steps=['Welcome','Your habits','Availability','Practice','Ready']
const empty='00000000-0000-0000-0000-000000000000'

function nextDate(habit:Habit,today:string){
  const d=new Date((habit.startsOn>today?habit.startsOn:today)+'T12:00')
  for(let i=0;i<7;i++,d.setDate(d.getDate()+1)){
    if(habit.endsOn && localDay(d)>habit.endsOn) break
    if(habit.days.includes(d.getDay())) return localDay(d)
  }
  return 'No upcoming dates'
}

function Practice(){
  const [pages,log]=useState(7)
  const [closed,close]=useState(false)
  return <>
    <h2>Try logging a reading session</h2>
    <p>This example uses sample data. Nothing here changes your ledger.</p>
    <label>Pages read today · {pages} of 10
      <input type="range" min={0} max={10} value={pages} onChange={e=>{log(Number(e.target.value));close(false)}}/>
    </label>
    <progress max={10} value={pages}/>
    <button onClick={()=>close(true)}>Preview close-out</button>
    {closed&&<article aria-live="polite">
      <strong>{pages} pages logged today · {10-pages} remaining</strong>
      {pages===10?<p>All done. No makeup needed.</p>:<>
        <p>With room for two extra pages each day, a three-day recovery window could look like this.</p>
        {[1,2,3].map(day=><p key={day}>Day {day} · {Math.min(2,Math.max(0,10-pages-2*(day-1)))} extra pages</p>)}
        {pages<4&&<p>{4-pages} pages would not fit. Extend the window or forgive the balance.</p>}
        <p>In the daily ledger you can also skip a miss or mark it failed.</p>
      </>}
    </article>}
  </>
}

export function Tutorial({initial,habits,today,manual,ai,children}:{
  initial:Progress|null,habits:Habit[],today:string,manual:()=>void,ai:()=>void,children:ReactNode
}){
  const [progress,set]=useState(initial)
  const [busy,wait]=useState(false)
  const [error,report]=useState('')
  const [provider,enable]=useState('')
  const step=progress?.state==='active'||progress?.state==='paused'?progress.step:0
  const active=habits.filter(h=>h.status===0)
  useEffect(()=>{
    const controller=new AbortController()
    fetch('/api/habits/intake',{signal:controller.signal,cache:'no-store'}).then(r=>r.json())
      .then(c=>{if(c.enabled)enable(c.provider)}).catch(()=>{})
    return ()=>controller.abort()
  },[])
  async function move(next:number,state:Progress['state']='active'){
    wait(true)
    report('')
    try{
      const response=await fetch('/api/auth/tutorial',{method:'POST',
        headers:{'Content-Type':'application/json','X-Ledger':'1'},
        body:JSON.stringify({step:next,state,revision:progress?.revision??empty})})
      if(response.status===401)return location.replace('/')
      if(response.status===409)return report('Your progress changed in another tab. Refresh to resume.')
      if(!response.ok)throw Error()
      const saved=await response.json()
      if(state!=='active')return location.replace('/dashboard')
      set(saved)
      window.scrollTo(0,0)
    }catch{report('Could not save your progress. Retry or refresh to resume.')}
    finally{wait(false)}
  }
  return <div className="guide">
    <section>
      <header><strong>Step {step+1} of 5 · {steps[step]}</strong>
        <button disabled={busy} onClick={()=>move(step,'paused')}>Continue later</button></header>
      <progress max={5} value={step+1}/>
      {step===0&&<>
        <h2>Build a routine that fits your week</h2>
        <p>Start with a habit or two, set your time limits and try a practice log. You can pause at any point.</p>
        <article><strong>What you save here is real.</strong><p>We’ll ask you to review each habit and your weekly hours. Practice uses sample data.</p></article>
      </>}
      {step===1&&<>
        <h2>Choose your first habits</h2>
        <p>Try reading ten pages or walking for fifteen minutes. Choose a template or enter your own goal.</p>
        <div className="actions">
          <button disabled={busy} onClick={manual}>Add a habit manually</button>
          {provider&&<button disabled={busy} onClick={ai}>Describe a routine with AI</button>}
        </div>
        {!provider&&<p>AI is unavailable. All templates work without it.</p>}
        {!active.length&&<p>Save at least one habit to continue, or skip the tutorial.</p>}
      </>}
      {(step===1||step===4)&&active.map(h=><article key={h.id}>
        <strong>{h.name}</strong><p>{schedule(h)} · {h.activities.reduce((n,a)=>n+a.estimatedMinutes,0)} min</p>
        {step===4&&<p>Next scheduled · {nextDate(h,today)}</p>}
      </article>)}
      {step===2&&<>
        <h2>Make room for your routine</h2>
        <p>Set weekly hours below, then preview and confirm. You can leave this for later. Without available minutes, makeup stays unscheduled.</p>
      </>}
      {step===3&&<Practice/>}
      {step===4&&<><h2>Your routine is ready</h2><p>Use Daily ledger for actual work and My habits to adjust targets. You can revisit this guide anytime.</p></>}
    </section>
    {step===2&&children}
    <section>
      {error&&<p role="alert">{error}</p>}
      <header>
        <button disabled={busy} onClick={()=>move(step,'skipped')}>Skip tutorial</button>
        <div className="guide-nav">
          {step>0&&<button disabled={busy} onClick={()=>move(step-1)}>Back</button>}
          <button className="primary" disabled={busy||(step===1&&!active.length)}
            onClick={()=>step===4?move(4,'completed'):move(step+1)}>
            {busy?'Saving…':step===4?'Finish setup':step===0?'Get started':'Continue'}
          </button>
        </div>
      </header>
    </section>
  </div>
}
