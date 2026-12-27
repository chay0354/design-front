import { ProductReports } from './ProductReports'
import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, ChevronDown, ChevronUp, ExternalLink, Loader2, Mail, RefreshCw, Wand2 } from 'lucide-react'
import { apiFetch } from '../../utils/backend'
import { THEME_CATALOG, findCatalogTheme, type CatalogGender, type PackageAgeGroupId } from '../../data/packageCatalog'
import { getThemeColorScaleIds } from '../../data/themeColorScales'
import { catalogPathForPackageId, parseCatalogVariantId, parseVariantId } from '../../utils/packageVariants'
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
  /** Israel shipping and variant availability (migration 20261202000000). */
  shipping_status?: 'ok' | 'none' | 'unknown' | null
  shipping_cost?: string | null
  delivery_estimate?: string | null
  variant_status?: 'ok' | 'unavailable' | null
  status_changed_at?: string | null
  previous_problem?: string | null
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
  rating?: number | null
  sold?: number | null
  storeRating?: number | null
  price?: string
  shipping?: 'ok' | 'none' | 'unknown'
  shippingCost?: string
  delivery?: string
  affiliate?: string | null
  score?: number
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
        <button type="button" onClick={onClose} className="text-[#6F6A64] hover:text-[#3C3834]">סגירה</button>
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


/** The product exists but cannot be bought as chosen: out of stock, variant gone, or no shipping to Israel. */
const AVAILABILITY_PROBLEMS: { re: RegExp; label: string }[] = [
  { re: /אזל מהמלאי/, label: 'אזל מהמלאי' },
  { re: /הגוון או הדגם/, label: 'הגוון / הדגם לא זמין' },
  { re: /משלוח לישראל/, label: 'לא זמין למשלוח לישראל' },
]
const availabilityProblem = (link: { status: string; problem?: string | null }) =>
  link.status === 'broken' ? AVAILABILITY_PROBLEMS.find((p) => p.re.test(link.problem ?? ''))?.label ?? null : null
const recentlyChanged = (link: LinkCheck) => Boolean(link.status_changed_at && Date.now() - new Date(link.status_changed_at).getTime() < 8 * 86400000)

/**
 * Handling order: broken in bought packages, out of stock in bought packages,
 * broken, out of stock, cannot verify, then working links.
 */
/** Is the package offered on the site? (theme exists and is shown, color scale still offered) */
function isActivePackage(packageId: string): boolean {
  if (packageId.startsWith('age-shared:')) return true
  if (packageId.startsWith('theme-products:')) {
    const [gender, ageId, themeId] = packageId.slice('theme-products:'.length).split(':')
    return Boolean(THEME_CATALOG[gender as CatalogGender]?.[ageId as PackageAgeGroupId]?.some((t) => t.id === themeId))
  }
  const path = catalogPathForPackageId(packageId)
  if (!path) return false
  const scaleId = parseCatalogVariantId(packageId)?.colorScaleId ?? parseVariantId(packageId)?.colorScaleId
  const scales = getThemeColorScaleIds(path.gender, path.ageId, path.themeId)
  return Boolean(findCatalogTheme(path.gender, path.ageId, path.themeId)) && (!scales || !scaleId || scales.includes(scaleId))
}

