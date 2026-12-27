import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { RotateCcw, Send, X } from 'lucide-react'
import { apiFetch, ApiError } from '../utils/backend'

export interface EllaRoom { id: string; name: string; children: string[] }
type Message = { role: 'user' | 'assistant'; text: string }

const STARTERS = ['המיטה אצלנו שונה מההדמיה', 'שני ילדים בחדר אחד, איך מעמידים?', 'גוון אחד בחבילה לא מתאים לנו', 'מאיפה כדאי להתחיל לקנות?']

/** The server already dropped every link that is not a known page or one of this room's own products. */
function rich(text: string): ReactNode {
  return text.split(/(\[[^\]]+\]\((?:[^()\s]|\([^()\s]*\))+\)|\*\*[^*]+\*\*)/g).map((part, i) => {
    const link = /^\[([^\]]+)\]\((.+)\)$/.exec(part)
    if (link?.[2].startsWith('/')) return <Link key={i} to={link[2]}>{link[1]}</Link>
    if (link && /^https:\/\//.test(link[2])) return <a key={i} href={link[2]} target="_blank" rel="noopener noreferrer">{link[1]}</a>
    if (link) return <Fragment key={i}>{link[1]}</Fragment>
    if (/^\*\*.+\*\*$/.test(part)) return <strong key={i}>{part.slice(2, -2)}</strong>
    return <Fragment key={i}>{part}</Fragment>
  })
}
const roomName = (r: EllaRoom) => [r.name, r.children.join(' ו')].filter(Boolean).join(' · ')

/** The conversation with Ella: a bottom sheet on a phone, a side panel on a computer. It is not saved anywhere. */
export function EllaChat({ rooms, preview = false, onClose }: { rooms: EllaRoom[]; preview?: boolean; onClose: () => void }) {
  const [roomId, setRoomId] = useState(rooms.length === 1 ? rooms[0].id : '')
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const list = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  // An answer that arrives after the room was changed belongs to the earlier conversation.
  const talk = useRef(0)
  const ready = !!roomId || preview

  useEffect(() => {
    const el = dialog.current
    if (el && !el.open) el.showModal()
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = before }
  }, [])
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }) }, [messages, busy, error])

  const restart = (room = roomId) => {
    talk.current++
    setRoomId(room)
    setMessages([])
    setError('')
    setBusy(false)
  }
  const ask = async (history: Message[]) => {
    const mine = talk.current
    setError('')
    setBusy(true)
    try {
      const { reply } = await apiFetch<{ reply: string }>('/api/ella/chat', { body: { messages: history, ...(roomId ? { roomId } : {}), ...(preview ? { preview: true } : {}) } })
      if (mine === talk.current) setMessages([...history, { role: 'assistant', text: reply }])
    } catch (err) {
      if (mine === talk.current) setError(err instanceof ApiError ? err.message : 'לא הצלחתי לענות כרגע. נסו שוב בעוד רגע.')
    } finally {
      if (mine === talk.current) setBusy(false)
    }
  }
  const send = (text: string) => {
    const value = text.trim()
    if (!value || busy || !ready) return
    const next: Message[] = [...messages, { role: 'user', text: value }]
    setMessages(next)
    setInput('')
    void ask(next)
  }

  return createPortal(
    <dialog ref={dialog} className="ella-chat" dir="rtl" aria-label="שיחה עם Ella" data-ella-chat onClose={onClose}>
      <header>
        <div className="ella-logo" dir="ltr"><span>MEET</span><strong>Ella</strong></div>
        <p>מעצבת הפנים הדיגיטלית שלכם</p>
        <button type="button" aria-label="שיחה חדשה" title="שיחה חדשה" onClick={() => restart()}><RotateCcw size={18} /></button>
        <button type="button" aria-label="סגירה" onClick={() => dialog.current?.close()}><X size={22} /></button>
      </header>
      {preview && <p className="ella-note">תצוגת צוות: כוללת ידע שעדיין לא אושר. הלקוחות לא רואים אותה.</p>}
      {rooms.length > 1 && (
        <label className="ella-room">על איזה חדר מדברים?
          <select value={roomId} onChange={(e) => restart(e.target.value)}>
            <option value="">{preview ? 'בלי חדר' : 'בחירת חדר'}</option>
            {rooms.map((r) => <option key={r.id} value={r.id}>{roomName(r)}</option>)}
          </select>
        </label>
      )}
      <div className="ella-list" ref={list} aria-live="polite">
        <div className="ella-msg" data-ella-message="assistant">
          <span className="ella-from" dir="ltr">Ella</span>
          <p>{ready ? `שלום, אני אלה.${rooms.length === 1 ? ` אני מכירה את ${rooms[0].name}.` : ''} במה נתקדם ביישום החדר?` : 'שלום, אני אלה. בחרו חדר ונתחיל.'}</p>
        </div>
        {messages.map((m, i) => (
          <div key={i} className="ella-msg" data-ella-message={m.role}>
            {m.role === 'assistant' && <span className="ella-from" dir="ltr">Ella</span>}
            <p>{m.role === 'assistant' ? rich(m.text) : m.text}</p>
          </div>
        ))}
        {!messages.length && ready && <div className="ella-starters">{STARTERS.map((s) => <button key={s} type="button" onClick={() => send(s)}>{s}</button>)}</div>}
        {busy && <p className="ella-wait" role="status">אלה כותבת…</p>}
        {error && <p className="ella-error" role="alert">{error} <button type="button" onClick={() => void ask(messages)}>ניסיון חוזר</button></p>}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); send(input) }}>
        <textarea rows={1} maxLength={1200} value={input} disabled={!ready} aria-label="הודעה לאלה" placeholder="מה תרצו לשאול?" onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(input) } }} />
        <button type="submit" aria-label="שליחה" disabled={busy || !ready || !input.trim()}><Send size={18} /></button>
      </form>
      <p className="ella-foot">הייעוץ עקרוני ואינו תכנון מדוד או אישור בטיחות. השיחה אינה נשמרת.</p>
    </dialog>,
    document.body,
  )
}
