import { useEffect, useState } from 'react'
import { apiFetch } from '../utils/backend'
import { EllaChat, type EllaRoom } from './EllaChat'
import '../styles/meet-ella.css'

/**
 * Meet Ella: the studio's digital interior designer.
 * - "mini": the purchase screens' banner (name and role only)
 * - "card": with her description (package preview)
 * - "full": with the consult action (Petite Club). The action opens only when the server says she is open to this account.
 */
export function MeetElla({ variant = 'full' }: { variant?: 'mini' | 'card' | 'full' }) {
  const [rooms, setRooms] = useState<EllaRoom[]>([])
  const [chat, setChat] = useState(false)
  useEffect(() => {
    if (variant !== 'full') return
    let active = true
    apiFetch<{ open?: boolean; rooms?: EllaRoom[] }>('/api/ella/status')
      .then((s) => { if (active) setRooms(s?.open === true && Array.isArray(s.rooms) ? s.rooms : []) })
      .catch(() => undefined)
    return () => { active = false }
  }, [variant])
  const ready = rooms.length > 0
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
          מכירה את חבילות העיצוב שלכם ומלווה אתכם לאורך תהליך יישום העיצוב, עונה על שאלות ומייעצת מתוך הידע והניסיון המקצועי של
          הסטודיו.
        </p>
      )}
      {variant === 'full' && (
        <>
          <button className="ella-cta" type="button" disabled={!ready} onClick={() => setChat(true)} aria-describedby={ready ? undefined : 'ella-soon'}>
            להתייעצות עם אלה ←
          </button>
          {!ready && (
            <span id="ella-soon" className="ella-soon">
              בקרוב
            </span>
          )}
          {chat && <EllaChat rooms={rooms} onClose={() => setChat(false)} />}
        </>
      )}
    </div>
  )
}
