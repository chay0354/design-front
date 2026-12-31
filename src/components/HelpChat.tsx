import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { MessageSquareText, RotateCcw, Send, X } from 'lucide-react'
import { apiFetch, ApiError } from '../utils/backend'

type Message = { role: 'user' | 'assistant'; text: string }

const GREETING: Message = { role: 'assistant', text: 'שלום! אני כאן כדי לעזור לכם בכל שאלה על חבילות העיצוב, המתנות והאזור האישי.' }
const EMAIL = 'studio@petite-dreams.com'
/** Opening suggestions by page type (Petite Assistant handoff V2). */
const PUBLIC = ['מה כוללת חבילת העיצוב?', 'איך השירות עובד?', 'כמה עולה חבילת עיצוב?', 'האם אוכל לראות את העיצוב בחדר שלי?']
const destinations = new Set(['/questionnaire','/about','/account','/account/family','/gift','/terms','/privacy','/faq','/login','/account?assistant=ella'])
function suggestionPage(path:string){
  if(path.startsWith('/package/'))return '/package/'
  if(path.startsWith('/account')||path.startsWith('/room-story'))return '/account'
  if(path.startsWith('/gift'))return '/gift'
  return '/'
}
// Not over the voucher itself either: the card, its code and its buttons stay clear (those pages have their own contact link).
const HIDDEN = /^\/(admin|studio|collage|gift\/(redeem|voucher))/

const OPEN_EVENT = 'petite-help-open'

/** Answer text → paragraphs with site links ([text](/path)), mail links and bold. */
function rich(text: string, pathname:string, close:()=>void): ReactNode {
  const parts = text.split(/(\[[^\]]+\]\([^)\s]+\)|[\w.+-]+@[\w-]+\.[\w.-]+|\*\*[^*]+\*\*)/g)
  return parts.map((part, i) => {
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part)
    if (link) {
      const [, label, href] = link
      if (href === `mailto:${EMAIL}`)
        return (
          <a key={i} href={href} data-help-email className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 bg-[#82674F] px-4 text-[15px] text-white no-underline hover:bg-[#735a44]">
            {label} <span aria-hidden="true">←</span>
          </a>
        )
      if (destinations.has(href)) return <Link key={i} to={href} onClick={event=>{
        if(href===pathname)event.preventDefault()
        close()
      }} className="inline-flex min-h-[44px] items-center underline underline-offset-2">{label}</Link>
      return <Fragment key={i}>{label}</Fragment>
    }
    if (part.replace(/\.$/,'')===EMAIL) return <a key={i} href={`mailto:${part.replace(/\.$/, '')}`} dir="ltr" className="underline underline-offset-2">{part}</a>
    const bold = /^\*\*([^*]+)\*\*$/.exec(part)
    if (bold) return <strong key={i} className="font-medium">{bold[1]}</strong>
    return <Fragment key={i}>{part}</Fragment>
  })
}

function Sparkles(props: { 'aria-hidden'?: 'true' }) {
  return (
    <svg width="26" height="18" viewBox="0 0 26 18" fill="#82674F" {...props}>
      <path d="M13 0l1.6 5.4L20 7l-5.4 1.6L13 14l-1.6-5.4L6 7l5.4-1.6z" />
      <path d="M4 8l.8 2.2L7 11l-2.2.8L4 14l-.8-2.2L1 11l2.2-.8zM22 8l.8 2.2L25 11l-2.2.8L22 14l-.8-2.2L19 11l2.2-.8z" />
    </svg>
  )
}

export const openHelpChat = () => window.dispatchEvent(new Event(OPEN_EVENT))

/** Phones: the chat opens from the header, beside the account icon. */
export function HelpHeaderButton() {
  const { pathname } = useLocation()
  if (HIDDEN.test(pathname)) return null
  return (
    <button
      type="button"
      aria-label="Petite Assistant — פתיחת צ'אט"
      data-help-open-header
      onClick={openHelpChat}
      className="-m-2.5 p-2.5 text-[#82674F] hover:text-[#3C3834]"
    >
      <MessageSquareText className="h-5 w-5" strokeWidth={1.6} />
    </button>
  )
}

