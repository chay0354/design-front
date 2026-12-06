import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Check, ChevronDown, ChevronUp, Crosshair, ListChecks, Loader2, Send, Sparkles, X } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { apiFetch } from '../utils/backend'
import { publishAiStyle, publishedCss, setAiAssistantOpen, setAiDraft, useAiDesignState, useAiStyles } from '../data/aiStyles'

/** Applies the published AI design changes for every visitor, and the admin's draft for her only. */
export function AiStylesLayer() {
  const { pathname } = useLocation()
  const changes = useAiStyles()
  const { draft } = useAiDesignState()
  useLayoutEffect(() => {
    document.documentElement.dataset.route = pathname.replace(/\/+$/, '') || '/'
  }, [pathname])
  // The admin panel and the studio always look as built, so a change can never hide the way to undo it.
  const css = /^\/(admin|studio)/.test(pathname) ? '' : publishedCss(changes)
  return (
    <>
      {css && <style data-ai-styles>{css}</style>}
      {draft && !/^\/(admin|studio)/.test(pathname) && <style data-ai-draft>{draft}</style>}
    </>
  )
}

// --- what the assistant "sees": a short outline of the page ---
const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'])
function describe(el: Element) {
  const data = Array.from(el.attributes)
    .filter((a) => a.name.startsWith('data-') && a.name !== 'data-ai-picked')
    .map((a) => (a.value && a.value.length < 40 ? `[${a.name}="${a.value}"]` : `[${a.name}]`))
    .join('')
  const cls = (el.getAttribute('class') || '').trim().slice(0, 160)
  const role = el.getAttribute('role') ? `[role=${el.getAttribute('role')}]` : ''
  return `${el.tagName.toLowerCase()}${data}${role}${cls ? ` .${cls.split(/\s+/).join('.')}` : ''}`
}
function ownText(el: Element) {
  return Array.from(el.childNodes)
    .filter((n) => n.nodeType === Node.TEXT_NODE)
    .map((n) => n.textContent || '')
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
}
export function pageOutline(root: Element, maxNodes = 900) {
  const lines: string[] = []
  const walk = (el: Element, depth: number) => {
    if (lines.length >= maxNodes || SKIP.has(el.tagName) || el.closest('[data-ai-panel]')) return
    if (el instanceof HTMLElement && el.offsetParent === null && el.tagName !== 'BODY' && getComputedStyle(el).position !== 'fixed') return
    const text = ownText(el)
    const extra = el.tagName === 'IMG' ? ` src=${(el.getAttribute('src') || '').slice(0, 60)}` : ''
    lines.push(`${'  '.repeat(Math.min(depth, 20))}${describe(el)}${extra}${text ? ` "${text}"` : ''}`)
    if (el.tagName === 'svg' || el.tagName === 'SVG') return
    for (const child of Array.from(el.children)) walk(child, depth + 1)
  }
  walk(root, 0)
  return lines.join('\n')
}
function focusDescription(el: Element) {
  const chain: string[] = []
  for (let node: Element | null = el; node && node !== document.body && chain.length < 8; node = node.parentElement) chain.unshift(describe(node))
  const s = getComputedStyle(el)
  const box = el.getBoundingClientRect()
  return [
    `Ancestors (outer → the element):\n${chain.join('\n > ')}`,
    `Size on her screen: ${Math.round(box.width)}×${Math.round(box.height)}px`,
    `Computed: font-size ${s.fontSize}; color ${s.color}; background ${s.backgroundColor}; padding ${s.padding}; margin ${s.margin}; border-radius ${s.borderRadius}`,
    `Inside:\n${pageOutline(el, 60)}`,
  ].join('\n')
}

interface Turn {
  role: 'admin' | 'assistant'
  text: string
}

