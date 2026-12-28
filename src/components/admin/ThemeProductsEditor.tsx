import { useEffect, useMemo, useState, type DragEvent } from 'react'
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  GripVertical,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react'
import { useData } from '../../contexts/DataContext'
import { buildCatalogVariantId } from '../../utils/packageVariants'
import { apiFetch } from '../../utils/backend'
import type { ColorScale } from '../../data/colorScales'
import type { CatalogGender, CatalogTheme, PackageAgeGroupId } from '../../data/packageCatalog'
import {
  SECTIONS,
  WALL_LABEL,
  WALL_TYPES,
  defaultWallItem,
  emptyLayer,
  localAdjustments,
  ageSharedKey,
  sectionForCategory,
  SECTION_LABEL as SECTION_LABELS,
  newItemId,
  resolveThemeProducts,
  scaleLayerKey,
  variantLayerKey,
  wallItemKey,
  type ProductItem,
  type ProductLayer,
  type ResolvedItem,
  type SectionId,
  type ThemeProducts,
  type WallType,
} from '../../data/themeProducts'
import { cardClass, inputClass, labelClass, primaryButton, secondaryButton } from './shared'
import { ProductIntake, inspectLinks } from './ProductIntake'
import { AliexpressPicker } from './AliexpressPicker'
import { ProductImages } from './ProductImages'
import { AssignToThemes } from './AssignToThemes'
import { productKey } from '../../utils/productKey'
import { AFFILIATE_LABEL, affiliateStateOf, convertForItems } from '../../utils/affiliate'
import { HistoryPanel, logHistory } from './HistoryPanel'
import { themeProductsRowId } from '../../data/themeProducts'

/**
 * Admin › a theme › "מוצרים וקישורים": the theme's main product list (three
 * sections) and, per color scale × wall type, that version's adjustments.
 */

const GENDER_LABEL: Record<CatalogGender, string> = { boy: 'בנים', girl: 'בנות', unisex: 'ניטרלי' }
const PLACEHOLDER = '/assets/packages/item-decor.svg'

type Version = { scaleId: string; wall: WallType }
type Scope = 'variant' | 'scale' | 'scales' | 'wall:paint' | 'wall:covering' | 'all'

const clone = <T,>(value: T): T => structuredClone(value)
const emptyItem = (): ProductItem => ({ id: newItemId(), name: '', link: '', notes: '', image: '' })

function layerOf(products: ThemeProducts, key: string): ProductLayer {
  if (!products.layers[key]) products.layers[key] = emptyLayer()
  return products.layers[key]
}

/** Drops empty layers so the saved row stays small. */
function tidy(products: ThemeProducts) {
  for (const [key, layer] of Object.entries(products.layers)) {
    if (!Object.keys(layer.replaced).length && !layer.removed.length && !layer.added.length) delete products.layers[key]
  }
  return products
}

function ItemFields({
  item,
  onChange,
  onUpload,
}: {
  item: ProductItem
  onChange: (item: ProductItem) => void
  onUpload: (file: File) => Promise<string>
}) {
  const [fetching, setFetching] = useState(false)
  /** Fills the empty name / image from the product page. */
  const fetchDetails = async () => {
    setFetching(true)
    try {
      const [found] = await inspectLinks([item.link])
      if (!found || (!found.title && !found.image)) alert(found?.problem || 'לא הצלחנו לשלוף פרטים מהקישור')
      else onChange({ ...item, name: item.name || found.suggestedName || found.title, image: item.image || found.image })
    } catch (err) {
      alert(err instanceof Error ? err.message : 'השליפה נכשלה')
    } finally {
      setFetching(false)
    }
  }
  return (
    <div className="space-y-3">
    <div className="flex items-start gap-3">
      <div className="grid flex-1 gap-2 sm:grid-cols-2">
        <input className={inputClass} value={item.name} onChange={(e) => onChange({ ...item, name: e.target.value })} placeholder="שם המוצר" />
        <input
          className={`${inputClass} text-left`}
          dir="ltr"
          value={item.link}
          onChange={(e) => onChange({ ...item, link: e.target.value.trim() })}
          placeholder="קישור קנייה https://…"
        />
        {/^https?:\/\//.test(item.link) && (!item.name || !item.image) && (
          <button type="button" className="text-right text-[11px] text-[#8B7340] hover:underline sm:col-span-2" disabled={fetching} onClick={() => void fetchDetails()}>
            {fetching ? 'שולפת פרטים…' : '⟳ שליפת שם ותמונה מהקישור'}
          </button>
        )}
        <input
          className={`${inputClass} sm:col-span-2`}
          value={item.notes ?? ''}
          onChange={(e) => onChange({ ...item, notes: e.target.value })}
          placeholder="הערה ללקוח (מידה, כמות, גוון…) — לא חובה"
        />
      </div>
    </div>
    <div className="grid gap-2 sm:grid-cols-2">
      <input className={inputClass} type="number" min="0" step="0.01" placeholder="מחיר משוער בש״ח" value={item.price??''} onChange={e=>onChange({...item,price:e.target.value===''?undefined:Number(e.target.value)})}/>
      <input className={inputClass} type="number" min="1" placeholder="כמות מומלצת" value={item.quantity??''} onChange={e=>onChange({...item,quantity:e.target.value===''?undefined:Math.max(1,Math.floor(Number(e.target.value)))})}/>
      <input className={inputClass} placeholder="ספק או חנות" value={item.supplier||''} onChange={e=>onChange({...item,supplier:e.target.value})}/>
      <input className={inputClass} placeholder="מידות" value={item.dimensions||''} onChange={e=>onChange({...item,dimensions:e.target.value})}/>
      <label className="text-sm"><input type="checkbox" checked={!!item.complementary} onChange={e=>onChange({...item,complementary:e.target.checked})}/> פריט משלים (לא בסל המקורי)</label>
    </div>
    <details className="border-t pt-2"><summary className="cursor-pointer text-sm">חלופות ({item.alternatives?.length||0})</summary>
      {(item.alternatives||[]).map((alt,i)=>{
        const set=(patch:Partial<typeof alt>)=>onChange({...item,alternatives:(item.alternatives||[]).map((a,j)=>j===i?{...a,...patch}:a)})
        return <div key={i} className="my-2 grid gap-2 border p-2 sm:grid-cols-2">
          <input className={inputClass} placeholder="שם החלופה" value={alt.name} onChange={e=>set({name:e.target.value})}/>
          <input className={inputClass} placeholder="קישור רכישה" value={alt.link} onChange={e=>set({link:e.target.value})}/>
          <input className={inputClass} placeholder="כתובת תמונה" value={alt.image} onChange={e=>set({image:e.target.value})}/>
          <input className={inputClass} type="number" min="0" placeholder="מחיר בש״ח" value={alt.price??''} onChange={e=>set({price:e.target.value===''?undefined:Number(e.target.value)})}/>
          <input className={inputClass} placeholder="מידות / הערה" value={alt.notes||''} onChange={e=>set({notes:e.target.value})}/>
          <button type="button" className="text-xs underline" onClick={()=>onChange({...item,alternatives:item.alternatives?.filter((_,j)=>j!==i)})}>מחיקת חלופה</button>
        </div>
      })}
      <button type="button" className="mt-2 text-xs underline" onClick={()=>onChange({...item,alternatives:[...(item.alternatives||[]),{name:'',image:'',link:''}]})}>+ הוספת חלופה</button>
      <AliexpressPicker query={item.name} taken={[item.link,...(item.alternatives||[]).map(a=>a.link)]} action="הוספה כחלופה" onPick={p=>onChange({...item,alternatives:[...(item.alternatives||[]).filter(a=>a.name||a.link||a.image),{name:p.title,image:p.image,link:p.url,supplier:'AliExpress',...(p.currency==='ILS'&&Number(p.price)>0?{price:Number(p.price)}:{})}]})}/>
    </details>
    <ProductImages item={item} onChange={onChange} onUpload={onUpload} />
    </div>
  )
}

