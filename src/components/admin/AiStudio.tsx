import { useEffect, useState } from 'react'
import { AlertCircle, Check, Loader2, RefreshCw, Sparkles, Upload, X } from 'lucide-react'
import type { ColorScale } from '../../data/colorScales'
import type { CatalogGender, CatalogTheme, PackageAgeGroupId } from '../../data/packageCatalog'
import { emptyThemeMedia, getThemeMedia, renderKey, type ThemeMedia, type VersionRefs } from '../../data/themeMedia'
import { WALL_LABEL, type WallType } from '../../data/themeProducts'
import { apiFetch } from '../../utils/backend'
import { clearFinishedJobs, enqueueAiJob, retryAiJob, serialize, useAiJobs, type JobStatus } from '../../utils/aiJobs'
import { cardClass, inputClass, labelClass, primaryButton, secondaryButton } from './shared'

/**
 * AI versions of a theme's visualizations and teasers (pilot): one source image
 * (usually the warm color scale) → a version per color scale and wall type,
 * made only from the references uploaded here. Results wait for approval and are
 * never shown to customers before it.
 */

const clone = <T,>(value: T): T => structuredClone(value)
const JOB_LABEL: Record<JobStatus, string> = { queued: 'ממתין לביצוע', running: 'בתהליך…', done: 'ממתין לאישור', failed: 'נכשל' }

interface AiSettings {
  render: string
  teaser: string
  costPerImage: number
  model: string
  defaults: { render: string; teaser: string }
}