/** Chat panel on the live site: describe a change, see it at once, publish it for everyone. */
export function AiDesignAssistant() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { open, draft } = useAiDesignState()
  const changes = useAiStyles()
  const [turns, setTurns] = useState<Turn[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [collapsed, setCollapsed] = useState(false)
  const [picking, setPicking] = useState(false)
  const [picked, setPicked] = useState<Element | null>(null)
  const [last, setLast] = useState<{ request: string; summary: string; scope: 'page' | 'site' } | null>(null)
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    list.current?.scrollTo(0, list.current.scrollHeight)
  }, [turns, busy])

  // A new page starts a new conversation (the draft belonged to the previous page).
  useEffect(() => {
    setPicked(null)
    setPicking(false)
  }, [pathname])

  // Element picking: hover shows an outline, a click chooses it (and does not press it).
  useEffect(() => {
    if (!picking) return
    let hovered: Element | null = null
    const mark = (el: Element | null) => {
      hovered?.removeAttribute('data-ai-hover')
      hovered = el
      hovered?.setAttribute('data-ai-hover', '')
    }
    const target = (e: Event) => {
      const el = e.target instanceof Element ? e.target : null
      return el && !el.closest('[data-ai-panel]') ? el : null
    }
    const move = (e: MouseEvent) => mark(target(e))
    const choose = (e: Event) => {
      const el = target(e)
      if (!el) return
      e.preventDefault()
      e.stopPropagation()
      mark(null)
      setPicked(el)
      setPicking(false)
    }
    document.addEventListener('mousemove', move, true)
    document.addEventListener('click', choose, true)
    return () => {
      mark(null)
      document.removeEventListener('mousemove', move, true)
      document.removeEventListener('click', choose, true)
    }
  }, [picking])

  useEffect(() => {
    if (!picked) return
    picked.setAttribute('data-ai-picked', '')
    return () => picked.removeAttribute('data-ai-picked')
  }, [picked])

  if (!open || !user?.isAdmin || /^\/(admin|studio)/.test(pathname)) return null

  const send = async () => {
    const request = input.trim()
    if (!request || busy) return
    setInput('')
    setError('')
    const history = turns
    setTurns((t) => [...t, { role: 'admin', text: request }])
    setBusy(true)
    try {
      const answer = await apiFetch<{ css: string; summary: string; scope: 'page' | 'site' }>('/api/admin/ai-design/style', {
        body: {
          request,
          path: pathname,
          viewport: `${window.innerWidth}×${window.innerHeight}${window.innerWidth < 640 ? ' (phone)' : ''}`,
          outline: pageOutline(document.getElementById('root') || document.body),
          focus: picked ? focusDescription(picked) : '',
          history,
          draftCss: draft,
          publishedCss: publishedCss(changes),
        },
      })
      setTurns((t) => [...t, { role: 'assistant', text: answer.summary }])
      if (answer.css) {
        setAiDraft(answer.css)
        setLast({ request: [...history.filter((h) => h.role === 'admin').map((h) => h.text), request].join(' · ').slice(0, 300), summary: answer.summary, scope: answer.scope })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ה-AI לא ענה, נסו שוב')
    } finally {
      setBusy(false)
    }
  }

  const publish = async () => {
    if (!draft || !last) return
    setBusy(true)
    setError('')
    try {
      await publishAiStyle({ request: last.request, summary: last.summary, css: draft, path: pathname, scope: last.scope })
      setAiDraft('')
      setLast(null)
      setPicked(null)
      setTurns((t) => [...t, { role: 'assistant', text: 'פורסם ✓ השינוי מופיע עכשיו לכל הגולשים. אפשר לכבות או למחוק אותו באדמין › עוזר עיצוב AI.' }])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'הפרסום נכשל')
    } finally {
      setBusy(false)
    }
  }

  const discard = () => {
    setAiDraft('')
    setLast(null)
    setTurns((t) => [...t, { role: 'assistant', text: 'ההצעה בוטלה, העמוד חזר למצבו.' }])
  }

  const close = () => {
    if (draft && !confirm('יש הצעה שלא פורסמה. לסגור בלי לפרסם?')) return
    setAiAssistantOpen(false)
    navigate('/admin?tab=ai')
  }

  return (
    <div
      dir="rtl"
      data-ai-panel
      className="fixed bottom-3 left-3 z-[70] flex w-[min(380px,calc(100vw-24px))] flex-col overflow-hidden rounded-xl border border-[#E4DDD4] bg-white text-[14px] text-[#3C3834] shadow-[0_10px_40px_rgba(60,56,52,0.18)]"
      style={{ maxHeight: collapsed ? undefined : 'min(72vh, 620px)' }}
    >
      <div className="flex items-center gap-2 border-b border-[#EFE8DF] bg-[#F8F6F2] px-3 py-2.5">
        <Sparkles className="h-4 w-4 text-[#7F5E40]" />
        <span className="font-medium">עוזר עיצוב AI</span>
        {draft && <span className="rounded-full bg-[#FFF4E0] px-2 py-0.5 text-[11px] text-[#8B6A3E]">תצוגה מקדימה, רק אצלך</span>}
        <span className="mr-auto" />
        <button type="button" aria-label={collapsed ? 'הרחבה' : 'כיווץ'} onClick={() => setCollapsed((c) => !c)} className="p-1 text-[#6F6A64]">
          {collapsed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
        <button type="button" aria-label="סגירת העוזר" onClick={close} className="p-1 text-[#6F6A64]">
          <X className="h-4 w-4" />
        </button>
      </div>

      {!collapsed && (
        <>
          <div ref={list} className="min-h-[120px] flex-1 space-y-2 overflow-y-auto px-3 py-3" data-ai-messages>
            {turns.length === 0 && (
              <div className="space-y-2 text-[13px] leading-6 text-[#6F6A64]">
                <p>
                  עוברים לעמוד שרוצים לשנות וכותבים מה לעשות, למשל: <span className="text-[#3C3834]">"הכותרת קטנה מדי בטלפון"</span>,{' '}
                  <span className="text-[#3C3834]">"הכפתור צריך להיות בצבע ירוק מרווה"</span>.
                </p>
                <p>אפשר ללחוץ על "בחירת אלמנט" ואז על החלק בעמוד שמתכוונים אליו. השינוי מופיע קודם רק אצלך, ועולה לכולם רק אחרי "פרסום".</p>
              </div>
            )}
            {turns.map((t, i) => (
              <div key={i} className={`max-w-[90%] rounded-lg px-3 py-2 leading-6 ${t.role === 'admin' ? 'mr-auto bg-[#F1EEEA]' : 'ml-auto border border-[#EFE8DF] bg-white'}`}>
                {t.text}
              </div>
            ))}
            {busy && (
              <div className="flex items-center gap-2 text-[13px] text-[#6F6A64]">
                <Loader2 className="h-4 w-4 animate-spin" /> עובד על זה...
              </div>
            )}
            {error && <p className="text-[13px] text-[#A05A5A]">{error}</p>}
          </div>

          {draft && last && (
            <div className="flex flex-wrap items-center gap-2 border-t border-[#EFE8DF] bg-[#FDFBF8] px-3 py-2.5">
              <button type="button" disabled={busy} onClick={() => void publish()} className="inline-flex items-center gap-1.5 bg-[#7F5E40] px-4 py-2 text-white disabled:opacity-50">
                <Check className="h-4 w-4" /> פרסום לכולם
              </button>
              <button type="button" disabled={busy} onClick={discard} className="border border-[#3C3834] px-3 py-2">
                ביטול ההצעה
              </button>
              <span className="text-[12px] text-[#6F6A64]">או לכתוב תיקון נוסף</span>
            </div>
          )}

          <div className="border-t border-[#EFE8DF] px-3 py-2.5">
            <div className="mb-2 flex flex-wrap items-center gap-2 text-[12px]">
              <button
                type="button"
                onClick={() => setPicking((p) => !p)}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 ${picking ? 'border-[#7F5E40] bg-[#7F5E40] text-white' : 'border-[#E4DDD4] text-[#5A544E]'}`}
              >
                <Crosshair className="h-3.5 w-3.5" /> {picking ? 'לוחצים על החלק בעמוד...' : 'בחירת אלמנט'}
              </button>
              {picked && (
                <button type="button" onClick={() => setPicked(null)} className="inline-flex items-center gap-1 rounded-full bg-[#EFEAE3] px-2.5 py-1 text-[#5A544E]">
                  נבחר: {(ownText(picked) || picked.tagName.toLowerCase()).slice(0, 24)} <X className="h-3 w-3" />
                </button>
              )}
              <button type="button" onClick={() => navigate('/admin?tab=ai')} className="mr-auto inline-flex items-center gap-1 text-[#6F6A64]">
                <ListChecks className="h-3.5 w-3.5" /> השינויים שפורסמו ({changes.length})
              </button>
            </div>
            <div className="flex items-end gap-2">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    void send()
                  }
                }}
                rows={2}
                placeholder="מה לשנות בעמוד הזה?"
                className="min-h-[44px] flex-1 resize-none rounded-[2px] border border-[#E4DDD4] px-3 py-2 text-[14px] outline-none focus:border-[#7F5E40]"
              />
              <button type="button" aria-label="שליחה" disabled={busy || !input.trim()} onClick={() => void send()} className="flex h-11 w-11 items-center justify-center bg-[#7F5E40] text-white disabled:opacity-40">
                <Send className="h-4 w-4 -scale-x-100" />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