function ItemSummary({ item, dim = false }: { item: ProductItem; dim?: boolean }) {
  return (
    <div className={`flex min-w-0 flex-1 items-center gap-3 ${dim ? 'opacity-50' : ''}`}>
      <img referrerPolicy="no-referrer" src={item.image || PLACEHOLDER} alt="" className="h-11 w-11 shrink-0 rounded-sm border border-[#EFE8DF] object-cover" />
      <div className="min-w-0">
        <p className={`truncate text-sm text-[#3C3834] ${dim ? 'line-through' : ''}`}>{item.name || 'מוצר ללא שם'}</p>
        {item.link ? (
          <a href={item.link} target="_blank" rel="noreferrer" dir="ltr" className="flex items-center gap-1 truncate text-[11px] text-[#8B7340]">
            <ExternalLink className="h-3 w-3 shrink-0" />
            <span className="truncate">{item.link.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60)}</span>
          </a>
        ) : (
          <p className="text-[11px] text-[#B07A4F]">אין קישור קנייה</p>
        )}
        {item.notes && <p className="truncate text-[11px] text-[#6F6A64]">{item.notes}</p>}
      </div>
      <AffiliateBadge item={item} />
    </div>
  )
}

function AffiliateBadge({ item }: { item: ProductItem }) {
  const state = affiliateStateOf(item)
  if (!state) return null
  return (
    <span title={item.affiliateMessage || ''} className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] ${AFFILIATE_LABEL[state].tone}`}>
      {AFFILIATE_LABEL[state].text}
    </span>
  )
}

export function ThemeProductsEditor({
  gender,
  ageId,
  theme,
  scaleIds,
  colorScales,
  onClose,
  initialVersion,
}: {
  /** Open straight on one version (from the readiness table). */
  initialVersion?: { scaleId: string; wall: WallType }
  gender: CatalogGender
  ageId: PackageAgeGroupId
  theme: CatalogTheme
  scaleIds: string[]
  colorScales: ColorScale[]
  onClose: () => void
}) {
  const { getThemeProducts, saveThemeProducts, uploadImage, ageSharedItems, reload } = useData()
  const [sharedEdit, setSharedEdit] = useState<{ key: string; item: ProductItem } | null>(null)
  const initial = useMemo(() => getThemeProducts(gender, ageId, theme.id), [getThemeProducts, gender, ageId, theme.id])
  const [draft, setDraft] = useState<ThemeProducts>(() => clone(initial.products))
  const [savedJson, setSavedJson] = useState(() => (initial.saved ? JSON.stringify(initial.products) : ''))
  const [view, setView] = useState<'master' | Version>(initialVersion ?? 'master')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [drag, setDrag] = useState<{ section: SectionId; index: number } | null>(null)
  /** The open action form in a version: which row and what action. */
  const [action, setAction] = useState<{ key: string; kind: 'replace' | 'remove' | 'edit' | 'add'; section: SectionId; item: ProductItem; r?: ResolvedItem } | null>(null)
  const [scope, setScope] = useState<Scope>('variant')
  const [overrideLocal, setOverrideLocal] = useState(false)
  /** Color scales chosen for the "several scales" scope. */
  const [pickedScales, setPickedScales] = useState<string[]>([])

  const scaleById = new Map(colorScales.map((scale) => [scale.id, scale]))
  const scaleName = (id: string) => scaleById.get(id)?.name ?? id
  const dirty = JSON.stringify(draft) !== savedJson
  // Leaving the page (closing the tab, reloading) with unsaved changes asks first.
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  const upload = (file: File) => uploadImage(file, 'product')
  const change = (mutate: (next: ThemeProducts) => void) => {
    setDraft((current) => {
      const next = clone(current)
      mutate(next)
      return tidy(next)
    })
    setMessage(null)
  }

  /** Every product in the list (main list, adjustments, wall items) — for affiliate conversion. */
  const mapAllItems = (products: ThemeProducts, fn: (item: ProductItem) => ProductItem): ThemeProducts => {
    const next = clone(products)
    for (const { id } of SECTIONS) next.master[id] = next.master[id].map(fn)
    for (const layer of Object.values(next.layers)) {
      for (const key of Object.keys(layer.replaced)) layer.replaced[key] = fn(layer.replaced[key])
      layer.added = layer.added.map((a) => ({ ...a, item: fn(a.item) }))
    }
    for (const key of Object.keys(next.wallItems)) next.wallItems[key] = fn(next.wallItems[key])
    if (next.ageShared) for (const key of Object.keys(next.ageShared.replaced)) next.ageShared.replaced[key] = fn(next.ageShared.replaced[key])
    return next
  }

  const save = async () => {
    setSaving(true)
    setMessage(null)
    try {
      // Product images are copied to the site's storage, so the original picture stays even if the shop page goes away.
      let withImages = draft
      try {
        const external = new Set<string>()
        const isExternal = (src?: string) => Boolean(src && /^https?:\/\//.test(src) && !/\/storage\/v1\/object\/public\/package-images\//.test(src))
        mapAllItems(draft, (item) => {
          for (const src of [item.image, ...(item.images ?? [])]) if (isExternal(src)) external.add(src)
          return item
        })
        const stored = new Map<string, string>()
        const list = [...external]
        for (let i = 0; i < list.length; i += 4) {
          await Promise.all(
            list.slice(i, i + 4).map(async (url) => {
              try {
                const result = await apiFetch<{ url?: string }>('/api/admin/products/store-image', { body: { url } })
                if (typeof result?.url === 'string' && /^https?:\/\//.test(result.url)) stored.set(url, result.url)
              } catch {
                // keep the shop's image
              }
            }),
          )
        }
        if (stored.size) withImages = mapAllItems(draft, (item) => ({
            ...item,
            image: stored.get(item.image) ?? item.image,
            ...(item.images ? { images: item.images.map((src) => stored.get(src) ?? src) } : {}),
          }))
      } catch {
        // images stay as they are
      }
      // New or changed links get their affiliate link automatically (when the account is connected).
      let toSave = withImages
      let affiliateNote = ''
      try {
        const all: ProductItem[] = []
        mapAllItems(withImages, (item) => (all.push(item), item))
        const apply = await convertForItems(all)
        toSave = mapAllItems(withImages, apply)
      } catch {
        affiliateNote = ' (המרת האפיליאייט לא הצליחה כרגע — תנוסה שוב בשמירה הבאה)'
      }
      const label = `${theme.name} · ${GENDER_LABEL[gender]} ${ageId}`
      await saveThemeProducts(gender, ageId, theme.id, toSave, label)
      // History with the stored row before and after, so the save can be undone.
      const rowId = themeProductsRowId(gender, ageId, theme.id)
      const row = (products: ThemeProducts) => ({ id: rowId, name: `רשימת מוצרים · ${label}`, kind: 'theme-products', gender, ageId, themeId: theme.id, label, products })
      void logHistory(rowId, 'theme_products_saved', label, savedJson ? row(JSON.parse(savedJson)) : null, row(toSave))
      setDraft(toSave)
      setSavedJson(JSON.stringify(toSave))
      setMessage({ ok: true, text: `נשמר — כל הגרסאות והלקוחות רואים את הרשימה המעודכנת${affiliateNote}` })
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? `השמירה נכשלה: ${err.message}` : 'השמירה נכשלה' })
    } finally {
      setSaving(false)
    }
  }

  const close = () => {
    if (dirty && !confirm('יש שינויים שלא נשמרו. לצאת בלי לשמור?')) return
    onClose()
  }

  /** How many versions adjust a main-list item (shown in the main list). */
  const adjustedIn = (itemId: string) => localAdjustments(draft, itemId, '').length

  // ---------------------------------------------------------------- main list
  const moveMaster = (section: SectionId, from: number, toSection: SectionId, to: number) =>
    change((next) => {
      const [item] = next.master[section].splice(from, 1)
      if (!item) return
      const target = next.master[toSection]
      target.splice(Math.max(0, Math.min(to, target.length)), 0, item)
    })

  const onDrop = (event: DragEvent, section: SectionId, index: number) => {
    event.preventDefault()
    if (!drag) return
    const to = drag.section === section && drag.index < index ? index - 1 : index
    moveMaster(drag.section, drag.index, section, to)
    setDrag(null)
  }

  /** Age-wide products this theme receives (by age and gender). */
  const sharedForTheme = (ageSharedItems[ageId] ?? []).flatMap((category) =>
    category.items
      .filter((item) => !item.hidden && (!item.genders?.length || item.genders.includes(gender)))
      .map((item) => ({ item, section: sectionForCategory(category.category) })),
  )

  const masterView = (
    <div className="space-y-4">
      <p className="rounded-sm bg-[#F3EDE5] px-3 py-2 text-sm text-[#5F574F]">
        כל המוצרים כאן מופיעים <b>בכל הגוונים ובשני סוגי הקיר</b>. שינוי כאן מתעדכן אוטומטית בכל הגרסאות שלא הוחלף בהן המוצר.
        גוררים מוצר כדי לשנות סדר או להעביר בין קטגוריות.
      </p>
      <ProductIntake
        existingKeys={new Set(SECTIONS.flatMap(({ id }) => draft.master[id].filter((i) => i.link).map((i) => productKey(i.link))))}
        onAdd={(items) => change((next) => items.forEach(({ section, item }) => next.master[section].push(item)))}
      />
      {SECTIONS.map(({ id: section, label }) => (
        <section
          key={section}
          className={cardClass}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => onDrop(e, section, draft.master[section].length)}
        >
          <h4 className="mb-3 flex items-center justify-between text-base font-medium text-[#3C3834]">
            {label}
            <span className="text-xs font-normal text-[#6F6A64]">{draft.master[section].length} מוצרים</span>
          </h4>
          {section === 'base' && (
            <p className="mb-2 rounded-sm border border-dashed border-[#E8DED2] px-3 py-2 text-xs text-[#6F6A64]">
              ראשון תמיד: פריט עיצוב הקיר (צבע או חיפוי) — נקבע לכל גוון וסוג קיר בלשונית הגרסה.
            </p>
          )}
          <div className="space-y-2">
            {draft.master[section].map((item, index) => {
              const adjusted = adjustedIn(item.id)
              return (
                <div
                  key={item.id}
                  draggable
                  onDragStart={() => setDrag({ section, index })}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.stopPropagation()
                    onDrop(e, section, index)
                  }}
                  className={`rounded-sm border p-3 ${item.hidden ? 'border-[#EFE8DF] bg-[#F4F1ED] opacity-70' : 'border-[#EFE8DF] bg-[#FBF9F6]'} ${
                    drag?.section === section && drag.index === index ? 'ring-2 ring-[#C8B6A6]' : ''
                  }`}
                >
                  <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-[#6B6B6B]">
                    <GripVertical className="h-4 w-4 cursor-grab text-[#8C8177]" aria-label="גרירה" />
                    <button type="button" aria-label="למעלה" disabled={index === 0} className="disabled:opacity-30" onClick={() => moveMaster(section, index, section, index - 1)}>
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="למטה"
                      disabled={index === draft.master[section].length - 1}
                      className="disabled:opacity-30"
                      onClick={() => moveMaster(section, index, section, index + 1)}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <select
                      aria-label="העברה לקטגוריה"
                      value={section}
                      onChange={(e) => moveMaster(section, index, e.target.value as SectionId, Number.MAX_SAFE_INTEGER)}
                      className="rounded-sm border border-[#E8DED2] bg-white px-1 py-0.5"
                    >
                      {SECTIONS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.id === section ? `בקטגוריה: ${s.label}` : `העברה ל: ${s.label}`}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 rounded-full border border-[#E8DED2] bg-white px-2 py-0.5"
                      onClick={() => change((next) => (next.master[section][index].hidden = !item.hidden))}
                    >
                      {item.hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      {item.hidden ? 'מוסתר מהלקוחות' : 'מוצג'}
                    </button>
                    {adjusted > 0 && <span className="rounded-full bg-[#FBF4E6] px-2 py-0.5 text-[#8B6A2B]">מותאם ב-{adjusted} גרסאות</span>}
                    <AffiliateBadge item={item} />
                    <button
                      type="button"
                      aria-label="מחיקת מוצר"
                      className="mr-auto text-[#8C8177] hover:text-[#A05A5A]"
                      onClick={() => {
                        if (!confirm(`למחוק את "${item.name || 'המוצר'}" מהרשימה הראשית? הוא יוסר מכל הגרסאות.`)) return
                        change((next) => {
                          next.master[section].splice(index, 1)
                          for (const layer of Object.values(next.layers)) {
                            delete layer.replaced[item.id]
                            layer.removed = layer.removed.filter((id) => id !== item.id)
                          }
                        })
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <ItemFields item={item} onUpload={upload} onChange={(updated) => change((next) => (next.master[section][index] = updated))} />
                  <AssignToThemes item={item} section={section} current={{ gender, ageId, themeId: theme.id }} />
                </div>
              )
            })}
          </div>
          <button type="button" className={`${secondaryButton} mt-3`} onClick={() => change((next) => next.master[section].push(emptyItem()))}>
            <Plus className="h-3.5 w-3.5" /> הוספת מוצר
          </button>
        </section>
      ))}
      {sharedForTheme.length > 0 && (
        <section className={cardClass}>
          <h4 className="mb-1 text-base font-medium text-[#3C3834]">מוצרים קבועים לגילאי {ageId}</h4>
          <p className="mb-3 text-xs text-[#6F6A64]">
            מגיעים אוטומטית לכל החבילות בגיל הזה (מנוהלים ב״מוצרים קבועים לפי גיל״). כאן אפשר להסיר או להחליף אותם לנושא הזה בלבד.
          </p>
          <div className="space-y-2">
            {sharedForTheme.map(({ item, section }) => {
              const key = ageSharedKey(item)
              const removed = draft.ageShared?.removed.includes(key)
              const replacement = draft.ageShared?.replaced[key]
              return (
                <div key={key} className={`rounded-sm border p-2.5 ${removed ? 'border-dashed border-[#E8D3D3] bg-[#FDFAFA]' : 'border-[#EFE8DF] bg-[#FBF9F6]'}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <ItemSummary item={{ ...item, ...(replacement ?? {}), id: key }} dim={removed} />
                    <span className="rounded-full bg-[#F3EEE8] px-2 py-0.5 text-[11px] text-[#6B6158]">
                      {removed ? 'הוסר מהנושא' : replacement ? 'הוחלף בנושא הזה' : `קבוע לגיל · ${SECTION_LABELS[section]}`}
                    </span>
                    {removed || replacement ? (
                      <button
                        type="button"
                        className={secondaryButton}
                        onClick={() =>
                          change((next) => {
                            const adjust = (next.ageShared ??= { removed: [], replaced: {} })
                            adjust.removed = adjust.removed.filter((k) => k !== key)
                            delete adjust.replaced[key]
                          })
                        }
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> שחזור
                      </button>
                    ) : (
                      <>
                        <button type="button" className={secondaryButton} onClick={() => setSharedEdit({ key, item: { ...item, id: key } })}>
                          החלפה
                        </button>
                        <button
                          type="button"
                          className={secondaryButton}
                          onClick={() => change((next) => (next.ageShared ??= { removed: [], replaced: {} }).removed.push(key))}
                        >
                          הסרה מהנושא
                        </button>
                      </>
                    )}
                  </div>
                  {sharedEdit?.key === key && (
                    <div className="mt-2 space-y-2 rounded-sm border border-[#D9C9B4] bg-white p-3">
                      <ItemFields item={sharedEdit.item} onUpload={upload} onChange={(updated) => setSharedEdit({ key, item: updated })} />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          className={primaryButton}
                          onClick={() => {
                            change((next) => ((next.ageShared ??= { removed: [], replaced: {} }).replaced[key] = sharedEdit.item))
                            setSharedEdit(null)
                          }}
                        >
                          <Check className="h-4 w-4" /> החלפה בנושא הזה
                        </button>
                        <button type="button" className={secondaryButton} onClick={() => setSharedEdit(null)}>
                          ביטול
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )

  // ---------------------------------------------------------------- a version
  const version = view === 'master' ? null : view
  const resolved = version ? resolveThemeProducts(draft, version.scaleId, version.wall, scaleById.get(version.scaleId)) : null

  const scopeLabel = (key?: string) => {
    if (!key || !version) return ''
    if (key.startsWith('variant:')) return 'בגרסה זו בלבד'
    if (key.startsWith('scale:')) return `ב${scaleName(key.slice(6))} (שני סוגי הקיר)`
    if (key === 'wall:paint') return 'בכל גרסאות הצביעה'
    if (key === 'wall:covering') return 'בכל גרסאות החיפוי'
    return ''
  }
  const scopeKey = (s: Scope): string =>
    !version ? '' : s === 'variant' ? variantLayerKey(version.scaleId, version.wall) : s === 'scale' ? scaleLayerKey(version.scaleId) : s

  const scopeOptions: { id: Scope; label: string }[] = version
    ? [
        { id: 'variant', label: `רק בגרסה הזו (${scaleName(version.scaleId)} · ${WALL_LABEL[version.wall]})` },
        { id: 'scale', label: `${scaleName(version.scaleId)} — בשני סוגי הקיר` },
        { id: 'scales', label: 'כמה גוונים לבחירה (שני סוגי הקיר)…' },
        { id: 'wall:paint', label: 'כל הגוונים — קיר בצביעה בלבד' },
        { id: 'wall:covering', label: 'כל הגוונים — חיפוי קיר בלבד' },
        { id: 'all', label: 'כל הגרסאות בחבילה (הרשימה הראשית)' },
      ]
    : []

  const openAction = (kind: 'replace' | 'remove' | 'edit' | 'add', section: SectionId, item: ProductItem, r?: ResolvedItem) => {
    setAction({ key: `${kind}:${section}:${item.id}`, kind, section, item: clone(item), r })
    setScope('variant')
    setOverrideLocal(false)
    setPickedScales(version ? [version.scaleId] : [])
  }

  const conflictsFor = (itemId: string, target: string) => localAdjustments(draft, itemId, target === 'all' ? '' : target)

  const applyAction = () => {
    if (!action || !version) return
    const { kind, section, item, r } = action
    if (scope === 'scales' && pickedScales.length === 0) return alert('בחרו לפחות גוון אחד')
    // "Several scales": the same change in each chosen scale's layer.
    const targets = scope === 'scales' ? pickedScales.map((id) => scaleLayerKey(id)) : [scopeKey(scope)]
    for (const target of targets) applyTo(target, kind, section, item, r)
    setAction(null)
  }

  const applyTo = (target: string, kind: 'replace' | 'remove' | 'edit' | 'add', section: SectionId, item: ProductItem, r?: ResolvedItem) => {
    change((next) => {
      const clearLocal = (itemId: string) => {
        for (const [key, layer] of Object.entries(next.layers)) {
          if (key === target) continue
          delete layer.replaced[itemId]
          layer.removed = layer.removed.filter((id) => id !== itemId)
        }
      }
      if (kind === 'add') {
        if (scope === 'all') next.master[section].push(item)
        else layerOf(next, target).added.push({ section, item })
        return
      }
      if (kind === 'edit' && r?.layer) {
        // Edit an item where it lives: a replacement or an addition in its own layer.
        const layer = layerOf(next, r.layer)
        if (r.source === 'replaced' && r.masterItem) layer.replaced[r.masterItem.id] = { ...item, id: r.masterItem.id }
        else if (r.source === 'added') layer.added = layer.added.map((a) => (a.item.id === item.id ? { ...a, item } : a))
        return
      }
      const id = r?.masterItem?.id ?? item.id
      const isMaster = Boolean(r?.masterItem)
      if (kind === 'replace') {
        if (scope === 'all' && isMaster) {
          for (const s of SECTIONS) next.master[s.id] = next.master[s.id].map((m) => (m.id === id ? { ...item, id } : m))
        } else layerOf(next, target).replaced[id] = { ...item, id }
        if (overrideLocal) clearLocal(id)
        return
      }
      if (kind === 'remove') {
        if (!isMaster && r?.source === 'added' && r.layer === target) {
          const layer = layerOf(next, target)
          layer.added = layer.added.filter((a) => a.item.id !== id)
          return
        }
        if (scope === 'all' && isMaster) {
          for (const s of SECTIONS) next.master[s.id] = next.master[s.id].filter((m) => m.id !== id)
          clearLocal(id)
          return
        }
        const layer = layerOf(next, target)
        if (!layer.removed.includes(id)) layer.removed.push(id)
        delete layer.replaced[id]
        if (overrideLocal) clearLocal(id)
      }
    })
  }

  const restore = (r: ResolvedItem) => {
    if (!r.layer) return
    const id = r.masterItem?.id ?? r.item.id
    change((next) => {
      const layer = layerOf(next, r.layer!)
      if (r.source === 'removed') layer.removed = layer.removed.filter((x) => x !== id)
      if (r.source === 'replaced') delete layer.replaced[id]
    })
  }

  const actionForm = (r?: ResolvedItem) => {
    if (!action || !version) return null
    const { kind } = action
    const isMasterItem = Boolean(r?.masterItem)
    const fromAddedLayer = r?.source === 'added' ? r.layer : undefined
    // Items added by a version can be changed where they were added, or only in this version.
    const options = isMasterItem || kind === 'add' ? scopeOptions : scopeOptions.filter((o) => o.id === 'variant' || scopeKey(o.id) === fromAddedLayer)
    const target = scopeKey(scope)
    const conflicts = (kind === 'replace' || kind === 'remove') && isMasterItem && scope !== 'variant' && scope !== 'scales' ? conflictsFor(r!.masterItem!.id, target) : []
    return (
      <div data-action-form className="mt-2 space-y-3 rounded-sm border border-[#D9C9B4] bg-white p-3">
        {kind !== 'remove' && <ItemFields item={action.item} onUpload={upload} onChange={(item) => setAction({ ...action, item })} />}
        {kind !== 'edit' && (
          <label className="block">
            <span className={labelClass}>{kind === 'remove' ? 'להסיר מ…' : kind === 'add' ? 'להוסיף ל…' : 'להחליף ב…'}</span>
            <select className={inputClass} value={scope} onChange={(e) => setScope(e.target.value as Scope)}>
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        )}
        {kind !== 'edit' && scope === 'scales' && (
          <div className="flex flex-wrap gap-1.5" aria-label="בחירת גוונים">
            {scaleIds.map((id) => {
              const on = pickedScales.includes(id)
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPickedScales((list) => (on ? list.filter((x) => x !== id) : [...list, id]))}
                  className={`rounded-full border px-2.5 py-1 text-xs ${on ? 'border-[#8B7340] bg-[#F3EDE5] text-[#3C3834]' : 'border-[#E8DED2] bg-white text-[#6F6A64]'}`}
                >
                  {on ? '✓ ' : ''}
                  {scaleName(id)}
                </button>
              )
            })}
          </div>
        )}
        {kind === 'edit' && <p className="text-xs text-[#6F6A64]">השינוי חל {scopeLabel(r?.layer)}.</p>}
        {conflicts.length > 0 && (
          <label className="flex items-start gap-2 rounded-sm bg-[#FBF4E6] px-3 py-2 text-xs text-[#8B6A2B]">
            <input type="checkbox" checked={overrideLocal} onChange={(e) => setOverrideLocal(e.target.checked)} className="mt-0.5" />
            <span>
              <AlertCircle className="mb-0.5 inline h-3.5 w-3.5" /> למוצר הזה יש התאמה מקומית ב-{conflicts.length} מקומות אחרים. ההתאמות האלה גוברות ונשמרות —
              סמנו כדי להחליף גם אותן.
            </span>
          </label>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            className={primaryButton}
            disabled={kind !== 'remove' && !action.item.name.trim()}
            onClick={applyAction}
          >
            <Check className="h-4 w-4" />
            {kind === 'remove' ? 'הסרה' : kind === 'add' ? 'הוספה' : kind === 'edit' ? 'עדכון' : 'החלפה'}
          </button>
          <button type="button" className={secondaryButton} onClick={() => setAction(null)}>
            ביטול
          </button>
        </div>
      </div>
    )
  }

  /**
   * A product changed both for this color scale and for this wall type, in
   * different ways, with no decision for this version yet: show it and let the
   * admin choose which one this version shows.
   */
  const conflictFor = (r: ResolvedItem) => {
    if (!version || !r.masterItem) return null
    const id = r.masterItem.id
    const describe = (layer?: ProductLayer) =>
      !layer ? null : layer.removed.includes(id) ? { kind: 'removed' as const } : layer.replaced[id] ? { kind: 'replaced' as const, item: layer.replaced[id] } : null
    const wallAdj = describe(draft.layers[`wall:${version.wall}`])
    const scaleAdj = describe(draft.layers[scaleLayerKey(version.scaleId)])
    const own = describe(draft.layers[variantLayerKey(version.scaleId, version.wall)])
    if (!wallAdj || !scaleAdj || own) return null
    if (wallAdj.kind === scaleAdj.kind && (wallAdj.kind === 'removed' || wallAdj.item?.link === scaleAdj.item?.link)) return null
    return { id, wallAdj, scaleAdj }
  }
  const decide = (id: string, choice: { kind: 'removed' | 'replaced'; item?: ProductItem }) =>
    change((next) => {
      if (!version) return
      const layer = layerOf(next, variantLayerKey(version.scaleId, version.wall))
      if (choice.kind === 'removed') {
        if (!layer.removed.includes(id)) layer.removed.push(id)
      } else if (choice.item) layer.replaced[id] = { ...choice.item, id }
    })

  const SOURCE_BADGE: Record<string, { text: (r: ResolvedItem) => string; className: string }> = {
    master: { text: () => 'מהרשימה הראשית', className: 'bg-[#F3EEE8] text-[#6B6158]' },
    replaced: { text: (r) => `הוחלף ${scopeLabel(r.layer)}`, className: 'bg-[#E8F0F7] text-[#4F6377]' },
    removed: { text: (r) => `הוסר ${scopeLabel(r.layer)}`, className: 'bg-[#F7ECEC] text-[#A05A5A]' },
    added: { text: (r) => `נוסף ${scopeLabel(r.layer)}`, className: 'bg-[#EEF3E8] text-[#55634A]' },
  }

  /** The pre-purchase preview, as a family that chose this theme, scale and wall would see it. */
  const customerPreviewUrl = (scaleId: string, wall: WallType) => {
    const scale = scaleById.get(scaleId)
    const age = Number(ageId.split('-')[0]) + 1
    const rooms = [
      {
        children: [{ name: 'תצוגה', gender: gender === 'unisex' ? 'boy' : gender, age }],
        designGender: gender,
        ageChoice: null,
        theme: theme.name,
        colorPreference: scale?.questionnaireKeywords[0] || scale?.name || '',
        wallDesignOption: wall,
      },
    ]
    return `/preview/recommended?preview=1&rooms=${encodeURIComponent(JSON.stringify(rooms))}`
  }

  const wallKey = version ? wallItemKey(version.scaleId, version.wall) : ''
  const wallDefault = version ? defaultWallItem(scaleById.get(version.scaleId), version.wall) : null
  const wallItem = version ? draft.wallItems[wallKey] : undefined

  const versionView = version && resolved && (
    <div className="space-y-4">
      <p className="rounded-sm bg-[#F3EDE5] px-3 py-2 text-sm text-[#5F574F]">
        <b>
          {scaleName(version.scaleId)} · {WALL_LABEL[version.wall]}
        </b>{' '}
        — כל המוצרים מגיעים מהרשימה הראשית. כאן מחליפים, מסירים או מוסיפים רק מה ששונה בגרסה הזו. השאר ממשיכים להתעדכן מהרשימה הראשית.
        <a
          href={`/package/${buildCatalogVariantId(theme.id, gender, ageId, version.scaleId)}?preview=1&wall=${version.wall}`}
          target="_blank"
          rel="noreferrer"
          className="mr-2 inline-flex items-center gap-1 text-[#8B7340] underline underline-offset-2"
        >
          תצוגה כלקוח (אזור אישי)
        </a>
        <a href={customerPreviewUrl(version.scaleId, version.wall)} target="_blank" rel="noreferrer" className="mr-2 inline-flex items-center gap-1 text-[#8B7340] underline underline-offset-2">
          תצוגה לפני רכישה
        </a>
        {dirty && <span className="mr-2 text-[11px] text-[#8B6A2B]">(התצוגה מראה את מה שנשמר)</span>}
      </p>

      <section className={cardClass}>
        <h4 className="mb-1 text-base font-medium text-[#3C3834]">פריט עיצוב הקיר</h4>
        <p className="mb-3 text-xs text-[#6F6A64]">
          תמיד ראשון ב״מוצרי בסיס״. {version.wall === 'paint' ? 'ברירת המחדל: גוון הקיר של הסקלה.' : 'פריט החיפוי שמתאים לגוון הזה.'}
        </p>
        <ItemFields
          item={wallItem ?? wallDefault ?? { id: 'wall', name: '', link: '', notes: '', image: '' }}
          onUpload={upload}
          onChange={(item) => change((next) => (next.wallItems[wallKey] = { ...item, id: 'wall' }))}
        />
        {wallItem && (
          <button type="button" className="mt-2 inline-flex items-center gap-1 text-xs text-[#8B7340] hover:underline" onClick={() => change((next) => delete next.wallItems[wallKey])}>
            <RotateCcw className="h-3 w-3" /> {wallDefault ? 'חזרה לגוון הקיר של הסקלה' : 'ניקוי'}
          </button>
        )}
        {!wallItem && !wallDefault && <p className="mt-2 text-xs text-[#B07A4F]">עדיין לא הוגדר פריט חיפוי לגרסה הזו — הוא לא יוצג ללקוח עד שימולא.</p>}
      </section>

      {SECTIONS.map(({ id: section, label }) => (
        <section key={section} className={cardClass}>
          <h4 className="mb-3 text-base font-medium text-[#3C3834]">{label}</h4>
          <div className="space-y-2">
            {resolved[section]
              .filter((r) => r.source !== 'wall')
              .map((r) => {
                const badge = SOURCE_BADGE[r.source]
                const rowKey = r.masterItem?.id ?? r.item.id
                const open = Boolean(action && action.kind !== 'add' && action.section === section && action.r && (action.r.masterItem?.id ?? action.r.item.id) === rowKey)
                return (
                  <div key={rowKey} data-product-row={r.item.name} className={`rounded-sm border p-2.5 ${r.source === 'removed' ? 'border-dashed border-[#E8D3D3] bg-[#FDFAFA]' : 'border-[#EFE8DF] bg-[#FBF9F6]'}`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <ItemSummary item={r.item} dim={r.source === 'removed'} />
                      <span className={`rounded-full px-2 py-0.5 text-[11px] ${badge.className}`}>{badge.text(r)}</span>
                      <div className="flex gap-1.5">
                        {r.source === 'master' && (
                          <>
                            <button type="button" className={secondaryButton} onClick={() => openAction('replace', section, r.item, r)}>
                              החלפה
                            </button>
                            <button type="button" className={secondaryButton} onClick={() => openAction('remove', section, r.item, r)}>
                              הסרה
                            </button>
                          </>
                        )}
                        {r.source === 'replaced' && (
                          <>
                            <button type="button" className={secondaryButton} onClick={() => openAction('edit', section, r.item, r)}>
                              עריכה
                            </button>
                            <button type="button" className={secondaryButton} onClick={() => restore(r)}>
                              <RotateCcw className="h-3.5 w-3.5" /> שחזור למקור
                            </button>
                          </>
                        )}
                        {r.source === 'removed' && (
                          <button type="button" className={secondaryButton} onClick={() => restore(r)}>
                            <RotateCcw className="h-3.5 w-3.5" /> שחזור
                          </button>
                        )}
                        {r.source === 'added' && (
                          <>
                            <button type="button" className={secondaryButton} onClick={() => openAction('edit', section, r.item, r)}>
                              עריכה
                            </button>
                            <button type="button" className={secondaryButton} onClick={() => openAction('remove', section, r.item, r)}>
                              הסרה
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                    {(() => {
                      const conflict = conflictFor(r)
                      if (!conflict) return null
                      const text = (a: { kind: 'removed' | 'replaced'; item?: ProductItem }) => (a.kind === 'removed' ? 'מוסר' : `מוחלף ב״${a.item?.name}״`)
                      return (
                        <div className="mt-2 rounded-sm border border-[#E9D3A8] bg-[#FFFBF3] p-2 text-[11px] text-[#8B6A2B]">
                          <p>
                            התנגשות: בהתאמת {scaleName(version!.scaleId)} המוצר {text(conflict.scaleAdj)}, ובהתאמת {WALL_LABEL[version!.wall]} הוא {text(conflict.wallAdj)}. כרגע מוצגת התאמת הסקאלה. מה להציג בגרסה הזו?
                          </p>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            <button type="button" className={secondaryButton} onClick={() => decide(conflict.id, conflict.scaleAdj)}>
                              התאמת הסקאלה
                            </button>
                            <button type="button" className={secondaryButton} onClick={() => decide(conflict.id, conflict.wallAdj)}>
                              התאמת סוג הקיר
                            </button>
                          </div>
                        </div>
                      )
                    })()}
                    {r.source === 'replaced' && r.masterItem && (
                      <p className="mt-1 text-[11px] text-[#6F6A64]">במקום: {r.masterItem.name}</p>
                    )}
                    {open && actionForm(r)}
                  </div>
                )
              })}
          </div>
          {action?.kind === 'add' && action.section === section ? (
            actionForm()
          ) : (
            <button type="button" className={`${secondaryButton} mt-3`} onClick={() => openAction('add', section, emptyItem())}>
              <Plus className="h-3.5 w-3.5" /> הוספת מוצר
            </button>
          )}
        </section>
      ))}
    </div>
  )

  const versionAdjustments = (v: Version) => {
    const keys = [variantLayerKey(v.scaleId, v.wall)]
    return keys.reduce((sum, key) => {
      const layer = draft.layers[key]
      return sum + (layer ? Object.keys(layer.replaced).length + layer.removed.length + layer.added.length : 0)
    }, 0)
  }

  const tab = (active: boolean) =>
    `rounded-full border px-3 py-1 text-xs transition-colors ${
      active ? 'border-[#4A4A4A] bg-[#4A4A4A] text-white' : 'border-[#E8DED2] bg-white text-[#4A4A4A] hover:bg-[#F9F7F4]'
    }`

  return (
    <div className="space-y-4">
      <button type="button" onClick={close} className="inline-flex items-center gap-1 text-sm text-[#8B7340] hover:underline">
        <ArrowRight className="h-4 w-4" /> חזרה לנושא
      </button>
      <header>
        <p className="text-xs text-[#6F6A64]">
          {GENDER_LABEL[gender]} · גילאי {ageId}
        </p>
        <h3 className="text-2xl font-light text-[#3C3834]">מוצרים וקישורים — {theme.name}</h3>
        {!initial.saved && (
          <p className="mt-1 text-xs text-[#8B6A2B]">הרשימה נבנתה מהמוצרים שהוזנו עד היום. היא תישמר במבנה החדש בשמירה הראשונה.</p>
        )}
      </header>

      <div className={`${cardClass} space-y-2`}>
        <button type="button" className={tab(view === 'master')} onClick={() => setView('master')}>
          רשימת מוצרים ראשית
        </button>
        <div className="space-y-1.5">
          {scaleIds.map((scaleId) => (
            <div key={scaleId} className="flex flex-wrap items-center gap-1.5">
              <span className="w-28 shrink-0 truncate text-xs text-[#6B6B6B]">{scaleName(scaleId)}</span>
              {WALL_TYPES.map((wall) => {
                const active = version?.scaleId === scaleId && version.wall === wall
                const count = versionAdjustments({ scaleId, wall })
                return (
                  <button
                    key={wall}
                    type="button"
                    className={tab(Boolean(active))}
                    onClick={() => {
                      setView({ scaleId, wall })
                      setAction(null)
                    }}
                  >
                    {WALL_LABEL[wall]}
                    {count > 0 && <span className="mr-1 opacity-70">· {count} התאמות</span>}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </div>

      {view === 'master' ? masterView : versionView}

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 rounded-sm border border-[#E8DED2] bg-white px-3 py-3 shadow-[0_-6px_16px_rgba(90,70,50,0.06)]">
        <button type="button" className={primaryButton} disabled={saving || (!dirty && initial.saved)} onClick={save}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          שמירה ופרסום לאתר
        </button>
        {dirty && <span className="text-xs text-[#8B6A2B]">יש שינויים שלא נשמרו</span>}
        <span className="mr-auto">
          <HistoryPanel
            entityId={themeProductsRowId(gender, ageId, theme.id)}
            onRestored={() => {
              void reload().then(onClose)
            }}
          />
        </span>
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