function ImageSlot({ label, url, onFile, onClear, small = false }: { label: string; url?: string; onFile: (file: File) => void; onClear?: () => void; small?: boolean }) {
  return (
    <div className="space-y-1">
      <span className="block text-[11px] text-[#6B6B6B]">{label}</span>
      <label className={`relative flex cursor-pointer items-center justify-center overflow-hidden rounded-sm border border-dashed border-[#D9C9B4] bg-[#FBF9F6] ${small ? 'h-16 w-16' : 'aspect-square w-full'}`}>
        {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : <Upload className="h-4 w-4 text-[#B5A99A]" />}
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
  const themeKey = `${gender}:${ageId}:${theme.id}`
  const jobs = useAiJobs(themeKey)
  const [open, setOpen] = useState(false)
  const [settings, setSettings] = useState<AiSettings | null>(null)
  const [showPrompts, setShowPrompts] = useState(false)
  const [what, setWhat] = useState<{ paint: boolean; covering: boolean; teaser: boolean }>({ paint: true, covering: false, teaser: false })
  const [fixFor, setFixFor] = useState<{ target: string; note: string } | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open || settings) return
    apiFetch<AiSettings>('/api/admin/ai/settings').then(setSettings, (err) => setError(err instanceof Error ? err.message : 'טעינת ההגדרות נכשלה'))
  }, [open, settings])

  const sources = media.sources ?? {}
  const sourceScaleId = sources.scaleId || scales[0]?.id || ''
  const refsOf = (scaleId: string, wall: WallType): VersionRefs => media.refs?.[renderKey(scaleId, wall)] ?? {}

  /** Saves on top of the latest stored media (other results may have arrived meanwhile). */
  const update = (mutate: (next: ThemeMedia) => void, text: string) =>
    serialize(themeKey, async () => {
      const next = clone(getThemeMedia(gender, ageId, theme.id) ?? media ?? emptyThemeMedia())
      mutate(next)
      await onSave(next, text)
    })

  const uploadTo = async (file: File, mutate: (next: ThemeMedia, url: string) => void, text: string) => {
    try {
      const url = await onUpload(file)
      await update((next) => mutate(next, url), text)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ההעלאה נכשלה')
    }
  }

  const setRefs = (scaleId: string, wall: WallType, patch: Partial<VersionRefs>) =>
    update((next) => {
      next.refs = { ...(next.refs ?? {}), [renderKey(scaleId, wall)]: { ...refsOf(scaleId, wall), ...(next.refs?.[renderKey(scaleId, wall)] ?? {}), ...patch } }
    }, 'הרפרנסים נשמרו')

  // ------------------------------------------------------------ the requests
  const scaleInfo = (scale: ColorScale) => ({ name: scale.name, colors: scale.colors.map((c) => ({ role: c.roleLabel, name: c.name, hex: c.hex, code: c.code })) })

  const plan = () => {
    const items: { target: string; label: string; request: Record<string, unknown>; skip?: string }[] = []
    for (const scale of scales) {
      if (scale.id === sourceScaleId) continue
      if (what.paint) {
        items.push(
          sources.paint
            ? { target: `render:${scale.id}:paint`, label: `הדמיה · ${scale.name} · ${WALL_LABEL.paint}`, request: { kind: 'render', wall: 'paint', sourceUrl: sources.paint, scale: scaleInfo(scale), refs: refsOf(scale.id, 'paint') } }
            : { target: '', label: '', request: {}, skip: 'חסרה הדמיית מקור לצביעה' },
        )
      }
      if (what.covering) {
        const refs = refsOf(scale.id, 'covering')
        const source = sources.covering || sources.paint
        items.push(
          !source
            ? { target: '', label: '', request: {}, skip: 'חסרה הדמיית מקור' }
            : !refs.coveringImage
              ? { target: '', label: '', request: {}, skip: `חסרה תמונת רפרנס של החיפוי ל${scale.name}` }
              : { target: `render:${scale.id}:covering`, label: `הדמיה · ${scale.name} · ${WALL_LABEL.covering}`, request: { kind: 'render', wall: 'covering', sourceUrl: source, scale: scaleInfo(scale), refs } },
        )
      }
      if (what.teaser) {
        items.push(
          sources.teaser
            ? { target: `teaser:${scale.id}`, label: `טיזר · ${scale.name}`, request: { kind: 'teaser', sourceUrl: sources.teaser, scale: scaleInfo(scale), refs: refsOf(scale.id, 'paint') } }
            : { target: '', label: '', request: {}, skip: 'חסר טיזר מקור' },
        )
      }
    }
    return items
  }

  const enqueue = (target: string, jobLabel: string, request: Record<string, unknown>) =>
    enqueueAiJob({
      themeKey,
      target,
      label: jobLabel,
      request: { ...request, themeName: theme.name, themeNote: media.aiNote ?? '' },
      onDone: (url, req) =>
        serialize(themeKey, async () => {
          const next = clone(getThemeMedia(gender, ageId, theme.id) ?? emptyThemeMedia())
          next.drafts = { ...(next.drafts ?? {}), [target]: { url, sourceUrl: String(req.sourceUrl), createdAt: new Date().toISOString(), ...(req.fixNote ? { fixNote: String(req.fixNote) } : {}) } }
          await onSave(next, `${jobLabel} — נוצרה וממתינה לאישור`)
        }),
    })

  const runPlan = () => {
    const items = plan()
    const runnable = items.filter((i) => !i.skip)
    const skipped = [...new Set(items.filter((i) => i.skip).map((i) => i.skip))]
    if (!runnable.length) {
      setError(skipped.length ? `אין מה ליצור: ${skipped.join(' · ')}` : 'בחרו מה ליצור')
      return
    }
    const cost = settings ? runnable.length * settings.costPerImage : null
    const ok = confirm(
      `ליצור ${runnable.length} תמונות עם AI?\n` +
        (cost !== null ? `עלות משוערת: כ-$${cost.toFixed(2)} (${settings!.costPerImage}$ לתמונה, ניתן לעדכן בהגדרות)\n` : '') +
        (skipped.length ? `\nידלגו: ${skipped.join(' · ')}\n` : '') +
        '\nהתוצאות יחכו לאישור שלך — שום דבר לא יוצג ללקוחות לפני כן. אפשר להמשיך לעבוד בזמן היצירה.',
    )
    if (!ok) return
    setError('')
    for (const item of runnable) enqueue(item.target, item.label, item.request)
  }

  // ------------------------------------------------------------ approval
  const drafts = Object.entries(media.drafts ?? {})
  const occupied = (target: string) => {
    const [kind, scaleId, wall] = target.split(':')
    return kind === 'teaser' ? Boolean(media.teasers[scaleId]) : Boolean(media.renders[renderKey(scaleId, wall as WallType)]?.hero)
  }
  const placeInto = (next: ThemeMedia, target: string, url: string) => {
    const [kind, scaleId, wall] = target.split(':')
    if (kind === 'teaser') next.teasers[scaleId] = url
    else {
      const key = renderKey(scaleId, wall as WallType)
      next.renders[key] = { hero: url, gallery: next.renders[key]?.gallery ?? [] }
    }
  }
  const labelOf = (target: string) => {
    const [kind, scaleId, wall] = target.split(':')
    const name = scales.find((s) => s.id === scaleId)?.name ?? scaleId
    return kind === 'teaser' ? `טיזר · ${name}` : `הדמיה · ${name} · ${WALL_LABEL[wall as WallType]}`
  }
  const approve = (target: string, url: string) => {
    if (occupied(target) && !confirm(`כבר יש ${labelOf(target)}. להחליף אותה בגרסה החדשה?`)) return
    void update((next) => {
      placeInto(next, target, url)
      if (next.drafts) delete next.drafts[target]
    }, `${labelOf(target)} אושרה ומוצגת באתר`)
  }
  const reject = (target: string) =>
    void update((next) => {
      if (next.drafts) delete next.drafts[target]
    }, 'הגרסה נדחתה')
  const regenerate = (target: string, fixNote = '') => {
    const item = plan().find((i) => i.target === target)
    const [kind, scaleId, wall] = target.split(':')
    const scale = scales.find((s) => s.id === scaleId)
    if (!scale) return
    const request =
      item?.request ??
      (kind === 'teaser'
        ? { kind: 'teaser', sourceUrl: sources.teaser, scale: scaleInfo(scale), refs: refsOf(scaleId, 'paint') }
        : { kind: 'render', wall, sourceUrl: wall === 'covering' ? sources.covering || sources.paint : sources.paint, scale: scaleInfo(scale), refs: refsOf(scaleId, wall as WallType) })
    enqueue(target, labelOf(target), { ...request, fixNote })
  }

  if (!open) {
    return (
      <section className={cardClass}>
        <button type="button" className="flex w-full items-center justify-between text-right" onClick={() => setOpen(true)}>
          <span>
            <span className="flex items-center gap-1.5 text-base font-medium text-[#3C3834]">
              <Sparkles className="h-4 w-4 text-[#8B7340]" /> יצירת גרסאות עם AI (פיילוט)
            </span>
            <span className="text-xs text-[#8B8B8B]">מעלים הדמיית מקור וטיזר מקור, מגדירים רפרנסים לכל גוון — וה-AI יוצר את שאר הגרסאות לאישורך.</span>
          </span>
          <span className="text-xs text-[#8B7340]">פתיחה</span>
        </button>
        {drafts.length > 0 && <p className="mt-2 text-xs text-[#8B6A2B]">{drafts.length} גרסאות ממתינות לאישור</p>}
      </section>
    )
  }

  return (
    <section className={`${cardClass} space-y-5`}>
      <div className="flex items-center justify-between">
        <h4 className="flex items-center gap-1.5 text-base font-medium text-[#3C3834]">
          <Sparkles className="h-4 w-4 text-[#8B7340]" /> יצירת גרסאות עם AI (פיילוט)
        </h4>
        <button type="button" className="text-xs text-[#8B8B8B] hover:underline" onClick={() => setOpen(false)}>
          סגירה
        </button>
      </div>

      {/* 1. Sources */}
      <div>
        <p className="mb-2 text-sm font-medium text-[#4A4A4A]">1. תמונות מקור</p>
        <div className="mb-2 max-w-xs">
          <label className={labelClass}>הגוון של תמונות המקור</label>
          <select className={inputClass} value={sourceScaleId} onChange={(e) => void update((next) => (next.sources = { ...(next.sources ?? {}), scaleId: e.target.value }), 'נשמר')}>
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
              ['paint', 'הדמיית מקור · צביעה'],
              ['covering', 'הדמיית מקור · חיפוי (לא חובה)'],
              ['teaser', 'טיזר מקור'],
            ] as const
          ).map(([key, text]) => (
            <ImageSlot
              key={key}
              label={text}
              url={sources[key]}
              onFile={(file) => void uploadTo(file, (next, url) => (next.sources = { ...(next.sources ?? {}), [key]: url }), 'תמונת המקור נשמרה')}
              onClear={() => void update((next) => next.sources && delete next.sources[key], 'הוסר')}
            />
          ))}
        </div>
        <p className="mt-1 text-[11px] text-[#8B8B8B]">בלי הדמיית מקור לחיפוי, גרסאות החיפוי ייווצרו מהדמיית הצביעה עם תמונת הרפרנס של החיפוי.</p>
      </div>

      {/* 2. References */}
      <div>
        <p className="mb-2 text-sm font-medium text-[#4A4A4A]">2. רפרנסים לכל גוון</p>
        <p className="mb-2 text-[11px] text-[#8B8B8B]">ה-AI משתמש רק ברפרנסים שמוגדרים כאן — לא בוחר גוון או חיפוי בעצמו. בלי קוד/תמונת גוון, ייעשה שימוש בגוון הקיר של הסקלה.</p>
        <div className="space-y-2">
          {scales.map((scale) => {
            const paint = refsOf(scale.id, 'paint')
            const covering = refsOf(scale.id, 'covering')
            return (
              <div key={scale.id} className="grid items-end gap-3 rounded-sm border border-[#EFE8DF] p-2 sm:grid-cols-[7rem_8rem_auto_auto_1fr]">
                <span className="text-sm text-[#3C3834]">{scale.name}</span>
                <label className="text-[11px] text-[#6B6B6B]">
                  קוד גוון הקיר
                  <input className={inputClass} dir="ltr" defaultValue={paint.colorCode ?? ''} onBlur={(e) => e.target.value !== (paint.colorCode ?? '') && void setRefs(scale.id, 'paint', { colorCode: e.target.value.trim() })} />
                </label>
                <ImageSlot small label="תמונת גוון" url={paint.colorImage} onFile={(file) => void uploadTo(file, (next, url) => (next.refs = { ...(next.refs ?? {}), [renderKey(scale.id, 'paint')]: { ...paint, colorImage: url } }), 'נשמר')} />
                <ImageSlot small label="רפרנס חיפוי" url={covering.coveringImage} onFile={(file) => void uploadTo(file, (next, url) => (next.refs = { ...(next.refs ?? {}), [renderKey(scale.id, 'covering')]: { ...covering, coveringImage: url } }), 'נשמר')} />
                <label className="text-[11px] text-[#6B6B6B]">
                  הנחיה לגוון הזה (לא חובה)
                  <input className={inputClass} defaultValue={paint.note ?? ''} onBlur={(e) => e.target.value !== (paint.note ?? '') && void (async () => { await setRefs(scale.id, 'paint', { note: e.target.value }); await setRefs(scale.id, 'covering', { note: e.target.value }) })()} />
                </label>
              </div>
            )
          })}
        </div>
        <label className="mt-2 block text-[11px] text-[#6B6B6B]">
          הנחיה לכל הגרסאות של הנושא (לא חובה)
          <input className={inputClass} defaultValue={media.aiNote ?? ''} onBlur={(e) => e.target.value !== (media.aiNote ?? '') && void update((next) => (next.aiNote = e.target.value), 'נשמר')} />
        </label>
      </div>

      {/* 3. Generate */}
      <div>
        <p className="mb-2 text-sm font-medium text-[#4A4A4A]">3. יצירה</p>
        <div className="flex flex-wrap gap-3 text-sm">
          {(
            [
              ['paint', 'הדמיות צביעה לכל הגוונים'],
              ['covering', 'הדמיות חיפוי לכל הגוונים'],
              ['teaser', 'טיזרים לכל הגוונים'],
            ] as const
          ).map(([key, text]) => (
            <label key={key} className="flex items-center gap-1.5">
              <input type="checkbox" checked={what[key]} onChange={(e) => setWhat({ ...what, [key]: e.target.checked })} />
              {text}
            </label>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="button" className={primaryButton} onClick={runPlan}>
            <Sparkles className="h-4 w-4" /> יצירה ({plan().filter((i) => !i.skip).length} תמונות
            {settings ? ` · כ-$${(plan().filter((i) => !i.skip).length * settings.costPerImage).toFixed(2)}` : ''})
          </button>
          <button type="button" className="text-xs text-[#8B7340] hover:underline" onClick={() => setShowPrompts((v) => !v)}>
            {showPrompts ? 'הסתרת הפרומפטים' : 'עריכת הפרומפטים הקבועים'}
          </button>
        </div>
        {error && (
          <p className="mt-2 flex items-center gap-1 text-xs text-[#A05A5A]">
            <AlertCircle className="h-3.5 w-3.5" /> {error}
          </p>
        )}
        {showPrompts && settings && (
          <div className="mt-3 space-y-2 rounded-sm border border-[#EFE8DF] p-3">
            <label className="block text-[11px] text-[#6B6B6B]">
              פרומפט קבוע להדמיות
              <textarea className={`${inputClass} h-40 text-left text-xs`} dir="ltr" value={settings.render} onChange={(e) => setSettings({ ...settings, render: e.target.value })} />
            </label>
            <label className="block text-[11px] text-[#6B6B6B]">
              פרומפט קבוע לטיזרים
              <textarea className={`${inputClass} h-40 text-left text-xs`} dir="ltr" value={settings.teaser} onChange={(e) => setSettings({ ...settings, teaser: e.target.value })} />
            </label>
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
                    setSettings({ ...(await apiFetch<AiSettings>('/api/admin/ai/settings', { method: 'PUT', body: settings })), defaults: settings.defaults })
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'השמירה נכשלה')
                  }
                }}
              >
                <Check className="h-4 w-4" /> שמירת הפרומפטים
              </button>
              <button type="button" className={secondaryButton} onClick={() => setSettings({ ...settings, render: settings.defaults.render, teaser: settings.defaults.teaser })}>
                חזרה לברירת המחדל
              </button>
            </div>
            <p className="text-[11px] text-[#8B8B8B]">מודל: {settings.model}. ההנחיה של הגוון ושל הנושא מתווספות לפרומפט הקבוע.</p>
          </div>
        )}
      </div>

      {/* Jobs */}
      {jobs.length > 0 && (
        <div className="rounded-sm bg-[#FBF9F6] p-3">
          <p className="mb-1 flex items-center justify-between text-sm font-medium text-[#4A4A4A]">
            סטטוס היצירה
            <button type="button" className="text-[11px] font-normal text-[#8B8B8B] hover:underline" onClick={() => clearFinishedJobs(themeKey)}>
              ניקוי שהושלמו
            </button>
          </p>
          <ul className="space-y-1 text-xs">
            {jobs.map((job) => (
              <li key={job.id} className="flex flex-wrap items-center gap-2">
                {job.status === 'running' && <Loader2 className="h-3 w-3 animate-spin" />}
                <span className="text-[#3C3834]">{job.label}</span>
                <span className={job.status === 'failed' ? 'text-[#A05A5A]' : 'text-[#8B8B8B]'}>{JOB_LABEL[job.status]}</span>
                {job.error && <span className="text-[#A05A5A]">{job.error}</span>}
                {job.status === 'failed' && (
                  <button type="button" className="inline-flex items-center gap-1 text-[#8B7340] hover:underline" onClick={() => retryAiJob(job.id)}>
                    <RefreshCw className="h-3 w-3" /> ניסיון חוזר
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 4. Approval */}
      {drafts.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-medium text-[#4A4A4A]">4. אישור הגרסאות ({drafts.length})</p>
          <div className="space-y-3">
            {drafts.map(([target, draft]) => (
              <div key={target} className="rounded-sm border border-[#EFE8DF] p-3">
                <p className="mb-2 text-sm text-[#3C3834]">
                  {labelOf(target)}
                  {draft.fixNote && <span className="mr-2 text-[11px] text-[#8B8B8B]">(תיקון: {draft.fixNote})</span>}
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-[11px] text-[#8B8B8B]">מקור</span>
                    <img src={draft.sourceUrl} alt="" className="aspect-square w-full rounded-sm object-cover" />
                  </div>
                  <div>
                    <span className="text-[11px] text-[#8B8B8B]">הגרסה שנוצרה</span>
                    <img src={draft.url} alt="" className="aspect-square w-full rounded-sm object-cover" />
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" className={primaryButton} onClick={() => approve(target, draft.url)}>
                    <Check className="h-4 w-4" /> אישור
                  </button>
                  <button type="button" className={secondaryButton} onClick={() => regenerate(target)}>
                    <RefreshCw className="h-3.5 w-3.5" /> יצירה מחדש
                  </button>
                  <button type="button" className={secondaryButton} onClick={() => setFixFor({ target, note: '' })}>
                    הנחיית תיקון
                  </button>
                  <label className={`${secondaryButton} cursor-pointer`}>
                    <Upload className="h-3.5 w-3.5" /> העלאה ידנית במקום
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        e.target.files?.[0] &&
                        void uploadTo(
                          e.target.files[0],
                          (next, url) => {
                            placeInto(next, target, url)
                            if (next.drafts) delete next.drafts[target]
                          },
                          `${labelOf(target)} — הועלתה ידנית ומוצגת באתר`,
                        )
                      }
                    />
                  </label>
                  <button type="button" className="inline-flex items-center gap-1 text-xs text-[#A05A5A] hover:underline" onClick={() => reject(target)}>
                    <X className="h-3.5 w-3.5" /> דחייה
                  </button>
                </div>
                {fixFor?.target === target && (
                  <div className="mt-2 flex gap-2">
                    <input className={inputClass} value={fixFor.note} onChange={(e) => setFixFor({ target, note: e.target.value })} placeholder="מה לתקן? למשל: הקיר יצא כהה מדי, לשמור על המדפים" autoFocus />
                    <button
                      type="button"
                      className={primaryButton}
                      disabled={!fixFor.note.trim()}
                      onClick={() => {
                        regenerate(target, fixFor.note.trim())
                        setFixFor(null)
                      }}
                    >
                      יצירה עם התיקון
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      <p className="text-[11px] text-[#8B8B8B]">{label} · מומלץ להתחיל בחבילה אחת ולבדוק דיוק, איכות ועלות לפני הפעלה רחבה.</p>
    </section>
  )
}
