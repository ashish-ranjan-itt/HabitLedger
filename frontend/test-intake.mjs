import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createServer} from 'node:http'
import {spawn} from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'
import {fileURLToPath} from 'node:url'

const drafts=['Read','Run'].map((name,i)=>({name,days:[1,3],activities:[
  {name,unit:i?'km':'pages',kind:i?0:1,category:i,estimatedMinutes:0,target:i?null:10}
]}))
const provider=createServer(async(req,res)=>{
  let body=''
  for await(const chunk of req)body+=chunk
  const input=JSON.parse(body)
  assert.equal(input.model,'fixture')
  assert.equal(req.headers.authorization,'Bearer local-test')
  assert.equal(input.messages.length,2)
  const content=input.messages[1].content==='bad'?'invalid':JSON.stringify({habits:drafts})
  res.setHeader('Content-Type','application/json')
  res.end(JSON.stringify({choices:[{message:{content}}]}))
})
await new Promise(resolve=>provider.listen(0,'127.0.0.1',resolve))
const base='http://127.0.0.1:5298'
const api=spawn('dotnet',['bin/Release/net10.0/backend.dll','--urls',base],{
  cwd:fileURLToPath(new URL('../backend/',import.meta.url)),windowsHide:true,stdio:'inherit',
  env:{...process.env,ASPNETCORE_ENVIRONMENT:'Development',Logging__LogLevel__Default:'Warning',
    ConnectionStrings__Ledger:'Server=(localdb)\\MSSQLLocalDB;Database=IntakeCheck_'+randomUUID().replaceAll('-','')+';Integrated Security=true;TrustServerCertificate=true',
    RoutineAI__Endpoint:'http://127.0.0.1:'+provider.address().port+'/chat/completions',
    RoutineAI__Model:'fixture',RoutineAI__ApiKey:'local-test'}
})
try{
  const path=base+'/api/habits/intake'
  for(let i=0;i<120;i++){
    if(api.exitCode!==null) throw Error('Test API failed to start')
    if(await fetch(path).catch(()=>null))break
    await delay(500)
  }
  assert.equal((await fetch(path)).status,401)
  const post=(url,body,cookie='')=>fetch(url,{method:'POST',headers:{cookie,'X-Ledger':'1','Content-Type':'application/json'},body:JSON.stringify(body)})
  const credentials={email:randomUUID()+'@example.invalid',password:'Test9'+randomUUID()}
  assert.equal((await post(base+'/api/auth/register',credentials)).status,204)
  const cookie=(await post(base+'/api/auth/login',credentials)).headers.get('set-cookie').split(';')[0]
  const tutorial=base+'/api/auth/tutorial'
  const read=async session=>(await (await fetch(base+'/api/auth/me',{headers:{cookie:session}})).json()).tutorial
  const start=await read(cookie)
  assert.equal(start.step,0)
  assert.equal(start.state,'active')
  assert.equal((await post(tutorial,start)).status,401)
  assert.equal((await post(tutorial,{...start,step:9},cookie)).status,400)
  const move=async (progress,step,state)=>{
    const r=await post(tutorial,{revision:progress.revision,step,state},cookie)
    assert.equal(r.status,200)
    return r.json()
  }
  const paused=await move(start,1,'paused')
  assert.equal((await post(tutorial,start,cookie)).status,409)
  const otherSession=(await post(base+'/api/auth/login',credentials)).headers.get('set-cookie').split(';')[0]
  assert.deepEqual(await read(otherSession),paused)
  const resumed=await move(paused,2,'active')
  const skipped=await move(resumed,2,'skipped')
  assert.equal((await read(otherSession)).state,'skipped')
  const replayed=await move(skipped,1,'active')
  const complete=await move(replayed,4,'completed')
  assert.deepEqual(await read(otherSession),complete)
  console.log('Tutorial persistence, revision checks, skip and replay passed')
  assert.equal((await (await fetch(path,{headers:{cookie}})).json()).enabled,true)
  assert.equal((await post(path,{text:' '},cookie)).status,400)
  assert.equal((await post(path,{text:'bad'},cookie)).status,502)
  const result=await (await post(path,{text:'Read ten pages and run'},cookie)).json()
  assert.deepEqual(result.map(h=>h.name),['Read','Run'])
  assert.equal(result[1].activities[0].target,null)
  assert.deepEqual(await (await fetch(base+'/api/habits',{headers:{cookie}})).json(),[])
  for(let i=0;i<3;i++)assert.equal((await post(path,{text:'Read ten pages'},cookie)).status,200)
  assert.equal((await post(path,{text:'Read ten pages'},cookie)).status,429)
  console.log('AI intake contract and draft isolation passed')
}finally{
  api.kill()
  provider.close()
}
