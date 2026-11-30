import { useMemo, useState } from 'react'
import { CheckCircle2, ExternalLink, Loader2, Mail, RefreshCw, Wand2 } from 'lucide-react'
import { apiFetch } from '../../utils/backend'
import { Badge, LoadingState, cardClass, formatDate, inputClass, primaryButton, secondaryButton, useAdminData } from './shared'

interface LinkCheck {
  id: string
  package_id: string
  package_name: string
  category: string
  item_name: string
  url: string
  status: 'ok' | 'broken' | 'unverified'
  http_status: number | null
  problem: string
  first_failed_at: string | null
  last_checked_at: string | null
  handled_at: string | null
}

interface Run {
  started_at: string
  finished_at: string | null
  total_links: number
  checked_links: number
  ok_count: number
  broken_count: number
  unverified_count: number
  report_sent_at: string | null
}

interface LinksResponse {
  links: LinkCheck[]
  counts: { ok: number; broken: number; unverified: number; total: number }
  lastRun: Run | null
  activeRun: Run | null
  scraping?: ScrapingUsage
}

interface ScrapingUsage {
  state: 'ok' | 'no_credits' | 'invalid_key' | 'not_configured' | 'unreachable'
  remaining?: number
  max?: number
  renewalDate?: string | null
}

/** ScrapingBee account status: AliExpress links can only be checked through it. */
function ScrapingStatus({ usage }: { usage: ScrapingUsage }) {
  const bad = usage.state !== 'ok'
  const text =
    usage.state === 'ok'
      ? `שירות הסריקה (ScrapingBee) פעיל: נותרו ${usage.remaining?.toLocaleString('he-IL')} קרדיטים מתוך ${usage.max?.toLocaleString('he-IL')}` +
        (usage.renewalDate ? ` · מתחדש ב־${new Date(usage.renewalDate).toLocaleDateString('he-IL')}` : '')
      : usage.state === 'no_credits'
        ? 'נגמרו הקרדיטים בשירות הסריקה (ScrapingBee) — בלעדיהם אי אפשר לבדוק קישורי AliExpress. יש להוסיף קרדיטים או לשדרג את החבילה בחשבון ScrapingBee.'
        : usage.state === 'invalid_key'
          ? 'מפתח שירות הסריקה (ScrapingBee) בשרת אינו תקין — יש לעדכן את SCRAPINGBEE_API_KEY ב-Vercel.'
          : usage.state === 'not_configured'
            ? 'שירות הסריקה (ScrapingBee) לא מוגדר בשרת — בלעדיו אי אפשר לבדוק קישורי AliExpress.'
            : 'לא הצלחנו לבדוק את מצב שירות הסריקה כרגע.'
  return (
    <p className={`rounded-sm border px-3 py-2 text-xs ${bad ? 'border-[#F0D6D3] bg-[#FCF2F1] text-[#A05A5A]' : 'border-[#DCE4D2] bg-[#F3F6EE] text-[#55634A]'}`}>
      {text}
    </p>
  )
}

const statusInfo = {
  ok: { label: 'תקין', tone: 'ok' },
  broken: { label: 'שבור', tone: 'bad' },
  unverified: { label: 'לא ניתן לאמת', tone: 'warn' },
} as const

interface Suggestion {
  url: string
  source: 'other-package' | 'variant' | 'search'
  sourceLabel: string
  title: string
  verified: boolean
}

interface Diagnosis {
  direct: { status: number | null; blocked?: boolean; error?: string }
  scraping: 'not needed' | { ok: boolean; reason: string; attempts: { mode: string; status: number | null; reason: string }[] }
  result: { status: 'ok' | 'broken' | 'unverified'; problem: string }
  ms: number
}

