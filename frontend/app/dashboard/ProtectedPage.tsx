import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import type {Section} from './sections'
import Dashboard from './Dashboard'



export default async function ProtectedPage({active}:{active:Section}) {
  const response = await fetch('http://127.0.0.1:5180/api/auth/me', {
    cache: 'no-store',
    headers: { cookie: (await cookies()).toString() }
  }).catch(() => null)
  if (response?.status === 401) redirect('/')
  if (!response?.ok) return <main className="account"><p>Couldn’t verify your session.</p><a href="/dashboard">Try again</a></main>
  const {email,tutorial} = await response.json()
  if(active==='top'&&tutorial?.state==='active')redirect('/dashboard/welcome')
  return <Dashboard email={email} active={active} tutorial={tutorial??null} />
}
