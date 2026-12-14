import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Loader2, MessageSquareText, RotateCcw, Send, X } from 'lucide-react'
import { apiFetch, ApiError } from '../utils/backend'

type Message = { role: 'user' | 'assistant'; text: string }

const STORE = 'petite-help-chat'
const GREETING: Message = { role: 'assistant', text: 'שלום! אני כאן כדי לעזור עם כל שאלה על Petite Dreams. איך אפשר לעזור?' }
const SUGGESTIONS = ['איך זה עובד?', 'כמה עולה חבילה?', 'איפה החבילה שלי?', 'איך קונים שובר מתנה?']
const HIDDEN = /^\/(admin|studio|collage)/

function load(): Message[] {
  try {
    const raw = JSON.parse(sessionStorage.getItem(STORE) || '[]') as Message[]
    return Array.isArray(raw) && raw.length ? raw.filter((m) => m && typeof m.text === 'string').slice(-30) : [GREETING]
  } catch {
    return [GREETING]
  }
}

/** Answer text → paragraphs with site links ([text](/path)), mail links and bold. */
function rich(text: string): ReactNode {
  const parts = text.split(/(\[[^\]]+\]\([^)\s]+\)|[\w.+-]+@[\w-]+\.[\w.-]+|\*\*[^*]+\*\*)/g)
  return parts.map((part, i) => {
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part)
    if (link) {
      const [, label, href] = link
      if (href.startsWith('/')) return <Link key={i} to={href} className="underline underline-offset-2">{label}</Link>
      if (/^https:\/\/(www\.)?petite-dreams\.com/.test(href)) return <a key={i} href={href} className="underline underline-offset-2">{label}</a>
      return <Fragment key={i}>{label}</Fragment>
    }
    if (/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(part)) return <a key={i} href={`mailto:${part.replace(/\.$/, '')}`} dir="ltr" className="underline underline-offset-2">{part}</a>
    const bold = /^\*\*([^*]+)\*\*$/.exec(part)
    if (bold) return <strong key={i} className="font-medium">{bold[1]}</strong>
    return <Fragment key={i}>{part}</Fragment>
  })
}

/** The site's customer-service bot: a round button at the corner, a chat window when opened. */
export function HelpChat() {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<Message[]>(load)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    try {
      sessionStorage.setItem(STORE, JSON.stringify(messages.slice(-30)))
    } catch {
      // storage unavailable: the chat still works for this visit
    }
  }, [messages])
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
    setBusy(true)
    try {
      const history = next.filter((m) => m.text !== GREETING.text)
      const { reply } = await apiFetch<{ reply: string }>('/api/help/chat', { body: { messages: history, page: pathname } })
      setMessages((m) => [...m, { role: 'assistant', text: reply }])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'לא הצלחתי לענות כרגע. נסו שוב בעוד רגע.')
    } finally {
      setBusy(false)
      inputRef.current?.focus()
    }
  }
  const reset = () => {
    setMessages([GREETING])
    setError('')
  }

  return (
    <div dir="rtl" data-help-chat>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="שירות לקוחות — פתיחת צ'אט"
          data-help-open
          className="fixed right-4 bottom-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#E8D5C0] text-[#6B4F33] shadow-[0_6px_20px_rgba(60,56,52,0.18)] transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B6A3E]"
          style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
        >
          <MessageSquareText className="h-6 w-6" strokeWidth={1.6} />
        </button>
      )}
      {open && (
        <section
          role="dialog"
          aria-label="שירות לקוחות"
          data-help-panel
          className="fixed inset-0 z-[65] flex h-[100dvh] w-full flex-col overflow-hidden bg-[#F2F1EF] text-[15px] text-[#3C3834] sm:inset-auto sm:right-4 sm:bottom-4 sm:h-[min(600px,calc(100dvh-32px))] sm:w-[380px] sm:rounded-2xl sm:shadow-[0_12px_40px_rgba(60,56,52,0.22)]"
        >
          <header className="m-3 flex items-center justify-between rounded-2xl bg-[#E8D5C0] px-4 py-3 text-[#4A3826] shadow-[0_4px_14px_rgba(139,106,62,0.18)]">
            <h2 className="text-[16px] font-medium">שירות לקוחות</h2>
            <div className="flex items-center gap-1">
              <button type="button" onClick={reset} aria-label="שיחה חדשה" title="שיחה חדשה" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/40">
                <RotateCcw className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => setOpen(false)} aria-label="סגירה" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/40" data-help-close>
                <X className="h-5 w-5" />
              </button>
            </div>
          </header>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 pb-3" aria-live="polite">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  data-help-message={m.role}
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 leading-6 whitespace-pre-line ${
                    m.role === 'user' ? 'bg-[#E8D5C0] text-[#3C3834]' : 'bg-white text-[#3C3834] shadow-[0_2px_8px_rgba(60,56,52,0.06)]'
                  }`}
                >
                  {m.role === 'assistant' ? rich(m.text) : m.text}
                </div>
              </div>
            ))}
            {messages.length === 1 && !busy && (
              <div className="flex flex-wrap gap-2 pt-1" data-help-suggestions>
                {SUGGESTIONS.map((s) => (
                  <button key={s} type="button" onClick={() => void send(s)} className="min-h-[44px] rounded-full border border-[#E8D5C0] bg-white px-4 text-[14px] text-[#8B6A3E] hover:bg-[#FBF7F2]">
                    {s}
                  </button>
                ))}
              </div>
            )}
            {busy && (
              <div className="flex justify-start" data-help-typing>
                <div className="flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-[#7E7469]">
                  <Loader2 className="h-4 w-4 animate-spin" /> כותבים תשובה…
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
            className="m-3 mt-0 flex items-end gap-2 rounded-full bg-white px-2 py-1.5 shadow-[0_2px_10px_rgba(60,56,52,0.08)]"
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
              placeholder="הקלידו כאן…"
              aria-label="הודעה לשירות הלקוחות"
              className="max-h-28 min-h-[44px] flex-1 resize-none bg-transparent px-3 py-2.5 text-[16px] leading-6 outline-none placeholder:text-[#A39A90]"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label="שליחה"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#8B6A3E] text-white disabled:opacity-40"
            >
              <Send className="h-4 w-4 -scale-x-100" />
            </button>
          </form>
        </section>
      )}
    </div>
  )
}
