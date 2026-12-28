import {useState} from 'react'

export type Budget={minutes:number,extra:number,kind?:number,isRestDay?:boolean,weekday?:number,date?:string}
export type Submit=(action:string,options?:object)=>void
const kinds=['Normal','Busy','Free','Rest','Custom']
const days=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']

function Hours({label,id,value,special=false}:{label:string,id:string,value?:Budget,special?:boolean}){
  const [kind,setKind]=useState(value?.isRestDay?3:value?.kind??0)
  return <div className="hours">
    <label>{label}
      <select name={id+'kind'} value={kind} onChange={e=>setKind(Number(e.target.value))}>
        {kinds.map((k,i)=>special||i===0||i===3?<option value={i} key={k}>{k}</option>:null)}
      </select>
    </label>
    <label>Available min<input name={id+'minutes'} type="number" required min="0" max="1440"
      disabled={kind===3} defaultValue={value?.minutes??0}/></label>
    <label>Extra min cap<input name={id+'extra'} type="number" min="0" max="1440" required
      disabled={kind===3} defaultValue={value?.extra??0}/></label>
  </div>
}

export function Capacity({week,overrides,date,submit}:{week:Budget[],overrides:Budget[],date:string,submit:Submit}){
  const special=overrides.find(v=>v.date===date)
  function budget(f:FormData,id:string){
    return {kind:Number(f.get(id+'kind')),minutes:Number(f.get(id+'minutes')),extra:Number(f.get(id+'extra'))}
  }
  return <section id="capacity">
    <h2>Time & availability</h2>
    <p>Include your base routine in available minutes. Extra work only uses time left after that routine, up to your cap. Rest blocks makeup.</p>
    <details open={!week.length}><summary>Normal week</summary>
      <form onSubmit={e=>{
        e.preventDefault()
        const f=new FormData(e.currentTarget)
        submit('week',{week:days.map((_,i)=>budget(f,String(i)))})
      }}>
        {[1,2,3,4,5,6,0].map(i=><Hours key={i} label={days[i]} id={String(i)} value={week.find(w=>w.weekday===i)}/>)}
        <button className="primary">Preview week</button>
      </form>
    </details>
    <details><summary>Override {date}{special?' · '+kinds[special.kind??0]:''}</summary>
      <p>Choose a label and enter the actual limits for this date.</p>
      <form onSubmit={e=>{e.preventDefault();submit('override',{special:budget(new FormData(e.currentTarget),'one')})}}>
        <Hours special label="Day type" id="one" value={special??week.find(w=>w.weekday===new Date(date+'T12:00').getDay())}/>
        <div className="actions"><button className="primary">Preview override</button>
          {special && <button type="button" onClick={()=>submit('override')}>Restore weekly hours</button>}</div>
      </form>
    </details>
  </section>
}
