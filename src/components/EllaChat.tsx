import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { ImagePlus, Mic, Minus, Send, Square, Volume2, X } from 'lucide-react'
import { apiFetch, ApiError } from '../utils/backend'
import { sizedImage } from '../utils/sizedImage'
import { canDictate, dictate, hebrewVoice, hush, speak } from '../utils/ellaVoice'
import { ROOM_NOTE_EVENT } from '../utils/roomNoteEvent'
import { compressPhoto } from './RoomVisualizer'

export interface EllaRoom { id: string; packageId?: string; name: string; children: string[] }
/** The site screen the conversation was opened from (Ella is told its name). */
export type EllaScreen = 'club' | 'package' | 'mix' | 'shopping' | 'budget' | 'checklist'
/** What comes with an answer. Every item was matched on the server to this room's own package. */
interface Extras {
  products?: { name: string; image?: string; href: string; price?: string; note: string }[]
  shades?: { name: string; code?: string; hex: string; note: string }[]
  actions?: { key: string; label: string; href: string }[]
}
type Message = { role: 'user' | 'assistant'; text: string; photo?: string } & Extras

const STARTERS = ['איך לשלב את הארון הקיים?', 'מתלבטים בגוון?', 'איך למקם את התמונות?', 'מאיפה להתחיל?']
const MIX_STARTERS = ['איזה גוון קיר מתאים לנו?', 'איך לבחור בין השטיחים?', 'איזה סט תמונות יתאים לקיר?', 'איך לבחור אהיל?']
const NO_LINK = 'ההודעה לא נשלחה. אפשר לנסות שוב כשהחיבור חוזר.'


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
const roomName = (r: EllaRoom) => [r.children.length ? `החדר של ${r.children.join(' ו')}` : '', r.name].filter(Boolean).join(' · ')

/** The studio's three stars. They move only while an answer is really being prepared. */
const Stars = ({ live = false }: { live?: boolean }) => (
  <svg className={`ella-stars${live ? ' live' : ''}`} viewBox="0 0 44 24" aria-hidden>
    <path d="M22 1c1 6.500 3.500 9 9 10-5.500 1-8 3.500-9 10-1-6.500-3.500-9-9-10 5.500-1 8-3.500 9-10Z" />
    <path d="M7 12c.5 3 1.700 4.200 4.500 4.700C8.700 17.200 7.500 18.500 7 21.500c-.5-3-1.700-4.300-4.500-4.800C5.300 16.200 6.500 15 7 12Z" />
    <path d="M37 12c.5 3 1.700 4.200 4.500 4.700-2.800.5-4 1.800-4.500 4.800-.5-3-1.700-4.300-4.500-4.800 2.800-.5 4-1.700 4.500-4.700Z" />
  </svg>
)

/** "+ שמירה לבחירות שלי": a chosen recommendation goes to the room's notes, only on a click and only after it says what is kept and where. */
function Keep({ room, names }: { room: EllaRoom; names: string[] }) {
  const [name, setName] = useState(names[0])
  const [step, setStep] = useState<'closed' | 'ask' | 'busy' | 'done' | 'failed'>('closed')
  const save = async () => {
    setStep('busy')
    try {
      const { line } = await apiFetch<{ line: string }>('/api/ella/keep', { body: { roomId: room.id, name } })
      window.dispatchEvent(new CustomEvent(ROOM_NOTE_EVENT, { detail: { roomKey: room.id, line } }))
      setStep('done')
    } catch { setStep('failed') }
  }
  if (step === 'closed') return <button type="button" className="ella-minor" onClick={() => setStep('ask')}>+ שמירה לבחירות שלי</button>
  if (step === 'done') return <p className="ella-kept" role="status">״{name}״ נשמר ב״פתק לעצמי״ של {roomName(room)}. החבילה ורשימת הקניות לא השתנו.</p>
  return (
    <div className="ella-keep" data-ella-keep>
      <p>לשמור ב״פתק לעצמי״ של {roomName(room)}?</p>
      {names.length > 1
        ? <select value={name} aria-label="מה לשמור" onChange={(e) => setName(e.target.value)}>{names.map((n) => <option key={n}>{n}</option>)}</select>
        : <strong>{name}</strong>}
      <small>נשמר כבחירה שלכם, לא כרכישה ולא כשינוי בחבילה.</small>
      {step === 'failed' && <p role="alert">השמירה לא הצליחה. אפשר לנסות שוב.</p>}
      <div><button type="button" disabled={step === 'busy'} onClick={() => void save()}>שמירה</button><button type="button" disabled={step === 'busy'} onClick={() => setStep('closed')}>ביטול</button></div>
    </div>
  )
}

