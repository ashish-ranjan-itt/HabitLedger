// The generic Next.js rewrite times out after 30s. Local inference can take 3 min.
const endpoint='http://127.0.0.1:5180/api/habits/intake'

async function forward(request:Request){
  const post=request.method==='POST'
  const headers=new Headers()
  for(const name of ['cookie','x-ledger','content-type']){
    const value=request.headers.get(name)
    if(value)headers.set(name,value)
  }
  const timeout=AbortSignal.timeout(post?195000:10000)
  try{
    const progress=post&&new URL(request.url).searchParams.get('mode')==='progress'
    const response=await fetch(progress?endpoint+'/progress':endpoint,{
      method:request.method,headers,cache:'no-store',redirect:'error',
      body:post?await request.text():undefined,
      signal:AbortSignal.any([timeout,request.signal])
    })
    const data=await response.json().catch(()=>null)
    if(!response.ok){
      const fallback=response.status===401?'Sign in again to continue.':
        response.status===403?'Request rejected. Refresh the page and retry.':
        'The AI service could not process this routine. Check the backend and retry.'
      return Response.json(typeof data==='string'?data:fallback,{status:response.status})
    }
    if(post?!Array.isArray(data):typeof data?.enabled!=='boolean')
      return Response.json('The AI service returned an invalid response. Please retry.',{status:502})
    return Response.json(data,{headers:{'Cache-Control':'no-store'}})
  }catch{
    return timeout.aborted
      ? Response.json('The AI request timed out. Try a shorter routine.',{status:504})
      : Response.json('Cannot reach HabitLedger. Check that the backend is running.',{status:502})
  }
}

export {forward as GET,forward as POST}