function priorityOf(group: { status: LinkCheck['status']; purchases: number; rep: LinkCheck; rows: LinkCheck[] }) {
  const bought = group.purchases > 0
  // Links only in packages that are not offered come last among the problems.
  if (group.status !== 'ok' && !bought && !group.rows.some((r) => isActivePackage(r.package_id))) return 5
  // Links in packages customers already bought come first, whatever the problem.
  if (bought && group.status === 'broken') return availabilityProblem(group.rep) ? 1 : 0
  if (bought && group.status === 'unverified') return 2
  if (group.status === 'broken') return availabilityProblem(group.rep) ? 4 : 3
  if (group.status === 'unverified') return 4.5
  return 6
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
  const [diagnostics, setDiagnostics] = useState<string[]>([])
  const [original, setOriginal] = useState<{ name: string; image: string } | null>(null)

  const [picking, setPicking] = useState<{ suggestion: Suggestion; images: string[] | null; chosen: string } | null>(null)

  /** Pick a replacement: then choose its image from the product gallery. */
  const choose = async (suggestion: Suggestion) => {
    setPicking({ suggestion, images: null, chosen: suggestion.image || '' })
    try {
      const { images } = await apiFetch<{ images: string[] }>(`/api/admin/products/gallery?url=${encodeURIComponent(suggestion.url)}`)
      setPicking((current) => (current && current.suggestion.url === suggestion.url ? { ...current, images, chosen: current.chosen || images[0] || '' } : current))
    } catch {
      setPicking((current) => (current ? { ...current, images: [] } : current))
    }
  }

  /** One step: store the chosen image, replace the link everywhere, affiliate link made by the server. */
  const finishReplace = async () => {
    if (!picking || !confirmReplace(picking.suggestion)) return
    setBusy(true)
    try {
      const image = picking.chosen ? (await apiFetch<{ url: string }>('/api/admin/products/store-image', { body: { url: picking.chosen } })).url : ''
      await apiFetch(`/api/admin/links/${link.id}/replace`, { body: { url: picking.suggestion.url, everywhere: true, image } })
      setPicking(null)
      setSuggestions(null)
      onChanged()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'ההחלפה נכשלה')
    } finally {
      setBusy(false)
    }
  }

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
      const result = await apiFetch<{ suggestions: Suggestion[]; original?: { name: string; image: string }; diagnostics?: string[] }>(`/api/admin/links/${link.id}/suggestions`)
      setSuggestions(result.suggestions)
      setDiagnostics(result.diagnostics ?? [])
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
          availabilityProblem(link) ? (
            <Badge tone="warn">{availabilityProblem(link)}</Badge>
          ) : (
            <Badge tone={statusInfo[group.status].tone}>{statusInfo[group.status].label}</Badge>
          )
        ) : (
          <Badge>טרם נבדק</Badge>
        )}
        {group.handled && group.status === 'ok' && <Badge>סומן כטופל</Badge>}
        {group.handled && group.status !== 'ok' && <Badge tone="bad">סומן כטופל — אבל הקישור עדיין לא תקין</Badge>}
        {!group.rows.some((r) => isActivePackage(r.package_id)) && <Badge>בחבילות שאינן פעילות</Badge>}
        {recentlyChanged(link) && <Badge tone="warn">שינה סטטוס{link.previous_problem ? ` (היה: ${link.previous_problem === 'ok' ? 'תקין' : link.previous_problem})` : ''}</Badge>}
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
      <p dir="ltr" className="mt-0.5 truncate text-right text-[11px] text-[#7E7469]" title={group.url}>
        {readableUrl(group.url)}
      </p>
      {/aliexpress\./i.test(group.url) && link.last_checked_at && (
        <p className="mt-0.5 text-[11px] text-[#6B6B6B]">
          {link.shipping_status === 'ok'
            ? `משלוח לישראל: ${[link.shipping_cost, link.delivery_estimate].filter(Boolean).join(' · ') || 'זמין'}`
            : link.shipping_status === 'none'
              ? 'לא נשלח לישראל'
              : link.shipping_status === 'unknown'
                ? 'לא ניתן לאמת את זמינות המשלוח לישראל'
                : ''}
          {link.variant_status === 'ok' ? ' · הגוון / הדגם שנבחר זמין' : ''}
        </p>
      )}
      {showPackages && group.rows.length > 1 && (
        <ul className="mt-2 grid gap-x-4 gap-y-0.5 rounded-sm bg-[#FBF9F6] p-2 text-xs text-[#5F574F] sm:grid-cols-2">
          {group.rows.map((row) => (
            <li key={row.id} className="truncate">
              {row.package_name} <span className="text-[#7E7469]">· {row.category}</span>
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
            <div className="text-xs text-[#6B6B6B]">
              <p>לא נמצא מוצר חלופי שמתאים מספיק לעיצוב. עדיף להדביק קישור ידנית מאשר להחליף במוצר שלא מתאים.</p>
              {diagnostics.length > 0 && (
                <ul className="mt-1.5 list-disc pr-4 text-[11px] text-[#6F6A64]" aria-label="מה נבדק">
                  {diagnostics.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {original && (
                <div className="flex items-center gap-2 text-xs text-[#6B6B6B]">
                  {original.image && <img referrerPolicy="no-referrer" src={original.image} alt="" className="h-14 w-14 rounded-sm border border-[#E8DED2] object-cover" />}
                  <span>
                    המוצר המקורי: <b className="text-[#3C3834]">{original.name}</b> — השוו לתמונות למטה לפני החלפה
                  </span>
                </div>
              )}
              <div className="grid gap-2 sm:grid-cols-2">
                {suggestions.map((suggestion, index) => (
                  <div key={suggestion.url} className="space-y-2 rounded-sm border border-[#EFE8DF] bg-white p-2 text-xs">
                    <div className="flex gap-2">
                      {suggestion.image ? (
                        <img referrerPolicy="no-referrer" src={suggestion.image} alt="" className="h-20 w-20 shrink-0 rounded-sm border border-[#E8DED2] object-cover" />
                      ) : (
                        <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-sm bg-[#F3EEE8] text-[10px] text-[#6F6A64]">{suggestion.source === 'variant' ? 'אותו מוצר' : 'אין תמונה'}</span>
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1">
                          {suggestion.source === 'search' && <span className="rounded-full bg-[#4A4A4A] px-1.5 text-[10px] text-white">#{suggestions.filter((x) => x.source === 'search').indexOf(suggestion) + 1}</span>}
                          <Badge tone={suggestion.source === 'search' ? 'warn' : 'ok'}>{suggestion.source === 'variant' ? 'אותו מוצר — קישור מתוקן' : suggestion.source === 'other-package' ? 'מחבילה אחרת' : 'מוצר חלופי'}</Badge>
                          {suggestion.matchScore != null && <Badge>התאמה {suggestion.matchScore}%</Badge>}
                        </div>
                        {suggestion.title && <p className="line-clamp-2 text-[#3C3834]">{suggestion.title}</p>}
                        <p className="text-[11px] text-[#6B6B6B]">{suggestion.sourceLabel}</p>
                      </div>
                    </div>
                    {suggestion.source === 'search' && (
                      <dl className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px] text-[#5F574F]">
                        <dt className="text-[#6F6A64]">דירוג</dt>
                        <dd>{suggestion.rating ? `${suggestion.rating} ★` : '—'}</dd>
                        <dt className="text-[#6F6A64]">דירוג החנות</dt>
                        <dd>{suggestion.storeRating ? `${suggestion.storeRating}% משוב חיובי` : '—'}</dd>
                        <dt className="text-[#6F6A64]">נמכרו</dt>
                        <dd>{suggestion.sold ? suggestion.sold.toLocaleString('he-IL') : '—'}</dd>
                        <dt className="text-[#6F6A64]">מחיר</dt>
                        <dd>{suggestion.price || '—'}</dd>
                        <dt className="text-[#6F6A64]">משלוח לישראל</dt>
                        <dd>{suggestion.shipping === 'ok' ? suggestion.shippingCost || 'זמין' : suggestion.shipping === 'none' ? 'לא נשלח' : 'לא אומת'}</dd>
                        <dt className="text-[#6F6A64]">זמן משלוח</dt>
                        <dd>{suggestion.delivery || '—'}</dd>
                        <dt className="text-[#6F6A64]">אפיליאייט</dt>
                        <dd>{suggestion.affiliate === 'converted' ? 'מזכה בעמלה' : suggestion.affiliate === 'not_eligible' ? 'לא מזכה' : '—'}</dd>
                        <dt className="text-[#6F6A64]">ציון משוקלל</dt>
                        <dd>{suggestion.score ?? '—'}</dd>
                      </dl>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <a href={suggestion.url} target="_blank" rel="noreferrer" className="text-[#8B7340] hover:underline">
                        לעמוד המוצר
                      </a>
                      <button type="button" className={`${secondaryButton} mr-auto`} disabled={busy} onClick={() => void choose(suggestion)}>
                        {index === 0 && suggestion.source === 'search' ? 'בחירה (מומלץ)' : 'בחירה'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              {picking && (
                <div className="space-y-2 rounded-sm border border-[#D9C9B4] bg-white p-3">
                  <p className="text-xs text-[#3C3834]">בחרו את התמונה שתישמר עם המוצר (נשמרת באחסון של האתר):</p>
                  {picking.images === null ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {[...new Set([picking.suggestion.image, ...picking.images].filter(Boolean) as string[])].map((img) => (
                        <button key={img} type="button" onClick={() => setPicking({ ...picking, chosen: img })} className={`h-20 w-20 overflow-hidden rounded-sm border-2 ${picking.chosen === img ? 'border-[#8B7340]' : 'border-transparent'}`}>
                          <img referrerPolicy="no-referrer" src={img} alt="" className="h-full w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                  {picking.suggestion.source !== 'variant' && <VisualMatch checkId={link.id} image={picking.chosen || picking.suggestion.image || ''} title={picking.suggestion.title} />}
                  <div className="flex gap-2">
                    <button type="button" className={secondaryButton} disabled={busy} onClick={() => void finishReplace()}>
                      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                      {group.rows.length > 1 ? `החלפה בכל ${group.rows.length} החבילות` : 'החלפה'}
                    </button>
                    <button type="button" className="text-xs text-[#6F6A64] hover:underline" onClick={() => setPicking(null)}>
                      ביטול
                    </button>
                  </div>
                </div>
              )}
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
          <p className="text-xs text-[#6F6A64]">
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

      <ProductReports />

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
            <AlertSettings />
            <WatchedProducts onChanged={reload} />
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
            <p className="text-xs text-[#6F6A64]">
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
                <p className="text-sm text-[#7E7469]">{filter === 'problems' ? 'אין קישורים שדורשים טיפול 🎉' : 'אין קישורים'}</p>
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
      <p className="text-xs text-[#6F6A64]">{label}</p>
      <p className="text-2xl font-light text-[#3C3834]">{value}</p>
      {hint && <p className="text-[11px] text-[#7E7469]">{hint}</p>}
    </div>
  )
}

/** Email alerts when a product changes status (one email per check, one line per product). */
function AlertSettings() {
  const { data, reload } = useAdminData<{ linkAlerts?: { email: boolean } }>('/api/admin/settings')
  const [saving, setSaving] = useState(false)
  if (!data) return null
  const on = data.linkAlerts?.email !== false
  return (
    <label className="flex items-center gap-2 text-xs text-[#5F574F]">
      <input
        type="checkbox"
        checked={on}
        disabled={saving}
        onChange={async (e) => {
          setSaving(true)
          try {
            await apiFetch('/api/admin/settings', { method: 'PUT', body: { linkAlerts: { email: e.target.checked } } })
            await reload()
          } finally {
            setSaving(false)
          }
        }}
      />
      שליחת התראה במייל כשמוצר משנה סטטוס (שבור, אזל, גוון לא זמין, לא נשלח לישראל) — מאוחד לכל המוצרים, בלי כפילויות
    </label>
  )
}

interface Watched {
  url: string
  name: string
  image?: string
  reason: string
  replacedBy: string
  packages: string[]
  since: string
  status: 'watching' | 'available'
  lastCheckedAt: string | null
  lastProblem?: string
}

/**
 * Products replaced while temporarily unavailable (out of stock, variant gone,
 * no shipping to Israel). They keep being checked; when one is available again
 * the admin can bring it back — never automatically.
 */
function WatchedProducts({ onChanged }: { onChanged: () => void }) {
  const { data, reload } = useAdminData<{ watched: Watched[] }>('/api/admin/links/watched')
  const [busy, setBusy] = useState('')
  const list = data?.watched ?? []
  if (!list.length) return null
  const act = async (path: string, body: unknown, key: string) => {
    setBusy(key)
    try {
      await apiFetch(`/api/admin/links/watched/${path}`, { body })
      await reload()
      onChanged()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'הפעולה נכשלה')
    } finally {
      setBusy('')
    }
  }
  const available = list.filter((w) => w.status === 'available').length
  return (
    <div className={`${cardClass} space-y-2`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-medium text-[#3C3834]">
          מוצרים במעקב ({list.length}){available > 0 && <span className="mr-2 text-sm text-[#4F6B47]">· {available} חזרו לזמינות</span>}
        </h3>
        <button type="button" className={secondaryButton} disabled={busy === 'check'} onClick={() => void act('check', {}, 'check')}>
          {busy === 'check' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} בדיקה עכשיו
        </button>
      </div>
      <p className="text-xs text-[#6F6A64]">מוצרים שהוחלפו כשלא היו זמינים זמנית. ממשיכים לבדוק אותם בכל בדיקה שבועית; החזרה לחבילות רק באישורך.</p>
      <ul className="divide-y divide-[#F1ECE5]">
        {list.map((w) => (
          <li key={w.url} className="flex flex-wrap items-center gap-3 py-2 text-sm">
            {w.image ? <img referrerPolicy="no-referrer" src={w.image} alt="" className="h-11 w-11 rounded-sm object-cover" /> : null}
            <div className="min-w-0 flex-1">
              <p className="text-[#3C3834]">
                {w.name || 'מוצר'}{' '}
                {w.status === 'available' ? <Badge tone="ok">חזר לזמינות</Badge> : <Badge tone="warn">{w.lastProblem || w.reason}</Badge>}
              </p>
              <p className="truncate text-[11px] text-[#6F6A64]">
                הוחלף ב-{formatDate(w.since)} · {w.packages.slice(0, 3).join(', ')}
                {w.packages.length > 3 ? ` ועוד ${w.packages.length - 3}` : ''}
                {w.lastCheckedAt ? ` · נבדק ב-${formatDate(w.lastCheckedAt)}` : ''}
              </p>
            </div>
            <a href={w.url} target="_blank" rel="noreferrer" className="text-xs text-[#8B7340] hover:underline">
              לעמוד המוצר
            </a>
            {w.status === 'available' && (
              <button
                type="button"
                className={secondaryButton}
                disabled={Boolean(busy)}
                onClick={() =>
                  confirm(`להחזיר את "${w.name}" לחבילות במקום המוצר החלופי?\nיעודכן בכל החבילות שמשתמשות במוצר החלופי, כולל אצל לקוחות שכבר רכשו.`) &&
                  void act('restore', { url: w.url }, w.url)
                }
              >
                החזרה לחבילות
              </button>
            )}
            <button type="button" className="text-xs text-[#6F6A64] hover:underline" disabled={Boolean(busy)} onClick={() => void act('remove', { url: w.url }, w.url)}>
              הסרה מהמעקב
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

interface VisualMatchResult {
  score: number | null
  reason: string
  render?: string
}

/** Before replacing in bought packages: the alternative next to the package visualization, with an AI fit score. */
function VisualMatch({ checkId, image, title }: { checkId: string; image: string; title?: string }) {
  const [result, setResult] = useState<VisualMatchResult | null>(null)
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (!image) return
    let cancelled = false
    setLoading(true)
    setResult(null)
    apiFetch<VisualMatchResult>(`/api/admin/links/${checkId}/visual-match`, { body: { image, title } })
      .then((r) => !cancelled && setResult(r))
      .catch(() => !cancelled && setResult({ score: null, reason: 'הבדיקה נכשלה' }))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [checkId, image, title])
  const tone = result?.score == null ? 'text-[#6F6A64]' : result.score >= 75 ? 'text-[#55634A]' : result.score >= 55 ? 'text-[#8B6A2B]' : 'text-[#A05A5A]'
  return (
    <div className="flex items-start gap-3 rounded-sm bg-[#FBF8F4] p-2" data-visual-match>
      {result?.render && <img referrerPolicy="no-referrer" src={result.render} alt="ההדמיה של החבילה" className="h-20 w-28 shrink-0 rounded-sm object-cover" />}
      {image && <img referrerPolicy="no-referrer" src={image} alt="המוצר החלופי" className="h-20 w-20 shrink-0 rounded-sm object-cover" />}
      <div className="text-xs">
        <p className="font-medium text-[#3C3834]">התאמה להדמיה</p>
        {loading ? (
          <Loader2 className="mt-1 h-3.5 w-3.5 animate-spin" />
        ) : result ? (
          <p className={tone}>
            {result.score != null ? `${result.score}% — ` : ''}
            {result.reason}
            {result.score != null && result.score < 55 ? ' · כדאי לשקול חלופה אחרת או לעדכן את ההדמיה' : ''}
          </p>
        ) : null}
      </div>
    </div>
  )
}
