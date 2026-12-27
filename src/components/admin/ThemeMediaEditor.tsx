import { useMemo, useState } from 'react'
import { AlertCircle, ArrowRight, Check, ImagePlus, Loader2, Sparkles, Trash2, Upload, X } from 'lucide-react'
import { useData } from '../../contexts/DataContext'
import type { ColorScale } from '../../data/colorScales'
import { bundledDesignImages } from '../../data/designPackageImages'
import type { CatalogGender, CatalogTheme, PackageAgeGroupId } from '../../data/packageCatalog'
import { BUILDER_FIELDS, builderImage, builderOverrides, emptyThemeMedia, getThemeMedia, renderKey, type ThemeMedia, type RoomEditorialDetails } from '../../data/themeMedia'
import { WALL_LABEL, WALL_TYPES, type WallType } from '../../data/themeProducts'
import { apiFetch } from '../../utils/backend'
import { cardClass, primaryButton, secondaryButton } from './shared'
import { uploadTracked } from '../../data/siteMedia'
import { RoomEditorialEditor } from './RoomEditorialEditor'
import { AiStudio } from './AiStudio'

/**
 * Admin › a theme › "הדמיות וטיזרים": a teaser per color scale and a room
 * visualization per color scale × wall type, plus bulk upload that assigns each
 * file to its place (by file name, or with AI) for the admin to confirm.
 */

const GENDER_LABEL: Record<CatalogGender, string> = { boy: 'בנים', girl: 'בנות', unisex: 'ניטרלי' }

/** Where an uploaded file goes: "teaser:<scale>" or "render:<scale>:<wall>". */
type Target = string

interface Pending {
  file: File
  preview: string
  target: Target
  /** Why it was assigned there, or why it needs review. */
  reason: string
  overwrite: boolean
}

const clone = <T,>(value: T): T => structuredClone(value)

/** A JPEG data URL of the image, at most `size` px on its longer side. */
function downscale(file: File, size: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const ratio = Math.min(1, size / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * ratio)
      canvas.height = Math.round(img.height * ratio)
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/jpeg', 0.8))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('לא הצלחנו לקרוא את התמונה'))
    }
    img.src = url
  })
}

/** Guess the place from the file name: scale names / ids and wall words. */
export function guessTarget(fileName: string, scales: ColorScale[]): { target: Target; reason: string } {
  const name = fileName.toLowerCase().replace(/[_\-.]+/g, ' ')
  const scale = scales.find(
    (s) => name.includes(s.id.toLowerCase().replace(/-/g, ' ')) || name.includes(s.name.toLowerCase()) || s.questionnaireKeywords.some((k) => k && name.includes(k.toLowerCase())),
  )
  const teaser = /teaser|טיזר|קולאז|collage/.test(name)
  const wall: WallType | null = /covering|panel|wallpaper|חיפוי|טפט|הדבקה/.test(name) ? 'covering' : /paint|צביעה|צבע/.test(name) ? 'paint' : null
  if (!scale) return { target: '', reason: 'לא זוהה גוון בשם הקובץ — לבדיקה' }
  if (teaser) return { target: `teaser:${scale.id}`, reason: `לפי שם הקובץ: טיזר · ${scale.name}` }
  if (!wall) return { target: '', reason: `זוהה ${scale.name}, אבל לא סוג הקיר — לבדיקה` }
  return { target: `render:${scale.id}:${wall}`, reason: `לפי שם הקובץ: ${scale.name} · ${WALL_LABEL[wall]}` }
}

