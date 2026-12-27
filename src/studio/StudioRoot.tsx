import { useEffect, useState } from 'react'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider, useAuth } from '../contexts/AuthContext'
import { DataProvider } from '../contexts/DataContext'
import { supabase } from '../lib/supabase'
import { StudioPage } from '../pages/StudioPage'
import { UploadTray } from '../components/UploadTray'
import { ErrorBoundary } from '../components/ErrorBoundary'

function StudioGate() {
  const {user, loading, signIn, refreshProfile, logout} = useAuth()
  const [phase, setPhase] = useState<'checking'|'login'|'retry'>('checking')
  const [busy, wait] = useState(false)
  const [error, report] = useState('')
  const [attempt, retry] = useState(0)

  useEffect(()=>{
    if (loading || user) return
    let active=true
    async function restore(){
      try{
        const {data,error}=await supabase.auth.getSession()
        if (!active) return
        if(error) throw error
        if (!data.session) {
          setPhase('login')
          return
        }
        // A slow or interrupted profile lookup must not send a valid session back to login.
        await refreshProfile()
        if(active) setPhase('retry')
      }catch{if(active)setPhase('retry')}
    }
    function online(){retry(n=>n+1)}
    void restore()
    window.addEventListener('online',online)
    return ()=>{active=false;window.removeEventListener('online',online)}
  },[user,loading,attempt,refreshProfile])

  if(user?.isAdmin) return <DataProvider><StudioPage/><UploadTray/></DataProvider>
  const button='w-full bg-[#463e35] py-3 text-white disabled:opacity-60'
  const input='mt-1 block w-full border border-[#d8cfc5] bg-white p-3 text-base'
  return <main dir="rtl" className="grid min-h-dvh place-items-center bg-[#f7f4ef] px-6 py-10 text-[#423b32]">
    <section className="w-full max-w-sm">
      <h1><img src="/assets/logo-designed-to-grow.png" className="mx-auto mb-5 w-40 mix-blend-multiply" alt="Petite Dreams" /></h1>
      <p className="mb-9 mt-2 text-center text-xs tracking-[.3em]">DESIGN STUDIO</p>
      {user ? <>
        <p className="mb-5 text-center">הכניסה לסטודיו מוגבלת למנהלי האתר.</p>
        <button className={button} onClick={()=>void logout('local')}>כניסה עם חשבון אחר</button>
      </> : loading || phase==='checking' ? <p role="status" className="text-center">בודק את החיבור לסטודיו…</p> :
      phase==='retry' ? <>
        <p className="mb-4 text-center">לא ניתן לאמת את החיבור כרגע.</p>
        <button className={button} onClick={()=>{setPhase('checking');retry(n=>n+1)}}>ניסיון נוסף</button>
      </> :
      <form className="space-y-5" onSubmit={async e=>{
        e.preventDefault()
        const fields = new FormData(e.currentTarget)
        wait(true);report('')
        try{
          const result=await signIn(String(fields.get('email')),String(fields.get('password')))
          if(result.error)report(result.error)
        }catch{report('הכניסה נכשלה. בדקו את החיבור ונסו שוב.')}
        finally{wait(false)}
      }}>
        <label className="block">דוא״ל<input type="email" name="email" dir="ltr" autoComplete="username" className={input} required/></label>
        <label className="block">סיסמה<input type="password" name="password" dir="ltr" autoComplete="current-password" className={input} required/></label>
        {error&&<p role="alert">{error}</p>}
        <button className={button} disabled={busy}>{busy?'מתחבר…':'כניסה לסטודיו'}</button>
        <p className="text-center text-sm">ההתחברות תישמר במכשיר הזה.</p>
      </form>}
    </section>
  </main>
}

export default function StudioRoot(){
  // Installable app: manifest + service worker (only on the studio, not the customer site).
  useEffect(() => {
    const apple = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')
    const original = apple?.href
    if (apple) apple.href = '/studio-icon-192.png'
    const link = document.createElement('link')
    link.rel = 'manifest'
    link.href = '/studio.webmanifest'
    document.head.appendChild(link)
    const theme = document.querySelector('meta[name="theme-color"]')
    const previous = theme?.getAttribute('content')
    theme?.setAttribute('content', '#F7F4EF')
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/studio-sw.js', { scope: '/studio' }).catch(() => undefined)
    return () => {
      link.remove()
      if (original && apple) apple.href = original
      if (previous) theme?.setAttribute('content', previous)
    }
  }, [])

  useEffect(()=>{document.title='Petite Dreams Studio'},[])
  return <ErrorBoundary resetKey="studio"><BrowserRouter><AuthProvider><StudioGate/></AuthProvider></BrowserRouter></ErrorBoundary>
}
