import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'

const base = process.env.TEST_URL || 'http://127.0.0.1:3000'
async function request(cookie, method, path, body, expected=200) {
  const result=await fetch(base+'/api/'+path,{
    method, headers:{cookie,'X-Ledger':'1','Content-Type':'application/json'},
    body:JSON.stringify(body)
  })
  const text=await result.text()
  assert.equal(result.status,expected,method+' '+path+' '+result.status+' '+text.slice(0,400))
  return text?JSON.parse(text):result.headers.get('set-cookie')?.split(';')[0]
}
async function account() {
  const credentials={email:randomUUID()+'@example.invalid',password:'Test8'+randomUUID()}
  await request('','POST','auth/register',credentials,204)
  return request('','POST','auth/login',credentials,204)
}
await request('','GET','ledger',undefined,401)
const user=await account()
const h=await request(user,'POST','habits',{name:'Workout',days:[0,1,2,3,4,5,6],startsOn:'2026-01-01',groupMode:0,
  activities:[{name:'Push ups',unit:'sets',kind:0,category:1,target:10,minimumChunk:1,estimatedMinutes:10,policy:2,windowDays:3,maxExtraUnits:2,eligibleDays:127}]},201)
const activityId=h.activities[0].id
let state=await request(user,'GET','ledger')
const monday='2026-01-05',tuesday='2026-01-06'
async function apply(action,date,options={},status=200){
  const result=await request(user,'POST','ledger',{action,date,today:date,revision:state.revision,...options},status)
  if(status===200&&!options.preview) state=result
  return result
}
await apply('week',monday,{week:Array(7).fill({minutes:12,extra:2,kind:0})})
const log=(date,total,preview=false)=>apply('close',date,{entries:[{activityId,total,decision:2}],preview})
await log(monday,7,true)
assert.equal((await request(user,'GET','ledger')).data.dues.length,0)
await log(monday,7)
assert.deepEqual(state.data.slots.map(s=>s.quantity),[1,1,1])
await log(tuesday,7)
const balances=()=>state.data.dues.map(d=>d.remaining)
assert.deepEqual(balances(),[2,4])
assert.deepEqual(state.data.credits.map(c=>c.quantity),[7,1,6])
assert.deepEqual(state.data.slots.map(s=>s.quantity),[1,1,1,1,1,2])
await log(tuesday,7)
assert.deepEqual(balances(),[2,4])
await log(tuesday,0)
assert.deepEqual(balances(),[3,10])
await apply('override','2026-01-07',{special:{kind:3,minutes:0,extra:0}})
assert.ok(!state.data.slots.some(s=>s.scheduledFor==='2026-01-07'))
assert.equal((await request(await account(),'GET','ledger')).data.logs.length,0)
await apply('plan',tuesday,{revision:'stale'},409)
await apply('week',tuesday,{week:Array(7).fill({minutes:2,extra:3})},400)
await apply('forgive',tuesday,{forgive:state.data.dues[0].id})
assert.equal(state.data.dues[0].disposition,3)
await apply('week',monday,{week:Array(7).fill({minutes:120,extra:40})})
const part={name:'Round',unit:'sets',kind:0,category:1,target:4,minimumChunk:1,estimatedMinutes:4,policy:2,windowDays:3,maxExtraUnits:2,eligibleDays:127}
async function create(groupMode,activities){
  const habit=await request(user,'POST','habits',{name:'Bundle',days:[0,1,2,3,4,5,6],startsOn:monday,groupMode,activities},201)
  state=await request(user,'GET','ledger')
  return habit.activities.map(a=>a.id)
}
const pair=await create(1,[part,{...part,name:'Part two'}])
const linked=pair.map(activityId=>({activityId,total:2,decision:2}))
await apply('close',monday,{entries:[linked[0],{...linked[1],total:1}]},400)
await apply('close',monday,{entries:linked})
const placements=id=>state.data.slots.filter(s=>state.data.dues.some(o=>o.id===s.obligationId&&o.activityId===id)).map(s=>[s.scheduledFor,s.quantity])
assert.deepEqual(placements(pair[0]),placements(pair[1]))
assert.ok(placements(pair[0]).length>0)
const [reading]=await create(0,[{...part,category:0,name:'Read',kind:1,unit:'pages',firstPosition:50}])
const pages=(date,first,total,status)=>apply('close',date,{entries:[{activityId:reading,first,total,decision:2}]},status)
await pages(monday,50,3)
await pages(tuesday,54,3,400)
await pages(tuesday,53,3)
const readLog=state.data.logs.find(l=>l.activityId===reading&&l.completedOn===tuesday)
assert.deepEqual(state.data.credits.filter(c=>c.logId===readLog.id).map(c=>[c.firstPosition,c.quantity]),[[53,1],[54,2]])
const [session]=await create(0,[{...part,kind:2,minimumChunk:4,maxExtraUnits:4}])
await apply('close',monday,{entries:[{activityId:session,total:2,decision:2}]},400)
await apply('close',monday,{entries:[{activityId:session,total:0,decision:2}]})
assert.deepEqual(placements(session),[[tuesday,4]])
console.log('Ledger acceptance checks passed')
