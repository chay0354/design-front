import type { ProductFacts } from '../../studio/model'
import { useMemo, useState } from 'react'
import { AlertCircle, Check, ClipboardPaste, Loader2, Search, X } from 'lucide-react'
import { useData } from '../../contexts/DataContext'
import { CATALOG_GENDERS, PACKAGE_AGE_GROUPS, THEME_CATALOG } from '../../data/packageCatalog'
import type { ThemeShoppingItem } from '../../data/themePackages'
import { SECTIONS, newItemId, type ProductItem, type SectionId } from '../../data/themeProducts'
import { apiFetch } from '../../utils/backend'
import { productKey } from '../../utils/productKey'
import { inputClass, primaryButton, secondaryButton } from './shared'

/**
 * Faster product entry in the theme list:
 *  - paste several links at once → details read from each page (image, name,
 *    price, availability) and a short Hebrew name + section suggested by AI;
 *  - the product library: every product already used anywhere, found by the
 *    supplier's product id (not just the link), to reuse instead of re-entering.
 */

const PLACEHOLDER = '/assets/packages/item-decor.svg'
const GENDER_LABEL = { boy: 'בנים', girl: 'בנות', unisex: 'ניטרלי' } as const

export interface InspectedProduct {
  url: string
  key: string
  title: string
  image: string
  price: string
  currency: string
  available: boolean | null
  supplier: string
  /** Colors / sizes the product is offered in, and its dimensions (when the page lists them). */
  variants?: string[]
  dimensions?: string
  facts?: ProductFacts
  problem: string
  suggestedName: string
  suggestedSection: SectionId | ''
}

export interface LibraryEntry {
  key: string
  item: ThemeShoppingItem
  usedIn: string[]
}

