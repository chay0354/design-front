import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Header } from '../components/Header'
import { supabase } from '../lib/supabase'

/** Landing page of the "שכחת סיסמה?" email link: choose a new password. */
export function ResetPasswordPage() {
  const navigate = useNavigate()
  const [ready, setReady] = useState<'checking' | 'ok' | 'expired'>('checking')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    // The Supabase client reads the recovery token from the link and opens a session.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || session) setReady('ok')
    })
    const timer = setTimeout(async () => {
      const { data: current } = await supabase.auth.getSession()
      setReady((state) => (state === 'ok' || current.session ? 'ok' : 'expired'))
    }, 1500)
    return () => {
      clearTimeout(timer)
      data.subscription.unsubscribe()
    }
  }, [])

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (password.length < 6) {
      setError('הסיסמה חייבת להכיל לפחות 6 תווים')
      return
    }
    if (password !== confirm) {
      setError('הסיסמאות אינן תואמות')
      return
    }
    setSaving(true)
    const { error: updateError } = await supabase.auth.updateUser({ password })
    setSaving(false)
    if (updateError) {
      setError('לא הצלחנו לשמור את הסיסמה. נסו לבקש קישור חדש.')
      return
    }
    navigate('/account')
  }

  const input =
    'w-full rounded-[12px] border border-[#E4DBD0] bg-white px-4 py-3 text-left text-[15px] focus:border-[#BFB09E] focus:outline-none'

  return (
    <div className="min-h-screen bg-[#FAF7F2]">
      <Header />
      <main className="mx-auto max-w-sm px-4 py-12 text-center">
        <h1 className="text-[28px] font-bold text-[#2F2A26]">בחירת סיסמה חדשה</h1>
        {ready === 'checking' && <p className="mt-6 text-[#8A8178]">רק רגע...</p>}
        {ready === 'expired' && (
          <p className="mt-6 text-[15px] text-[#5F574F]">
            הקישור פג תוקף או כבר נוצל. אפשר לבקש קישור חדש דרך "שכחת סיסמה?" בעמוד הכניסה.
          </p>
        )}
        {ready === 'ok' && (
          <form onSubmit={save} className="mt-8 space-y-4 text-right">
            <input type="password" dir="ltr" placeholder="סיסמה חדשה" value={password} onChange={(e) => setPassword(e.target.value)} className={input} autoComplete="new-password" />
            <input type="password" dir="ltr" placeholder="אימות הסיסמה" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={input} autoComplete="new-password" />
            {error && <p className="text-[14px] text-[#A05A5A]">{error}</p>}
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-[12px] bg-[#7E8B6F] py-3.5 text-[16px] font-medium text-white hover:opacity-90 disabled:opacity-60"
            >
              {saving ? 'שומרים...' : 'שמירת הסיסמה וכניסה'}
            </button>
          </form>
        )}
      </main>
    </div>
  )
}
