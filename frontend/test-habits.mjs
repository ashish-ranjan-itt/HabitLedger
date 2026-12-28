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
await request('','GET','habits',undefined,401)
const first=await account(), second=await account()
const item={name:'Push ups',unit:'sets',kind:0,category:1,target:10,minimumChunk:1,
  estimatedMinutes:15,policy:2,windowDays:3,maxExtraUnits:2,eligibleDays:31}
const input={name:'Workout',days:[1,3,5],startsOn:'2026-01-01',groupMode:0,
  activities:[item,{...item,name:'Squats'}]}
for(const bad of [{days:[]},{activities:[{...item,category:2}]},{activities:[{...item,kind:2}]}])
  await request(first,'POST','habits',{...input,...bad},400)
let h=await request(first,'POST','habits',input,201)
const path='habits/'+h.id
assert.equal(h.activities.length,2)
assert.equal(h.activities[0].eligibleDays,31)
assert.deepEqual(await request(second,'GET','habits'),[])
await request(second,'GET',path,undefined,404)
await request(second,'PUT',path,h,404)
await request(second,'PATCH',path+'/status',{revision:h.revision,status:2},404)
const old=h
h=await request(first,'PUT',path,{...h,name:'Revised',days:[2,3],activities:[
  h.activities[0],{...item,kind:1,category:0,firstPosition:8,name:'Reading'},
  {...item,kind:2,minimumChunk:10,policy:1,name:'Gym'}]})
assert.equal(h.activities.length,3)
assert.equal(h.activities[0].id,old.activities[0].id)
assert.deepEqual(h.days,[2,3])
await request(first,'PUT',path,old,409)
for(const status of [1,0,2,0]){
  h=await request(first,'PATCH',path+'/status',{revision:h.revision,status})
  assert.equal(h.status,status)
}
assert.deepEqual(await request(first,'GET',path),h)
console.log('Habit lifecycle, isolation, validation and revision checks passed')
