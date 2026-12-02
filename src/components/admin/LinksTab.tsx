import { useMemo, useState } from 'react'
import { CheckCircle2, ChevronDown, ChevronUp, ExternalLink, Loader2, Mail, RefreshCw, Wand2 } from 'lucide-react'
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
  /** Paid purchases of the package (or theme) the row belongs to. */
  purchases?: number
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
  image?: string
  matchScore?: number | null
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

/** One product link and every package that uses it. */
interface LinkGroup {
  url: string
  /** The row used for actions; any row works, actions apply to the link everywhere. */
  rep: LinkCheck
  rows: LinkCheck[]
  status: LinkCheck['status']
  itemNames: string[]
  handled: boolean
  /** Purchases of all the packages that use the link. */
  purchases: number
}

/** Site and product path only — tracking parameters (spm, algo…) are noise to a person. */
function readableUrl(url: string) {
  try {
    const parsed = new URL(url)
    return `${parsed.hostname.replace(/^www\./, '')}${decodeURIComponent(parsed.pathname)}`.replace(/\/$/, '')
  } catch {
    return url
  }
}

const STATUS_RANK: Record<LinkCheck['status'], number> = { broken: 3, unverified: 2, ok: 1 }

/** "אזל מהמלאי": the page opens but the product cannot be bought — shown apart from dead links. */
const isOutOfStock = (link: { status: string; problem?: string | null }) => link.status === 'broken' && /אזל מהמלאי/.test(link.problem ?? '')

/**
 * Handling order: broken in bought packages, out of stock in bought packages,
 * broken, out of stock, cannot verify, then working links.
 */
function priorityOf(group: { status: LinkCheck['status']; purchases: number; rep: LinkCheck }) {
  const bought = group.purchases > 0
  if (group.status === 'broken' && !isOutOfStock(group.rep)) return bought ? 0 : 2
  if (group.status === 'broken') return bought ? 1 : 3
  if (group.status === 'unverified') return 4
  return 5
}

function groupByUrl(links: LinkCheck[]): LinkGroup[] {
  const map = new Map<string, LinkCheck[]>()
  for (const link of links) {
    if (!map.has(link.url)) map.set(link.url, [])
    map.get(link.url)!.push(link)
  }
  return [...map.entries()]
    .map(([url, rows]) => {
      const rep = rows.reduce((worst, row) => (STATUS_RANK[row.status] > STATUS_RANK[worst.status] ? row : worst), rows[0])
      return {
        url,
        rep,
        rows: [...rows].sort((a, b) => a.package_name.localeCompare(b.package_name, 'he')),
        status: rep.status,
        itemNames: [...new Set(rows.map((r) => r.item_name).filter(Boolean))],
        handled: rows.every((r) => r.handled_at),
        purchases: rows.reduce((sum, r) => sum + (r.purchases ?? 0), 0),
      }
    })
    // Worst status first; among them, links in packages customers already bought.
    .sort((a, b) => priorityOf(a) - priorityOf(b) || b.purchases - a.purchases || b.rows.length - a.rows.length)
}

