import { useEffect, useState } from 'react'
import { Check, Loader2, Plus, Sparkles, Trash2, Upload } from 'lucide-react'
import { useData } from '../../contexts/DataContext'
import type { ColorScale } from '../../data/colorScales'
import { libraryId, type CoveringPattern, type PaintColor, type WallLibrary } from '../../data/wallLibrary'
import { apiFetch } from '../../utils/backend'
import { cardClass, inputClass, labelClass, primaryButton, secondaryButton } from './shared'

/**
 * Admin › "צבעים וחיפויים": the central library of wall paints and decorative
 * wall coverings (each pattern in its real colors), entered once and chosen per
 * theme. Images are kept in the site's storage.
 */

const clone = <T,>(value: T): T => structuredClone(value)
const PLACEHOLDER = '/assets/packages/item-decor.svg'

/** A small JPEG data URL, enough for the AI to recognise colors. */
function downscale(file: File, size = 512): Promise<string> {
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
    img.onerror = reject
    img.src = url
  })
}

function ScalePicker({ scales, value, onChange }: { scales: ColorScale[]; value: string[]; onChange: (ids: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1">
      {scales.map((s) => {
        const on = value.includes(s.id)
        return (
          <button
            key={s.id}
            type="button"
            onClick={() => onChange(on ? value.filter((x) => x !== s.id) : [...value, s.id])}
            className={`rounded-full border px-2 py-0.5 text-[11px] ${on ? 'border-[#8B7340] bg-[#F3EDE5] text-[#3C3834]' : 'border-[#E8DED2] bg-white text-[#6F6A64]'}`}
          >
            {s.name}
          </button>
        )
      })}
    </div>
  )
}

function ImageInput({ url, onFile, busy }: { url: string; onFile: (file: File) => void; busy?: boolean }) {
  return (
    <label className="relative block h-16 w-16 shrink-0 cursor-pointer overflow-hidden rounded-sm border border-[#E8DED2] bg-[#FBF9F6]">
      <img referrerPolicy="no-referrer" src={url || PLACEHOLDER} alt="" className="h-full w-full object-cover" />
      <span className="absolute inset-x-0 bottom-0 flex justify-center bg-white/80 py-0.5">{busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3 text-[#8B7340]" />}</span>
      <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
    </label>
  )
}

export function WallLibraryTab() {
  const { wallLibrary, saveWallLibrary, colorScales, uploadImage } = useData()
  const [draft, setDraft] = useState<WallLibrary>(() => clone(wallLibrary))
  const [savedJson, setSavedJson] = useState(() => JSON.stringify(wallLibrary))
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState('')
  const dirty = JSON.stringify(draft) !== savedJson
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  // The library may load after the tab opens: follow it as long as nothing was changed here.
  const [syncedJson, setSyncedJson] = useState(savedJson)
  const incoming = JSON.stringify(wallLibrary)
  useEffect(() => {
    if (incoming === syncedJson) return
    if (JSON.stringify(draft) === savedJson) setDraft(clone(wallLibrary))
    setSavedJson(incoming)
    setSyncedJson(incoming)
  }, [incoming, syncedJson, draft, savedJson, wallLibrary])

  const change = (mutate: (next: WallLibrary) => void) => {
    setDraft((current) => {
      const next = clone(current)
      mutate(next)
      return next
    })
    setMessage('')
  }
  const upload = async (key: string, file: File, apply: (url: string) => void) => {
    setBusy(key)
    try {
      apply(await uploadImage(file, 'product'))
    } catch (err) {
      alert(err instanceof Error ? err.message : 'ההעלאה נכשלה')
    } finally {
      setBusy('')
    }
  }
  const save = async () => {
    setSaving(true)
    try {
      await saveWallLibrary(draft)
      setSavedJson(JSON.stringify(draft))
      setMessage('נשמר ✓')
    } catch (err) {
      setMessage(err instanceof Error ? `השמירה נכשלה: ${err.message}` : 'השמירה נכשלה')
    } finally {
      setSaving(false)
    }
  }

  /** Many covering photos at once: the AI suggests the color scale of each, for the admin to confirm. */
  const bulkVariants = async (patternIndex: number, files: FileList) => {
    setBusy(`bulk:${patternIndex}`)
    try {
      const list = [...files]
      const urls = await Promise.all(list.map((f) => uploadImage(f, 'product')))
      let suggestions: { index: number; scaleId: string | null; confident: boolean }[] = []
      try {
        const images = await Promise.all(list.map((f) => downscale(f)))
        suggestions = (
          await apiFetch<{ results: { index: number; scaleId: string | null; confident: boolean }[] }>('/api/admin/media/classify', {
            body: { theme: draft.coverings[patternIndex].name || 'wall covering', scales: colorScales.map((s) => ({ id: s.id, name: s.name, colors: s.colors.map((c) => `${c.name} ${c.hex}`) })), images },
          })
        ).results
      } catch {
        // no AI: the admin assigns the scales
      }
      change((next) => {
        urls.forEach((url, i) => {
          const s = suggestions.find((x) => x.index === i)
          next.coverings[patternIndex].variants.push({
            id: libraryId('v'),
            colorName: list[i].name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
            image: url,
            scaleIds: s?.scaleId && s.confident ? [s.scaleId] : [],
            link: '',
          })
        })
      })
      setMessage(suggestions.length ? 'התמונות נוספו — בדקו את שיוך הגוונים שה-AI הציע ושמרו' : 'התמונות נוספו — בחרו גוון לכל אחת ושמרו')
    } catch (err) {
      alert(err instanceof Error ? err.message : 'ההעלאה נכשלה')
    } finally {
      setBusy('')
    }
  }

  const colorRow = (color: PaintColor, index: number) => (
    <div key={color.id} className="flex flex-wrap items-start gap-3 rounded-sm border border-[#EFE8DF] bg-[#FBF9F6] p-2">
      <ImageInput url={color.image} busy={busy === `c:${color.id}`} onFile={(file) => void upload(`c:${color.id}`, file, (url) => change((n) => (n.colors[index].image = url)))} />
      <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-3">
        <input className={inputClass} value={color.name} onChange={(e) => change((n) => (n.colors[index].name = e.target.value))} placeholder="שם הגוון" />
        <input className={`${inputClass} text-left`} dir="ltr" value={color.code} onChange={(e) => change((n) => (n.colors[index].code = e.target.value))} placeholder="קוד הצבע (למשל טמבור 7015)" />
        <input className={`${inputClass} text-left`} dir="ltr" value={color.link} onChange={(e) => change((n) => (n.colors[index].link = e.target.value.trim()))} placeholder="לינק למוצר / לספק" />
        <div className="sm:col-span-3">
          <ScalePicker scales={colorScales} value={color.scaleIds} onChange={(ids) => change((n) => (n.colors[index].scaleIds = ids))} />
        </div>
      </div>
      <button type="button" aria-label="מחיקה" className="text-[#8C8177] hover:text-[#A05A5A]" onClick={() => confirm(`למחוק את "${color.name}"?`) && change((n) => n.colors.splice(index, 1))}>
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  )

  const patternCard = (pattern: CoveringPattern, pi: number) => (
    <div key={pattern.id} className="space-y-3 rounded-sm border border-[#E8DED2] bg-white p-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <label>
          <span className={labelClass}>שם / מזהה החיפוי</span>
          <input className={inputClass} value={pattern.name} onChange={(e) => change((n) => (n.coverings[pi].name = e.target.value))} placeholder="למשל: חיפוי פסים עדין — דגם א'" />
        </label>
        <label>
          <span className={labelClass}>לינק לרכישה (ברירת מחדל לכל הגוונים)</span>
          <input className={`${inputClass} text-left`} dir="ltr" value={pattern.link} onChange={(e) => change((n) => (n.coverings[pi].link = e.target.value.trim()))} />
        </label>
        <label>
          <span className={labelClass}>מידות ופרופורציות</span>
          <input className={inputClass} value={pattern.dimensions} onChange={(e) => change((n) => (n.coverings[pi].dimensions = e.target.value))} placeholder="למשל: גליל 53×300 ס״מ, גובה פס 10 ס״מ" />
        </label>
        <label>
          <span className={labelClass}>הנחיות יישום בהדמיה</span>
          <input className={inputClass} value={pattern.notes} onChange={(e) => change((n) => (n.coverings[pi].notes = e.target.value))} placeholder="למשל: פסים אנכיים, שליש תחתון" />
        </label>
      </div>
      <div className="space-y-2">
        <p className="text-xs font-medium text-[#4A4A4A]">הגוונים של החיפוי (תמונה אמיתית לכל גוון)</p>
        {pattern.variants.map((v, vi) => (
          <div key={v.id} className={`flex flex-wrap items-start gap-3 rounded-sm border p-2 ${v.scaleIds.length ? 'border-[#EFE8DF] bg-[#FBF9F6]' : 'border-[#E9D3A8] bg-[#FFFBF3]'}`}>
            <ImageInput url={v.image} busy={busy === `v:${v.id}`} onFile={(file) => void upload(`v:${v.id}`, file, (url) => change((n) => (n.coverings[pi].variants[vi].image = url)))} />
            <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
              <input className={inputClass} value={v.colorName} onChange={(e) => change((n) => (n.coverings[pi].variants[vi].colorName = e.target.value))} placeholder="שם הגוון (בז׳, כחול…)" />
              <input className={`${inputClass} text-left`} dir="ltr" value={v.link} onChange={(e) => change((n) => (n.coverings[pi].variants[vi].link = e.target.value.trim()))} placeholder="לינק לווריאציה (לא חובה)" />
              <div className="sm:col-span-2">
                <ScalePicker scales={colorScales} value={v.scaleIds} onChange={(ids) => change((n) => (n.coverings[pi].variants[vi].scaleIds = ids))} />
                {!v.scaleIds.length && <p className="mt-0.5 text-[11px] text-[#8B6A2B]">בחרו לאיזו סקלה הגוון הזה שייך</p>}
              </div>
            </div>
            <button type="button" aria-label="מחיקת גוון" className="text-[#8C8177] hover:text-[#A05A5A]" onClick={() => change((n) => n.coverings[pi].variants.splice(vi, 1))}>
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondaryButton} onClick={() => change((n) => n.coverings[pi].variants.push({ id: libraryId('v'), colorName: '', image: '', scaleIds: [], link: '' }))}>
            <Plus className="h-3.5 w-3.5" /> גוון
          </button>
          <label className={`${secondaryButton} cursor-pointer`}>
            {busy === `bulk:${pi}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} העלאה מרוכזת של תמונות (AI משייך לסקלות)
            <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => e.target.files?.length && void bulkVariants(pi, e.target.files)} />
          </label>
          <button type="button" className="mr-auto text-xs text-[#A05A5A] hover:underline" onClick={() => confirm(`למחוק את החיפוי "${pattern.name}"?`) && change((n) => n.coverings.splice(pi, 1))}>
            מחיקת החיפוי
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-light text-[#4A4A4A]">צבעים וחיפויים</h2>
        <p className="mt-1 text-sm text-[#6B6B6B]">
          ספרייה מרכזית: כל גוון צבע וכל חיפוי (בכל הגוונים שלו) מוזנים פעם אחת, ונבחרים בכל חבילה ב״הדמיות וטיזרים״. ה-AI משתמש רק בתמונות האמיתיות שכאן, ופריט הקיר ברשימת המוצרים מתמלא מהן אוטומטית.
        </p>
      </div>

      <section className={cardClass}>
        <h3 className="mb-3 text-base font-medium text-[#3C3834]">גווני צבע לקירות ({draft.colors.length})</h3>
        <div className="space-y-2">{draft.colors.map(colorRow)}</div>
        <button type="button" className={`${secondaryButton} mt-3`} onClick={() => change((n) => n.colors.push({ id: libraryId('c'), name: '', code: '', image: '', scaleIds: [], link: '' }))}>
          <Plus className="h-3.5 w-3.5" /> גוון צבע
        </button>
      </section>

      <section className={cardClass}>
        <h3 className="mb-3 text-base font-medium text-[#3C3834]">חיפויי קיר דקורטיביים ({draft.coverings.length})</h3>
        <div className="space-y-3">{draft.coverings.map(patternCard)}</div>
        <button
          type="button"
          className={`${secondaryButton} mt-3`}
          onClick={() => change((n) => n.coverings.push({ id: libraryId('p'), name: '', link: '', dimensions: '', notes: '', variants: [] }))}
        >
          <Plus className="h-3.5 w-3.5" /> דוגמת חיפוי
        </button>
      </section>

      <div className="sticky bottom-0 z-10 flex items-center gap-3 rounded-sm border border-[#E8DED2] bg-white px-3 py-3">
        <button type="button" className={primaryButton} disabled={!dirty || saving} onClick={() => void save()}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} שמירה
        </button>
        {dirty && <span className="text-xs text-[#8B6A2B]">יש שינויים שלא נשמרו</span>}
        {message && <span className="text-sm text-[#4F6B47]">{message}</span>}
      </div>
    </div>
  )
}
