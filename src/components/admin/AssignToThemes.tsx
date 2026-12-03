import { useMemo, useState } from 'react'
import { Check, Loader2, Search, Share2 } from 'lucide-react'
import { useData } from '../../contexts/DataContext'
import { CATALOG_GENDERS, PACKAGE_AGE_GROUPS, THEME_CATALOG, currentThemeName, type CatalogGender, type PackageAgeGroupId } from '../../data/packageCatalog'
import { newItemId, type ProductItem, type SectionId } from '../../data/themeProducts'
import { productKey } from '../../utils/productKey'
import { inputClass, primaryButton } from './shared'

/**
 * One product into several packages at once: picks other themes and adds the product to
 * their main list (all their color scales), without entering it again.
 */
export function AssignToThemes({ item, section, current }: { item: ProductItem; section: SectionId; current: { gender: CatalogGender; ageId: PackageAgeGroupId; themeId: string } }) {
  const { getThemeProducts, saveThemeProducts } = useData()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const themes = useMemo(() => {
    const list: { key: string; gender: CatalogGender; ageId: PackageAgeGroupId; themeId: string; label: string }[] = []
    for (const g of CATALOG_GENDERS) {
      for (const a of PACKAGE_AGE_GROUPS) {
        for (const t of THEME_CATALOG[g.id]?.[a.id] ?? []) {
          if (g.id === current.gender && a.id === current.ageId && t.id === current.themeId) continue
          list.push({ key: `${g.id}:${a.id}:${t.id}`, gender: g.id, ageId: a.id, themeId: t.id, label: `${currentThemeName(t.name)} · ${g.label} ${a.id}` })
        }
      }
    }
    return list
  }, [current.gender, current.ageId, current.themeId])

  const shown = themes.filter((t) => !query.trim() || t.label.includes(query.trim()))
  const key = productKey(item.link)

  const assign = async () => {
    setBusy(true)
    setMessage('')
    let added = 0
    let already = 0
    try {
      for (const k of picked) {
        const t = themes.find((x) => x.key === k)
        if (!t) continue
        const { products } = getThemeProducts(t.gender, t.ageId, t.themeId)
        const next = structuredClone(products)
        const exists = Object.values(next.master).some((list) => list.some((m) => (key && productKey(m.link) === key) || (m.name.trim() && m.name.trim() === item.name.trim())))
        if (exists) {
          already += 1
          continue
        }
        next.master[section].push({ ...structuredClone(item), id: newItemId() })
        await saveThemeProducts(t.gender, t.ageId, t.themeId, next, t.label)
        added += 1
      }
      setMessage(`נוסף ל-${added} חבילות${already ? ` · ב-${already} הוא כבר היה` : ''} ✓`)
      setPicked([])
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'השיוך נכשל')
    } finally {
      setBusy(false)
    }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1 text-[11px] text-[#8B7340] hover:underline" disabled={!item.name.trim()}>
        <Share2 className="h-3 w-3" /> שיוך לחבילות נוספות
      </button>
    )
  }
  return (
    <div className="mt-2 space-y-2 rounded-sm border border-[#E8DED2] bg-[#FBF9F6] p-2.5" data-assign-themes>
      <p className="text-xs text-[#4A4A4A]">להוסיף את "{item.name}" גם לחבילות האלה (בכל הגוונים שלהן):</p>
      <label className="relative block">
        <Search className="pointer-events-none absolute top-1/2 right-2 h-3.5 w-3.5 -translate-y-1/2 text-[#7E7469]" />
        <input className={`${inputClass} pr-7 text-sm`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="חיפוש נושא" />
      </label>
      <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
        {shown.map((t) => {
          const on = picked.includes(t.key)
          return (
            <button
              key={t.key}
              type="button"
              aria-pressed={on}
              onClick={() => setPicked((list) => (on ? list.filter((x) => x !== t.key) : [...list, t.key]))}
              className={`rounded-full border px-2.5 py-1 text-xs ${on ? 'border-[#8B7340] bg-[#F3EDE5] text-[#3C3834]' : 'border-[#E8DED2] bg-white text-[#6B6B6B]'}`}
            >
              {on && <Check className="ml-0.5 inline h-3 w-3" />}
              {t.label}
            </button>
          )
        })}
      </div>
      <div className="flex items-center gap-2">
        <button type="button" className={primaryButton} disabled={busy || picked.length === 0} onClick={() => void assign()}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />}
          {busy ? 'משייכת…' : `שיוך ל-${picked.length} חבילות`}
        </button>
        <button type="button" className="text-xs text-[#6F6A64] hover:underline" onClick={() => setOpen(false)}>
          סגירה
        </button>
        {message && <span className="text-xs text-[#55634A]">{message}</span>}
      </div>
    </div>
  )
}
