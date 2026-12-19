import { useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { ChevronLeft, Eye, EyeOff, Mail } from 'lucide-react'
import { BRAND, BrandDivider } from '../components/brand'
import { Header } from '../components/Header'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { apiFetch } from '../utils/backend'

type AuthMode = 'signin' | 'signup' | 'forgot'

const INPUT =
  'w-full rounded-[1px] border border-[#DCD4CA] bg-white/80 py-3.5 pe-4 ps-12 text-[15px] text-[#2F2A26] placeholder:text-[#A39A8F] focus:border-[#A99B8A] focus:outline-none'

export function LoginPage() {
  const navigate = useNavigate()
  const studio = useLocation().state?.studio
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
      navigate(typeof studio === 'string' && studio.startsWith('?') ? '/studio' + studio : '/admin')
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

  const label = isForgot ? 'RESET PASSWORD' : isSignIn ? 'WELCOME BACK' : 'CREATE ACCOUNT'
  const fromCheckout = Boolean(sessionStorage.getItem('intended_package'))

  return (
    <div className="flex min-h-screen flex-col bg-[#F8F6F2]" style={{ color: BRAND.body }}>
      <Header />

      <main className="mx-auto w-full max-w-sm px-5 pt-10 pb-12 sm:pt-14">
        <div className="text-center">
          <p className="text-[12px] font-light tracking-[0.42em] [word-spacing:0.4em] text-[#4F4842] [direction:ltr]">{label}</p>
          <h1 className="mt-3 text-[2.3rem] leading-tight font-normal" style={{ color: BRAND.ink }}>
            {title}
          </h1>
          <p className="mt-1 text-[17px] tracking-[0.06em] text-[#4F4842]">{subtitle}</p>
          <BrandDivider />
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <label className="block">
            <span className="mb-2 block text-[15px] text-[#3B342E]">
              כתובת אימייל <span className="text-[#B4544F]">*</span>
            </span>
            <span className="relative block">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="your@email.com"
                dir="ltr"
                className={`${INPUT} text-left`}
                autoComplete="email"
              />
              <Mail className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-[#5A544E]" strokeWidth={1.3} />
            </span>
          </label>

          {!isForgot && (
            <label className="block">
              <span className="mb-2 block text-[15px] text-[#3B342E]">
                סיסמה <span className="text-[#B4544F]">*</span>
              </span>
              <span className="relative block">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  dir="ltr"
                  className={`${INPUT} text-left`}
                  autoComplete={isSignIn ? 'current-password' : 'new-password'}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'הסתרת הסיסמה' : 'הצגת הסיסמה'}
                  className="absolute top-1/2 left-4 -translate-y-1/2 text-[#5A544E] hover:text-[#3B342E]"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" strokeWidth={1.3} /> : <Eye className="h-5 w-5" strokeWidth={1.3} />}
                </button>
              </span>
            </label>
          )}

          {error && <div className="border border-[#F0D6D3] bg-[#FCF2F1] px-4 py-3 text-[14px] text-[#A05A5A]">{error}</div>}
          {info && <div className="border border-[#DCE4D2] bg-[#F3F6EE] px-4 py-3 text-[14px] text-[#55634A]">{info}</div>}

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 w-full py-3.5 text-[17px] text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            style={{ backgroundColor: BRAND.brown }}
          >
            {submitLabel}
          </button>
        </form>

        <div className="mt-6 space-y-3 text-center text-[14px] text-[#5F574F]">
          {isSignIn && (
            <button type="button" onClick={() => switchMode('forgot')} className="underline underline-offset-4 hover:text-[#2F2A26]">
              שכחתם סיסמה?
            </button>
          )}
          {!isSignIn && (
            <p>
              {isForgot ? 'נזכרתם בסיסמה?' : 'כבר יש לכם חשבון?'}{' '}
              <button type="button" onClick={() => switchMode('signin')} className="underline underline-offset-4 hover:text-[#2F2A26]">
                כניסה
              </button>
            </p>
          )}
        </div>
      </main>

      {isSignIn && (
        // New visitors: a full-width band to the bottom of the screen that starts the design journey.
        <section data-login-new className="flex-1 bg-[#EAE4DD] px-5 pt-9 pb-14 text-center">
          <div className="mx-auto max-w-sm">
            <h2 className="text-[1.6rem] font-normal" style={{ color: BRAND.ink }}>
              עדיין אין לכם חשבון?
            </h2>
            <p className="mt-2 text-[15px] leading-7">
              רכשו חבילת עיצוב לחדר ילדים
              <br />
              וקבלו גישה לאזור האישי עם כל התוכן שלכם.
            </p>
            <Link
              to="/questionnaire"
              className="mt-6 flex w-full items-center justify-center gap-2 border border-[#3C3834] bg-white/60 py-3.5 text-[18px] transition-colors hover:bg-white/90"
              style={{ color: BRAND.ink }}
            >
              העיצוב מתחיל כאן
              <ChevronLeft className="h-5 w-5" strokeWidth={1.4} />
            </Link>
            {fromCheckout && (
              <button type="button" onClick={() => switchMode('signup')} className="mt-4 text-[14px] underline underline-offset-4">
                בחרתם חבילה? יצירת חשבון להמשך הרכישה
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
