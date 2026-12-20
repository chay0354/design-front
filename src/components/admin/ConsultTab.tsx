import { useEffect, useMemo, useState } from 'react'
import { CalendarCheck, CalendarX, Loader2, Plus, Power, Trash2, Unplug } from 'lucide-react'
import { apiFetch } from '../../utils/backend'
import { cardClass, inputClass, labelClass, primaryButton, secondaryButton } from './shared'

interface Window {
  from: string
  to: string
}
interface Designer {
  id: string
  name: string
  email: string
  active: boolean
}
interface ConsultSettings {
  enabled: boolean
  price: number
  meetingMinutes: number
  slotMinutes: number
  eligibilityDays: number
  minNoticeHours: number
  horizonDays: number
  maxPerDay: number
  rescheduleHours: number
  holdMinutes: number
  weekly: Record<string, Window[]>
  blocked: { date: string; note: string }[]
  designers: Designer[]
}
interface GoogleStatus {
  configured: boolean
  connected: boolean
  email: string
  connectedAt: string | null
}
interface Slot {
  start: string
  day: string
  time: string
}

const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']

const NUMBERS: { key: keyof ConsultSettings; label: string; unit: string }[] = [
  { key: 'price', label: 'מחיר הייעוץ', unit: '₪ כולל מע״מ' },
  { key: 'meetingMinutes', label: 'משך הפגישה (מוצג ללקוח)', unit: 'דקות' },
  { key: 'slotMinutes', label: 'שריון ביומן לכל פגישה', unit: 'דקות' },
  { key: 'eligibilityDays', label: 'תקופת זכאות מרכישת החבילה', unit: 'ימים' },
  { key: 'minNoticeHours', label: 'מינימום זמן לקביעה מראש', unit: 'שעות' },
  { key: 'horizonDays', label: 'כמה זמן קדימה אפשר לקבוע', unit: 'ימים' },
  { key: 'maxPerDay', label: 'מקסימום פגישות ביום', unit: 'פגישות' },
  { key: 'rescheduleHours', label: 'שינוי מועד עצמאי עד', unit: 'שעות לפני' },
]