export function ThemeMediaEditor({
  gender,
  ageId,
  theme,
  scaleIds,
  colorScales,
  onClose,
}: {
  gender: CatalogGender
  ageId: PackageAgeGroupId
  theme: CatalogTheme
  scaleIds: string[]
  colorScales: ColorScale[]
  onClose: () => void
}) {
  const { getThemeMediaFor, saveThemeMedia, uploadImage } = useData()
  // Always the stored media: every change is saved at once, and AI results arrive in the background.
  const draft = getThemeMediaFor(gender, ageId, theme.id)
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState<{ ok: boolean; text: string; retry?: () => void } | null>(null)
  const [pending, setPending] = useState<Pending[]>([])
  const [classifying, setClassifying] = useState(false)

  const scales = useMemo(() => scaleIds.map((id) => colorScales.find((s) => s.id === id)).filter((s): s is ColorScale => Boolean(s)), [scaleIds, colorScales])
  const label = `${theme.name} · ${GENDER_LABEL[gender]} ${ageId}`
  const persist = async (next: ThemeMedia, text: string) => {
    await saveThemeMedia(gender, ageId, theme.id, next, label)
    setMessage({ ok: true, text })
  }

  /**
   * Applies a change to the newest stored media (an upload can take a while, and other changes may land meanwhile).
   * The file is already up when a save fails, so the retry saves only.
   */
  const apply = async (change: (media: ThemeMedia) => void, text: string) => {
    const next = clone(getThemeMedia(gender, ageId, theme.id) ?? emptyThemeMedia())
    change(next)
    try {
      await persist(next, text)
      return true
    } catch (err) {
      setMessage({ ok: false, text: `השמירה נכשלה, מה שהיה קודם נשאר באתר${err instanceof Error && err.message ? ` (${err.message})` : ''}`, retry: () => void apply(change, text) })
      return false
    }
  }

  const targetLabel = (target: Target) => {
    const [kind, scaleId, wall] = target.split(':')
    const scale = scales.find((s) => s.id === scaleId)?.name ?? scaleId
    return kind === 'teaser' ? `טיזר · ${scale}` : `הדמיה · ${scale} · ${WALL_LABEL[wall as WallType]}`
  }
  const occupied = (target: Target, media: ThemeMedia = draft) => {
    const [kind, scaleId, wall] = target.split(':')
    return kind === 'teaser' ? Boolean(media.teasers[scaleId]) : Boolean(media.renders[renderKey(scaleId, wall as WallType)]?.hero)
  }
  const place = (media: ThemeMedia, target: Target, url: string) => {
    const [kind, scaleId, wall] = target.split(':')
    if (kind === 'teaser') media.teasers[scaleId] = url
    else {
      const key = renderKey(scaleId, wall as WallType)
      media.renders[key] = { hero: url, gallery: media.renders[key]?.gallery ?? [] }
    }
  }

  const uploadTo = async (target: Target, file: File) => {
    setBusy(target)
    setMessage(null)
    try {
      const url = await uploadImage(file, 'package-gallery')
      await apply((next) => place(next, target, url), `${targetLabel(target)} — נשמר ומוצג באתר`)
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'ההעלאה נכשלה' })
    } finally {
      setBusy('')
    }
  }

  const removeFrom = async (target: Target) => {
    if (!confirm(`להסיר את ${targetLabel(target)}?`)) return
    const [kind, scaleId, wall] = target.split(':')
    await apply((next) => {
      if (kind === 'teaser') delete next.teasers[scaleId]
      else delete next.renders[renderKey(scaleId, wall as WallType)]
    }, `${targetLabel(target)} הוסר`)
  }

  const addGallery = async (scaleId: string, wall: WallType, files: FileList) => {
    const key = renderKey(scaleId, wall)
    setBusy(`gallery:${key}`)
    try {
      const urls = await Promise.all([...files].map((f) => uploadImage(f, 'package-gallery')))
      await apply((next) => {
        const slot = next.renders[key] ?? { hero: '', gallery: [] }
        next.renders[key] = { hero: slot.hero || urls[0], gallery: [...slot.gallery, ...(slot.hero ? urls : urls.slice(1))] }
      }, 'התמונות נוספו לגלריה')
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'ההעלאה נכשלה' })
    } finally {
      setBusy('')
    }
  }

  // ------------------------------------------------------------- bulk upload
  const addFiles = (files: FileList | null) => {
    if (!files?.length) return
    const next = [...files].map((file) => {
      const guess = guessTarget(file.name, scales)
      return { file, preview: URL.createObjectURL(file), target: guess.target, reason: guess.reason, overwrite: false }
    })
    setPending((current) => [...current, ...next])
  }

  /** AI suggests a place for each file the name did not settle; unsure ones stay for review. */
  const classifyWithAi = async () => {
    setClassifying(true)
    setMessage(null)
    try {
      const unresolved = pending.filter((p) => !p.target)
      // Small copies are enough to recognise colors and wall type, and keep the request light.
      const images = await Promise.all(unresolved.map((p) => downscale(p.file, 512)))
      const result = await apiFetch<{ results: { index: number; scaleId: string | null; kind: string | null; wall: string | null; confident: boolean; note: string }[] }>(
        '/api/admin/media/classify',
        {
          body: {
            theme: theme.name,
            scales: scales.map((s) => ({ id: s.id, name: s.name, colors: s.colors.map((c) => `${c.name} ${c.hex}`) })),
            images,
          },
        },
      )
      setPending((current) => {
        const next = [...current]
        unresolved.forEach((item, i) => {
          const r = result.results.find((x) => x.index === i)
          const index = next.indexOf(item)
          if (!r || index < 0) return
          const target = r.confident && r.scaleId ? (r.kind === 'teaser' ? `teaser:${r.scaleId}` : r.wall ? `render:${r.scaleId}:${r.wall}` : '') : ''
          next[index] = { ...item, target, reason: target ? `לפי AI: ${r.note}` : `AI לא בטוח — לבדיקה${r.note ? ` (${r.note})` : ''}` }
        })
        return next
      })
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? `הזיהוי נכשל: ${err.message}` : 'הזיהוי נכשל' })
    } finally {
      setClassifying(false)
    }
  }

  const duplicates = (target: Target) => pending.filter((p) => p.target === target).length > 1
  const ready = pending.length > 0 && pending.every((p) => p.target && !duplicates(p.target) && (!occupied(p.target) || p.overwrite))

  const confirmAll = async () => {
    setBusy('bulk')
    setMessage(null)
    try {
      const urls = await Promise.all(pending.map((item) => uploadImage(item.file, 'package-gallery')))
      const placed = pending.map((item, i) => ({ target: item.target, url: urls[i] }))
      const saved = await apply((next) => placed.forEach((p) => place(next, p.target, p.url)), `${placed.length} תמונות שויכו ונשמרו`)
      if (!saved) return
      pending.forEach((p) => URL.revokeObjectURL(p.preview))
      setPending([])
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? `השמירה נכשלה: ${err.message}` : 'השמירה נכשלה' })
    } finally {
      setBusy('')
    }
  }

  const targets: { value: Target; label: string }[] = scales.flatMap((s) => [
    { value: `teaser:${s.id}`, label: `טיזר · ${s.name}` },
    ...WALL_TYPES.map((w) => ({ value: `render:${s.id}:${w}`, label: `הדמיה · ${s.name} · ${WALL_LABEL[w]}` })),
  ])

  // Called, not mounted as a component: a new component type on every render would replace the file input while a file is being chosen.
  const cell = ({ target, url, bundled }: { target: Target; url: string; bundled: string }) => {
    const shown = url || bundled
    const origin = builderImage(draft, target)
    return (
      <div className="space-y-1.5">
        <div className="relative aspect-square overflow-hidden rounded-sm border border-[#E8DED2] bg-[#F7F4F0]">
          {shown ? (
            <img referrerPolicy="no-referrer" src={shown} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full items-center justify-center text-xs text-[#B07A4F]">חסר</span>
          )}
          {!url && bundled && <span className="absolute right-1 top-1 rounded-full bg-white/90 px-1.5 text-[10px] text-[#6B6158]">מהאתר</span>}
          {busy === target && (
            <span className="absolute inset-0 flex items-center justify-center bg-white/70">
              <Loader2 className="h-5 w-5 animate-spin text-[#8B7340]" />
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <label className={`${secondaryButton} flex-1 cursor-pointer justify-center px-2 text-xs`}>
            <Upload className="h-3 w-3" /> {url ? 'החלפה' : 'העלאה'}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file) return
                if (url && !confirm(`כבר יש ${targetLabel(target)}. להחליף?`)) return
                void uploadTo(target, file)
              }}
            />
          </label>
          {url && (
            <button type="button" aria-label="הסרה" className="text-[#8C8177] hover:text-[#A05A5A]" onClick={() => void removeFrom(target)}>
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
        {origin.state === 'same' && <p className="text-[11px] text-[#55634A]" data-builder="same">מאושר מה־Design Builder</p>}
        {origin.state === 'overridden' && (
          <p className="text-[11px] text-[#8B6A2B]" data-builder="overridden">
            הוחלף ידנית.{' '}
            <button type="button" className="underline" onClick={() => void apply((next) => place(next, target, origin.url), `${targetLabel(target)} — הוחזר לתמונה שאושרה בבילדר`)}>
              החזרה לתמונה מהבילדר
            </button>
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onClose}
        className="inline-flex items-center gap-1 text-sm text-[#8B7340] hover:underline"
      >
        <ArrowRight className="h-4 w-4" /> חזרה לנושא
      </button>
      <header>
        <p className="text-xs text-[#6F6A64]">
          {GENDER_LABEL[gender]} · גילאי {ageId}
        </p>
        <h3 className="text-2xl font-light text-[#3C3834]">הדמיות וטיזרים — {theme.name}</h3>
        <p className="mt-1 text-sm text-[#6B6B6B]">
          לכל גוון: טיזר אחד (מוצג לפני הרכישה) והדמיה לכל סוג קיר. הלקוח מקבל את ההדמיה שמתאימה לגוון ולסוג הקיר שבחר. כל העלאה נשמרת מיד.
        </p>
      </header>

      <section className={cardClass}>
        <h4 className="mb-1 text-base font-medium text-[#3C3834]">העלאה מרוכזת</h4>
        <p className="mb-3 text-xs text-[#6F6A64]">
          בוחרים את כל התמונות של הנושא בבת אחת. המערכת משייכת לפי שם הקובץ (למשל ״כחולים-חיפוי.jpg״, ״teaser-warm.png״), ומה שלא זוהה אפשר לזהות עם AI או לבחור ידנית. שום דבר לא נשמר לפני האישור.
        </p>
        <label className={`${primaryButton} cursor-pointer`}>
          <ImagePlus className="h-4 w-4" /> בחירת תמונות
          <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => addFiles(e.target.files)} />
        </label>

        {pending.length > 0 && (
          <div className="mt-4 space-y-2">
            {pending.map((item, index) => {
              const taken = item.target && occupied(item.target)
              const dup = item.target && duplicates(item.target)
              return (
                <div key={item.preview} className={`flex flex-wrap items-center gap-3 rounded-sm border p-2 ${item.target && !dup ? 'border-[#EFE8DF]' : 'border-[#E9D3A8] bg-[#FFFBF3]'}`}>
                  <img referrerPolicy="no-referrer" src={item.preview} alt="" className="h-16 w-16 rounded-sm object-cover" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate text-xs text-[#6B6B6B]" dir="ltr">
                      {item.file.name}
                    </p>
                    <select
                      className="w-full rounded-sm border border-[#E8DED2] bg-white px-2 py-1 text-sm"
                      value={item.target}
                      onChange={(e) => setPending((current) => current.map((p, i) => (i === index ? { ...p, target: e.target.value, reason: 'נבחר ידנית', overwrite: false } : p)))}
                    >
                      <option value="">— לבחור מיקום —</option>
                      {targets.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                          {occupied(t.value) ? ' (קיימת)' : ''}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-[#6F6A64]">{dup ? 'שתי תמונות לאותו מיקום — יש לבחור אחת' : item.reason}</p>
                    {taken && !dup && (
                      <label className="flex items-center gap-1.5 text-[11px] text-[#8B6A2B]">
                        <input
                          type="checkbox"
                          checked={item.overwrite}
                          onChange={(e) => setPending((current) => current.map((p, i) => (i === index ? { ...p, overwrite: e.target.checked } : p)))}
                        />
                        כבר יש תמונה במיקום הזה — להחליף אותה
                      </label>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label="הסרה מהרשימה"
                    className="text-[#8C8177] hover:text-[#A05A5A]"
                    onClick={() => setPending((current) => current.filter((_, i) => i !== index))}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )
            })}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button type="button" className={primaryButton} disabled={!ready || busy === 'bulk'} onClick={() => void confirmAll()}>
                {busy === 'bulk' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                אישור ושמירת כל השיוכים
              </button>
              {pending.some((p) => !p.target) && (
                <button type="button" className={secondaryButton} disabled={classifying} onClick={() => void classifyWithAi()}>
                  {classifying ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  זיהוי עם AI למה שלא זוהה
                </button>
              )}
              <button type="button" className={secondaryButton} onClick={() => setPending([])}>
                ביטול
              </button>
              {!ready && <span className="text-xs text-[#8B6A2B]">יש לבחור מיקום לכל תמונה (ואישור החלפה כשצריך)</span>}
            </div>
          </div>
        )}
      </section>

      <section className={cardClass}>
        <div className="grid grid-cols-[6rem_repeat(3,minmax(0,1fr))] gap-3 text-center text-xs text-[#6B6B6B]">
          <span />
          <span>טיזר</span>
          {WALL_TYPES.map((w) => (
            <span key={w}>הדמיה · {WALL_LABEL[w]}</span>
          ))}
          {scales.map((scale) => {
            const bundled = bundledDesignImages(gender, ageId, theme.id, scale.id)
            return (
              <div key={scale.id} className="contents">
                <span className="self-center text-right text-sm text-[#3C3834]">{scale.name}</span>
                <div className="space-y-1">
                  {cell({ target: `teaser:${scale.id}`, url: draft.teasers[scale.id] ?? '', bundled: bundled.teaser })}
                  {/* By default both wall types share the teaser; a covering-only one is optional. */}
                  {draft.teasers[`${scale.id}:covering`] ? (
                    <div className="flex items-center gap-1 text-[11px] text-[#6B6B6B]">
                      <img referrerPolicy="no-referrer" src={draft.teasers[`${scale.id}:covering`]} alt="" className="h-8 w-8 rounded-sm object-cover" /> טיזר נפרד לחיפוי
                      <button
                        type="button"
                        className="text-[#A05A5A] hover:underline"
                        onClick={() => {
                          const next = structuredClone(draft)
                          delete next.teasers[`${scale.id}:covering`]
                          void persist(next, 'הטיזר הנפרד לחיפוי הוסר')
                        }}
                      >
                        הסרה
                      </button>
                    </div>
                  ) : (
                    <label className="block cursor-pointer text-[11px] text-[#8B7340] hover:underline">
                      + טיזר נפרד לגרסת החיפוי (לא חובה)
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0]
                          if (!file) return
                          e.target.value = ''
                          try {
                            const url = await uploadImage(file, 'package-gallery')
                            await apply((next) => { next.teasers[`${scale.id}:covering`] = url }, 'טיזר נפרד לחיפוי נשמר')
                          } catch (err) {
                            setMessage({ ok: false, text: err instanceof Error ? err.message : 'ההעלאה נכשלה' })
                          }
                        }}
                      />
                    </label>
                  )}
                </div>
                {WALL_TYPES.map((wall) => {
                  const slot = draft.renders[renderKey(scale.id, wall)]
                  return (
                    <div key={wall} className="space-y-1">
                      {cell({ target: `render:${scale.id}:${wall}`, url: slot?.hero ?? '', bundled: wall === 'paint' && bundled.hero !== bundled.teaser ? bundled.hero : '' })}
                      <label className="block cursor-pointer text-[11px] text-[#8B7340] hover:underline">
                        + תמונות נוספות לגלריה{slot?.gallery.length ? ` (${slot.gallery.length})` : ''}
                        <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => e.target.files && void addGallery(scale.id, wall, e.target.files)} />
                      </label>
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      </section>

      <section className={cardClass}>
        <h3 className="mb-3 text-lg">תוכן ומדיה בעמוד החדר האישי — לפי גרסה</h3>
        {scales.flatMap(scale=>WALL_TYPES.map(wall=>{
          const key=renderKey(scale.id,wall)
          const changed=builderOverrides(draft,key)
          return <div key={key}><RoomEditorialEditor key={key+JSON.stringify(changed)} label={scale.name+' · '+WALL_LABEL[wall]} value={draft.roomDetails?.[key]||{}} gallery={draft.renders[key]?.gallery||[]} onUpload={(file,kind)=>kind==='video'?uploadTracked(file,'package-gallery'):uploadImage(file,'package-gallery')} onSave={async (details:RoomEditorialDetails,gallery:string[])=>{
            const latest=structuredClone(getThemeMedia(gender,ageId,theme.id)??emptyThemeMedia())
            latest.roomDetails={...latest.roomDetails,[key]:details}
            const slot=latest.renders[key]
            if(slot)latest.renders[key]={...slot,gallery}
            await persist(latest,'תוכן החדר נשמר')
          }}/>
            {changed.length>0&&<div className="mb-3 flex flex-wrap items-center gap-2 bg-[#FBF4E6] px-3 py-2 text-xs text-[#6F5524]" data-builder-overrides>
              <span>שונה ידנית מהערך שאושר בבילדר:</span>
              {changed.map(field=><button key={field} type="button" className="min-h-[36px] border border-[#E2CFA6] bg-white px-2" onClick={()=>void apply(next=>{const origin=next.builder?.roomDetails[key];if(origin)next.roomDetails={...next.roomDetails,[key]:{...next.roomDetails?.[key],[field]:structuredClone(origin[field])}}},`${BUILDER_FIELDS[field]} — הוחזר לערך מהבילדר`)}>{BUILDER_FIELDS[field]} · החזרה</button>)}
            </div>}</div>
        }))}
      </section>

      <AiStudio
        gender={gender}
        ageId={ageId}
        theme={theme}
        scales={scales}
        media={draft}
        label={label}
        onSave={persist}
        onUpload={(file) => uploadImage(file, 'package-gallery')}
      />

      {message && (
        <p role={message.ok ? 'status' : 'alert'} data-media-message className={`sticky bottom-2 z-10 flex flex-wrap items-center gap-1 border border-[#E8DED2] bg-white px-3 py-2 text-sm ${message.ok ? 'text-[#4F6B47]' : 'text-[#A05A5A]'}`}>
          {message.ok ? <Check className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
          {message.text}
          {message.retry && <button type="button" className={`${secondaryButton} mr-2`} onClick={message.retry}>שמירה חוזרת</button>}
        </p>
      )}
    </div>
  )
}
