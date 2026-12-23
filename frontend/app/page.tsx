'use client'
import {useEffect, useState, type FormEvent} from 'react'

async function account() {
  const response = await fetch('/api/auth/me', {cache:'no-store'})
  if (response.status === 401) return ''
  if (!response.ok) throw Error()
  return (await response.json()).email as string
}

export default function Home() {
  const [user, setUser] = useState('')
  const [register, setRegister] = useState(false)
  const [busy, setBusy] = useState(true)
  const [message, setMessage] = useState('')
  useEffect(() => {
    account().then(setUser).catch(() => setMessage('Unable to reach the account service.'))
      .finally(() => setBusy(false))
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const action = user ? 'logout' : register ? 'register' : 'login'
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/auth/' + action, {
        method:'POST', headers:{'Content-Type':'application/json','X-Ledger':'1'},
        body:JSON.stringify(Object.fromEntries(new FormData(form)))
      })
      if (user && (response.ok || response.status === 401)) {
        setUser('')
      } else if (response.status === 401) {
        setMessage('Unable to sign in. Check your details or try again later.')
      } else if (register && response.status === 400) {
        setMessage('Unable to create account. Check the requirements or try signing in.')
      } else if (!response.ok) {
        throw Error()
      } else if (register) {
        form.reset()
        setRegister(false)
        setMessage('Account created. Sign in to continue.')
      } else {
        const email = await account()
        if (!email) throw Error()
        setUser(email)
      }
    } catch {
      setMessage('Could not complete your request. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return <main>
    <header><span aria-hidden>✓</span>HabitLedger</header>
    <form onSubmit={submit}>
      <h1>{user ? 'Your account' : register ? 'Create account' : 'Welcome back'}</h1>
      {user ? <p>Signed in as <strong>{user}</strong></p> : <>
        <p>{register ? 'Set up your HabitLedger account.' : 'Sign in to HabitLedger.'}</p>
        <label>Email address<input required type="email" name="email" autoComplete="email" maxLength={254} /></label>
        <label>Password<input required type="password" name="password" maxLength={128}
          minLength={register ? 12 : 1} autoComplete={register ? 'new-password' : 'current-password'} /></label>
        {register && <small>Use at least 12 characters with uppercase and lowercase letters and a number.</small>}
      </>}
      <div role="status">{message}</div>
      <button disabled={busy}>{busy ? 'Please wait…' : user ? 'Sign out' : register ? 'Create account' : 'Sign in'}</button>
      {!user && <button type="button" disabled={busy} onClick={() => {
        setRegister(!register)
        setMessage('')
      }}>{register ? 'Already registered? Sign in' : 'Create an account'}</button>}
    </form>
  </main>
}
