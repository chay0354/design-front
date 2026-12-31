import { useLocation, useNavigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { apiFetch } from '../utils/backend'
import { EllaChat, type EllaRoom, type EllaScreen } from './EllaChat'
import '../styles/meet-ella.css'

/**
 * Meet Ella: the studio's digital interior designer.
 * - "mini": the purchase screens' banner (name and role only)
 * - "card": with her description (package preview)
 * - "full": with the consult action (Petite Club). The action opens only when the server says she is open to this account.
 * - "line": one sentence with a link, where a question may come up
 * `orderItemId`: inside a room the conversation is about that room only. `hideClosed`: nothing is shown until she can answer.
 */
export function MeetElla({ variant = 'full', orderItemId, screen, hideClosed = false }: { variant?: 'mini' | 'card' | 'full' | 'line'; orderItemId?: string; screen?: EllaScreen; hideClosed?: boolean }) {
  const [rooms, setRooms] = useState<EllaRoom[]>([])
  const [photos, setPhotos] = useState(false)
  const [voice, setVoice] = useState({ dictation: false, playback: false })
  // Until the server says whether Ella is open, neither "בקרוב" nor an active button is shown.
  const [asked, setAsked] = useState(false)
  const [chat, setChat] = useState<'closed' | 'open' | 'min'>('closed')
  const talks = variant === 'full' || variant === 'line'
  useEffect(() => {
    if (!talks) return
    let active = true
    setChat('closed')
    apiFetch<{ open?: boolean; photos?: boolean; dictation?: boolean; playback?: boolean; rooms?: EllaRoom[] }>('/api/ella/status')
      .then((s) => {
        if (!active) return
        const all = s?.open === true && Array.isArray(s.rooms) ? s.rooms : []
        setRooms(orderItemId ? all.filter((r) => r.id === orderItemId) : all)
        setPhotos(s?.photos === true)
        setVoice({ dictation: s?.dictation === true, playback: s?.playback === true })
      })
      .catch(() => undefined)
      .finally(() => active && setAsked(true))
    return () => { active = false }
  }, [talks, orderItemId])
  const location=useLocation()
  const navigate=useNavigate()
  const ready = rooms.length > 0
  useEffect(()=>{
    if(screen!=='club'||!asked||location.pathname!=='/account')return
    const query=new URLSearchParams(location.search)
    if(query.get('assistant')!=='ella')return
    if(ready)setChat('open')
    query.delete('assistant')
    navigate({pathname:location.pathname,search:query.toString(),hash:location.hash},{replace:true,state:location.state})
  },[location,navigate,screen,asked,ready])
  // Inside a room the card names its children, as the studio wrote it.
  const kids = orderItemId ? rooms[0]?.children ?? [] : []
  const mine = kids.length ? `חבילת העיצוב של ${kids.join(' ו')}` : 'חבילות העיצוב שלכם'
  const dialog = chat !== 'closed' && <EllaChat rooms={rooms} photos={photos} {...voice} screen={screen} open={chat === 'open'} onMinimize={() => setChat('min')} onClose={() => setChat('closed')} />
  if (hideClosed && !ready) return null
  if (variant === 'line')
    return (
      <p className="sd-ella">
        מתלבטים בכמות? {ready ? <button type="button" onClick={() => setChat('open')}>התייעצו עם Ella</button> : 'התייעצו עם Ella'}
        {dialog}
      </p>
    )
  return (
    <div className={`meet-ella ${variant}`} data-meet-ella={variant}>
      <div className="ella-head">
        <div className="ella-name">
          <span>MEET</span>
          <strong>Ella</strong>
        </div>
        <div className="ella-role">
          מעצבת הפנים <br />
          הדיגיטלית שלכם
        </div>
      </div>
      {variant !== 'mini' && (
        <p>
          מכירה את {mine} ומלווה אתכם לאורך תהליך יישום העיצוב, עונה על שאלות ומייעצת מתוך הידע והניסיון המקצועי של
          הסטודיו.
        </p>
      )}
      {variant === 'full' && (
        <div style={asked ? undefined : { visibility: 'hidden' }}>
          <button className="ella-cta" type="button" disabled={!ready} onClick={() => setChat('open')} aria-describedby={ready ? undefined : 'ella-soon'}>
            {chat === 'min' ? 'להמשך השיחה עם אלה ←' : 'להתייעצות עם אלה ←'}
          </button>
          {!ready && (
            <span id="ella-soon" className="ella-soon">
              בקרוב
            </span>
          )}
          {dialog}
        </div>
      )}
    </div>
  )
}
