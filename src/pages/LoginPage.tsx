import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { Header } from '../components/Header'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { apiFetch } from '../utils/backend'

type AuthMode = 'signin' | 'signup' | 'forgot'

const SAGE = '#7E8B6F'
const INPUT =
  'w-full rounded-[12px] border border-[#E4DBD0] bg-white px-4 py-3 text-[15px] text-[#2F2A26] placeholder:text-[#A39A8F] focus:border-[#BFB09E] focus:outline-none'

export function LoginPage() {
  const navigate = useNavigate()
  const { signIn, signUp } = useAuth()
  const [mode, setMode] = useState<AuthMode>(() =>
    sessionStorage.getItem('intended_package') ? 'signup' : 'signin',
  )
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  const redirectAfterAuth = (isAdmin: boolean, isNewSignup: boolean) => {
    if (isAdmin) {
      navigate('/admin')
      return
    }

    const intendedPackage = sessionStorage.getItem('intended_package')
    const intendedCheckoutQuery = sessionStorage.getItem('intended_checkout_query')
    const intendedPath = sessionStorage.getItem('intended_path')
    if (intendedPath && intendedPath.startsWith('/')) {
      sessionStorage.removeItem('intended_path')
      navigate(intendedPath)
    } else if (intendedPackage) {
      sessionStorage.removeItem('intended_package')
      sessionStorage.removeItem('intended_checkout_query')
      const query = intendedCheckoutQuery ? `?${intendedCheckoutQuery}` : ''
      navigate(`/checkout/${intendedPackage}${query}`)
    } else if (isNewSignup) {
      navigate('/questionnaire')
    } else {
      navigate('/account')
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setInfo('')

    if (mode === 'forgot') {
      if (!email) {
        setError('יש להזין כתובת אימייל')
        return
      }
      setSubmitting(true)
      // The reset email comes from the business (branded); if that service is unavailable, Supabase sends its own.
      let sentByUs = false
      try {
        const result = await apiFetch<{ sent: boolean }>('/api/auth/reset-password', { body: { email: email.trim().toLowerCase() }, auth: false })
        sentByUs = Boolean(result?.sent)
      } catch {
        sentByUs = false
      }
      const { error: resetError } = sentByUs
        ? { error: null }
        : await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
            redirectTo: `${window.location.origin}/reset-password`,
          })
      setSubmitting(false)
      if (resetError) {
        setError('לא הצלחנו לשלוח את הקישור. נסו שוב בעוד רגע.')
        return
      }
      setInfo('אם הכתובת רשומה אצלנו, נשלח אליה קישור לבחירת סיסמה חדשה.')
      return
    }

    if (!email || !password) {
      setError('יש להזין אימייל וסיסמה')
      return
    }

    if (password.length < 6) {
      setError('הסיסמה חייבת להכיל לפחות 6 תווים')
      return
    }

    setSubmitting(true)
    try {
      const result =
        mode === 'signin' ? await signIn(email, password) : await signUp(email, password)

      if (result.error) {
        if (mode === 'signup' && result.error.includes('אימייל')) {
          setInfo(result.error)
        } else {
          setError(result.error)
        }
        return
      }

      redirectAfterAuth(result.user?.isAdmin ?? false, mode === 'signup')
    } finally {
      setSubmitting(false)
    }
  }

  const isSignIn = mode === 'signin'
  const isForgot = mode === 'forgot'
  const switchMode = (next: AuthMode) => {
    setMode(next)
    setError('')
    setInfo('')
  }

  const title = isForgot ? 'שכחת סיסמה?' : isSignIn ? 'ברוכים הבאים!' : 'יצירת חשבון'
  const subtitle = isForgot
    ? 'נשלח לכם קישור לבחירת סיסמה חדשה'
    : isSignIn
      ? 'הכניסה לאזור האישי שלכם'
      : sessionStorage.getItem('intended_package')
        ? 'נרשמים כדי לשמור את החבילה ולהמשיך לרכישה'
        : 'נרשמים כדי להתחיל ליצור את חבילת העיצוב שלכם'
  const submitLabel = submitting
    ? 'רק רגע...'
    : isForgot
      ? 'שליחת קישור לאיפוס'
      : isSignIn
        ? 'כניסה לאזור האישי'
        : 'הרשמה'

  return (
    <div className="min-h-screen bg-[#FAF7F2]">
      <Header />

      <main className="mx-auto max-w-sm px-4 py-12">
        <div className="text-center">
          <h1 className="text-[30px] font-bold text-[#2F2A26]">{title}</h1>
          <p className="mt-1 text-[16px] text-[#5F574F]">{subtitle}</p>
        </div>

        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-[14px] font-medium text-[#3B342E]">
              כתובת אימייל <span className="text-[#B4544F]">*</span>
            </span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="your@email.com"
              dir="ltr"
              className={`${INPUT} text-left`}
              autoComplete="email"
            />
          </label>

          {!isForgot && (
            <label className="block">
              <span className="mb-1.5 block text-[14px] font-medium text-[#3B342E]">
                סיסמה <span className="text-[#B4544F]">*</span>
              </span>
              <span className="relative block">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  dir="ltr"
                  className={`${INPUT} ps-11 text-left`}
                  autoComplete={isSignIn ? 'current-password' : 'new-password'}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'הסתרת הסיסמה' : 'הצגת הסיסמה'}
                  className="absolute top-1/2 left-3 -translate-y-1/2 text-[#8A8178] hover:text-[#3B342E]"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </span>
            </label>
          )}

          {error && (
            <div className="rounded-[12px] border border-[#F0D6D3] bg-[#FCF2F1] px-4 py-3 text-[14px] text-[#A05A5A]">{error}</div>
          )}
          {info && (
            <div className="rounded-[12px] border border-[#DCE4D2] bg-[#F3F6EE] px-4 py-3 text-[14px] text-[#55634A]">{info}</div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-[12px] py-3.5 text-[16px] font-medium text-white shadow-[0_2px_8px_rgba(80,85,70,0.18)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            style={{ backgroundColor: SAGE }}
          >
            {submitLabel}
          </button>
        </form>

        <div className="mt-5 space-y-3 text-center text-[14px] text-[#5F574F]">
          {isSignIn && (
            <button type="button" onClick={() => switchMode('forgot')} className="underline underline-offset-4 hover:text-[#2F2A26]">
              שכחת סיסמה?
            </button>
          )}
          <p>
            {isSignIn ? 'אין לכם עדיין חשבון?' : isForgot ? 'נזכרתם בסיסמה?' : 'כבר יש לכם חשבון?'}{' '}
            <button
              type="button"
              onClick={() => switchMode(isSignIn ? 'signup' : 'signin')}
              className="font-medium text-[#6F7564] hover:underline"
            >
              {isSignIn ? 'הרשמה' : 'כניסה'}
            </button>
          </p>
          <Link to="/" className="block text-[13px] text-[#8A8178] hover:text-[#5F574F]">
            חזרה לדף הבית
          </Link>
        </div>
      </main>
    </div>
  )
}
