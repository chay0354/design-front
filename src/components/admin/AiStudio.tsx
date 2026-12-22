import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, Check, Download, History, Loader2, RefreshCw, Sparkles, Upload, Wand2, X } from 'lucide-react'
import { useData } from '../../contexts/DataContext'
import type { ColorScale } from '../../data/colorScales'
import type { CatalogGender, CatalogTheme, PackageAgeGroupId } from '../../data/packageCatalog'
import { emptyThemeMedia, getThemeMedia, renderKey, type ThemeMedia } from '../../data/themeMedia'
import { WALL_LABEL, wallItemKey, type ProductItem, type WallType } from '../../data/themeProducts'
import { coveringFor, paintFor, type ThemeWallChoice } from '../../data/wallLibrary'
import { apiFetch } from '../../utils/backend'
import { clearFinishedJobs, enqueueAiJob, retryAiJob, serialize, useAiJobs } from '../../utils/aiJobs'
import { convertForItems } from '../../utils/affiliate'
import { cardClass, inputClass, labelClass, primaryButton, secondaryButton } from './shared'

/**
 * AI visualizations of a theme (spec 18–23):
 *  - base images (paint, optional covering, teaser) of one color scale;
 *  - paints and covering chosen from the central library ("צבעים וחיפויים");
 *  - one grid of every color scale × paint / covering / teaser with its status;
 *  - bulk create (all paint, all covering, everything, missing only, selected),
 *    candidates never replace an approved image until approved, bulk approve;
 *  - per image: regenerate, regenerate with a corrected prompt, AI touch-up with
 *    references, compare to base / previous, go back, download, upload a fixed one.
 * The chosen paint and covering also fill the wall item of the product list.
 */

const clone = <T,>(value: T): T => structuredClone(value)

type Column = 'paint' | 'covering' | 'teaser'
const COLUMNS: { id: Column; label: string }[] = [
  { id: 'paint', label: `הדמיה · ${WALL_LABEL.paint}` },
  { id: 'covering', label: `הדמיה · ${WALL_LABEL.covering}` },
  { id: 'teaser', label: 'טיזר' },
]
const targetOf = (scaleId: string, col: Column) => (col === 'teaser' ? `teaser:${scaleId}` : `render:${scaleId}:${col}`)

type Status = 'missing_ref' | 'not_created' | 'running' | 'pending' | 'needs_fix' | 'approved' | 'error'
const STATUS: Record<Status, { label: string; tone: string }> = {
  missing_ref: { label: 'חסר רפרנס', tone: 'bg-[#FBF4E6] text-[#8B6A2B]' },
  not_created: { label: 'טרם נוצרה', tone: 'bg-[#F3EEE8] text-[#6B6158]' },
  running: { label: 'בתהליך יצירה', tone: 'bg-[#E8F0F7] text-[#4F6377]' },
  pending: { label: 'ממתינה לאישור', tone: 'bg-[#FBF4E6] text-[#8B6A2B]' },
  needs_fix: { label: 'דורשת תיקון', tone: 'bg-[#F7ECEC] text-[#A05A5A]' },
  approved: { label: 'מאושרת', tone: 'bg-[#EEF3E8] text-[#55634A]' },
  error: { label: 'שגיאה ביצירה', tone: 'bg-[#F7ECEC] text-[#A05A5A]' },
}

interface AiSettings {
  prompts: Record<string, string>
  costPerImage: number
  model: string
  defaults: Record<string, string>
}
const PROMPT_LABEL: Record<string, string> = {
  paint: 'שינוי צבע הקיר',
  coveringReplace: 'החלפת חיפוי דקורטיבי',
  paintToCovering: 'הפיכת קיר צבוע לקיר עם חיפוי',
  touchup: 'תיקונים נקודתיים',
  teaser: 'התאמת טיזר',
}

function Slot({ label, url, onFile, onClear }: { label: string; url?: string; onFile: (file: File) => void; onClear?: () => void }) {
  return (
    <div className="space-y-1">
      <span className="block text-[11px] text-[#6B6B6B]">{label}</span>
      <label className="relative flex aspect-square w-full cursor-pointer items-center justify-center overflow-hidden rounded-sm border border-dashed border-[#D9C9B4] bg-[#FBF9F6]">
        {url ? <img referrerPolicy="no-referrer" src={url} alt="" className="h-full w-full object-cover" /> : <Upload className="h-4 w-4 text-[#8C8177]" />}
        <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      </label>
      {url && onClear && (
        <button type="button" className="text-[10px] text-[#A05A5A] hover:underline" onClick={onClear}>
          הסרה
        </button>
      )}
    </div>
  )
}

