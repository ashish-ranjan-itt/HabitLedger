'use client'

import {useEffect, useState} from 'react'
import {Intake} from './Intake'
import {HabitEditor, type Draft, localDay, schedule, type Habit} from './HabitEditor'
import Link from 'next/link'
import {route,titles,type Section} from './sections'
import {Ledger} from './Ledger'
import {Tutorial,type Progress} from './Tutorial'
import './dashboard.css'

const links: [string,Section,string][] = [
  ['Dashboard','top','M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'],
  ['My habits','habits','M3 6l2 2 4-4M12 6h9M3 16l2 2 4-4M12 16h9'],
  ['Daily ledger','daily','M5 3h14v18H5zM9 8h6M9 12h6M9 16h3'],
  ['Recovery','recovery','M3 4v6h6M3 10a9 9 0 1 1 2 8'],
  ['Calendar','calendar','M3 5h18v16H3zM7 3v4M17 3v4M3 10h18'],
  ['Analytics','analytics','M4 20V12M12 20V4M20 20V8'],
  ['Availability','capacity','M3 7h6m4 0h8M3 17h10m4 0h4M9 5h4v4H9zM13 15h4v4h-4z']
]

function Icon({path}: {path:string}) {
  return <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={path}/></svg>
}

function Landscape() {
  return <svg className="hills" aria-hidden viewBox="0 0 400 180" preserveAspectRatio="xMaxYMax meet">
    <circle cx="263" cy="76" r="47" fill="#ffdb8b"/>
    <path fill="#70b798" d="M0 180Q112 80 162 103T290 88T400 62V180Z"/>
    <path fill="#409373" d="M0 180Q125 74 220 130T400 85V180Z"/>
    <path fill="#226950" d="M60 180Q178 154 270 124T400 104V180Z"/>
    <path fill="#104d40" d="M172 180Q310 115 400 143V180Z"/>
    <path stroke="#deefcf" strokeWidth="2" fill="none" d="M156 55q7-2 11 5q3-8 11-8m-55 24q5-2 9 4q2-6 9-7"/>
  </svg>
}

