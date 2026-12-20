import { convertForItems } from '../../utils/affiliate'
import { HistoryPanel, logHistory } from './HistoryPanel'
import { ageSharedRowData, ageSharedRowId } from '../../data/ageSharedItems'
import { useEffect, useRef, useState } from 'react'
import { AlertCircle, ArrowDown, ArrowUp, Check, Eye, EyeOff, ImageIcon, Loader2, Plus, Trash2, Upload } from 'lucide-react'
import { useData } from '../../contexts/DataContext'
import { CATALOG_GENDERS, PACKAGE_AGE_GROUPS, THEME_CATALOG, type CatalogGender, type PackageAgeGroupId } from '../../data/packageCatalog'
import type { AgeSharedCategory, AgeSharedItem } from '../../data/ageSharedItems'
import { fetchProductImageUrl, productImagePreviewSrc } from '../../utils/productImage'
import { getThemeColorScaleIds } from '../../data/themeColorScales'
import { cardClass, inputClass, labelClass, primaryButton, secondaryButton } from './shared'

const GENDER_LABEL: Record<CatalogGender, string> = { boy: 'בנים', girl: 'בנות', unisex: 'ניטרלי' }
const PLACEHOLDER = '/assets/packages/item-decor.svg'

const emptyItem = (): AgeSharedItem => ({ name: '', link: '', notes: '', image: PLACEHOLDER })

/** How many packages (theme × color scale) of this age receive a product for these genders. */
function packagesReached(ageId: PackageAgeGroupId, genders: CatalogGender[] | undefined, scaleCount: number) {
  return CATALOG_GENDERS.filter(({ id }) => !genders?.length || genders.includes(id)).reduce(
    (sum, { id: gender }) =>
      sum +
      THEME_CATALOG[gender][ageId].reduce(
        (themeSum, theme) => themeSum + (getThemeColorScaleIds(gender, ageId, theme.id)?.length ?? scaleCount),
        0,
      ),
    0,
  )
}

/**
 * Admin: products added once per age group that every package of that age gets
 * automatically (merged into its shopping list on the site).
 */