export function AiStudio({
  gender,
  ageId,
  theme,
  scales,
  media,
  label,
  onSave,
  onUpload,
}: {
  gender: CatalogGender
  ageId: PackageAgeGroupId
  theme: CatalogTheme
  scales: ColorScale[]
  media: ThemeMedia
  label: string
  onSave: (next: ThemeMedia, text: string) => Promise<void>
  onUpload: (file: File) => Promise<string>
}) {
  const { wallLibrary, getThemeProducts, saveThemeProducts } = useData()
  const themeKey = `${gender}:${ageId}:${theme.id}`
  const jobs = useAiJobs(themeKey)
  const [open, setOpen] = useState(false)
  const [settings, setSettings] = useState<AiSettings | null>(null)
  const [showPrompts, setShowPrompts] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [panel, setPanel] = useState<{ target: string; mode: 'menu' | 'fix' | 'touchup' | 'compare' } | null>(null)
  const [promptText, setPromptText] = useState('')
  const [extraRefs, setExtraRefs] = useState<string[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open || settings) return
    apiFetch<AiSettings>('/api/admin/ai/settings').then(setSettings, (err) => setError(err instanceof Error ? err.message : 'טעינת ההגדרות נכשלה'))
  }, [open, settings])

  const sources = media.sources ?? {}
  const baseScaleId = sources.scaleId || scales[0]?.id || ''
  const wall: ThemeWallChoice = media.wall ?? {}

  const update = (mutate: (next: ThemeMedia) => void, text: string) =>
    serialize(themeKey, async () => {
      const next = clone(getThemeMedia(gender, ageId, theme.id) ?? media ?? emptyThemeMedia())
      mutate(next)
      await onSave(next, text)
    })
  const uploadThen = async (file: File, mutate: (next: ThemeMedia, url: string) => void, text: string) => {
    try {
      const url = await onUpload(file)
      await update((next) => mutate(next, url), text)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ההעלאה נכשלה')
    }
  }

  // ------------------------------------------------------- references per version
  const scaleInfo = (scale: ColorScale) => ({ name: scale.name, colors: scale.colors.map((c) => ({ role: c.roleLabel, name: c.name, hex: c.hex, code: c.code })) })
  const refsFor = (scaleId: string, col: Column) => {
    if (col === 'paint' || col === 'teaser') {
      const paint = paintFor(wallLibrary, wall, scaleId)
      return { colorName: paint?.name, colorCode: paint?.code, colorImage: paint?.image || undefined }
    }
    const { pattern, variant } = coveringFor(wallLibrary, wall, scaleId)
    return {
      coveringName: pattern && variant ? `${pattern.name} · ${variant.colorName}` : undefined,
      coveringImage: variant?.image || undefined,
      coveringHeight: wall.coveringHeight,
      coveringWalls: wall.coveringWalls,
      coveringNotes: [pattern?.notes, pattern?.dimensions].filter(Boolean).join(' · ') || undefined,
    }
  }

  /** What one version needs, and the request that creates it (null + reason when it cannot). */
  const requestFor = (scale: ColorScale, col: Column): { request: Record<string, unknown> | null; missing: string } => {
    const refs = refsFor(scale.id, col)
    if (col === 'teaser') {
      if (!sources.teaser) return { request: null, missing: 'חסר טיזר מקור' }
      return { request: { kind: 'teaser', mode: 'teaser', sourceUrl: sources.teaser, scale: scaleInfo(scale), refs }, missing: '' }
    }
    if (col === 'paint') {
      if (!sources.paint) return { request: null, missing: 'חסרה הדמיית בסיס לצביעה' }
      return { request: { kind: 'render', wall: 'paint', mode: 'paint', sourceUrl: sources.paint, scale: scaleInfo(scale), refs }, missing: '' }
    }
    if (!('coveringImage' in refs) || !refs.coveringImage) return { request: null, missing: wall.coveringId ? `אין בחיפוי גוון לסקלה ${scale.name}` : 'לא נבחר חיפוי לחבילה' }
    if (sources.covering) return { request: { kind: 'render', wall: 'covering', mode: 'covering-replace', sourceUrl: sources.covering, scale: scaleInfo(scale), refs }, missing: '' }
    if (sources.paint) return { request: { kind: 'render', wall: 'covering', mode: 'paint-to-covering', sourceUrl: sources.paint, scale: scaleInfo(scale), refs }, missing: '' }
    return { request: null, missing: 'חסרה הדמיית בסיס' }
  }

  const approvedUrl = (target: string) => {
    const [kind, scaleId, w] = target.split(':')
    return kind === 'teaser' ? media.teasers[scaleId] || '' : media.renders[renderKey(scaleId, w as WallType)]?.hero || ''
  }
  const baseFor = (target: string) => {
    const [kind, , w] = target.split(':')
    return kind === 'teaser' ? sources.teaser : w === 'covering' ? sources.covering || sources.paint : sources.paint
  }

  const statusOf = (scale: ColorScale, col: Column): Status => {
    const target = targetOf(scale.id, col)
    const job = jobs.find((j) => j.target === target)
    if (job && (job.status === 'queued' || job.status === 'running')) return 'running'
    if (job?.status === 'failed') return 'error'
    if (media.flags?.[target] === 'needs_fix') return 'needs_fix'
    if (media.drafts?.[target]) return 'pending'
    if (approvedUrl(target)) return 'approved'
    // The base scale's own image can simply be approved as is.
    if (scale.id === baseScaleId && baseFor(target)) return 'not_created'
    return requestFor(scale, col).request ? 'not_created' : 'missing_ref'
  }

  // ------------------------------------------------------- jobs
  const labelOf = (target: string) => {
    const [kind, scaleId, w] = target.split(':')
    const name = scales.find((s) => s.id === scaleId)?.name ?? scaleId
    return kind === 'teaser' ? `טיזר · ${name}` : `הדמיה · ${name} · ${WALL_LABEL[w as WallType]}`
  }
  const enqueue = (target: string, request: Record<string, unknown>) =>
    enqueueAiJob({
      themeKey,
      target,
      label: labelOf(target),
      request: { ...request, themeName: theme.name, themeNote: media.aiNote ?? '' },
      onDone: (url, req) =>
        serialize(themeKey, async () => {
          const next = clone(getThemeMedia(gender, ageId, theme.id) ?? emptyThemeMedia())
          // A new attempt is a candidate — it never replaces an approved image by itself.
          next.drafts = { ...(next.drafts ?? {}), [target]: { url, sourceUrl: String(req.sourceUrl), createdAt: new Date().toISOString(), ...(req.fixNote || req.prompt ? { fixNote: String(req.fixNote || req.prompt) } : {}) } }
          if (next.flags) delete next.flags[target]
          await onSave(next, `${labelOf(target)} — נוצרה וממתינה לאישור`)
        }),
    })

  const run = (which: 'paint' | 'covering' | 'all' | 'missing' | 'selected' | 'teaser') => {
    const items: { target: string; request: Record<string, unknown> }[] = []
    const skipped = new Set<string>()
    for (const scale of scales) {
      for (const col of COLUMNS.map((c) => c.id)) {
        const target = targetOf(scale.id, col)
        const want =
          which === 'all' ? col !== 'teaser' : which === 'teaser' ? col === 'teaser' : which === 'paint' || which === 'covering' ? col === which : which === 'selected' ? selected.has(target) : statusOf(scale, col) === 'not_created' || statusOf(scale, col) === 'error'
        if (!want) continue
        // The base scale's paint (and covering when a covering base exists) is the base itself.
        if (scale.id === baseScaleId && ((col === 'paint' && sources.paint) || (col === 'covering' && sources.covering)) && which !== 'selected') continue
        const { request, missing } = requestFor(scale, col)
        if (request) items.push({ target, request })
        else skipped.add(missing)
      }
    }
    if (!items.length) {
      setError(skipped.size ? `אין מה ליצור: ${[...skipped].join(' · ')}` : 'אין מה ליצור')
      return
    }
    const cost = settings ? items.length * settings.costPerImage : null
    const ok = confirm(
      `ליצור ${items.length} תמונות עם AI?\n` +
        (cost !== null ? `עלות משוערת: כ-$${cost.toFixed(2)} (${settings!.costPerImage}$ לתמונה)\n` : '') +
        (skipped.size ? `\nידלגו (חסר רפרנס): ${[...skipped].join(' · ')}\n` : '') +
        '\nכל תוצאה תחכה לאישורך ולא תדרוס הדמיה מאושרת. אפשר להמשיך לעבוד בזמן היצירה.',
    )
    if (!ok) return
    setError('')
    items.forEach((i) => enqueue(i.target, i.request))
    setSelected(new Set())
  }

  // ------------------------------------------------------- approve / history
  const place = (next: ThemeMedia, target: string, url: string) => {
    const [kind, scaleId, w] = target.split(':')
    const previous = kind === 'teaser' ? next.teasers[scaleId] : next.renders[renderKey(scaleId, w as WallType)]?.hero
    if (previous && previous !== url) next.history = { ...(next.history ?? {}), [target]: [{ url: previous, at: new Date().toISOString() }, ...(next.history?.[target] ?? [])].slice(0, 10) }
    if (kind === 'teaser') next.teasers[scaleId] = url
    else {
      const key = renderKey(scaleId, w as WallType)
      next.renders[key] = { hero: url, gallery: next.renders[key]?.gallery ?? [] }
    }
    if (next.drafts) delete next.drafts[target]
    if (next.flags) delete next.flags[target]
  }
  const approve = (targets: string[]) => {
    const withDrafts = targets.filter((t) => media.drafts?.[t] || (t.split(':')[1] === baseScaleId && !approvedUrl(t) && baseFor(t)))
    if (!withDrafts.length) return
    const replacing = withDrafts.filter((t) => approvedUrl(t)).length
    if (replacing && !confirm(`${replacing} מהן יחליפו הדמיות שכבר אושרו (הקודמות נשמרות בהיסטוריה). להמשיך?`)) return
    void update((next) => {
      for (const t of withDrafts) place(next, t, next.drafts?.[t]?.url || baseFor(t)!)
    }, withDrafts.length > 1 ? `${withDrafts.length} הדמיות אושרו ומוצגות באתר` : `${labelOf(withDrafts[0])} אושרה ומוצגת באתר`)
    setSelected(new Set())
  }
  const revert = (target: string) => {
    const prev = media.history?.[target]?.[0]
    if (!prev || !confirm('לחזור לגרסה הקודמת?')) return
    void update((next) => {
      const current = approvedUrl(target)
      const rest = (next.history?.[target] ?? []).slice(1)
      const [kind, scaleId, w] = target.split(':')
      if (kind === 'teaser') next.teasers[scaleId] = prev.url
      else {
        const key = renderKey(scaleId, w as WallType)
        next.renders[key] = { hero: prev.url, gallery: next.renders[key]?.gallery ?? [] }
      }
      next.history = { ...(next.history ?? {}), [target]: current ? [{ url: current, at: new Date().toISOString() }, ...rest] : rest }
    }, 'חזרה לגרסה הקודמת')
  }

  // ------------------------------------------------------- wall items in the product list
  /** The chosen paint and covering become the wall item of every version in the product list. */
  const syncWallItems = async (choice: ThemeWallChoice) => {
    const { products } = getThemeProducts(gender, ageId, theme.id)
    const next = clone(products)
    for (const scale of scales) {
      const paint = paintFor(wallLibrary, choice, scale.id)
      if (paint) {
        {
          const hex = scale.colors.find((c) => c.name.trim() === paint.name.trim())?.hex
          next.wallItems[wallItemKey(scale.id, 'paint')] = { id: 'wall', name: `צבע לקיר המרכזי: ${paint.name}`, link: paint.link, image: paint.image, notes: paint.code ? `קוד גוון: ${paint.code}` : '', ...(hex ? { swatchHex: hex } : {}) }
        }
      }
      const { pattern, variant } = coveringFor(wallLibrary, choice, scale.id)
      if (pattern && variant) {
        next.wallItems[wallItemKey(scale.id, 'covering')] = { id: 'wall', name: `חיפוי קיר: ${pattern.name} · ${variant.colorName}`, link: variant.link || pattern.link, image: variant.image, notes: pattern.dimensions }
      }
    }
    try {
      const apply = await convertForItems(Object.values(next.wallItems))
      for (const key of Object.keys(next.wallItems)) next.wallItems[key] = apply(next.wallItems[key]) as ProductItem
    } catch {
      // converted on the next save
    }
    await saveThemeProducts(gender, ageId, theme.id, next, label)
  }
  const setWall = (patch: ThemeWallChoice, text: string) => {
    const choice = { ...wall, ...patch }
    void update((next) => (next.wall = choice), text).then(() => syncWallItems(choice).catch(() => undefined))
  }

  const scaleRows = useMemo(() => scales, [scales])
  const drafts = Object.keys(media.drafts ?? {})
  const pendingSelected = [...selected].filter((t) => media.drafts?.[t])

  if (!open) {
    return (
      <section className={cardClass}>
        <button type="button" className="flex w-full items-center justify-between text-right" onClick={() => setOpen(true)}>
          <span>
            <span className="flex items-center gap-1.5 text-base font-medium text-[#3C3834]">
              <Sparkles className="h-4 w-4 text-[#8B7340]" /> יצירת הדמיות עם AI
            </span>
            <span className="text-xs text-[#6F6A64]">הדמיות בסיס + צבעים וחיפויים מהספרייה → כל הגרסאות של החבילה, לאישורך.</span>
          </span>
          <span className="text-xs text-[#8B7340]">פתיחה</span>
        </button>
        {drafts.length > 0 && <p className="mt-2 text-xs text-[#8B6A2B]">{drafts.length} הדמיות ממתינות לאישור</p>}
      </section>
    )
  }

  const panelTarget = panel?.target
  const panelScale = panelTarget ? scales.find((s) => s.id === panelTarget.split(':')[1]) : undefined
  const panelCol: Column | undefined = panelTarget ? (panelTarget.startsWith('teaser') ? 'teaser' : (panelTarget.split(':')[2] as Column)) : undefined

  return (
    <section className={`${cardClass} space-y-5`}>
      <div className="flex items-center justify-between">
        <h4 className="flex items-center gap-1.5 text-base font-medium text-[#3C3834]">
          <Sparkles className="h-4 w-4 text-[#8B7340]" /> יצירת הדמיות עם AI
        </h4>
        <AiConnection />
        <button type="button" className="text-xs text-[#6F6A64] hover:underline" onClick={() => setOpen(false)}>
          סגירה
        </button>
      </div>

      {/* 1. Base images */}
      <div>
        <p className="mb-2 text-sm font-medium text-[#4A4A4A]">1. הדמיות בסיס</p>
        <div className="mb-2 max-w-xs">
          <label className={labelClass}>סקאלת הגוונים של הדמיות הבסיס</label>
          <select className={inputClass} value={baseScaleId} onChange={(e) => void update((n) => (n.sources = { ...(n.sources ?? {}), scaleId: e.target.value }), 'נשמר')}>
            {scales.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-3 gap-3 sm:max-w-lg">
          {(
            [
              ['paint', 'הדמיית בסיס · קיר בצביעה'],
              ['covering', 'הדמיית בסיס · חיפוי (לא חובה)'],
              ['teaser', 'טיזר מקור'],
            ] as const
          ).map(([key, text]) => (
            <Slot
              key={key}
              label={text}
              url={sources[key]}
              onFile={(file) => void uploadThen(file, (next, url) => (next.sources = { ...(next.sources ?? {}), [key]: url }), 'הדמיית הבסיס נשמרה')}
              onClear={() => void update((n) => n.sources && delete n.sources[key], 'הוסר')}
            />
          ))}
        </div>
        <p className="mt-1 text-[11px] text-[#6F6A64]">אפשר לעבוד עם הדמיית צביעה בלבד: גרסאות החיפוי ייווצרו ממנה (קיר לבן + חיפוי בשליש התחתון).</p>
      </div>

      {/* 2. Paints and covering from the library */}
      <div>
        <p className="mb-2 text-sm font-medium text-[#4A4A4A]">2. גוונים וחיפוי מהספרייה</p>
        {wallLibrary.colors.length === 0 && wallLibrary.coverings.length === 0 && (
          <p className="mb-2 text-xs text-[#8B6A2B]">הספרייה ריקה — מוסיפים גוונים וחיפויים בטאב ״צבעים וחיפויים״.</p>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-[11px] text-[#6B6B6B]">
            חיפוי החבילה
            <select className={inputClass} value={wall.coveringId ?? ''} onChange={(e) => setWall({ coveringId: e.target.value || undefined }, 'החיפוי נבחר')}>
              <option value="">— בחירת חיפוי —</option>
              {wallLibrary.coverings.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[11px] text-[#6B6B6B]">
            גובה החיפוי
            <input className={inputClass} defaultValue={wall.coveringHeight ?? ''} placeholder="שליש תחתון של הקירות" onBlur={(e) => e.target.value !== (wall.coveringHeight ?? '') && setWall({ coveringHeight: e.target.value }, 'נשמר')} />
          </label>
          <label className="text-[11px] text-[#6B6B6B]">
            הקירות שעליהם יופיע
            <input className={inputClass} defaultValue={wall.coveringWalls ?? ''} placeholder="למשל: הקיר מאחורי המיטה והקיר השמאלי" onBlur={(e) => e.target.value !== (wall.coveringWalls ?? '') && setWall({ coveringWalls: e.target.value }, 'נשמר')} />
          </label>
        </div>
        <div className="mt-2 space-y-1.5">
          {scaleRows.map((scale) => {
            const paint = paintFor(wallLibrary, wall, scale.id)
            const { pattern, variant } = coveringFor(wallLibrary, wall, scale.id)
            const colors = wallLibrary.colors.filter((c) => c.scaleIds.includes(scale.id) || c.id === wall.perScale?.[scale.id]?.colorId)
            return (
              <div key={scale.id} className="grid items-center gap-2 rounded-sm border border-[#EFE8DF] p-2 text-xs sm:grid-cols-[7rem_1fr_1fr]">
                <span className="text-sm text-[#3C3834]">{scale.name}</span>
                <div className="flex items-center gap-2">
                  {paint?.image && <img referrerPolicy="no-referrer" src={paint.image} alt="" className="h-8 w-8 rounded-sm object-cover" />}
                  <select
                    className={inputClass}
                    value={wall.perScale?.[scale.id]?.colorId ?? paint?.id ?? ''}
                    onChange={(e) => setWall({ perScale: { ...(wall.perScale ?? {}), [scale.id]: { ...(wall.perScale?.[scale.id] ?? {}), colorId: e.target.value || undefined } } }, 'הגוון נבחר')}
                  >
                    <option value="">{colors.length ? '— גוון —' : 'אין גוון בספרייה לסקלה (ישמש גוון הסקלה)'}</option>
                    {colors.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                        {c.code ? ` · ${c.code}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  {variant?.image ? <img referrerPolicy="no-referrer" src={variant.image} alt="" className="h-8 w-8 rounded-sm object-cover" /> : <span className={`rounded-full px-2 py-0.5 ${STATUS.missing_ref.tone}`}>חסר רפרנס</span>}
                  <select
                    className={inputClass}
                    value={wall.perScale?.[scale.id]?.coveringId ?? ''}
                    onChange={(e) => setWall({ perScale: { ...(wall.perScale ?? {}), [scale.id]: { ...(wall.perScale?.[scale.id] ?? {}), coveringId: e.target.value || undefined } } }, 'החיפוי לסקלה נבחר')}
                  >
                    <option value="">{pattern ? `${pattern.name}${variant ? ` · ${variant.colorName}` : ' — אין גוון לסקלה'}` : 'חיפוי החבילה'}</option>
                    {wallLibrary.coverings.map((p) => (
                      <option key={p.id} value={p.id}>
                        חיפוי אחר לסקלה: {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )
          })}
        </div>
        <p className="mt-1 text-[11px] text-[#6F6A64]">הבחירה כאן ממלאת אוטומטית גם את פריט הקיר (צבע / חיפוי) ברשימת המוצרים, עם הלינק וקישור האפיליאייט.</p>
        <label className="mt-2 block text-[11px] text-[#6B6B6B]">
          הנחיה לכל ההדמיות של החבילה (לא חובה)
          <input className={inputClass} defaultValue={media.aiNote ?? ''} onBlur={(e) => e.target.value !== (media.aiNote ?? '') && void update((n) => (n.aiNote = e.target.value), 'נשמר')} />
        </label>
      </div>

      {/* 3. Actions */}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primaryButton} onClick={() => run('all')}>
          <Sparkles className="h-4 w-4" /> יצירת כל ההדמיות
        </button>
        <button type="button" className={secondaryButton} onClick={() => run('paint')}>
          כל גרסאות הצביעה
        </button>
        <button type="button" className={secondaryButton} onClick={() => run('covering')}>
          כל גרסאות החיפוי
        </button>
        <button type="button" className={secondaryButton} onClick={() => run('teaser')}>
          כל הטיזרים
        </button>
        <button type="button" className={secondaryButton} onClick={() => run('missing')}>
          השלמת חסרות בלבד
        </button>
        <button type="button" className={secondaryButton} disabled={!selected.size} onClick={() => run('selected')}>
          יצירה מחדש לנבחרות ({selected.size})
        </button>
        <button type="button" className={secondaryButton} disabled={!pendingSelected.length} onClick={() => approve(pendingSelected)}>
          <Check className="h-3.5 w-3.5" /> אישור הנבחרות ({pendingSelected.length})
        </button>
        {drafts.length > 1 && (
          <button type="button" className={secondaryButton} onClick={() => approve(drafts)}>
            אישור כל הממתינות ({drafts.length})
          </button>
        )}
      </div>
      {error && (
        <p className="flex items-center gap-1 text-xs text-[#A05A5A]">
          <AlertCircle className="h-3.5 w-3.5" /> {error}
        </p>
      )}

      {/* 4. The grid */}
      <p className="mb-1 text-[11px] text-[#7E7469] sm:hidden">← גוללים את הטבלה הצידה לראות את כל העמודות</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] border-separate border-spacing-2 text-xs">
          <thead>
            <tr className="text-[#6B6B6B]">
              <th className="text-right font-normal">סקאלה</th>
              {COLUMNS.map((c) => (
                <th key={c.id} className="font-normal">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {scaleRows.map((scale) => (
              <tr key={scale.id}>
                <td className="align-top text-sm text-[#3C3834]">
                  {scale.name}
                  {scale.id === baseScaleId && <span className="block text-[10px] text-[#6F6A64]">סקאלת הבסיס</span>}
                </td>
                {COLUMNS.map(({ id: col }) => {
                  const target = targetOf(scale.id, col)
                  const status = statusOf(scale, col)
                  const draft = media.drafts?.[target]
                  const shown = draft?.url || approvedUrl(target) || (scale.id === baseScaleId ? baseFor(target) : '')
                  const job = jobs.find((j) => j.target === target)
                  return (
                    <td key={col} className="align-top">
                      <div className={`space-y-1 rounded-sm border p-1.5 ${panelTarget === target ? 'border-[#8B7340]' : 'border-[#EFE8DF]'}`}>
                        <div className="flex items-center justify-between gap-1">
                          <label className="flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={selected.has(target)}
                              onChange={(e) => setSelected((cur) => {
                                const next = new Set(cur)
                                if (e.target.checked) next.add(target)
                                else next.delete(target)
                                return next
                              })}
                            />
                            <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${STATUS[status].tone}`}>{STATUS[status].label}</span>
                          </label>
                        </div>
                        <button type="button" className="block aspect-square w-full overflow-hidden rounded-sm bg-[#F7F4F0]" onClick={() => setPanel({ target, mode: 'menu' })}>
                          {shown ? <img referrerPolicy="no-referrer" src={shown} alt="" className="h-full w-full object-cover" /> : <span className="text-[10px] text-[#6F6A64]">{status === 'missing_ref' ? requestFor(scale, col).missing : '—'}</span>}
                        </button>
                        {draft && approvedUrl(target) && <p className="text-[10px] text-[#8B6A2B]">מועמדת להחלפה של הדמיה מאושרת</p>}
                        {job?.status === 'failed' && (
                          <button type="button" className="text-[10px] text-[#A05A5A] hover:underline" onClick={() => retryAiJob(job.id)}>
                            {job.error} · ניסיון חוזר
                          </button>
                        )}
                        {status === 'running' && <Loader2 className="mx-auto h-3.5 w-3.5 animate-spin text-[#4F6377]" />}
                      </div>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 5. One image */}
      {panel && panelScale && panelCol && (
        <div className="space-y-3 rounded-sm border border-[#D9C9B4] bg-[#FBF9F6] p-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-[#3C3834]">{labelOf(panel.target)}</p>
            <button type="button" aria-label="סגירה" onClick={() => setPanel(null)}>
              <X className="h-4 w-4 text-[#6F6A64]" />
            </button>
          </div>
          {(() => {
            const target = panel.target
            const draft = media.drafts?.[target]
            const current = draft?.url || approvedUrl(target) || (panelScale.id === baseScaleId ? baseFor(target) : '')
            const previous = media.history?.[target]?.[0]?.url
            const base = baseFor(target)
            const { request } = requestFor(panelScale, panelCol)
            return (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <figure>
                    <figcaption className="text-[11px] text-[#6F6A64]">{draft ? 'הגרסה החדשה (ממתינה)' : 'הנוכחית'}</figcaption>
                    {current ? <img referrerPolicy="no-referrer" src={current} alt="" className="aspect-square w-full rounded-sm object-cover" /> : <div className="aspect-square rounded-sm bg-white" />}
                  </figure>
                  {base && (
                    <figure>
                      <figcaption className="text-[11px] text-[#6F6A64]">הדמיית הבסיס</figcaption>
                      <img referrerPolicy="no-referrer" src={base} alt="" className="aspect-square w-full rounded-sm object-cover" />
                    </figure>
                  )}
                  {(draft ? approvedUrl(target) : previous) && (
                    <figure>
                      <figcaption className="text-[11px] text-[#6F6A64]">{draft ? 'המאושרת כרגע' : 'הגרסה הקודמת'}</figcaption>
                      <img referrerPolicy="no-referrer" src={draft ? approvedUrl(target) : previous} alt="" className="aspect-square w-full rounded-sm object-cover" />
                    </figure>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {(draft || (panelScale.id === baseScaleId && !approvedUrl(target) && base)) && (
                    <button type="button" className={primaryButton} onClick={() => approve([target])}>
                      <Check className="h-4 w-4" /> אישור ההדמיה הסופית
                    </button>
                  )}
                  <button type="button" className={secondaryButton} disabled={!request} onClick={() => request && enqueue(target, request)}>
                    <RefreshCw className="h-3.5 w-3.5" /> יצירה מחדש (אותן הנחיות)
                  </button>
                  <button type="button" className={secondaryButton} disabled={!request} onClick={() => setPanel({ target, mode: 'fix' })}>
                    יצירה מחדש עם פרומפט מתוקן
                  </button>
                  <button type="button" className={secondaryButton} disabled={!current} onClick={() => setPanel({ target, mode: 'touchup' })}>
                    <Wand2 className="h-3.5 w-3.5" /> תיקון נקודתי עם AI
                  </button>
                  {media.history?.[target]?.length ? (
                    <button type="button" className={secondaryButton} onClick={() => revert(target)}>
                      <History className="h-3.5 w-3.5" /> חזרה לגרסה הקודמת
                    </button>
                  ) : null}
                  {current && (
                    <a href={current} target="_blank" rel="noreferrer" download className={secondaryButton}>
                      <Download className="h-3.5 w-3.5" /> הורדה באיכות מלאה
                    </a>
                  )}
                  <label className={`${secondaryButton} cursor-pointer`}>
                    <Upload className="h-3.5 w-3.5" /> העלאת הדמיה מתוקנת
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        e.target.files?.[0] &&
                        void uploadThen(
                          e.target.files[0],
                          (next, url) => {
                            next.drafts = { ...(next.drafts ?? {}), [target]: { url, sourceUrl: current || url, createdAt: new Date().toISOString(), fixNote: 'הועלתה ידנית' } }
                          },
                          'ההדמיה המתוקנת הועלתה וממתינה לאישור',
                        )
                      }
                    />
                  </label>
                  {draft && (
                    <>
                      <button type="button" className={secondaryButton} onClick={() => void update((n) => (n.flags = { ...(n.flags ?? {}), [target]: 'needs_fix' }), 'סומנה כדורשת תיקון')}>
                        סימון: דורשת תיקון
                      </button>
                      <button type="button" className="text-xs text-[#A05A5A] hover:underline" onClick={() => void update((n) => n.drafts && delete n.drafts[target], 'הגרסה נדחתה')}>
                        דחיית הגרסה החדשה
                      </button>
                    </>
                  )}
                </div>
                {(panel.mode === 'fix' || panel.mode === 'touchup') && (
                  <div className="space-y-2 rounded-sm border border-[#E8DED2] bg-white p-2">
                    <textarea
                      className={`${inputClass} h-20`}
                      value={promptText}
                      onChange={(e) => setPromptText(e.target.value)}
                      placeholder={
                        panel.mode === 'touchup'
                          ? 'מה לתקן בהדמיה הזו? למשל: להוסיף מדבקות כוכבים מעל המיטה לפי הרפרנס, להוריד את גובה החיפוי, לתקן את הגוון'
                          : 'מה לשנות בהנחיות לניסיון הבא?'
                      }
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      {extraRefs.map((url) => (
                        <img referrerPolicy="no-referrer" key={url} src={url} alt="" className="h-10 w-10 rounded-sm object-cover" />
                      ))}
                      <label className={`${secondaryButton} cursor-pointer`}>
                        <Upload className="h-3.5 w-3.5" /> הוספת רפרנסים
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={async (e) => {
                            const files = [...(e.target.files ?? [])]
                            const urls = await Promise.all(files.map((f) => onUpload(f)))
                            setExtraRefs((cur) => [...cur, ...urls].slice(0, 4))
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        className={primaryButton}
                        disabled={!promptText.trim()}
                        onClick={() => {
                          if (panel.mode === 'touchup') {
                            // Only this image changes; the result waits for approval.
                            enqueue(target, { kind: 'render', mode: 'touchup', sourceUrl: current, prompt: promptText.trim(), refs: { extra: extraRefs } })
                          } else if (request) {
                            const refs = (request.refs as Record<string, unknown>) ?? {}
                            enqueue(target, { ...request, fixNote: promptText.trim(), refs: { ...refs, extra: extraRefs } })
                          }
                          setPromptText('')
                          setExtraRefs([])
                          setPanel({ target, mode: 'menu' })
                        }}
                      >
                        <Sparkles className="h-3.5 w-3.5" /> {panel.mode === 'touchup' ? 'ביצוע התיקון' : 'יצירה עם הפרומפט המתוקן'}
                      </button>
                    </div>
                  </div>
                )}
              </>
            )
          })()}
        </div>
      )}

      {/* Jobs */}
      {jobs.length > 0 && (
        <div className="rounded-sm bg-[#FBF9F6] p-3 text-xs">
          <p className="mb-1 flex items-center justify-between font-medium text-[#4A4A4A]">
            תהליכים ברקע ({jobs.filter((j) => j.status === 'running' || j.status === 'queued').length} פעילים)
            <button type="button" className="font-normal text-[#6F6A64] hover:underline" onClick={() => clearFinishedJobs(themeKey)}>
              ניקוי שהושלמו
            </button>
          </p>
          <p className="text-[#6F6A64]">אפשר לעבור לחבילות אחרות בזמן היצירה — התוצאות יחכו כאן לאישור.</p>
        </div>
      )}

      {/* Prompts */}
      <div>
        <button type="button" className="text-xs text-[#8B7340] hover:underline" onClick={() => setShowPrompts((v) => !v)}>
          {showPrompts ? 'הסתרת הפרומפטים הקבועים' : 'עריכת הפרומפטים הקבועים'}
        </button>
        {showPrompts && settings && (
          <div className="mt-2 space-y-2 rounded-sm border border-[#EFE8DF] p-3">
            {Object.keys(PROMPT_LABEL).map((key) => (
              <label key={key} className="block text-[11px] text-[#6B6B6B]">
                {PROMPT_LABEL[key]}
                <textarea
                  className={`${inputClass} h-32 text-left text-xs`}
                  dir="ltr"
                  value={settings.prompts[key] ?? ''}
                  onChange={(e) => setSettings({ ...settings, prompts: { ...settings.prompts, [key]: e.target.value } })}
                />
              </label>
            ))}
            <label className="block max-w-[12rem] text-[11px] text-[#6B6B6B]">
              עלות משוערת לתמונה ($)
              <input type="number" step="0.01" className={inputClass} value={settings.costPerImage} onChange={(e) => setSettings({ ...settings, costPerImage: Number(e.target.value) })} />
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                className={primaryButton}
                onClick={async () => {
                  try {
                    const saved = await apiFetch<AiSettings>('/api/admin/ai/settings', { method: 'PUT', body: { prompts: settings.prompts, costPerImage: settings.costPerImage } })
                    setSettings({ ...saved, defaults: settings.defaults })
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'השמירה נכשלה')
                  }
                }}
              >
                <Check className="h-4 w-4" /> שמירת הפרומפטים
              </button>
              <button type="button" className={secondaryButton} onClick={() => setSettings({ ...settings, prompts: { ...settings.defaults } })}>
                חזרה לברירת המחדל
              </button>
            </div>
            <p className="text-[11px] text-[#6F6A64]">מודל: {settings.model}. ההנחיות של החבילה, הסקלה והרפרנסים מתווספות לפרומפט הקבוע.</p>
          </div>
        )}
      </div>
      <p className="text-[11px] text-[#6F6A64]">{label} · מומלץ להתחיל בחבילה אחת ולבדוק דיוק, איכות ועלות לפני הפעלה רחבה.</p>
    </section>
  )
}

interface AiCheck {
  configured: boolean
  ok: boolean
  imageModel?: string | null
  message: string
}

/** Is the AI connected? Checked live when the AI screen opens. */
function AiConnection() {
  const [check, setCheck] = useState<AiCheck | null>(null)
  const [loading, setLoading] = useState(false)
  const run = () => {
    setLoading(true)
    apiFetch<AiCheck>('/api/admin/ai/check')
      .then(setCheck)
      .catch((err) => setCheck({ configured: false, ok: false, message: err instanceof Error ? err.message : 'הבדיקה נכשלה' }))
      .finally(() => setLoading(false))
  }
  useEffect(run, [])
  return (
    <button type="button" onClick={run} title="בדיקת החיבור מחדש" data-ai-connection className={`mr-auto ml-3 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] ${
      loading || !check ? 'bg-[#F3EDE5] text-[#6F6A64]' : check.ok ? 'bg-[#E8F0E1] text-[#55634A]' : 'bg-[#F6DCDC] text-[#A05A5A]'
    }`}>
      {loading || !check ? <Loader2 className="h-3 w-3 animate-spin" /> : check.ok ? <Check className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
      {loading || !check ? 'בודקים חיבור…' : check.ok ? `AI מחובר${check.imageModel ? ` · ${check.imageModel}` : ''}` : check.message}
    </button>
  )
}