/** The site's customer-service bot: a round button at the corner, a chat window when opened. */
export function HelpChat() {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  // On a phone the button sits in the header (HelpHeaderButton), so it never covers text or payment details.
  useEffect(() => {
    const onOpen = () => setOpen(true)
    window.addEventListener(OPEN_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_EVENT, onOpen)
  }, [])
  const [chips,setChips]=useState<string[]>([])
  const generation=useRef(0)
  const context=suggestionPage(pathname)
  useEffect(()=>{
    setChips([])
    if(!open||context==='/')return
    let active=true
    void apiFetch<{suggestions:string[]}>('/api/help/suggestions?page='+encodeURIComponent(context),{auth:false}).then(data=>{
      if(active && Array.isArray(data.suggestions))setChips(data.suggestions.slice(0,4))
    }).catch(()=>undefined)
    return ()=>{active=false}
  },[open,context])
  useEffect(()=>{setOpen(false)},[pathname])
  const [messages, setMessages] = useState<Message[]>([GREETING])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [messages, busy, open])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    // Phones: the chat fills the screen, so the page behind must not scroll.
    const small = window.matchMedia('(max-width: 639px)').matches
    const prev = document.body.style.overflow
    if (small) document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open])

  if (HIDDEN.test(pathname)) return null

  const send = async (text: string) => {
    const value = text.trim()
    if (!value || busy) return
    const next = [...messages, { role: 'user' as const, text: value }]
    setMessages(next)
    setInput('')
    setError('')
    const request=++generation.current
    setBusy(true)
    try {
      const history = next.filter((m) => m.text !== GREETING.text)
      const { reply } = await apiFetch<{ reply: string }>('/api/help/chat', { body: { eventId:crypto.randomUUID?.(),messages: history, page: context==='/' && pathname!=='/' ? '/'+pathname.split('/')[1] : context } })
      if(request!==generation.current)return
      setMessages((m) => [...m, { role: 'assistant', text: reply }])
    } catch (err) {
      if(request!==generation.current)return
      setError(err instanceof ApiError ? err.message : 'לא הצלחתי לענות כרגע. נסו שוב בעוד רגע.')
    } finally {
      if(request===generation.current)setBusy(false)
      inputRef.current?.focus()
    }
  }
  const reset = () => {
    generation.current++
    setBusy(false)
    setInput('')
    setMessages([GREETING])
    setError('')
  }

  return (
    <div dir="rtl" data-help-chat>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Petite Assistant — פתיחת צ'אט"
          data-help-open
          className="fixed right-4 bottom-4 z-40 hidden h-14 w-14 items-center justify-center rounded-full border border-[#DCCFBF] bg-[#EEE6DC] text-[#82674F] shadow-[0_6px_20px_rgba(60,56,52,0.16)] transition-transform duration-200 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B6A3E] lg:flex"
          style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
        >
          <MessageSquareText className="h-6 w-6" strokeWidth={1.6} />
        </button>
      )}
      {open && (
        <section
          role="dialog"
          aria-label="Petite Assistant"
          data-help-panel
          className="fixed inset-0 z-[65] flex h-[100dvh] w-full flex-col overflow-hidden bg-[#F9F7F3] text-[15px] text-[#42372F] sm:inset-auto sm:right-4 sm:bottom-4 sm:h-[min(600px,calc(100dvh-32px))] sm:w-[380px] sm:rounded-2xl sm:shadow-[0_12px_40px_rgba(60,56,52,0.22)]"
        >
          <header className="flex items-center justify-between border-b border-[#E2D8CC] bg-[#EEE6DC] px-4 py-3 text-[#42372F]">
            <div>
              <h2 className="flex items-center gap-1.5 font-serif text-[22px] leading-tight font-normal" dir="ltr">
                Petite Assistant <Sparkles aria-hidden="true" />
              </h2>
              <p className="text-[14px] text-[#6F6255]">איך אפשר לעזור?</p>
            </div>
            <div className="flex items-center gap-1">
              <button type="button" onClick={reset} aria-label="שיחה חדשה" title="שיחה חדשה" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/40">
                <RotateCcw className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => setOpen(false)} aria-label="סגירה" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/40" data-help-close>
                <X className="h-5 w-5" />
              </button>
            </div>
          </header>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 pt-4 pb-3" aria-live="polite">
            {messages.map((m, i) => (
              <div key={i} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                {m.role === 'assistant' && i > 0 && <span className="mb-1 px-1 font-serif text-[13px] text-[#82674F]" dir="ltr">Petite Assistant</span>}
                <div
                  data-help-message={m.role}
                  className={`max-w-[88%] rounded-xl px-4 py-3 leading-7 whitespace-pre-line ${
                    m.role === 'user' ? 'bg-[#EEE6DC] text-[#42372F]' : 'w-[88%] border border-[#E6DDD2] bg-white text-[#42372F]'
                  }`}
                >
                  {m.role === 'assistant' ? rich(m.text,pathname,()=>setOpen(false)) : m.text}
                </div>
              </div>
            ))}
            {messages.length === 1 && !busy && (
              <div className="grid grid-cols-2 gap-2 pt-1" data-help-suggestions>
                {(context==='/'?PUBLIC:chips).map((s) => (
                  <button key={s} type="button" onClick={() => void send(s)} className="min-h-[44px] rounded-lg border border-[#DCCFBF] bg-white px-3 py-2 text-[14px] leading-5 text-[#5C4A3A] hover:bg-[#F3EEE7]">
                    {s}
                  </button>
                ))}
              </div>
            )}
            {busy && (
              <div className="flex justify-start" data-help-typing>
                <div className="flex items-center gap-1.5 rounded-xl border border-[#E6DDD2] bg-white px-4 py-3.5" aria-label="כותבים תשובה">
                  {[0, 1, 2].map((d) => (
                    <span key={d} className="h-2 w-2 rounded-full bg-[#B9A895] motion-safe:animate-pulse" style={{ animationDelay: `${d * 200}ms` }} />
                  ))}
                </div>
              </div>
            )}
            {error && (
              <p role="alert" className="text-center text-[13px] text-[#A05A5A]" data-help-error>
                {error}
              </p>
            )}
          </div>

          <form
            className="m-3 mt-0 flex items-end gap-2 rounded-xl border border-[#DCCFBF] bg-white px-2 py-1.5"
            style={{ marginBottom: 'max(12px, env(safe-area-inset-bottom))' }}
            onSubmit={(e) => {
              e.preventDefault()
              void send(input)
            }}
          >
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              maxLength={1200}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  void send(input)
                }
              }}
              placeholder="מה תרצו לדעת?"
              aria-label="הודעה ל-Petite Assistant"
              className="max-h-28 min-h-[44px] flex-1 resize-none bg-transparent px-3 py-2.5 text-[16px] leading-6 outline-none placeholder:text-[#A39A90]"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label="שליחה"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#82674F] text-white disabled:opacity-40"
            >
              <Send className="h-4 w-4 -scale-x-100" />
            </button>
          </form>
        </section>
      )}
    </div>
  )
}