/** A picture of the recommended items on the customer's own photo: the same service and daily quota as Mix & Match, only on a click. */
function Picture({ room, photo, m }: { room: EllaRoom; photo: string; m: Message }) {
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle')
  const [url, setUrl] = useState('')
  const [why, setWhy] = useState('')
  const products = (m.products ?? []).filter((x) => x.image)
  const shade = m.shades?.[0]
  if (!products.length && !shade) return null
  const make = async () => {
    setState('busy')
    try {
      const made = await apiFetch<{ imageUrl: string }>('/api/rooms/mix-match', {
        body: { packageId: room.packageId, image: photo, products: products.map((x) => ({ imageUrl: x.image, name: x.name })), ...(shade ? { wallColor: { name: shade.name, hex: shade.hex } } : {}) },
      })
      setUrl(made.imageUrl)
      setState('idle')
    } catch (err) {
      setWhy(err instanceof ApiError && err.status === 429 ? err.message : 'לא הצלחנו ליצור המחשה מדויקת כרגע. אפשר לנסות שוב.')
      setState('failed')
    }
  }
  if (url) return (
    <figure className="ella-picture" data-ella-picture>
      <img src={url} alt="המחשה של ההמלצה בצילום החדר שלכם" />
      <figcaption>המחשה בצילום שלכם, לא מדידה ולא אישור התאמה.</figcaption>
    </figure>
  )
  if (state === 'busy') return <p className="ella-wait" role="status"><Stars live />אנחנו מכינים את ההמחשה שלכם…</p>
  return (
    <>
      <button type="button" className="ella-minor" onClick={() => void make()}>להמחשה בצילום שלכם</button>
      <small className="ella-fine">תכלול: {[...products.map((x) => x.name), ...(shade ? [`קיר בגוון ${shade.name}`] : [])].join(', ')}</small>
      {state === 'failed' && <p className="ella-error" role="alert">{why}</p>}
    </>
  )
}

/** The shades, products and next steps under an answer. A link closes to the side: the conversation stays. */
function AnswerExtras({ m, room, photo, onLeave }: { m: Message; room?: EllaRoom; photo?: string; onLeave: () => void }) {
  const names = [...(m.shades ?? []), ...(m.products ?? [])].map((x) => x.name)
  return (
    <>
      {!!m.shades?.length && (
        <>
          <div className="ella-shades" data-ella-shades>
            {m.shades.map((x) => (
              <figure key={x.name}>
                <span style={{ background: x.hex }} />
                <figcaption>{x.name}{x.code && <bdi>{x.code}</bdi>}<small>{x.note}</small></figcaption>
              </figure>
            ))}
          </div>
          <small className="ella-fine">צבע המסך להמחשה בלבד.</small>
        </>
      )}
      {m.products?.map((x) => (
        <article key={x.name} className="ella-product" data-ella-product>
          {x.image && <img src={sizedImage(x.image, 240, 75)} alt="" referrerPolicy="no-referrer" />}
          <div>
            <strong>{x.name}</strong>
            <small>{[x.note, x.price].filter(Boolean).join(' · ')}</small>
            <Link to={x.href} onClick={onLeave}>לפריט ברשימת הקניות</Link>
          </div>
        </article>
      ))}
      {room && names.length > 0 && <Keep room={room} names={names} />}
      {room?.packageId && photo && <Picture room={room} photo={photo} m={m} />}
      {!!m.actions?.length && (
        <div className="ella-actions">
          {m.actions.map((x) => x.href.startsWith('/') ? <Link key={x.key} to={x.href} onClick={onLeave}>{x.label}</Link> : <a key={x.key} href={x.href}>{x.label}</a>)}
        </div>
      )}
    </>
  )
}

