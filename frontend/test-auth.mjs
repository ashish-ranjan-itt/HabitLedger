import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

const email = randomUUID() + '@example.invalid'
const password = 'Test8' + randomUUID()
let cookie = ''
async function check(path, status, secret = password) {
  const response = await fetch((process.env.TEST_URL || 'http://127.0.0.1:3000') + '/api/auth/' + path, {
    method: path === 'me' ? 'GET' : 'POST',
    headers: { 'Content-Type':'application/json', 'X-Ledger':'1', cookie },
    body: path === 'me' ? undefined : JSON.stringify({email,password:secret})
  })
  console.log(path, response.status)
  assert.equal(response.status,status)
  const header = response.headers.get('set-cookie')
  if (header) cookie = header.split(';')[0]
  if (path === 'login' && status === 204) assert.match(header,/httponly/i)
  if (status === 200) assert.equal((await response.json()).email,email)
}
await check('me',401)
await check('register',204)
await check('register',400)
await check('login',401,'wrong')
await check('login',204)
await check('me',200)
await check('logout',204)
await check('me',401)