/** Step-by-step answer to "why can't this link be verified?". */
function DiagnosisBox({ diagnosis, onClose }: { diagnosis: Diagnosis; onClose: () => void }) {
  const { direct, scraping, result } = diagnosis
  const steps: { label: string; ok: boolean; text: string }[] = [
    {
      label: 'פנייה ישירה לאתר הספק',
      ok: direct.status !== null && direct.status < 400 && !direct.blocked,
      text: direct.error ? `לא התחבר (${direct.error})` : direct.blocked ? `האתר החזיר דף חסימה (HTTP ${direct.status})` : `HTTP ${direct.status}`,
    },
  ]
  if (scraping !== 'not needed') {
    steps.push({
      label: 'שירות הסריקה (ScrapingBee)',
      ok: scraping.ok,
      text: scraping.ok
        ? 'הצליח לקרוא את הדף'
        : `${scraping.reason}${scraping.attempts.length ? ` · ניסיונות: ${scraping.attempts.map((a) => `${a.mode === 'stealth' ? 'מצב חמקן' : 'רגיל'} ${a.status ?? ''} ${a.reason}`.trim()).join(' / ')}` : ''}`,
    })
  }
  return (
    <div className="mt-2 rounded-sm border border-[#E8DED2] bg-[#FBF9F6] p-3 text-xs">
      <div className="mb-2 flex items-center justify-between">
        <p className="font-medium text-[#3C3834]">אבחון ({Math.round(diagnosis.ms / 1000)} שניות)</p>
        <button type="button" onClick={onClose} className="text-[#8B8B8B] hover:text-[#3C3834]">סגירה</button>
      </div>
      <ol className="space-y-1">
        {steps.map((step) => (
          <li key={step.label} className={step.ok ? 'text-[#4F6B47]' : 'text-[#A05A5A]'}>
            {step.ok ? '✓' : '✗'} {step.label}: <span className="text-[#5F574F]">{step.text}</span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-[#3C3834]">
        תוצאה: <b>{statusInfo[result.status].label}</b>
        {result.problem ? ` — ${result.problem}` : ''}
      </p>
    </div>
  )
}

function LinkRow({ link, onChanged }: { link: LinkCheck; onChanged: () => void }) {
  const [replacing, setReplacing] = useState(false)
  const [newUrl, setNewUrl] = useState('')
  const [everywhere, setEverywhere] = useState(true)
  const [busy, setBusy] = useState(false)
  const [suggestions, setSuggestions] = useState<Suggestion[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [diagnosis, setDiagnosis] = useState<Diagnosis | null>(null)
  const [diagnosing, setDiagnosing] = useState(false)

  const diagnose = async () => {
    setDiagnosing(true)
    try {
      setDiagnosis(await apiFetch<Diagnosis>(`/api/admin/links/diagnose?url=${encodeURIComponent(link.url)}`))
    } catch (err) {
      alert(err instanceof Error ? err.message : 'האבחון נכשל')
    } finally {
      setDiagnosing(false)
    }
  }

  const run = async (path: string, body: unknown = {}) => {
    setBusy(true)
    try {
      await apiFetch(`/api/admin/links/${link.id}/${path}`, { body })
      onChanged()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'הפעולה נכשלה')
    } finally {
      setBusy(false)
    }
  }

  const findSuggestions = async () => {
    setSearching(true)
    try {
      const result = await apiFetch<{ suggestions: Suggestion[] }>(`/api/admin/links/${link.id}/suggestions`)
      setSuggestions(result.suggestions)
    } catch (err) {
      alert(err instanceof Error ? err.message : 'החיפוש נכשל')
    } finally {
      setSearching(false)
    }
  }

  return (
    <div className="border-b border-[#F1ECE5] py-3 text-sm last:border-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Badge tone={statusInfo[link.status].tone}>{statusInfo[link.status].label}</Badge>
        {link.handled_at && <Badge>סומן כטופל</Badge>}
        <span className="text-[#3C3834]">{link.item_name || 'פריט ללא שם'}</span>
        <span className="text-xs text-[#8B8B8B]">
          {link.package_name} · {link.category}
        </span>
        <a href={link.url} target="_blank" rel="noreferrer" className="text-[#8B7340]" aria-label="פתיחת הקישור">
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>
      {link.status !== 'ok' && (
        <p className="mt-1 text-xs text-[#6B6B6B]">
          {link.problem}
          {link.http_status ? ` (HTTP ${link.http_status})` : ''}
          {link.first_failed_at ? ` · נכשל לראשונה ב־${formatDate(link.first_failed_at)}` : ''}
          {link.last_checked_at ? ` · נבדק ב־${formatDate(link.last_checked_at)}` : ''}
        </p>
      )}
      {link.status !== 'ok' && (
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className={primaryButton} disabled={searching || busy} onClick={findSuggestions}>
            {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
            {searching ? 'מחפשת קישור שעובד...' : 'מצאי קישור חלופי'}
          </button>
          <button type="button" className={secondaryButton} onClick={() => setReplacing(!replacing)}>
            החלפה ידנית
          </button>
          <button type="button" className={secondaryButton} disabled={busy} onClick={() => run('recheck')}>
            בדיקה חוזרת
          </button>
          {link.status === 'unverified' && (
            <button type="button" className={secondaryButton} disabled={diagnosing} onClick={diagnose}>
              {diagnosing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              {diagnosing ? 'בודקת...' : 'למה לא ניתן לאמת?'}
            </button>
          )}
          <button type="button" className={secondaryButton} disabled={busy} onClick={() => run('handled', { handled: !link.handled_at })}>
            <CheckCircle2 className="h-3.5 w-3.5" /> {link.handled_at ? 'ביטול סימון' : 'סימון כטופל'}
          </button>
        </div>
      )}
      {diagnosis && <DiagnosisBox diagnosis={diagnosis} onClose={() => setDiagnosis(null)} />}
      {suggestions && (
        <div className="mt-2 rounded-sm border border-[#E8DED2] bg-[#FBF9F6] p-3">
          {suggestions.length === 0 ? (
            <p className="text-xs text-[#6B6B6B]">
              לא נמצא קישור חלופי שעובד. אפשר להדביק קישור ידנית, או להגדיר SCRAPINGBEE_API_KEY בשרת כדי לאפשר חיפוש באתר הספק.
            </p>
          ) : (
            <ul className="space-y-2">
              {suggestions.map((suggestion) => (
                <li key={suggestion.url} className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge tone={suggestion.verified ? 'ok' : 'warn'}>{suggestion.verified ? 'נבדק ועובד' : 'לא ניתן לאמת'}</Badge>
                  <span className="text-[#6B6B6B]">{suggestion.sourceLabel}</span>
                  {suggestion.title && <span className="text-[#3C3834]">{suggestion.title}</span>}
                  <a href={suggestion.url} target="_blank" rel="noreferrer" dir="ltr" className="max-w-[16rem] truncate text-[#8B7340]">
                    {suggestion.url}
                  </a>
                  <button
                    type="button"
                    className={secondaryButton}
                    disabled={busy}
                    onClick={() => run('replace', { url: suggestion.url, everywhere: true })}
                  >
                    החלפה בכל החבילות
                  </button>
                  <button
                    type="button"
                    className={secondaryButton}
                    disabled={busy}
                    onClick={() => run('replace', { url: suggestion.url })}
                  >
                    החלפה בחבילה הזו בלבד
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {replacing && (
        <div className="mt-2 space-y-2">
          <div className="flex gap-2">
            <input className={inputClass} dir="ltr" placeholder="https://..." value={newUrl} onChange={(e) => setNewUrl(e.target.value)} />
            <button
              type="button"
              className={primaryButton}
              disabled={busy || !newUrl.trim()}
              onClick={() => run('replace', { url: newUrl.trim(), everywhere }).then(() => setReplacing(false))}
            >
              שמירה
            </button>
          </div>
          <label className="flex items-center gap-2 text-xs text-[#6B6B6B]">
            <input type="checkbox" checked={everywhere} onChange={(e) => setEverywhere(e.target.checked)} />
            להחליף בכל החבילות שמשתמשות בקישור הזה
          </label>
        </div>
      )}
    </div>
  )
}

export function LinksTab() {
  const { data, loading, error, reload } = useAdminData<LinksResponse>('/api/admin/links')
  const [filter, setFilter] = useState<'problems' | 'all' | 'broken' | 'unverified'>('problems')
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState('')

  const runCheck = async () => {
    setRunning(true)
    try {
      for (let i = 0; i < 50; i += 1) {
        const result = await apiFetch<{ run: Run; remaining: number }>('/api/admin/links/run', { body: {} })
        setProgress(`נבדקו ${result.run.checked_links} מתוך ${result.run.total_links}`)
        if (result.remaining === 0) break
      }
      await reload()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'הבדיקה נכשלה')
    } finally {
      setRunning(false)
      setProgress('')
    }
  }

  const [fixing, setFixing] = useState(false)

  const autoFix = async () => {
    if (
      !confirm(
        'לתקן אוטומטית? המערכת תנסה צורה נקייה של אותו קישור (בלי פרמטרי מעקב, בכתובת הרשמית של המוצר) ותחליף רק אם היא נפתחת. קישורים אחרים לא ייגעו — אותם אפשר לתקן עם "מצאי קישור חלופי".',
      )
    )
      return
    setFixing(true)
    const attempted: string[] = []
    let fixedCount = 0
    try {
      for (let i = 0; i < 20; i += 1) {
        const result = await apiFetch<{ fixed: unknown[]; attempted: string[]; remaining: number }>(
          '/api/admin/links/auto-fix',
          { body: { exclude: attempted } },
        )
        attempted.push(...result.attempted)
        fixedCount += result.fixed.length
        setProgress(`תוקנו ${fixedCount} קישורים`)
        if (result.remaining === 0) break
      }
      await reload()
      alert(
        fixedCount > 0
          ? `תוקנו ${fixedCount} קישורים. את השאר אפשר לתקן עם "מצאי קישור חלופי".`
          : 'אף קישור לא נפתח בצורה נקייה. אפשר להשתמש ב"מצאי קישור חלופי" בכל שורה.',
      )
    } catch (err) {
      alert(err instanceof Error ? err.message : 'התיקון נכשל')
    } finally {
      setFixing(false)
      setProgress('')
    }
  }

  const sendReport = async () => {
    try {
      const result = await apiFetch<{ sent: boolean; reason?: string }>('/api/admin/links/report', { body: {} })
      alert(result.sent ? 'הדוח נשלח' : `הדוח לא נשלח: ${result.reason}`)
    } catch (err) {
      alert(err instanceof Error ? err.message : 'השליחה נכשלה')
    }
  }

  const links = useMemo(() => {
    const all = data?.links || []
    if (filter === 'all') return all
    if (filter === 'problems') return all.filter((l) => l.status !== 'ok')
    return all.filter((l) => l.status === filter)
  }, [data, filter])

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-light text-[#4A4A4A]">ניטור קישורי מוצרים</h2>
          <p className="text-xs text-[#8B8B8B]">
            סריקה אוטומטית פעם בשבוע ודוח במייל. קישור מסומן כשבור רק אחרי בדיקה חוזרת; חסימות של אתר הספק מסומנות "לא ניתן לאמת".
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={runCheck} disabled={running} className={primaryButton}>
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            {running ? progress || 'בודקת...' : 'בדיקה עכשיו'}
          </button>
          <button
            type="button"
            onClick={autoFix}
            disabled={fixing || running || !data || data.counts.broken === 0}
            className={secondaryButton}
          >
            {fixing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
            {fixing ? progress || 'מתקנת...' : 'תיקון אוטומטי'}
          </button>
          <button type="button" onClick={sendReport} className={secondaryButton}>
            <Mail className="h-4 w-4" /> שליחת דוח
          </button>
        </div>
      </div>

      <LoadingState loading={loading} error={error}>
        {data && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Count label="סה״כ קישורים" value={data.counts.total} />
              <Count label="תקינים" value={data.counts.ok} />
              <Count label="שבורים" value={data.counts.broken} highlight />
              <Count label="לא ניתן לאמת" value={data.counts.unverified} />
            </div>
            {data.scraping && <ScrapingStatus usage={data.scraping} />}
            {data.counts.total > 0 && data.counts.unverified / data.counts.total > 0.4 && (
              <div className="rounded-sm border border-[#E9D3A8] bg-[#FBF4E6] p-3 text-sm text-[#6B5226]">
                <p className="font-medium">רוב הקישורים מסומנים "לא ניתן לאמת"</p>
                <p className="mt-1 text-xs leading-5">
                  אתרים כמו AliExpress חוסמים בדיקות אוטומטיות ומחזירים דף אימות (captcha) במקום דף המוצר, ולכן אי אפשר לדעת אם
                  המוצר עדיין קיים. הבדיקה עוברת דרך שירות הסריקה ScrapingBee כשהוא מוגדר. לחצו "למה לא ניתן לאמת?" ליד קישור כדי
                  לראות בדיוק מה קרה בכל שלב — למשל אם נגמרו הקרדיטים בשירות.
                </p>
              </div>
            )}
            <p className="text-xs text-[#8B8B8B]">
              בדיקה אחרונה: {data.lastRun ? formatDate(data.lastRun.finished_at) : 'עדיין לא בוצעה'}
              {data.activeRun ? ` · בדיקה בתהליך (${data.activeRun.checked_links}/${data.activeRun.total_links})` : ''}
            </p>
            <div className="flex gap-2 text-sm">
              {(
                [
                  ['problems', 'דורשים טיפול'],
                  ['broken', 'שבורים'],
                  ['unverified', 'לא ניתן לאמת'],
                  ['all', 'הכל'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`rounded-full px-3 py-1 ${filter === key ? 'bg-[#3F3A36] text-white' : 'bg-[#F3EEE8] text-[#4A4A4A]'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className={cardClass}>
              {links.length === 0 ? (
                <p className="text-sm text-[#A39A8F]">{filter === 'problems' ? 'אין קישורים שדורשים טיפול 🎉' : 'אין קישורים'}</p>
              ) : (
                links.map((link) => <LinkRow key={link.id} link={link} onChanged={reload} />)
              )}
            </div>
          </>
        )}
      </LoadingState>
    </div>
  )
}

function Count({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className={`rounded-sm border border-[#E8DED2] p-3 ${highlight && value > 0 ? 'bg-[#FCEDED]' : 'bg-white'}`}>
      <p className="text-xs text-[#8B8B8B]">{label}</p>
      <p className="text-2xl font-light text-[#3C3834]">{value}</p>
    </div>
  )
}