/** Admin › ייעוץ אישי: master switch, Google Calendar connection, prices, availability, designers. */
export function ConsultTab() {
  const [settings, setSettings] = useState<ConsultSettings | null>(null)
  const [savedJson, setSavedJson] = useState('')
  const [google, setGoogle] = useState<GoogleStatus | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState('')
  const [slots, setSlots] = useState<{ slots: Slot[]; calendar: string } | null>(null)
  const [newBlocked, setNewBlocked] = useState({ date: '', note: '' })

  const load = async () => {
    const data = await apiFetch<{ settings: ConsultSettings; google: GoogleStatus }>('/api/admin/consult/settings')
    setSettings(data.settings)
    setSavedJson(JSON.stringify(data.settings))
    setGoogle(data.google)
  }
  useEffect(() => {
    load().catch((err) => setMessage(err instanceof Error ? err.message : 'הטעינה נכשלה'))
    // Back from Google's consent screen: ?google=connected:<email> | denied | expired | failed
    const back = new URLSearchParams(window.location.search).get('google')
    if (back) {
      setMessage(
        back.startsWith('connected')
          ? `היומן חובר ✓ ${back.split(':')[1] || ''}`
          : back === 'denied'
            ? 'החיבור בוטל בגוגל'
            : back === 'expired'
              ? 'הקישור לחיבור פג — נסו שוב'
              : 'החיבור נכשל — נסו שוב',
      )
    }
  }, [])

  const dirty = Boolean(settings) && JSON.stringify(settings) !== savedJson
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const set = (partial: Partial<ConsultSettings>) => setSettings((s) => (s ? { ...s, ...partial } : s))

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key)
    setMessage('')
    try {
      await fn()
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'הפעולה נכשלה')
    } finally {
      setBusy('')
    }
  }

  const save = (next = settings) =>
    run('save', async () => {
      if (!next) return
      const before = settings
      const { settings: stored } = await apiFetch<{ settings: ConsultSettings }>('/api/admin/consult/settings', { method: 'PUT', body: next })
      // A save response (including the automatic service toggle) must not
      // overwrite edits to another field made while that request was pending.
      setSettings((current) => {
        if (!current || !before || current === before) return stored
        const edits = Object.fromEntries(Object.entries(current).filter(([key, value]) => value !== before[key as keyof ConsultSettings]))
        return { ...stored, ...edits }
      })
      setSavedJson(JSON.stringify(stored))
      setMessage('נשמר ✓')
    })

  const toggleService = () => {
    if (!settings) return
    const next = { ...settings, enabled: !settings.enabled }
    const text = next.enabled
      ? 'להפעיל את שירות הייעוץ? הוא יופיע בכל המקומות באתר.'
      : 'להשבית את שירות הייעוץ? כל האזכורים וההצעות ייעלמו מהאתר. פגישות שכבר נרכשו ימשיכו כרגיל.'
    if (!confirm(text)) return
    void save(next)
  }

  const connect = () =>
    run('connect', async () => {
      const { url } = await apiFetch<{ url: string }>('/api/admin/google/connect-url')
      window.location.href = url
    })

  const byDay = useMemo(() => {
    const map = new Map<string, Slot[]>()
    for (const s of slots?.slots ?? []) map.set(s.day, [...(map.get(s.day) ?? []), s])
    return [...map.entries()].slice(0, 10)
  }, [slots])

  if (!settings) {
    return <p className="text-sm text-[#6F6A64]">{message || 'טוען…'}</p>
  }

  const updateWindow = (day: number, index: number, partial: Partial<Window>) =>
    set({ weekly: { ...settings.weekly, [day]: (settings.weekly[day] ?? []).map((w, i) => (i === index ? { ...w, ...partial } : w)) } })

  return (
    <div className="space-y-4" data-consult-tab>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-2xl font-light text-[#3C3834]">ייעוץ אישי</h3>
          <p className="mt-1 text-sm text-[#6F6A64]">פגישת וידאו עם מעצבת, נקבעת ביומן Google עם קישור Meet. כאן מגדירים את השירות, הזמינות והמעצבות.</p>
        </div>
        {message && <p className="rounded-sm bg-[#F3EDE5] px-3 py-1.5 text-sm text-[#3C3834]">{message}</p>}
      </header>

      {/* Master switch */}
      <div className={`${cardClass} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <p className="text-base font-medium text-[#3C3834]">שירות ייעוץ אישי | {settings.enabled ? 'פעיל' : 'לא פעיל'}</p>
          <p className="text-xs text-[#6F6A64]">בהשבתה, כל האזכורים וההצעות לרכישה נעלמים מהאתר. פגישות שכבר נרכשו ממשיכות כרגיל.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={settings.enabled}
          disabled={busy === 'save'}
          onClick={toggleService}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm ${settings.enabled ? 'bg-[#55634A] text-white' : 'bg-[#E3DED4] text-[#5A544E]'}`}
        >
          <Power className="h-4 w-4" /> {settings.enabled ? 'פעיל' : 'כבוי'}
        </button>
      </div>

      {/* Google */}
      <div className={cardClass} data-google-card>
        <h4 className="mb-1 text-base font-medium text-[#3C3834]">יומן Google</h4>
        {!google?.configured ? (
          <p className="text-sm text-[#A05A5A]">מפתחות Google לא מוגדרים בשרת (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET ב-Vercel).</p>
        ) : google.connected ? (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="inline-flex items-center gap-1.5 text-[#55634A]">
              <CalendarCheck className="h-4 w-4" /> מחובר: <b dir="ltr">{google.email || 'חשבון Google'}</b>
            </span>
            <button
              type="button"
              className={secondaryButton}
              disabled={Boolean(busy)}
              onClick={() =>
                run('test', async () => {
                  const r = await apiFetch<{ busyCount: number }>('/api/admin/google/test', { body: {} })
                  setMessage(`החיבור עובד ✓ — ${r.busyCount} אירועים תפוסים בשבוע הקרוב`)
                })
              }
            >
              {busy === 'test' ? <Loader2 className="h-4 w-4 animate-spin" /> : null} בדיקת חיבור
            </button>
            <button
              type="button"
              className="inline-flex items-center gap-1 text-xs text-[#A05A5A] hover:underline"
              onClick={() =>
                confirm('לנתק את היומן? פגישות חדשות לא ייקבעו עד שיחובר שוב.') &&
                run('disconnect', async () => setGoogle(await apiFetch<GoogleStatus>('/api/admin/google/disconnect', { body: {} })))
              }
            >
              <Unplug className="h-3.5 w-3.5" /> ניתוק
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="inline-flex items-center gap-1.5 text-[#8B6A2B]">
              <CalendarX className="h-4 w-4" /> עדיין לא מחובר
            </span>
            <button type="button" className={primaryButton} disabled={busy === 'connect'} onClick={connect}>
              {busy === 'connect' ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarCheck className="h-4 w-4" />} חיבור יומן Google
            </button>
            <span className="text-xs text-[#6F6A64]">מתחברים עם meet@ ומאשרים — פעם אחת.</span>
          </div>
        )}
      </div>

      {/* Numbers */}
      <div className={cardClass}>
        <h4 className="mb-3 text-base font-medium text-[#3C3834]">הגדרות השירות</h4>
        <div className="grid gap-3 sm:grid-cols-2">
          {NUMBERS.map(({ key, label, unit }) => (
            <label key={key}>
              <span className={labelClass}>{label}</span>
              <span className="flex items-center gap-2">
                <input
                  type="number"
                  inputMode="numeric"
                  className={`${inputClass} w-28`}
                  value={settings[key] as number}
                  onChange={(e) => set({ [key]: Number(e.target.value) } as Partial<ConsultSettings>)}
                  aria-label={label}
                />
                <span className="text-xs text-[#6F6A64]">{unit}</span>
              </span>
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-[#6F6A64]">שינוי מחיר או הגדרה לא משנה פגישות שכבר נרכשו.</p>
      </div>

      {/* Weekly availability */}
      <div className={cardClass} data-weekly>
        <h4 className="mb-1 text-base font-medium text-[#3C3834]">זמינות שבועית</h4>
        <p className="mb-3 text-xs text-[#6F6A64]">שעות שבהן אפשר לקבוע פגישות (שעון ישראל). כל פגישה משריינת {settings.slotMinutes} דקות. שעות שתפוסות ביומן Google לא יוצעו.</p>
        <div className="space-y-2">
          {DAYS.map((name, day) => (
            <div key={day} className="flex flex-wrap items-center gap-2 border-b border-[#F1ECE5] pb-2 last:border-0">
              <span className="w-14 text-sm text-[#3C3834]">{name}</span>
              {(settings.weekly[day] ?? []).length === 0 && <span className="text-xs text-[#8C8177]">לא זמין</span>}
              {(settings.weekly[day] ?? []).map((w, i) => (
                <span key={i} className="inline-flex items-center gap-1 rounded-sm bg-[#F9F7F4] px-2 py-1" dir="ltr">
                  <input type="time" step={1800} className="rounded-sm border border-[#E8DED2] px-1 text-sm" value={w.from} onChange={(e) => updateWindow(day, i, { from: e.target.value })} aria-label={`${name} מ`} />
                  –
                  <input type="time" step={1800} className="rounded-sm border border-[#E8DED2] px-1 text-sm" value={w.to} onChange={(e) => updateWindow(day, i, { to: e.target.value })} aria-label={`${name} עד`} />
                  <button type="button" aria-label="הסרת שעות" onClick={() => set({ weekly: { ...settings.weekly, [day]: settings.weekly[day].filter((_, x) => x !== i) } })}>
                    <Trash2 className="h-3.5 w-3.5 text-[#A05A5A]" />
                  </button>
                </span>
              ))}
              <button
                type="button"
                className="inline-flex items-center gap-1 text-xs text-[#8B7340] hover:underline"
                onClick={() => set({ weekly: { ...settings.weekly, [day]: [...(settings.weekly[day] ?? []), { from: '10:00', to: '12:00' }] } })}
              >
                <Plus className="h-3 w-3" /> שעות
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Blocked dates */}
      <div className={cardClass}>
        <h4 className="mb-1 text-base font-medium text-[#3C3834]">חופשות, חגים וימים חסומים</h4>
        <div className="mb-2 flex flex-wrap items-end gap-2">
          <input type="date" className={`${inputClass} w-44`} value={newBlocked.date} onChange={(e) => setNewBlocked({ ...newBlocked, date: e.target.value })} aria-label="תאריך חסום" />
          <input className={`${inputClass} w-48`} placeholder="הערה (לא חובה)" value={newBlocked.note} onChange={(e) => setNewBlocked({ ...newBlocked, note: e.target.value })} />
          <button
            type="button"
            className={secondaryButton}
            disabled={!newBlocked.date}
            onClick={() => {
              set({ blocked: [...settings.blocked.filter((b) => b.date !== newBlocked.date), newBlocked].sort((a, b) => a.date.localeCompare(b.date)) })
              setNewBlocked({ date: '', note: '' })
            }}
          >
            <Plus className="h-3.5 w-3.5" /> חסימה
          </button>
        </div>
        {settings.blocked.length === 0 ? (
          <p className="text-xs text-[#8C8177]">אין ימים חסומים.</p>
        ) : (
          <ul className="flex flex-wrap gap-2 text-sm">
            {settings.blocked.map((b) => (
              <li key={b.date} className="inline-flex items-center gap-1.5 rounded-full bg-[#F3EDE5] px-3 py-1">
                <span dir="ltr">{b.date}</span>
                {b.note && <span className="text-xs text-[#6F6A64]">{b.note}</span>}
                <button type="button" aria-label="הסרת חסימה" onClick={() => set({ blocked: settings.blocked.filter((x) => x.date !== b.date) })}>
                  <Trash2 className="h-3 w-3 text-[#A05A5A]" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Designers */}
      <div className={cardClass}>
        <h4 className="mb-1 text-base font-medium text-[#3C3834]">מעצבות</h4>
        <p className="mb-3 text-xs text-[#6F6A64]">כל מעצבת מזוהה לפי המייל שלה ומקבלת הזמנה לכל פגישה שמשויכת אליה.</p>
        <div className="space-y-2">
          {settings.designers.map((d, i) => (
            <div key={d.id} className="flex flex-wrap items-center gap-2">
              <input className={`${inputClass} w-40`} placeholder="שם" value={d.name} onChange={(e) => set({ designers: settings.designers.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
              <input className={`${inputClass} w-56 text-left`} dir="ltr" placeholder="name@petite-dreams.com" value={d.email} onChange={(e) => set({ designers: settings.designers.map((x, j) => (j === i ? { ...x, email: e.target.value } : x)) })} />
              <label className="flex items-center gap-1 text-xs text-[#5A544E]">
                <input type="checkbox" checked={d.active} onChange={(e) => set({ designers: settings.designers.map((x, j) => (j === i ? { ...x, active: e.target.checked } : x)) })} /> פעילה
              </label>
              <button type="button" aria-label="הסרת מעצבת" onClick={() => set({ designers: settings.designers.filter((_, j) => j !== i) })}>
                <Trash2 className="h-3.5 w-3.5 text-[#A05A5A]" />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="inline-flex items-center gap-1 text-xs text-[#8B7340] hover:underline"
            onClick={() => set({ designers: [...settings.designers, { id: `d${Date.now().toString(36)}`, name: '', email: '', active: true }] })}
          >
            <Plus className="h-3 w-3" /> הוספת מעצבת
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={primaryButton} disabled={busy === 'save' || !dirty} onClick={() => void save()}>
          {busy === 'save' ? <Loader2 className="h-4 w-4 animate-spin" /> : null} שמירת ההגדרות
        </button>
        {dirty && <span className="text-xs text-[#8B6A2B]">יש שינויים שלא נשמרו</span>}
        <button
          type="button"
          className={secondaryButton}
          disabled={Boolean(busy) || dirty}
          title={dirty ? 'שמרו קודם' : ''}
          onClick={() => run('slots', async () => setSlots(await apiFetch('/api/admin/consult/slots')))}
        >
          {busy === 'slots' ? <Loader2 className="h-4 w-4 animate-spin" /> : null} תצוגת המועדים הפנויים
        </button>
      </div>

      {slots && (
        <div className={cardClass} data-slots-preview>
          <h4 className="mb-1 text-base font-medium text-[#3C3834]">המועדים שהלקוחות יראו עכשיו</h4>
          <p className="mb-2 text-xs text-[#6F6A64]">
            {slots.calendar === 'checked' ? 'כולל בדיקה מול יומן Google ✓' : slots.calendar === 'not-connected' ? 'היומן לא מחובר — לא נבדקו אירועים תפוסים' : `בדיקת היומן נכשלה: ${slots.calendar}`}
          </p>
          {byDay.length === 0 ? (
            <p className="text-sm text-[#3C3834]">כרגע אין מועדים פנויים לפגישות ייעוץ. ניתן לבדוק שוב בהמשך.</p>
          ) : (
            <div className="space-y-1.5 text-sm">
              {byDay.map(([day, list]) => (
                <div key={day} className="flex flex-wrap items-baseline gap-2">
                  <span className="w-28 text-[#5A544E]">
                    {new Date(`${day}T12:00:00Z`).toLocaleDateString('he-IL', { weekday: 'short', day: 'numeric', month: 'numeric' })}
                  </span>
                  {list.map((s) => (
                    <span key={s.start} className="rounded-full bg-[#F3EDE5] px-2 py-0.5 text-xs" dir="ltr">
                      {s.time}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
