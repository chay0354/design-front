import { useEffect, useState } from 'react'
import { apiFetch } from '../utils/backend'

interface Friends { code: string | null; friendPercent?: number; rewardPercent?: number; joined?: number; available?: number }

/** The member's own Petite Friends code: copy, share, and the rewards that are waiting. Hidden until there is a code. */
/** What this member had a moment ago in this visit, so coming back to the personal area does not move the page. */
let last: { user: string; data: Friends } | null = null

export function PetiteFriends({ userId }: { userId: string }) {
  const [data, setData] = useState<Friends | null>(last?.user === userId ? last.data : null)
  const [waiting, setWaiting] = useState(data === null)
  const [note, setNote] = useState('')
  useEffect(() => {
    let active = true
    apiFetch<Friends>('/api/checkout/friends').then((r) => {
      last = { user: userId, data: r }
      if (active) setData(r)
    }, () => {}).finally(() => active && setWaiting(false))
    return () => {
      active = false
    }
  }, [userId])
  // The place is kept while the code is on its way.
  if (waiting && !data) return <div className="friends-code friends-waiting" aria-hidden />
  if (!data?.code) return null
  const link = `${window.location.origin}/?friend=${data.code}`
  const message = `מצאתי מקום מקסים לעיצוב חדרי ילדים, Petite Dreams. עם הקוד שלי ${data.code} תקבלו ${data.friendPercent}% הנחה ברכישה הראשונה: ${link}`
  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setNote(done)
    } catch {
      setNote('ההעתקה לא הצליחה. אפשר לסמן את הקוד ולהעתיק')
    }
  }
  const share = async () => {
    if (!navigator.share) return copy(message, 'ההזמנה הועתקה, אפשר להדביק אותה בכל מקום')
    try {
      await navigator.share({ text: message })
    } catch {
      // closed without sharing
    }
  }
  return (
    <div className="friends-code" data-friends>
      <p>
        החברים שלכם יקבלו {data.friendPercent}% הנחה ברכישה הראשונה, ואתם תקבלו {data.rewardPercent}% הנחה על חבילת העיצוב הבאה שלכם אחרי שהרכישה שלהם תושלם.
      </p>
      <p className="friends-label">הקוד האישי שלכם</p>
      <p className="friends-value" dir="ltr">{data.code}</p>
      <div className="friends-actions">
        <button type="button" className="outline" onClick={() => void copy(data.code!, 'הקוד הועתק')}>העתקת הקוד</button>
        <button type="button" className="outline" onClick={() => void share()}>שיתוף עם חברים</button>
      </div>
      <p className="friends-note" role="status">{note}</p>
      {!!data.available && (
        <p className="friends-reward" data-friends-reward>
          {data.available === 1 ? `מחכה לכם הטבה של ${data.rewardPercent}% על חבילת העיצוב הבאה.` : `מחכות לכם ${data.available} הטבות של ${data.rewardPercent}%, אחת לכל חבילת עיצוב.`} היא תחושב לבד בקופה.
        </p>
      )}
      <p className="friends-terms">אין כפל הטבות: בכל חבילה מחושבת ההנחה הגבוהה ביותר.</p>
    </div>
  )
}