function LinkRow({ group, onChanged }: { group: LinkGroup; onChanged: () => void }) {
  const link = group.rep
  const [replacing, setReplacing] = useState(false)
  const [newUrl, setNewUrl] = useState('')
  // '' = every package that uses the link; otherwise the row id of one package.
  const [scope, setScope] = useState('')
  const [showPackages, setShowPackages] = useState(false)
  const [busy, setBusy] = useState(false)
  const [suggestions, setSuggestions] = useState<Suggestion[] | null>(null)
  const [original, setOriginal] = useState<{ name: string; image: string } | null>(null)

  /** Before replacing everywhere: what changes, where, and whether it is the same product. */
  const confirmReplace = (suggestion: Suggestion) => {
    const sameProduct = suggestion.source === 'variant'
    const where = group.rows.map((r) => r.package_name).slice(0, 8).join('\n• ')
    const more = group.rows.length > 8 ? `\nועוד ${group.rows.length - 8}` : ''
    return confirm(
      `${sameProduct ? 'עדכון קישור לאותו מוצר' : 'החלפה למוצר אחר — ודאו שהוא מתאים לעיצוב ולהדמיה'}\n\n` +
        `ישתנה ב-${group.rows.length} מקומות:\n• ${where}${more}\n\nהלקוחות שכבר רכשו יראו את הקישור החדש. הקישור החדש יומר אוטומטית לאפיליאייט.`,
    )
  }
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

  const run = async (path: string, body: unknown = {}, rowId = link.id) => {
    setBusy(true)
    try {
      await apiFetch(`/api/admin/links/${rowId}/${path}`, { body })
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
      const result = await apiFetch<{ suggestions: Suggestion[]; original?: { name: string; image: string } }>(`/api/admin/links/${link.id}/suggestions`)
      setSuggestions(result.suggestions)
      setOriginal(result.original ?? null)
    } catch (err) {
      alert(err instanceof Error ? err.message : 'החיפוש נכשל')
    } finally {
      setSearching(false)
    }
  }

  return (
    <div className="border-b border-[#F1ECE5] py-3 text-sm last:border-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {link.last_checked_at ? (
          isOutOfStock(link) ? <Badge tone="warn">אזל מהמלאי</Badge> : <Badge tone={statusInfo[group.status].tone}>{statusInfo[group.status].label}</Badge>
        ) : (
          <Badge>טרם נבדק</Badge>
        )}
        {group.handled && <Badge>סומן כטופל</Badge>}
        {group.purchases > 0 && group.status !== 'ok' && <Badge tone="bad">נרכש ע״י {group.purchases} לקוחות — דחוף</Badge>}
        <span className="font-medium text-[#3C3834]">{group.itemNames.join(' / ') || 'פריט ללא שם'}</span>
        <a href={group.url} target="_blank" rel="noreferrer" className="text-[#8B7340]" aria-label="פתיחת הקישור">
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
        <button
          type="button"
          onClick={() => setShowPackages((open) => !open)}
          className="inline-flex items-center gap-1 rounded-full bg-[#F3EEE8] px-2.5 py-0.5 text-xs text-[#5F574F] hover:bg-[#EAE2D8]"
        >
          {group.rows.length === 1 ? `בחבילה אחת: ${group.rows[0].package_name}` : `בשימוש ב-${group.rows.length} חבילות`}
          {group.rows.length > 1 && (showPackages ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />)}
        </button>
      </div>
      <p dir="ltr" className="mt-0.5 truncate text-right text-[11px] text-[#A39A8F]" title={group.url}>
        {readableUrl(group.url)}
      </p>
      {showPackages && group.rows.length > 1 && (
        <ul className="mt-2 grid gap-x-4 gap-y-0.5 rounded-sm bg-[#FBF9F6] p-2 text-xs text-[#5F574F] sm:grid-cols-2">
          {group.rows.map((row) => (
            <li key={row.id} className="truncate">
              {row.package_name} <span className="text-[#A39A8F]">· {row.category}</span>
            </li>
          ))}
        </ul>
      )}
      {link.status !== 'ok' && (
        <p className="mt-1 text-xs text-[#6B6B6B]">
          {link.problem ||
            (link.status === 'broken'
              ? 'הקישור לא נטען בבדיקה האחרונה'
              : 'הבדיקה האחרונה לא הצליחה לאמת את הקישור — לחצו "בדיקה חוזרת" או "למה לא ניתן לאמת?"')}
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
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            {busy ? 'בודקת לעומק...' : 'בדיקה חוזרת לעומק'}
          </button>
          <button
            type="button"
            className={secondaryButton}
            disabled={busy}
            title="פתחו את הקישור; אם המוצר מופיע ואפשר לקנות אותו — סמנו כתקין. בדיקות אוטומטיות שייחסמו בהמשך לא ישנו את הסימון, רק תקלה ברורה (מוצר שהוסר)."
            onClick={() => {
              if (confirm('פתחת את הקישור והמוצר זמין לרכישה? הקישור יסומן כתקין בכל החבילות שמשתמשות בו.')) run('verify')
            }}
          >
            <CheckCircle2 className="h-3.5 w-3.5" /> בדקתי בעצמי — תקין
          </button>
          {link.status === 'unverified' && (
            <button type="button" className={secondaryButton} disabled={diagnosing} onClick={diagnose}>
              {diagnosing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              {diagnosing ? 'בודקת...' : 'למה לא ניתן לאמת?'}
            </button>
          )}
          <button type="button" className={secondaryButton} disabled={busy} onClick={() => run('handled', { handled: !group.handled })}>
            <CheckCircle2 className="h-3.5 w-3.5" /> {group.handled ? 'ביטול סימון' : 'סימון כטופל'}
          </button>
        </div>
      )}
      {diagnosis && <DiagnosisBox diagnosis={diagnosis} onClose={() => setDiagnosis(null)} />}
      {suggestions && (
        <div className="mt-2 rounded-sm border border-[#E8DED2] bg-[#FBF9F6] p-3">
          {suggestions.length === 0 ? (
            <p className="text-xs text-[#6B6B6B]">
              לא נמצא מוצר חלופי שמתאים מספיק לעיצוב. עדיף להדביק קישור ידנית מאשר להחליף במוצר שלא מתאים.
            </p>
          ) : (
            <div className="space-y-2">
              {original && (
                <div className="flex items-center gap-2 text-xs text-[#6B6B6B]">
                  {original.image && <img src={original.image} alt="" className="h-14 w-14 rounded-sm border border-[#E8DED2] object-cover" />}
                  <span>
                    המוצר המקורי: <b className="text-[#3C3834]">{original.name}</b> — השוו לתמונות למטה לפני החלפה
                  </span>
                </div>
              )}
              <ul className="space-y-2">
                {suggestions.map((suggestion) => (
                  <li key={suggestion.url} className="flex flex-wrap items-center gap-2 rounded-sm border border-[#EFE8DF] bg-white p-2 text-xs">
                    {suggestion.image ? (
                      <img src={suggestion.image} alt="" className="h-14 w-14 rounded-sm border border-[#E8DED2] object-cover" />
                    ) : (
                      <span className="flex h-14 w-14 items-center justify-center rounded-sm bg-[#F3EEE8] text-[10px] text-[#8B8B8B]">{suggestion.source === 'variant' ? 'אותו מוצר' : 'אין תמונה'}</span>
                    )}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={suggestion.source === 'variant' ? 'ok' : 'warn'}>{suggestion.source === 'variant' ? 'אותו מוצר — קישור מתוקן' : 'מוצר אחר'}</Badge>
                        <Badge tone={suggestion.verified ? 'ok' : 'warn'}>{suggestion.verified ? 'נבדק ועובד' : 'לא ניתן לאמת'}</Badge>
                      </div>
                      <p className="text-[#6B6B6B]">{suggestion.sourceLabel}</p>
                      {suggestion.title && <p className="truncate text-[#3C3834]">{suggestion.title}</p>}
                      <a href={suggestion.url} target="_blank" rel="noreferrer" dir="ltr" className="block max-w-[20rem] truncate text-[#8B7340]">
                        {suggestion.url}
                      </a>
                    </div>
                    <button
                      type="button"
                      className={secondaryButton}
                      disabled={busy}
                      onClick={() => confirmReplace(suggestion) && run('replace', { url: suggestion.url, everywhere: true })}
                    >
                      {group.rows.length > 1 ? `החלפה בכל ${group.rows.length} החבילות` : 'החלפה'}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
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
              onClick={() =>
                (scope
                  ? run('replace', { url: newUrl.trim(), everywhere: false }, scope)
                  : run('replace', { url: newUrl.trim(), everywhere: true })
                ).then(() => setReplacing(false))
              }
            >
              שמירה
            </button>
          </div>
          {group.rows.length > 1 && (
            <label className="flex flex-wrap items-center gap-2 text-xs text-[#6B6B6B]">
              איפה להחליף:
              <select value={scope} onChange={(e) => setScope(e.target.value)} className="rounded-sm border border-[#E8DED2] bg-white px-2 py-1">
                <option value="">בכל {group.rows.length} החבילות שמשתמשות בקישור</option>
                {group.rows.map((row) => (
                  <option key={row.id} value={row.id}>
                    רק ב: {row.package_name}
                  </option>
                ))}
              </select>
            </label>
          )}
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

  const allGroups = useMemo(() => groupByUrl(data?.links || []), [data])
  const groups = useMemo(() => {
    if (filter === 'all') return allGroups
    if (filter === 'problems') return allGroups.filter((g) => g.status !== 'ok')
    return allGroups.filter((g) => g.status === filter)
  }, [allGroups, filter])
  const counts = useMemo(
    () => ({
      total: allGroups.length,
      ok: allGroups.filter((g) => g.status === 'ok').length,
      broken: allGroups.filter((g) => g.status === 'broken').length,
      unverified: allGroups.filter((g) => g.status === 'unverified').length,
      uses: data?.links.length ?? 0,
    }),
    [allGroups, data],
  )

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
            disabled={fixing || running || !data || counts.broken === 0}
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
              <Count label="קישורים שונים" value={counts.total} hint={`בשימוש ב-${counts.uses} מקומות בחבילות`} />
              <Count label="תקינים" value={counts.ok} />
              <Count label="שבורים" value={counts.broken} highlight />
              <Count label="לא ניתן לאמת" value={counts.unverified} />
            </div>
            {data.scraping && <ScrapingStatus usage={data.scraping} />}
            {counts.total > 0 && counts.unverified / counts.total > 0.4 && (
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
              {groups.length === 0 ? (
                <p className="text-sm text-[#A39A8F]">{filter === 'problems' ? 'אין קישורים שדורשים טיפול 🎉' : 'אין קישורים'}</p>
              ) : (
                groups.map((group) => <LinkRow key={group.url} group={group} onChanged={reload} />)
              )}
            </div>
          </>
        )}
      </LoadingState>
    </div>
  )
}

function Count({ label, value, highlight, hint }: { label: string; value: number; highlight?: boolean; hint?: string }) {
  return (
    <div className={`rounded-sm border border-[#E8DED2] p-3 ${highlight && value > 0 ? 'bg-[#FCEDED]' : 'bg-white'}`}>
      <p className="text-xs text-[#8B8B8B]">{label}</p>
      <p className="text-2xl font-light text-[#3C3834]">{value}</p>
      {hint && <p className="text-[11px] text-[#A39A8F]">{hint}</p>}
    </div>
  )
}