export function AgeSharedItemsPanel() {
  const { ageSharedItems, saveAgeSharedItems, uploadImage, colorScales, reload } = useData()
  const [ageId, setAgeId] = useState<PackageAgeGroupId>('0-2')
  const [categories, setCategories] = useState<AgeSharedCategory[]>(ageSharedItems[ageId] ?? [])
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    setCategories(structuredClone(ageSharedItems[ageId] ?? []))
  }, [ageId, ageSharedItems])

  // Switching age clears feedback. A successful save also changes ageSharedItems;
  // clearing the message on that change would swallow the save confirmation.
  useEffect(() => setMessage(null), [ageId])

  const dirty = JSON.stringify(categories) !== JSON.stringify(ageSharedItems[ageId] ?? [])
  const itemCount = categories.reduce((sum, c) => sum + c.items.filter((i) => !i.hidden).length, 0)

  const updateCategory = (index: number, partial: Partial<AgeSharedCategory>) =>
    setCategories((current) => current.map((c, i) => (i === index ? { ...c, ...partial } : c)))
  const updateItem = (catIndex: number, itemIndex: number, partial: Partial<AgeSharedItem>) =>
    setCategories((current) =>
      current.map((c, i) =>
        i === catIndex ? { ...c, items: c.items.map((item, j) => (j === itemIndex ? { ...item, ...partial } : item)) } : c,
      ),
    )
  const moveItem = (catIndex: number, itemIndex: number, delta: number) =>
    setCategories((current) =>
      current.map((c, i) => {
        if (i !== catIndex) return c
        const to = itemIndex + delta
        if (to < 0 || to >= c.items.length) return c
        const items = [...c.items]
        const [moved] = items.splice(itemIndex, 1)
        items.splice(to, 0, moved)
        return { ...c, items }
      }),
    )

  const switchAge = (next: PackageAgeGroupId) => {
    if (dirty && !confirm('יש שינויים שלא נשמרו. לעבור גיל בלי לשמור?')) return
    setAgeId(next)
  }

  const save = async () => {
    const cleaned = categories
      .map((c) => ({ ...c, category: c.category.trim(), items: c.items.filter((i) => i.name.trim() || i.link.trim()) }))
      .filter((c) => c.items.length > 0)
    setSaving(true)
    setMessage(null)
    try {
      // New or changed links get their affiliate link automatically (when the account is connected).
      let toSave = cleaned
      try {
        const apply = await convertForItems(cleaned.flatMap((c) => c.items))
        toSave = cleaned.map((c) => ({ ...c, items: c.items.map(apply) }))
      } catch {
        // Saved without conversion; the next save (or "המרת כל הלינקים") converts them.
      }
      const before = ageSharedItems[ageId] ?? []
      await saveAgeSharedItems(ageId, toSave)
      // History, so the change can be undone (admin › היסטוריית שינויים).
      void logHistory(ageSharedRowId(ageId), 'age_shared_saved', `מוצרים קבועים · גילאי ${ageId}`, ageSharedRowData(ageId, before), ageSharedRowData(ageId, toSave))
      setMessage({ ok: true, text: 'נשמר — המוצרים מופיעים עכשיו בכל חבילות הגיל' })
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'השמירה נכשלה' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-2xl font-light text-[#3C3834]">מוצרים קבועים לפי גיל</h3>
        <p className="mt-1 text-sm text-[#6B6B6B]">
          מוצר שמוסיפים כאן מופיע אוטומטית ברשימת הקניות של כל החבילות באותו גיל — גם בחבילות שיתווספו בעתיד. מוצר
          נכנס לקטגוריה בשם זהה בחבילה, ואם אין כזו, נוצרת קטגוריה חדשה בסוף הרשימה.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {PACKAGE_AGE_GROUPS.map((group) => (
          <button
            key={group.id}
            type="button"
            onClick={() => switchAge(group.id)}
            className={`rounded-full border px-4 py-1.5 text-sm ${
              ageId === group.id ? 'border-[#4A4A4A] bg-[#4A4A4A] text-white' : 'border-[#E8DED2] bg-white text-[#4A4A4A] hover:bg-[#F9F7F4]'
            }`}
          >
            {group.label}
            <span className="ms-1.5 text-xs opacity-70">
              ({(ageSharedItems[group.id] ?? []).reduce((sum, c) => sum + c.items.length, 0)})
            </span>
          </button>
        ))}
      </div>

      <p className="rounded-sm bg-[#F3EDE5] px-3 py-2 text-sm text-[#5F574F]">
        {itemCount === 0
          ? `עדיין אין מוצרים קבועים לגילאי ${ageId}.`
          : `${itemCount} מוצרים קבועים לגילאי ${ageId} — עד ${packagesReached(ageId, undefined, colorScales.length)} חבילות מקבלות אותם.`}
      </p>

      {categories.map((category, catIndex) => (
        <div key={catIndex} className={cardClass}>
          <div className="mb-3 flex items-center gap-2">
            <input
              className={`${inputClass} font-medium`}
              value={category.category}
              onChange={(e) => updateCategory(catIndex, { category: e.target.value })}
              placeholder="שם הקטגוריה, למשל: עיצוב הבסיס"
            />
            <button
              type="button"
              aria-label="מחיקת הקטגוריה"
              className="shrink-0 text-[#8C8177] hover:text-[#A05A5A]"
              onClick={() => {
                if (category.items.length && !confirm(`למחוק את "${category.category}" ואת ${category.items.length} המוצרים בה?`)) return
                setCategories((current) => current.filter((_, i) => i !== catIndex))
              }}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-3">
            {category.items.map((item, itemIndex) => (
              <ItemRow
                key={itemIndex}
                item={item}
                ageId={ageId}
                scaleCount={colorScales.length}
                first={itemIndex === 0}
                last={itemIndex === category.items.length - 1}
                onChange={(partial) => updateItem(catIndex, itemIndex, partial)}
                onMove={(delta) => moveItem(catIndex, itemIndex, delta)}
                onRemove={() =>
                  setCategories((current) =>
                    current.map((c, i) => (i === catIndex ? { ...c, items: c.items.filter((_, j) => j !== itemIndex) } : c)),
                  )
                }
                onUpload={(file) => uploadImage(file, 'product')}
              />
            ))}
            <button
              type="button"
              className="flex items-center gap-1 text-sm text-[#8B7340] hover:underline"
              onClick={() => updateCategory(catIndex, { items: [...category.items, emptyItem()] })}
            >
              <Plus className="h-4 w-4" /> מוצר
            </button>
          </div>
        </div>
      ))}

      <button
        type="button"
        className={secondaryButton}
        onClick={() => setCategories((current) => [...current, { category: '', items: [emptyItem()] }])}
      >
        <Plus className="h-3.5 w-3.5" /> קטגוריה חדשה
      </button>

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 rounded-sm border border-[#E8DED2] bg-white px-3 py-3 shadow-[0_-6px_16px_rgba(90,70,50,0.06)]">
        <button type="button" className={primaryButton} disabled={!dirty || saving} onClick={save}>
          {saving ? 'שומרים...' : `שמירה לכל חבילות גילאי ${ageId}`}
        </button>
        <span className="mr-auto">
          <HistoryPanel entityId={ageSharedRowId(ageId)} onRestored={() => void reload()} />
        </span>
        {dirty && (
          <button type="button" className={secondaryButton} onClick={() => setCategories(structuredClone(ageSharedItems[ageId] ?? []))}>
            ביטול שינויים
          </button>
        )}
        {message && (
          <span className={`flex items-center gap-1 text-sm ${message.ok ? 'text-[#4F6B47]' : 'text-[#A05A5A]'}`}>
            {message.ok ? <Check className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
            {message.text}
          </span>
        )}
      </div>
    </div>
  )
}

function ItemRow({
  item,
  ageId,
  scaleCount,
  first,
  last,
  onChange,
  onMove,
  onRemove,
  onUpload,
}: {
  item: AgeSharedItem
  ageId: PackageAgeGroupId
  scaleCount: number
  first: boolean
  last: boolean
  onChange: (partial: Partial<AgeSharedItem>) => void
  onMove: (delta: number) => void
  onRemove: () => void
  onUpload: (file: File) => Promise<string>
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState<'upload' | 'fetch' | null>(null)
  const allGenders = !item.genders || item.genders.length === 0
  const toggleGender = (gender: CatalogGender) => {
    const current = item.genders && item.genders.length ? item.genders : []
    const next = current.includes(gender) ? current.filter((g) => g !== gender) : [...current, gender]
    onChange({ genders: next.length === CATALOG_GENDERS.length ? [] : next })
  }

  return (
    <div className={`rounded-sm p-3 ${item.hidden ? 'bg-[#F1EEEA] opacity-70' : 'bg-[#F9F7F4]'}`}>
      <div className="flex gap-3">
        <div className="shrink-0 text-center">
          <img referrerPolicy="no-referrer" src={productImagePreviewSrc(item.image || PLACEHOLDER)} alt="" className="h-20 w-20 rounded-sm border border-[#E8DED2] bg-white object-cover" />
          <div className="mt-1 flex justify-center gap-1">
            <button
              type="button"
              title="העלאת תמונה"
              className="rounded-sm border border-[#E8DED2] bg-white p-1 text-[#8B7340]"
              onClick={() => fileRef.current?.click()}
            >
              {busy === 'upload' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              title="משיכת תמונה מהקישור"
              disabled={!item.link.trim()}
              className="rounded-sm border border-[#E8DED2] bg-white p-1 text-[#8B7340] disabled:opacity-40"
              onClick={async () => {
                setBusy('fetch')
                try {
                  const result = await fetchProductImageUrl(item.link.trim())
                  if (result.imageUrl) onChange({ image: result.imageUrl })
                  else alert(result.error || 'לא נמצאה תמונה בקישור')
                } finally {
                  setBusy(null)
                }
              }}
            >
              {busy === 'fetch' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImageIcon className="h-3.5 w-3.5" />}
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              setBusy('upload')
              try {
                onChange({ image: await onUpload(file) })
              } catch {
                alert('העלאת התמונה נכשלה')
              } finally {
                setBusy(null)
              }
            }}
          />
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <input className={inputClass} value={item.name} onChange={(e) => onChange({ name: e.target.value })} placeholder="שם המוצר, למשל: מנורת לילה" />
          <input
            className={`${inputClass} text-left`}
            dir="ltr"
            value={item.link}
            onChange={(e) => onChange({ link: e.target.value })}
            placeholder="https://… קישור לרכישה"
          />
          <input className={inputClass} value={item.notes ?? ''} onChange={(e) => onChange({ notes: e.target.value })} placeholder="הערות (לא חובה)" />
          <div>
            <span className={labelClass}>למי המוצר מתאים</span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onChange({ genders: [] })}
                className={`rounded-full border px-2.5 py-0.5 text-xs ${allGenders ? 'border-[#8B7340] bg-[#F3EDE5]' : 'border-[#E8DED2] bg-white text-[#6F6A64]'}`}
              >
                כל החבילות
              </button>
              {CATALOG_GENDERS.map(({ id }) => {
                const on = !allGenders && item.genders!.includes(id)
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => toggleGender(id)}
                    className={`rounded-full border px-2.5 py-0.5 text-xs ${on ? 'border-[#8B7340] bg-[#F3EDE5]' : 'border-[#E8DED2] bg-white text-[#6F6A64]'}`}
                  >
                    רק {GENDER_LABEL[id]}
                  </button>
                )
              })}
              <span className="text-[11px] text-[#7E7469]">· יופיע ב-{packagesReached(ageId, item.genders, scaleCount)} חבילות</span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-center gap-1.5 text-[#8C8177]">
          <button type="button" aria-label="למעלה" disabled={first} onClick={() => onMove(-1)} className="hover:text-[#4A4A4A] disabled:opacity-30">
            <ArrowUp className="h-4 w-4" />
          </button>
          <button type="button" aria-label="למטה" disabled={last} onClick={() => onMove(1)} className="hover:text-[#4A4A4A] disabled:opacity-30">
            <ArrowDown className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label={item.hidden ? 'הצגה' : 'הסתרה'}
            title={item.hidden ? 'מוסתר מהלקוחות — לחיצה להצגה' : 'הסתרה מהלקוחות'}
            onClick={() => onChange({ hidden: !item.hidden })}
            className="hover:text-[#4A4A4A]"
          >
            {item.hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
          <button type="button" aria-label="מחיקה" onClick={onRemove} className="hover:text-[#A05A5A]">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )
}