export default function Dashboard({email,active,tutorial}:{email:string,active:Section,tutorial:Progress|null}) {
  const [available,setAvailable]=useState('Not set')
  const [extras,setExtras]=useState<Record<number,number>>({})
  const [now,setNow] = useState<Date>()
  const [open,setOpen] = useState(false)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [habits,setHabits] = useState<Habit[]>([])
  const [loading,setLoading] = useState(true)
  const [intake,setIntake]=useState(false)
  const [drafts,setDrafts]=useState<Draft[]>([])
  const [editing,setEditing] = useState<Habit|null|undefined>()
  const [saving,setSaving] = useState(false)
  const [problem,setProblem] = useState('')
  const [filter,setFilter] = useState('All')
  const states = ['Active','Paused','Archived']
  useEffect(()=>{
    const controller=new AbortController()
    fetch('/api/habits',{cache:'no-store',signal:controller.signal}).then(async response=>{
      if(response.status===401) return location.replace('/')
      if(!response.ok) throw Error()
      setHabits(await response.json())
    }).catch(()=>{
      if(!controller.signal.aborted) setProblem('Could not load habits. Refresh to try again.')
    }).finally(()=>{if(!controller.signal.aborted)setLoading(false)})
    return ()=>controller.abort()
  },[])
  function nextDraft(){
    setProblem('')
    setDrafts(drafts.slice(1))
    setEditing(drafts.length>1?null:undefined)
  }
  function edit(habit?:Habit|null) {
    setDrafts([])
    setProblem('')
    setEditing(habit)
  }
  async function change(habit:Habit|null, data:unknown, statusOnly=false) {
    if(active==='welcome'&&!habit&&data&&typeof data==='object'&&'name' in data&&
       habits.some(h=>h.name.toLowerCase()===String(data.name).trim().toLowerCase())){
      setProblem('You already have a habit with that name. Rename this draft or go back to your saved habits.')
      return
    }
    setSaving(true)
    setProblem('')
    try {
      const path='/api/habits'+(habit?'/'+habit.id:'')+(statusOnly?'/status':'')
      const response=await fetch(path,{
        method:statusOnly?'PATCH':habit?'PUT':'POST',
        headers:{'Content-Type':'application/json','X-Ledger':'1'},body:JSON.stringify(data)
      })
      if(response.status===401) return location.replace('/')
      const result=await response.json().catch(()=>null)
      if(!response.ok || !result) {
        setProblem(typeof result==='string'?result:'Unable to save. Check the fields or refresh and try again.')
        return
      }
      setHabits(previous=>habit?previous.map(h=>h.id===habit.id?result:h):[result,...previous])
      if(!statusOnly) setFilter('All')
      nextDraft()
    } catch {
      setProblem('Connection interrupted. Refresh to check whether your changes were saved.')
    } finally { setSaving(false) }
  }
  const today=now?localDay(now):''
  const scheduled=habits.filter(h=>now && h.status===0 && h.days.includes(now.getDay()) &&
    h.startsOn<=today && (!h.endsOn || h.endsOn>=today))
  const minutes=(h:Habit)=>h.activities.reduce((sum,a)=>sum+a.estimatedMinutes,0)
  const daily=habits.filter(h=>scheduled.includes(h)||h.activities.some(a=>extras[a.id!]))
  const plannedMinutes=(h:Habit)=>Math.ceil((scheduled.includes(h)?minutes(h):0)+
    h.activities.reduce((n,a)=>n+(extras[a.id!]??0)*a.estimatedMinutes/a.target,0))
  const visible=habits.filter(h=>filter==='All'||states[h.status]===filter)
  useEffect(() => {
    const update = () => setNow(new Date())
    update()
    const timer = setInterval(update,60000)
    return () => {
      clearInterval(timer)
    }
  },[])
  async function logout() {
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/auth/logout',{method:'POST',headers:{'X-Ledger':'1'}})
      if (!response.ok && response.status !== 401) throw Error()
      location.replace('/')
    } catch {
      setError('Sign out failed. Try again.')
      setBusy(false)
    }
  }
  const hour = now?.getHours() ?? 12
  const name = email.split(/[.@_+-]/)[0]
  return <div className="board" id="top" onKeyDown={e => {if(e.key==='Escape') setOpen(false)}}>
    <aside>
      <div className="brand"><b>✓</b>HabitLedger
        <button className="menu" aria-label="Toggle navigation" aria-expanded={open} onClick={()=>setOpen(!open)}><Icon path="M3 6h18M3 12h18M3 18h18"/></button>
      </div>
      <div className="drawer" data-open={open}>
        <nav aria-label="Dashboard sections">
          {links.map(([label,id,path]) =>
            <Link key={id} href={route(id)} aria-current={active===id?'page':undefined} onClick={()=>setOpen(false)}>
              <Icon path={path}/>{label}
            </Link>)}
        </nav>
        <div className="profile">
          <strong>{email}</strong>
          <button onClick={logout} disabled={busy}><Icon path="M10 4H4v16h6M9 12h12m-5-5 5 5-5 5"/>{busy?'Signing out…':'Sign out'}</button>
          {error && <p role="alert">{error}</p>}
        </div>
      </div>
    </aside>
    <main>
      <header>
        <div><time>{now?.toLocaleDateString('en-US',{dateStyle:'full'})}</time>
        <h1>{active==='top'?<>{now ? 'Good '+(hour<12?'morning':hour<18?'afternoon':'evening') : 'Welcome'}{name && ', '+name[0].toUpperCase()+name.slice(1)}!</>:titles[active]}</h1></div>
        {active!=='welcome'&&<div className="intake-actions">
        <button disabled={loading||saving} onClick={()=>setIntake(true)}>Describe routine with AI</button>
        <button className="primary" disabled={loading||saving} onClick={()=>edit(null)}>＋ Add habit</button></div>}
      </header>
      {problem && editing===undefined && <p role="alert">{problem}</p>}
      {active==='welcome'&&(today&&!loading?
        <Tutorial initial={tutorial} habits={habits} today={today} manual={()=>edit(null)} ai={()=>setIntake(true)}>
          <Ledger active="capacity" habits={habits} today={today} onBudget={setAvailable} onExtras={setExtras}/>
        </Tutorial>:<p>Loading your routine…</p>)}
      {active==='top'&&tutorial?.state==='paused'&&<Link className="guide-link" href={route('welcome')}>Resume guided setup →</Link>}
      {active==='top'&&<>
      <section id="ledger">
        <Landscape/>
        <h2>Daily plan</h2>
        <strong>{loading?'…':daily.length}</strong>
        <div>{daily.length===1?'habit scheduled':'habits scheduled'}</div>
      </section>
      <div className="columns">
        <section id="today">
          <header><h2>Today’s habits</h2><Link href={route('daily')}>Log progress →</Link></header>
          {loading?<p>Loading…</p>:daily.length?daily.map(h=>
            <article key={h.id}>
              <h3>{h.name} · {plannedMinutes(h)} min</h3>
              {h.activities.filter(a=>scheduled.includes(h)||extras[a.id!]).map(a=><p key={a.id}>{a.name} · {scheduled.includes(h)?a.target:0} {a.unit}
                {extras[a.id!]? ' + '+extras[a.id!]+' makeup':''}</p>)}
            </article>
          ):<div className="empty">
            <b><Icon path={links[1][2]}/></b>
            <h3>No habits scheduled</h3>
            <p>Active habits appear here on their scheduled days.</p>
          </div>}
        </section>
        <section id="week">
          <h2>This week</h2>
          <div className="days">{now && Array.from({length:7},(_,i)=>{
            const day = new Date(now)
            day.setDate(now.getDate()-(now.getDay()+6)%7+i)
            return <time key={i} aria-current={day.getDate()===now.getDate()?'date':undefined} aria-label={day.toDateString()}>
              {'MTWTFSS'[i]}<strong>{day.getDate()}</strong>
            </time>
          })}</div>
          <h3>Time budget</h3>
          <p>Planned time <strong>{loading?'—':daily.reduce((sum,h)=>sum+plannedMinutes(h),0)+' min'}</strong></p>
          <p>Available time <strong>{available}</strong></p>
        </section>
      </div>
      </>}
      {active!=='welcome'&&active!=='habits'&&(today&&!loading?<Ledger active={active} key={today} habits={habits} today={today} onBudget={setAvailable} onExtras={setExtras}/>:<p>Loading…</p>)}
      {active==='habits'&&<section id="habits">
        <Link className="guide-link" href={route('welcome')}>Open guided setup →</Link>
        <header><h2>My habits</h2>
          <select aria-label="Filter by status" value={filter} onChange={e=>setFilter(e.target.value)}>
            {['All',...states].map(s=><option key={s}>{s}</option>)}
          </select>
        </header>
        {!loading && !visible.length && <p>{habits.length?'No habits match this filter.':'Use Add habit to set your first target.'}</p>}
        {visible.map(h=>{
          const status=(value:number)=>change(h,{status:value,revision:h.revision},true)
          return <article key={h.id}>
            <h3>{h.name} <small>{states[h.status]}</small></h3>
            <p>{schedule(h)} · {h.startsOn}{h.endsOn?' – '+h.endsOn:''} · {minutes(h)} min</p>
            {h.activities.map(a=><div key={a.id}>{a.name} · {a.target} {a.unit}</div>)}
            <div className="actions">
                {scheduled.includes(h)&&<Link href={route('daily')+'#habit-'+h.id}>Log with AI</Link>}
              <button disabled={saving} onClick={()=>edit(h)}>Edit</button>
              <button disabled={saving} onClick={()=>status(h.status===0?1:0)}>
                {['Pause','Resume','Restore'][h.status]}
              </button>
              {h.status!==2 && <button disabled={saving} onClick={()=>status(2)}>Archive</button>}
            </div>
          </article>
        })}
      </section>}
      {intake&&<Intake close={()=>setIntake(false)} review={items=>{
        setIntake(false)
        setProblem('')
        setDrafts(items)
        setEditing(null)
      }}/>}
      {editing!==undefined && <HabitEditor key={drafts.length} draft={drafts[0]} remaining={drafts.length} skip={nextDraft} habit={editing} busy={saving} error={problem}
        close={()=>edit()} save={data=>change(editing,data)}/>}
    </main>
  </div>
}