/**
 * The conversation with Ella: a bottom sheet on a phone, a side panel on a computer. It is not saved anywhere.
 * Minimised, it waits as it is for the next opening on this page; X ends it.
 */
export function EllaChat({ rooms, preview = false, photos = false, dictation = false, playback = false, screen, open = true, onMinimize, onClose }: { rooms: EllaRoom[]; preview?: boolean; photos?: boolean; dictation?: boolean; playback?: boolean; screen?: EllaScreen; open?: boolean; onMinimize?: () => void; onClose: () => void }) {
  const [roomId, setRoomId] = useState(rooms.length === 1 ? rooms[0].id : '')
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [photo, setPhoto] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [listening, setListening] = useState(false)
  const [heard, setHeard] = useState('')
  const [speaking, setSpeaking] = useState(-1)
  const [hebrew, setHebrew] = useState<SpeechSynthesisVoice>()
  const stopMic = useRef<(() => void) | null>(null)
  const list = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const file = useRef<HTMLInputElement>(null)
  // An answer that arrives after the room was changed belongs to the earlier conversation.
  const talk = useRef(0)
  const ready = !!roomId || preview
  const room = rooms.find((r) => r.id === roomId)
  const leave = onMinimize ?? onClose

  useEffect(() => {
    if (!open) return
    const el = dialog.current
    if (el && !el.open) el.showModal()
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = before
      el?.close()
    }
  }, [open])
  // An answer is read from its first line; anything else keeps the end of the conversation in view.
  useEffect(() => {
    const box = list.current
    if (!box) return
    const last = messages.length && messages[messages.length - 1].role === 'assistant' && !busy && !error ? [...box.querySelectorAll('[data-ella-message]')].pop() : null
    box.scrollTo({ top: last ? box.scrollTop + last.getBoundingClientRect().top - box.getBoundingClientRect().top - 8 : box.scrollHeight })
  }, [messages, busy, error, open])

  const quiet = () => {
    stopMic.current?.()
    stopMic.current = null
    setListening(false)
    hush()
    setSpeaking(-1)
  }
  // Closing, minimising or leaving the tab stops the microphone and the voice.
  useEffect(() => {
    if (!(dictation || playback) || !open) return
    const load = () => setHebrew(playback ? hebrewVoice() : undefined)
    const away = () => { if (document.hidden) quiet() }
    load()
    window.speechSynthesis?.addEventListener?.('voiceschanged', load)
    document.addEventListener('visibilitychange', away)
    return () => {
      window.speechSynthesis?.removeEventListener?.('voiceschanged', load)
      document.removeEventListener('visibilitychange', away)
      quiet()
    }
  }, [dictation, playback, open])
  const listen = () => {
    if (listening) return quiet()
    quiet()
    setHeard('')
    const before = input.trim()
    try {
      const stop = dictate({
        text: (t) => { if (stopMic.current === stop) setInput([before, t].filter(Boolean).join(' ').slice(0, 1200)) },
        end: (failed) => {
          if (stopMic.current !== stop) return
          stopMic.current = null
          setListening(false)
          setHeard(failed === 'denied' ? 'אין גישה למיקרופון. אפשר להמשיך לכתוב כאן.' : failed ? 'ההכתבה לא הצליחה. אפשר לנסות שוב או לכתוב.' : '')
        },
      })
      stopMic.current = stop
      setListening(true)
    } catch { setHeard('ההכתבה לא הצליחה. אפשר לנסות שוב או לכתוב.') }
  }

  const restart = (next: string) => {
    quiet()
    talk.current++
    setRoomId(next)
    setMessages([])
    setPhoto('')
    setError('')
    setBusy(false)
  }
  const attach = async (picked?: File) => {
    if (!picked) return
    const mine = talk.current
    setError('')
    try {
      const small = await compressPhoto(picked)
      if (mine === talk.current) setPhoto(small)
    } catch {
      if (mine === talk.current) setError('לא הצלחנו לקרוא את התמונה. נסו תמונה אחרת (JPG או PNG).')
    }
  }
  const ask = async (history: Message[]) => {
    const mine = talk.current
    setError('')
    setBusy(true)
    try {
      const last = history[history.length - 1]
      const { reply, ...extras } = await apiFetch<{ reply: string } & Extras>('/api/ella/chat', {
        body: { messages: history.map(({ role, text }) => ({ role, text })), ...(roomId ? { roomId } : {}), ...(last.photo ? { photo: last.photo } : {}), ...(screen ? { screen } : {}), ...(preview ? { preview: true } : {}) },
      })
      if (mine === talk.current) setMessages([...history, { role: 'assistant', text: reply, ...extras }])
    } catch (err) {
      if (mine === talk.current) setError(err instanceof ApiError ? err.message : NO_LINK)
    } finally {
      if (mine === talk.current) setBusy(false)
    }
  }
  const send = (text: string) => {
    const value = text.trim() || (photo ? 'מה דעתך על מה שרואים בתמונה?' : '')
    if (!value || busy || !ready) return
    const next: Message[] = [...messages, { role: 'user', text: value, ...(photo ? { photo } : {}) }]
    setMessages(next)
    quiet()
    setInput('')
    setPhoto('')
    void ask(next)
  }

  return createPortal(
    <dialog ref={dialog} className="ella-chat" dir="rtl" aria-label="שיחה עם Ella" data-ella-chat onCancel={(e) => { e.preventDefault(); leave() }}>
      <span className="ella-grip" aria-hidden />
      <header>
        {onMinimize ? <button type="button" aria-label="מזעור השיחה" onClick={onMinimize}><Minus size={22} /></button> : <span />}
        <div className="ella-logo" dir="ltr"><span>MEET</span><strong>Ella</strong></div>
        <p>מעצבת הפנים <br />הדיגיטלית שלכם</p>
        <button type="button" aria-label="סגירה" onClick={onClose}><X size={22} /></button>
      </header>
      {preview && <p className="ella-note">תצוגת צוות: כוללת ידע שעדיין לא אושר. הלקוחות לא רואים אותה.</p>}
      {rooms.length > 1 ? (
        <label className="ella-room">על איזה חדר תרצו להתייעץ?
          <select value={roomId} onChange={(e) => restart(e.target.value)}>
            <option value="">{preview ? 'בלי חדר' : 'בחירת חדר'}</option>
            {rooms.map((r) => <option key={r.id} value={r.id}>{roomName(r)}</option>)}
          </select>
        </label>
      ) : room && <p className="ella-where">{roomName(room)}</p>}
      <div className="ella-list" ref={list} aria-live="polite">
        <div className="ella-msg" data-ella-message="assistant">
          <span className="ella-from" dir="ltr"><Stars />Ella</span>
          <p>{ready
            ? `היי, אני Ella, המעצבת הדיגיטלית של Petite Dreams. אני כאן כדי לעזור לכם להפוך את חבילת העיצוב שלכם לחדר אמיתי.${room ? ` אני רואה שבחרתם ״${room.name}״ עבור ${room.children.length ? `החדר של ${room.children.join(' ו')}` : 'החדר שלכם'}.` : ''} מה תרצו לדייק?`
            : 'היי, אני Ella, המעצבת הדיגיטלית של Petite Dreams. בחרו חדר ונתחיל.'}</p>
        </div>
        {messages.map((m, i) => (
          <div key={i} className="ella-msg" data-ella-message={m.role}>
            {m.role === 'assistant' ? <span className="ella-from" dir="ltr"><Stars />Ella</span> : <span className="sr-only">אתם:</span>}
            {m.photo && <img className="ella-sent" src={m.photo} alt="התמונה ששלחתם" />}
            <p>{m.role === 'assistant' ? rich(m.text) : m.text}</p>
            {m.role === 'assistant' && playback && hebrew && (
              <button type="button" className="ella-listen" onClick={() => { if (speaking === i) return quiet(); quiet(); setSpeaking(i); speak(m.text, hebrew, () => setSpeaking((now) => (now === i ? -1 : now))) }}>
                {speaking === i ? <><Square size={14} aria-hidden />אלה עונה · עצירה</> : <><Volume2 size={16} aria-hidden />השמעה</>}
              </button>
            )}
            {m.role === 'assistant' && <AnswerExtras m={m} room={room} photo={messages.slice(0, i).reverse().find((x) => x.photo)?.photo} onLeave={leave} />}
          </div>
        ))}
        {!messages.length && ready && <div className="ella-starters">{(screen === 'mix' ? MIX_STARTERS : STARTERS).map((s) => <button key={s} type="button" onClick={() => send(s)}>{s}</button>)}</div>}
        {busy && <p className="ella-wait" role="status"><Stars live />אלה חושבת…</p>}
        {error && <p className="ella-error" role="alert">{error} {messages.length > 0 && messages[messages.length - 1].role === 'user' && <button type="button" onClick={() => void ask(messages)}>ניסיון חוזר</button>}</p>}
      </div>
      {photos && ready && (photo ? (
        <div className="ella-photo" data-ella-photo>
          <img src={photo} alt="התמונה שתישלח" />
          <span>התמונה תישלח עם ההודעה הבאה ולא תישמר.</span>
          <button type="button" aria-label="הסרת התמונה" onClick={() => setPhoto('')}><X size={20} /></button>
        </div>
      ) : (
        <button type="button" className="ella-upload" onClick={() => file.current?.click()}><ImagePlus size={20} aria-hidden /><span>העלאת תמונה<small>החדר, פריט או פינה שתרצו להתייעץ לגביהם</small></span></button>
      ))}
      <input ref={file} type="file" accept="image/*" hidden aria-label="בחירת תמונה להתייעצות" onChange={(e) => { void attach(e.target.files?.[0]); e.target.value = '' }} />
      {(listening || heard) && <p className="ella-heard" role="status">{listening ? 'אני מקשיבה… הטקסט יופיע כאן ותוכלו לתקן לפני השליחה. זיהוי הדיבור נעשה בשירות של הדפדפן.' : heard}</p>}
      <form onSubmit={(e) => { e.preventDefault(); send(input) }}>
        <textarea rows={1} maxLength={1200} value={input} disabled={!ready} aria-label="הודעה לאלה" placeholder="מה תרצו לדייק בחדר?" onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(input) } }} />
        {dictation && canDictate() && <button type="button" className="ella-mic" aria-label={listening ? 'עצירת ההכתבה' : 'הכתבה'} aria-pressed={listening} disabled={!ready} onClick={listen}>{listening ? <Square size={16} /> : <Mic size={20} />}</button>}
        <button type="submit" aria-label="שליחה" disabled={busy || !ready || (!input.trim() && !photo)}><Send size={18} /></button>
      </form>
      <p className="ella-foot">הייעוץ עקרוני ואינו תכנון מדוד או אישור בטיחות. השיחה אינה נשמרת.</p>
    </dialog>,
    document.body,
  )
}