/** Every product used in any theme list or age-wide list, one entry per supplier product. */
export function useProductLibrary(): Map<string, LibraryEntry> {
  const { getThemeProducts, ageSharedItems, customThemes } = useData()
  return useMemo(() => {
    const library = new Map<string, LibraryEntry>()
    const add = (item: ThemeShoppingItem, where: string, includeAlternatives = true) => {
      if (includeAlternatives) for (const option of item.alternatives || []) add(option, where, false)
      if (!item.link?.trim() || !/^https?:\/\//i.test(item.link)) return
      const key = productKey(item.link)
      const entry = library.get(key)
      if (entry) {
        if (!entry.usedIn.includes(where)) entry.usedIn.push(where)
        if (!entry.item.image && item.image) entry.item = { ...entry.item, image: item.image }
      } else library.set(key, { key, item, usedIn: [where] })
    }
    for (const { id: gender } of CATALOG_GENDERS) {
      for (const { id: ageId } of PACKAGE_AGE_GROUPS) {
        for (const theme of THEME_CATALOG[gender][ageId]) {
          const { products } = getThemeProducts(gender, ageId, theme.id)
          const where = `${theme.name} · ${GENDER_LABEL[gender]} ${ageId}`
          for (const { id } of SECTIONS) products.master[id].forEach((item) => add(item, where))
          Object.values(products.wallItems || {}).forEach(item => add(item, where))
          Object.values(products.ageShared?.replaced || {}).forEach(item => add(item, where))
          for (const layer of Object.values(products.layers)) {
            Object.values(layer.replaced).forEach((item) => add(item, where))
            layer.added.forEach(({ item }) => add(item, where))
          }
        }
      }
    }
    for (const [ageId, categories] of Object.entries(ageSharedItems)) {
      for (const category of categories) category.items.forEach((item) => add(item, `מוצרים קבועים · גילאי ${ageId}`))
    }
    return library
  }, [getThemeProducts, ageSharedItems, customThemes])
}

/** Reads product details for links, a few at a time so each request stays short. */
export async function inspectLinks(urls: string[], onProgress?: (done: number) => void): Promise<InspectedProduct[]> {
  const results: InspectedProduct[] = []
  for (let i = 0; i < urls.length; i += 4) {
    const { products } = await apiFetch<{ products: InspectedProduct[] }>('/api/admin/products/inspect', { body: { urls: urls.slice(i, i + 4) } })
    results.push(...products)
    onProgress?.(results.length)
  }
  return results
}

interface Row {
  product: InspectedProduct
  name: string
  section: SectionId
  include: boolean
  /** Reuse the details of a product already in the library. */
  useExisting: boolean
  existing?: LibraryEntry
  inThisList: boolean
}

export function ProductIntake({
  existingKeys,
  onAdd,
}: {
  /** Products already in this theme's main list. */
  existingKeys: Set<string>
  onAdd: (items: { section: SectionId; item: ProductItem }[]) => void
}) {
  const library = useProductLibrary()
  const [mode, setMode] = useState<'closed' | 'paste' | 'library'>('closed')
  const [text, setText] = useState('')
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [librarySection, setLibrarySection] = useState<SectionId>('magic')

  const readLinks = async () => {
    const urls = [...new Set(text.split(/\s+/).map((u) => u.trim()).filter((u) => /^https?:\/\//i.test(u)))]
    if (!urls.length) {
      setError('לא נמצאו קישורים. מדביקים קישור אחד בכל שורה.')
      return
    }
    setError('')
    setLoading({ done: 0, total: urls.length })
    try {
      const products = await inspectLinks(urls, (done) => setLoading({ done, total: urls.length }))
      setRows(
        products.map((product) => {
          const existing = library.get(product.key)
          const inThisList = existingKeys.has(product.key)
          return {
            product,
            existing,
            inThisList,
            include: !inThisList,
            useExisting: Boolean(existing),
            name: existing?.item.name || product.suggestedName || product.title,
            section: product.suggestedSection || 'magic',
          }
        }),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'שליפת הפרטים נכשלה')
    } finally {
      setLoading(null)
    }
  }

  const approve = () => {
    const items = rows
      .filter((row) => row.include && row.name.trim())
      .map((row) => {
        const base = row.useExisting && row.existing ? row.existing.item : null
        const notes =
          base?.notes ||
          [row.product.dimensions, row.product.price ? `מחיר בזמן ההוספה: ${row.product.price} ${row.product.currency}`.trim() : ''].filter(Boolean).join(' · ')
        return {
          section: row.section,
          item: {
            id: newItemId(),
            name: row.name.trim(),
            link: base?.link || row.product.url,
            image: base?.image || row.product.image || '',
            notes,
          },
        }
      })
    onAdd(items)
    setRows([])
    setText('')
    setMode('closed')
  }

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    return [...library.values()].filter((e) => e.item.name.toLowerCase().includes(q) || e.item.link.toLowerCase().includes(q)).slice(0, 20)
  }, [library, query])

  return (
    <div className="rounded-sm border border-[#E8DED2] bg-white p-3">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={mode === 'paste' ? primaryButton : secondaryButton} onClick={() => setMode(mode === 'paste' ? 'closed' : 'paste')}>
          <ClipboardPaste className="h-3.5 w-3.5" /> הדבקת רשימת לינקים
        </button>
        <button type="button" className={mode === 'library' ? primaryButton : secondaryButton} onClick={() => setMode(mode === 'library' ? 'closed' : 'library')}>
          <Search className="h-3.5 w-3.5" /> הוספה ממאגר המוצרים ({library.size})
        </button>
      </div>

      {mode === 'paste' && (
        <div className="mt-3 space-y-3">
          {rows.length === 0 ? (
            <>
              <textarea
                className={`${inputClass} h-32 text-left`}
                dir="ltr"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={'https://he.aliexpress.com/item/...\nhttps://www.ikea.com/il/he/p/...'}
              />
              <p className="text-xs text-[#6F6A64]">
                קישור בכל שורה. המערכת תשלוף תמונה, שם, מחיר וזמינות, תציע שם קצר וקטגוריה, ותזהה מוצרים שכבר קיימים במערכת. שום דבר לא נוסף לפני האישור.
              </p>
              <button type="button" className={primaryButton} disabled={Boolean(loading)} onClick={() => void readLinks()}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                {loading ? `שולפת פרטים… ${loading.done}/${loading.total}` : 'שליפת פרטים'}
              </button>
            </>
          ) : (
            <>
              <div className="space-y-2">
                {rows.map((row, index) => {
                  const update = (partial: Partial<Row>) => setRows((current) => current.map((r, i) => (i === index ? { ...r, ...partial } : r)))
                  const image = (row.useExisting && row.existing?.item.image) || row.product.image
                  return (
                    <div key={row.product.url} className={`rounded-sm border p-2 ${row.include ? 'border-[#EFE8DF]' : 'border-dashed border-[#E8DED2] opacity-60'}`}>
                      <div className="flex flex-wrap items-start gap-3">
                        <input type="checkbox" className="mt-1" checked={row.include} onChange={(e) => update({ include: e.target.checked })} aria-label="להוסיף" />
                        <img referrerPolicy="no-referrer" src={image || PLACEHOLDER} alt="" className="h-16 w-16 rounded-sm border border-[#EFE8DF] object-cover" />
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="grid gap-2 sm:grid-cols-[1fr_12rem]">
                            <input className={inputClass} value={row.name} onChange={(e) => update({ name: e.target.value })} placeholder="שם המוצר" />
                            <select className={inputClass} value={row.section} onChange={(e) => update({ section: e.target.value as SectionId })}>
                              {SECTIONS.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <p className="truncate text-[11px] text-[#6F6A64]" dir="ltr">
                            {row.product.url}
                          </p>
                          <p className="flex flex-wrap gap-x-3 text-[11px] text-[#6B6B6B]">
                            {row.product.title && <span className="truncate">במקור: {row.product.title}</span>}
                            {row.product.price && (
                              <span>
                                מחיר: {row.product.price} {row.product.currency}
                              </span>
                            )}
                            {row.product.available === false && <span className="text-[#A05A5A]">אזל מהמלאי / לא זמין</span>}
                            {row.product.supplier && <span>ספק: {row.product.supplier}</span>}
                            {row.product.dimensions && <span>{row.product.dimensions}</span>}
                          </p>
                          {row.product.variants && row.product.variants.length > 0 && (
                            <p className="truncate text-[11px] text-[#6B6B6B]">גרסאות זמינות: {row.product.variants.join(' · ')}</p>
                          )}
                          {row.product.problem && (
                            <p className="flex items-center gap-1 text-[11px] text-[#8B6A2B]">
                              <AlertCircle className="h-3 w-3" /> {row.product.problem}
                            </p>
                          )}
                          {row.inThisList && <p className="text-[11px] text-[#8B6A2B]">המוצר כבר ברשימה של הנושא הזה — לא יתווסף שוב אלא אם מסמנים</p>}
                          {row.existing && !row.inThisList && (
                            <label className="flex items-center gap-1.5 text-[11px] text-[#4F6377]">
                              <input type="checkbox" checked={row.useExisting} onChange={(e) => update({ useExisting: e.target.checked })} />
                              המוצר כבר קיים במערכת ({row.existing.item.name} · {row.existing.usedIn.slice(0, 2).join(', ')}
                              {row.existing.usedIn.length > 2 ? ` ועוד ${row.existing.usedIn.length - 2}` : ''}) — להשתמש בפרטים הקיימים
                            </label>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={primaryButton} disabled={!rows.some((r) => r.include && r.name.trim())} onClick={approve}>
                  <Check className="h-4 w-4" /> הוספת {rows.filter((r) => r.include).length} מוצרים לרשימה
                </button>
                <button type="button" className={secondaryButton} onClick={() => setRows([])}>
                  חזרה
                </button>
              </div>
            </>
          )}
          {error && <p className="text-xs text-[#A05A5A]">{error}</p>}
        </div>
      )}

      {mode === 'library' && (
        <div className="mt-3 space-y-2">
          <div className="grid gap-2 sm:grid-cols-[1fr_12rem]">
            <input className={inputClass} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="חיפוש לפי שם מוצר או קישור" autoFocus />
            <select className={inputClass} value={librarySection} onChange={(e) => setLibrarySection(e.target.value as SectionId)} aria-label="להוסיף לקטגוריה">
              {SECTIONS.map((s) => (
                <option key={s.id} value={s.id}>
                  להוסיף ל: {s.label}
                </option>
              ))}
            </select>
          </div>
          {query.trim() && matches.length === 0 && <p className="text-xs text-[#6F6A64]">לא נמצאו מוצרים מתאימים במאגר.</p>}
          {matches.map((entry) => {
            const inList = existingKeys.has(entry.key)
            return (
              <div key={entry.key} className="flex items-center gap-3 rounded-sm border border-[#EFE8DF] p-2">
                <img referrerPolicy="no-referrer" src={entry.item.image || PLACEHOLDER} alt="" className="h-11 w-11 rounded-sm object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-[#3C3834]">{entry.item.name}</p>
                  <p className="truncate text-[11px] text-[#6F6A64]">בשימוש ב: {entry.usedIn.join(', ')}</p>
                </div>
                <button
                  type="button"
                  className={secondaryButton}
                  disabled={inList}
                  onClick={() => onAdd([{ section: librarySection, item: { ...entry.item, id: newItemId() } as ProductItem }])}
                >
                  {inList ? 'כבר ברשימה' : 'הוספה'}
                </button>
              </div>
            )
          })}
          <button type="button" className="inline-flex items-center gap-1 text-xs text-[#6F6A64] hover:underline" onClick={() => setMode('closed')}>
            <X className="h-3 w-3" /> סגירה
          </button>
        </div>
      )}
    </div>
  )
}
