import {useEffect,useRef,useState,type FormEvent} from 'react'
import type {Draft} from './HabitEditor'

type Config={enabled:boolean,provider?:string}
export function Intake({close,review}:{close:()=>void,review:(drafts:Draft[])=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  const [config,setConfig]=useState<Config>()
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const controller=useRef<AbortController|null>(null)
  useEffect(()=>{
    dialog.current?.showModal()
    const abort=new AbortController()
    controller.current=abort
    fetch('/api/habits/intake',{signal:abort.signal,cache:'no-store'}).then(async r=>{
      if(!r.ok)throw Error()
      setConfig(await r.json())
    }).catch(()=>{if(!abort.signal.aborted)setError('Could not check the AI connection.')})
    return ()=>abort.abort()
  },[])
  async function parse(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    setBusy(true)
    setError('')
    const text=new FormData(event.currentTarget).get('description')
    try{
      const response=await fetch('/api/habits/intake',{
        method:'POST',signal:controller.current?.signal,
        headers:{'Content-Type':'application/json','X-Ledger':'1'},body:JSON.stringify({text})
      })
      const result=await response.json().catch(()=>null)
      if(!response.ok||!Array.isArray(result))throw Error(typeof result==='string'?result:
        'The AI request failed. Check the backend and retry. Your description is still here.')
      if(!result.length)throw Error('No habits found. Include an activity and how often you do it.')
      review(result)
    }catch(e){
      if(!controller.current?.signal.aborted)setError(e instanceof TypeError?
        'Connection interrupted. Check the backend and retry.':e instanceof Error?e.message:'Please retry.')
    }finally{setBusy(false)}
  }
  return <dialog ref={dialog} className="editor" aria-labelledby="describe" onCancel={close}>
    <form onSubmit={parse}>
      <h2 id="describe">Describe your routine</h2>
      <p>Write several habits together. Review each suggestion before saving it.</p>
      {config?.enabled?<><label>My routine
        <textarea required name="description" rows={6} maxLength={4000} readOnly={busy}
          placeholder="I read 10 pages every weekday, walk for 30 minutes on weekends and solve 3 practice questions daily."/>
      </label><p>Only this description goes to {config.provider}. Leave out private details.</p></>:
        config?<p>AI is not configured. Start the backend with Start-HabitLedgerLocal.ps1 for local AI or add habits manually.</p>:!error&&<p>Checking connection…</p>}
      {busy&&<p role="status">Preparing your drafts. Local AI can take up to three minutes.</p>}
      {error&&<p role="alert">{error}</p>}
      <footer><button type="button" onClick={close}>Cancel</button>
        {config?.enabled&&<button className="primary" disabled={busy}>{busy?'Reading routine…':'Suggest habits'}</button>}
        {!busy&&<button type="button" onClick={()=>review([])}>Add manually</button>}
      </footer>
    </form>
  </dialog>
}
