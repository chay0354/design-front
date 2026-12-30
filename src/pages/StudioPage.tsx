import { useAuth } from '../contexts/AuthContext'
import { StudioSetup, defaults, destinations, type Preferences } from '../studio/StudioSetup'
import { StudioPhoto } from '../studio/StudioPhoto'
import type { ProductFacts } from '../studio/model'
import { DesignBuilder } from '../studio/DesignBuilder'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  Check,
  ChevronLeft,
  Copy,
  ExternalLink,
  FolderPlus,
  ImagePlus,
  LayoutGrid,
  Link2,
  Loader2,
  Monitor,
  Search,

  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { useData } from '../contexts/DataContext'
import { CATALOG_GENDERS, PACKAGE_AGE_GROUPS, THEME_CATALOG, type CatalogGender, type CatalogTheme, type PackageAgeGroupId } from '../data/packageCatalog'
import { SECTIONS, masterCount, newItemId, type SectionId, type WallType, WALL_LABEL } from '../data/themeProducts'
import { emptyThemeMedia, getThemeMedia, renderKey } from '../data/themeMedia'
import { getThemeColorScaleIds, themeCatalogKey } from '../data/themeColorScales'
import { newCustomThemeId } from '../data/customThemes'
import { apiFetch } from '../utils/backend'
import { productKey } from '../utils/productKey'
import { convertForItems } from '../utils/affiliate'
import { inspectLinks, type InspectedProduct } from '../components/admin/ProductIntake'

/**
 * Petite Dreams Studio (/studio) — a standalone admin workspace. Installable as a home-screen app (PWA): links and photos
 * shared from any app land here. Save products into packages or folders, keep
 * visualizations, copy between packages, add notes — the same data the admin
 * dashboard uses, so nothing is entered twice (instead of Raindrop).
 */

export interface StudioItem {
  id: string
  kind: 'product' | 'image' | 'note'
  url: string
  image: string
  title: string
  note: string
  price: string
  supplier: string
  productKey: string
  folderId: string
  themeKeys: string[]
  createdAt: string
  facts?: ProductFacts
}
interface Folder {
  id: string
  name: string
}
interface ThemeRef {
  key: string
  gender: CatalogGender
  ageId: PackageAgeGroupId
  theme: CatalogTheme
}
type View = 'builder' | 'home' | 'product' | 'render' | 'board' | 'theme-new' | 'package'

const GENDER_LABEL: Record<CatalogGender, string> = { boy: 'בנים', girl: 'בנות', unisex: 'ניטרלי' }
const PLACEHOLDER = '/assets/packages/item-decor.svg'
const card = 'studio-form-section'
const field = 'studio-field'
const primary = 'studio-primary'
const secondary = 'studio-secondary'

const urlFrom = (text: string) => text.match(/https?:\/\/[^\s]+/)?.[0]?.replace(/[)\].,]+$/, '') ?? ''

/** Every theme (built-in and added), for choosing packages. */
function allThemes(): ThemeRef[] {
  return CATALOG_GENDERS.flatMap(({ id: gender }) =>
    PACKAGE_AGE_GROUPS.flatMap(({ id: ageId }) =>
      THEME_CATALOG[gender][ageId].map((theme) => ({ key: themeCatalogKey(gender, ageId, theme.id), gender, ageId, theme })),
    ),
  )
}

/** Reads what was shared into the app (service worker cache), once. */
async function readShared(): Promise<{ text: string; url: string; files: File[] } | null> {
  if (!('caches' in window)) return null
  const cache = await caches.open('pd-studio-share')
  const meta = await cache.match('/studio/shared-meta')
  if (!meta) return null
  const data = (await meta.json()) as { title: string; text: string; url: string; files: string[] }
  const files: File[] = []
  for (const key of data.files) {
    const res = await cache.match(key)
    if (!res) continue
    const name = decodeURIComponent(res.headers.get('X-File-Name') || 'shared.jpg')
    files.push(new File([await res.blob()], name, { type: res.headers.get('Content-Type') || 'image/jpeg' }))
  }
  await Promise.all((await cache.keys()).map((k) => cache.delete(k)))
  return { text: [data.title, data.text].filter(Boolean).join(' '), url: data.url || urlFrom(data.text || ''), files }
}

function PackagePicker({ themes, value, onChange, multiple = true }: { themes: ThemeRef[]; value: string[]; onChange: (keys: string[]) => void; multiple?: boolean }) {
  const [query, setQuery] = useState('')
  const shown = themes.filter((t) => !query.trim() || t.theme.name.includes(query.trim()))
  return (
    <div className="space-y-2">
      <input className={field} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="חיפוש חבילה" />
      <div className="max-h-56 space-y-1 overflow-y-auto">
        {shown.map((t) => {
          const on = value.includes(t.key)
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => onChange(multiple ? (on ? value.filter((k) => k !== t.key) : [...value, t.key]) : on ? [] : [t.key])}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-right text-sm ${on ? 'bg-[#F3EAE1] text-[#3B302A]' : 'bg-[#FBF9F6] text-[#6B6158]'}`}
            >
              <span>
                {t.theme.name} <span className="text-[11px] text-[#7E7469]">· {GENDER_LABEL[t.gender]} {t.ageId}</span>
              </span>
              {on && <Check className="h-4 w-4 text-[#8A6A52]" />}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function StudioPage() {
  const { logout } = useAuth()
  const [params, setParams] = useSearchParams()
  const { getThemeProducts, saveThemeProducts, getThemeMediaFor, saveThemeMedia, uploadImage, colorScales, customThemes, saveCustomThemes, packages } = useData()
  const [preferences, configure] = useState(defaults)
  const initial = useRef(!params.has('shared') && !params.has('setup') && !params.has('builder'))
  const [firstTab, setFirstTab] = useState(2)
  const [items, setItems] = useState<StudioItem[]>([])
  const [folders, setFolders] = useState<Folder[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [view, setView] = useState<View>(params.get('builder') === '1' ? 'builder' : 'home')
  const [packageKey, setPackageKey] = useState('')
  const [shared, setShared] = useState<{ text: string; url: string; files: File[] } | null>(null)
  const [query, setQuery] = useState('')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const themes = useMemo(allThemes, [customThemes])

  const load = useCallback(async () => {
    try {
      const state = await apiFetch<{ items: StudioItem[]; folders: Folder[]; preferences?: Preferences }>('/api/admin/studio')
      setError('')
      setItems(state.items)
      setFolders(state.folders)
      configure(state.preferences ?? defaults)
      if (initial.current) {
        initial.current = false
        const index = destinations.indexOf(state.preferences?.landing ?? defaults.landing)
        if (index > 0) { setFirstTab(index - 1); setView('builder') }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'הטעינה נכשלה')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  // Something was shared into the app: open the right screen with it.
  useEffect(() => {
    if (params.get('shared') !== '1') return
    void readShared().then((data) => {
      if (!data) return
      setShared(data)
      setView(data.files.length ? 'render' : 'product')
      params.delete('shared')
      setParams(params, { replace: true })
    })
  }, [params, setParams])

  const flash = (text: string) => {
    setToast(text)
    setTimeout(() => setToast(''), 2500)
  }

  const addItem = async (item: Partial<StudioItem>) => {
    const { item: saved } = await apiFetch<{ item: StudioItem }>('/api/admin/studio/items', { body: item })
    setItems((cur) => [saved, ...cur.filter(i => i.id !== saved.id)])
    return saved
  }
  const updateItem = async (id: string, patch: Partial<StudioItem>) => {
    const { item } = await apiFetch<{ item: StudioItem }>(`/api/admin/studio/items/${id}`, { method: 'PATCH', body: patch })
    setItems((cur) => cur.map((i) => (i.id === id ? item : i)))
  }
  const removeItem = async (id: string) => {
    await apiFetch(`/api/admin/studio/items/${id}`, { method: 'DELETE' })
    setItems((cur) => cur.filter((i) => i.id !== id))
  }

  /** Puts a product into a package's product list (main list, chosen section). */
  const addToList = async (themeKey: string, section: SectionId, product: { title: string; url: string; image: string; note?: string }) => {
    const ref = themes.find((t) => t.key === themeKey)
    if (!ref) return
    const { products } = getThemeProducts(ref.gender, ref.ageId, ref.theme.id)
    const next = structuredClone(products)
    if (product.url && next.master[section].some((i) => i.link && productKey(i.link) === productKey(product.url))) {
      flash('המוצר כבר ברשימה של החבילה')
      return
    }
    let image = product.image
    if (image && !/\/package-images\//.test(image)) {
      try {
        const stored = await apiFetch<{ url?: string }>('/api/admin/products/store-image', { body: { url: image } })
        if (stored?.url) image = stored.url
      } catch {
        // keep the shop image
      }
    }
    let item = { id: newItemId(), name: product.title, link: product.url, image, notes: product.note ?? '' }
    try {
      item = (await convertForItems([item]))(item)
    } catch {
      // converted later
    }
    next.master[section].push(item)
    await saveThemeProducts(ref.gender, ref.ageId, ref.theme.id, next, `${ref.theme.name} · ${GENDER_LABEL[ref.gender]} ${ref.ageId}`)
    flash(`נוסף לרשימת המוצרים של ${ref.theme.name}`)
  }

  const stats = (ref: ThemeRef) => {
    const media = getThemeMediaFor(ref.gender, ref.ageId, ref.theme.id)
    return {
      pool: items.filter((i) => i.themeKeys.includes(ref.key)).length,
      chosen: masterCount(getThemeProducts(ref.gender, ref.ageId, ref.theme.id).products),
      renders: Object.values(media.renders).filter((r) => r.hero).length + Object.keys(media.drafts ?? {}).length,
      hero: Object.values(media.renders).find((r) => r.hero)?.hero || '',
    }
  }
  const working = themes
    .map((ref) => ({ ref, ...stats(ref) }))
    .filter((t) => t.pool || t.renders || (t.chosen && packages.some((p) => p.id.startsWith(`${t.ref.theme.id}-${t.ref.gender}-${t.ref.ageId}-`))))
    .filter((t) => !query.trim() || t.ref.theme.name.includes(query.trim()))
    .sort((a, b) => b.pool + b.renders - (a.pool + a.renders))

  const go = (next: View, key = '') => {
    initial.current = false
    setView(next)
    setPackageKey(key)
    window.scrollTo(0, 0)
  }

  const header = (title: string) => (
    <div className="studio-page-header">
      <button type="button" aria-label="חזרה" onClick={() => go('home')} className="studio-back">
        <ArrowRight className="h-5 w-5 text-[#5F574F]" />
      </button>
      <h2 className="text-xl font-normal text-[#3B302A]">{title}</h2>
    </div>
  )

  return (
    <div dir="rtl" className="pd-studio">
      <div className={view === 'builder' ? 'mx-auto max-w-7xl px-4 pt-2 sm:pt-5' : 'studio-shell mx-auto px-4 pb-12 pt-4'}>
        {toast && <div className="fixed inset-x-4 top-4 z-50 mx-auto max-w-sm rounded-2xl bg-[#3B302A] px-4 py-3 text-center text-sm text-white shadow-lg">{toast}</div>}
        {error && <p className="mb-3 rounded-2xl bg-[#FCF2F1] px-4 py-3 text-sm text-[#A05A5A]">{error}</p>}

        {loading && <p>טוען את הסטודיו…</p>}
        {view === 'builder' && !loading && <DesignBuilder preferences={preferences} firstTab={firstTab} openKey={params.get('collection') || ''} items={items} refresh={load} add={addItem} patch={updateItem} close={() => go('home')} />}
        {view === 'home' && (
          <>
            <div className="studio-masthead">
              <img src="/assets/logo-designed-to-grow.png" alt="Petite Dreams" className="studio-brand" width={128}/>
              <button type="button" className="studio-logout" onClick={() => void logout('local')}>התנתקות</button>
            </div>
            <h2 className="studio-home-title">הסטודיו שלי</h2>
            {!loading && !error && params.has('setup') && <StudioSetup settings={preferences} onSave={configure} embedded={false} />}
            <button className="studio-cover grid w-full text-right" onClick={() => go('builder')}>
              <span className="studio-cover-copy"><strong dir="ltr">Design Builder</strong><span>בחירת מוצרים, עיצוב חדר והכנת חבילה</span><em>כניסה לסביבת העיצוב <ArrowRight size={15} aria-hidden className="rotate-180"/></em></span>
              <StudioPhoto src="/assets/hero-room.jpg" alt="" />
            </button>
            <div className="studio-links grid grid-cols-2">
              {(
                [
                  ['product', 'שמירת מוצר', Link2],
                  ['render', 'העלאת הדמיה', ImagePlus],
                  ['theme-new', 'חבילה חדשה', FolderPlus],
                  ['board', 'תיקיות והשראה', LayoutGrid],
                ] as const
              ).map(([target, text, Icon]) => (
                <button key={target} type="button" onClick={() => go(target)}>
                  <Icon className="h-7 w-7 text-[#8A6A52]" strokeWidth={1.5} />
                  <span>{text}</span>
                  <ChevronLeft className="studio-link-arrow" aria-hidden size={14}/>
                </button>
              ))}
            </div>
            {!loading && !error && !params.has('setup') && <details className="studio-install">
              <summary className="cursor-pointer py-2.5">התקנה על מסך הבית</summary>
              <StudioSetup settings={preferences} onSave={configure} embedded={false} />
            </details>}
            <div className="studio-search">
              <Search className="h-4 w-4 text-[#7E7469]" />
              <input className="w-full bg-transparent py-1.5 text-sm focus:outline-none" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="חיפוש חבילה" />
            </div>
            <h3 className="studio-section-title">חבילות בעבודה</h3>
            {loading ? (
              <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#8A6A52]" />
            ) : (
              <div className="studio-package-list">
                {query.trim() && !working.length && <p className="p-4 text-sm">לא נמצאו חבילות בעבודה שמתאימות לחיפוש.</p>}
                {(working.length || query.trim() ? working : themes.slice(0, 6).map((ref) => ({ ref, ...stats(ref) }))).map((t) => (
                  <button key={t.ref.key} type="button" onClick={() => go('package', t.ref.key)} className="studio-package-row">
                    <span className="studio-package-image">{!t.hero ? <LayoutGrid strokeWidth={1.2} size={22}/> : <StudioPhoto src={t.hero} alt="" className="h-full w-full object-cover" />}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-normal">{t.ref.theme.name}</span>
                      <span className="block text-xs text-[#7E7469]">
                        {GENDER_LABEL[t.ref.gender]} · {t.ref.ageId}
                      </span>
                      <span className="mt-1 block text-sm text-[#6B6158]">
                        {t.pool} במאגר · {t.chosen} נבחרים · {t.renders} הדמיות
                      </span>
                    </span>
                    <ChevronLeft className="h-5 w-5 text-[#7E7469]" />
                  </button>
                ))}
              </div>
            )}

          </>
        )}

        {view === 'product' && (
          <>
            {header('שמירת מוצר')}
            <SaveProduct
              initialUrl={shared?.url || urlFrom(shared?.text || '')}
              themes={themes}
              folders={folders}
              items={items}
              defaultTheme={packageKey}
              onSaved={async (item, listTarget) => {
                await addItem(item)
                if (listTarget) await addToList(listTarget.themeKey, listTarget.section, { title: item.title || '', url: item.url || '', image: item.image || '', note: item.note })
                else flash('נשמר בסטודיו')
                setShared(null)
                go(packageKey ? 'package' : 'home', packageKey)
              }}
            />
          </>
        )}

        {view === 'render' && (
          <>
            {header('העלאת הדמיה')}
            <UploadRender
              initialFiles={shared?.files ?? []}
              themes={themes}
              defaultTheme={packageKey}
              onDone={async ({ files, themeKey, scaleId, target, alsoBoard }) => {
                const ref = themes.find((t) => t.key === themeKey)
                const urls = await Promise.all(files.map((f) => uploadImage(f, 'package-gallery')))
                if (ref && scaleId) {
                  const next = structuredClone(getThemeMedia(ref.gender, ref.ageId, ref.theme.id) ?? emptyThemeMedia())
                  const slot = target === 'teaser' ? `teaser:${scaleId}` : `render:${scaleId}:${target}`
                  // Waits for approval in the visualizations screen — never replaces an approved one by itself.
                  next.drafts = { ...(next.drafts ?? {}), [slot]: { url: urls[0], sourceUrl: urls[0], createdAt: new Date().toISOString(), fixNote: 'הועלתה מהסטודיו' } }
                  if (urls.length > 1 && target !== 'teaser') {
                    const key = renderKey(scaleId, target as WallType)
                    next.renders[key] = { hero: next.renders[key]?.hero ?? '', gallery: [...(next.renders[key]?.gallery ?? []), ...urls.slice(1)] }
                  }
                  await saveThemeMedia(ref.gender, ref.ageId, ref.theme.id, next, `${ref.theme.name} · ${GENDER_LABEL[ref.gender]} ${ref.ageId}`)
                }
                if (alsoBoard || !ref) for (const url of urls) await addItem({ kind: 'image', image: url, title: ref ? ref.theme.name : 'הדמיה', themeKeys: ref ? [ref.key] : [] })
                setShared(null)
                flash(ref ? 'ההדמיה נשמרה וממתינה לאישור במסך ההדמיות' : 'נשמר בלוח העיצוב')
                go(packageKey ? 'package' : 'home', packageKey)
              }}
            />
          </>
        )}

        {view === 'board' && (
          <>
            {header('לוח עיצוב')}
            <Board
              items={items}
              folders={folders}
              themes={themes}
              onUpdate={updateItem}
              onRemove={removeItem}
              onAddToList={addToList}
              onFolders={setFolders}
              onReload={load}
              onAddNote={async (note, folderId) => {
                await addItem({ kind: 'note', note, title: note.slice(0, 40), folderId })
              }}
            />
          </>
        )}

        {view === 'theme-new' && (
          <>
            {header('חבילה חדשה')}
            <NewTheme
              colorScaleIds={colorScales.map((s) => s.id)}
              colorScaleNames={Object.fromEntries(colorScales.map((s) => [s.id, s.name]))}
              onSave={async (input) => {
                // Starts as a draft: published from the admin once products and visualizations are in.
                const theme = { id: newCustomThemeId(), ...input.theme, hidden: true }
                await saveCustomThemes([...customThemes, theme])
                const settings = await apiFetch<{ themeColorScales?: Record<string, string[]> }>('/api/admin/settings')
                await apiFetch('/api/admin/settings', { method: 'PUT', body: { themeColorScales: { ...(settings.themeColorScales ?? {}), [themeCatalogKey(theme.gender, theme.ageId, theme.id)]: input.scales } } })
                flash('החבילה נוצרה כטיוטה')
                go('package', themeCatalogKey(theme.gender, theme.ageId, theme.id))
              }}
            />
          </>
        )}

        {view === 'package' && packageKey && (() => {
          const ref = themes.find((t) => t.key === packageKey)
          if (!ref) return null
          const s = stats(ref)
          const pool = items.filter((i) => i.themeKeys.includes(ref.key))
          const media = getThemeMediaFor(ref.gender, ref.ageId, ref.theme.id)
          const scaleIds = getThemeColorScaleIds(ref.gender, ref.ageId, ref.theme.id) ?? []
          return (
            <>
              {header(ref.theme.name)}
              <p className="-mt-2 mb-4 text-sm text-[#6B6158]">
                {GENDER_LABEL[ref.gender]} · {ref.ageId} · {s.pool} במאגר · {s.chosen} נבחרים · {s.renders} הדמיות
              </p>
              <div className="mb-4 grid grid-cols-2 gap-3">
                <button type="button" className={secondary} onClick={() => go('product', ref.key)}>
                  <Link2 className="h-4 w-4" /> שמירת מוצר
                </button>
                <button type="button" className={secondary} onClick={() => go('render', ref.key)}>
                  <ImagePlus className="h-4 w-4" /> העלאת הדמיה
                </button>
              </div>
              <h3 className="mb-2 font-medium">הדמיות</h3>
              <div className="mb-5 grid grid-cols-3 gap-2">
                {scaleIds.flatMap((scaleId) =>
                  (['paint', 'covering'] as WallType[]).map((wall) => {
                    const url = media.renders[renderKey(scaleId, wall)]?.hero || media.drafts?.[`render:${scaleId}:${wall}`]?.url
                    return (
                      <div key={`${scaleId}:${wall}`} className="overflow-hidden rounded-2xl bg-white">
                        <div className="aspect-square bg-[#F3EEE8]">{url && <img referrerPolicy="no-referrer" src={url} alt="" className="h-full w-full object-cover" />}</div>
                        <p className="truncate px-2 py-1 text-[10px] text-[#6B6158]">
                          {colorScales.find((c) => c.id === scaleId)?.name} · {WALL_LABEL[wall]}
                          {!media.renders[renderKey(scaleId, wall)]?.hero && url ? ' · ממתינה' : ''}
                        </p>
                      </div>
                    )
                  }),
                )}
              </div>
              <h3 className="mb-2 font-medium">במאגר ({pool.length})</h3>
              <div className="space-y-2">
                {pool.length === 0 && <p className="text-sm text-[#7E7469]">אין עדיין מוצרים שמורים לחבילה הזו.</p>}
                {pool.map((item) => (
                  <ItemCard key={item.id} item={item} folders={folders} themes={themes} onUpdate={updateItem} onRemove={removeItem} onAddToList={addToList} />
                ))}
              </div>
              <Link target="_blank" rel="noopener" to={`/admin?tab=packages&theme=${encodeURIComponent(ref.key)}`} className="mt-5 flex items-center justify-center gap-1.5 text-sm text-[#8A6A52]">
                <Monitor className="h-4 w-4" /> עריכה מלאה בלוח הניהול
              </Link>
            </>
          )
        })()}

      </div>
    </div>
  )
}

function SaveProduct({
  initialUrl,
  themes,
  folders,
  items,
  defaultTheme,
  onSaved,
}: {
  initialUrl: string
  themes: ThemeRef[]
  folders: Folder[]
  items: StudioItem[]
  defaultTheme: string
  onSaved: (item: Partial<StudioItem>, listTarget: { themeKey: string; section: SectionId } | null) => Promise<void>
}) {
  const [url, setUrl] = useState(initialUrl)
  const [info, setInfo] = useState<InspectedProduct | null>(null)
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [folderId, setFolderId] = useState('')
  const [themeKeys, setThemeKeys] = useState<string[]>(defaultTheme ? [defaultTheme] : [])
  const [section, setSection] = useState<SectionId>('magic')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const request=useRef(0)

  const inspect = async (link: string) => {
    if (!/^https?:\/\//.test(link)) return
    const seq=++request.current
    setLoading(true)
    try {
      const [found] = await inspectLinks([link])
      if(seq!==request.current)return
      setInfo(found ?? null)
      if (found) {
        setTitle((t) => t || (found.title&&!found.problem?found.suggestedName||found.title:found.title) || '')
        if (found.dimensions) setNote((n) => n || found.dimensions || '')
        if (found.suggestedSection) setSection(found.suggestedSection)
      }
    } catch {
      if(seq===request.current)setInfo(null)
    } finally {
      if(seq===request.current)setLoading(false)
    }
  }
  useEffect(() => {
    if (initialUrl) void inspect(initialUrl)
  }, [initialUrl])

  const key = info?.url === url.trim() ? info.key : url ? productKey(url) : ''
  const existing = key ? items.find((i) => i.productKey === key || productKey(i.url) === key) : undefined

  const save = async (toList: boolean) => {
    if (!/^https?:\/\//i.test(url.trim())) return
    setSaving(true)
    try {
      await onSaved(
        { kind: 'product', url: url.trim(), image: info?.image ?? '', title: title.trim() || info?.title || url, note, price: info?.price ? `${info.price} ${info.currency}`.trim() : '', supplier: info?.supplier ?? '', facts: info?.facts, productKey: key, folderId, themeKeys },
        toList && themeKeys.length === 1 ? { themeKey: themeKeys[0], section } : null,
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className={card}>
        <label className="mb-1 block text-xs text-[#6B6158]">לינק למוצר</label>
        <div className="flex gap-2">
          <input className={field} dir="ltr" value={url} onChange={(e) => { request.current++;setLoading(false);setUrl(e.target.value); setInfo(null);setTitle('') }} onBlur={(e) => { const link = urlFrom(e.target.value); if (link) { setUrl(link); void inspect(link) } }} placeholder="https://…" />
          <button
            type="button"
            className={secondary}
            onClick={async () => {
              try {
                const text = await navigator.clipboard.readText()
                const link = urlFrom(text) || text.trim()
                setUrl(link)
                void inspect(link)
              } catch {
                // clipboard not allowed
              }
            }}
          >
            הדבקה
          </button>
        </div>
        {loading && <Loader2 className="mt-3 h-4 w-4 animate-spin text-[#8A6A52]" />}
        {info && (
          <div className="mt-3 flex gap-3">
            <img referrerPolicy="no-referrer" src={info.image || PLACEHOLDER} alt="" className="h-20 w-20 rounded-2xl object-cover" />
            <div className="min-w-0 text-xs text-[#6B6158]">
              <p className="line-clamp-2 text-[#3B302A]">{info.title}</p>
              {info.price && (
                <p>
                  {info.price} {info.currency}
                </p>
              )}
              {info.available === false && <p className="text-[#A05A5A]">אזל מהמלאי</p>}
              {info.dimensions && <p>{info.dimensions}</p>}
              {info.variants && info.variants.length > 0 && <p className="line-clamp-2">גרסאות: {info.variants.join(' · ')}</p>}
              {info.problem && <p className="text-[#8B6A2B]">{info.problem}</p>}
            </div>
          </div>
        )}
        {existing && <p className="mt-2 text-xs text-[#4F6377]">המוצר כבר שמור בסטודיו ({existing.title}) — שמירה תעדכן את שיוך המוצר הקיים ללא כפילות.</p>}
      </div>
      <div className={`${card} space-y-3`}>
        <input className={field} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="שם המוצר" />
        <textarea className={`${field} h-20`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="הערה (מידה, גוון, למה בחרתי…)" />
        <select className={field} value={folderId} onChange={(e) => setFolderId(e.target.value)}>
          <option value="">בלי תיקייה</option>
          {folders.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </div>
      <div className={card}>
        <p className="mb-2 text-sm font-medium">לאילו חבילות?</p>
        <PackagePicker themes={themes} value={themeKeys} onChange={setThemeKeys} />
      </div>
      {themeKeys.length === 1 && (
        <div className={card}>
          <p className="mb-2 text-sm font-medium">קטגוריה (אם מוסיפים ישר לרשימת המוצרים)</p>
          <div className="grid grid-cols-3 gap-2">
            {SECTIONS.map((s) => (
              <button key={s.id} type="button" onClick={() => setSection(s.id)} className={`rounded-xl px-2 py-2 text-xs ${section === s.id ? 'bg-[#8A6A52] text-white' : 'bg-[#FBF9F6] text-[#6B6158]'}`}>
                {s.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <button type="button" className={primary} disabled={saving || loading || !/^https?:\/\//i.test(url.trim())} onClick={() => void save(false)}>
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} שמירה {themeKeys.length ? 'למאגר החבילה' : 'בסטודיו'}
      </button>
      {themeKeys.length === 1 && (
        <button type="button" className={`${secondary} w-full py-3.5`} disabled={saving || loading || !/^https?:\/\//i.test(url.trim())} onClick={() => void save(true)}>
          שמירה והוספה ישר לרשימת המוצרים
        </button>
      )}
    </div>
  )
}

function UploadRender({
  initialFiles,
  themes,
  defaultTheme,
  onDone,
}: {
  initialFiles: File[]
  themes: ThemeRef[]
  defaultTheme: string
  onDone: (input: { files: File[]; themeKey: string; scaleId: string; target: WallType | 'teaser'; alsoBoard: boolean }) => Promise<void>
}) {
  const { colorScales } = useData()
  const [files, setFiles] = useState<File[]>(initialFiles)
  const [themeKeys, setThemeKeys] = useState<string[]>(defaultTheme ? [defaultTheme] : [])
  const [scaleId, setScaleId] = useState('')
  const [target, setTarget] = useState<WallType | 'teaser'>('paint')
  const [alsoBoard, setAlsoBoard] = useState(false)
  const [saving, setSaving] = useState(false)
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files])
  const ref = themes.find((t) => t.key === themeKeys[0])
  const scaleIds = ref ? getThemeColorScaleIds(ref.gender, ref.ageId, ref.theme.id) ?? [] : []

  return (
    <div className="space-y-4">
      <div className={card}>
        <label className={`${secondary} w-full cursor-pointer py-4`}>
          <Upload className="h-4 w-4" /> בחירת תמונות מהטלפון
          <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => setFiles([...(e.target.files ?? [])])} />
        </label>
        {previews.length > 0 && (
          <div className="mt-3 grid grid-cols-3 gap-2">
            {previews.map((src) => (
              <img referrerPolicy="no-referrer" key={src} src={src} alt="" className="aspect-square rounded-2xl object-cover" />
            ))}
          </div>
        )}
      </div>
      <div className={card}>
        <p className="mb-2 text-sm font-medium">לאיזו חבילה?</p>
        <PackagePicker themes={themes} value={themeKeys} onChange={setThemeKeys} multiple={false} />
      </div>
      {ref && (
        <div className={`${card} space-y-3`}>
          <p className="text-sm font-medium">סקאלת גוונים</p>
          <div className="flex flex-wrap gap-2">
            {scaleIds.map((id) => (
              <button key={id} type="button" onClick={() => setScaleId(id)} className={`rounded-xl px-3 py-2 text-xs ${scaleId === id ? 'bg-[#8A6A52] text-white' : 'bg-[#FBF9F6] text-[#6B6158]'}`}>
                {colorScales.find((s) => s.id === id)?.name ?? id}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(['paint', 'covering', 'teaser'] as const).map((t) => (
              <button key={t} type="button" onClick={() => setTarget(t)} className={`rounded-xl px-2 py-2 text-xs ${target === t ? 'bg-[#8A6A52] text-white' : 'bg-[#FBF9F6] text-[#6B6158]'}`}>
                {t === 'teaser' ? 'טיזר' : WALL_LABEL[t]}
              </button>
            ))}
          </div>
        </div>
      )}
      <label className="flex items-center gap-2 px-1 text-sm text-[#6B6158]">
        <input type="checkbox" checked={alsoBoard || !ref} disabled={!ref} onChange={(e) => setAlsoBoard(e.target.checked)} /> לשמור גם בלוח העיצוב
      </label>
      <button
        type="button"
        className={primary}
        disabled={saving || !files.length || (Boolean(ref) && !scaleId)}
        onClick={async () => {
          setSaving(true)
          try {
            await onDone({ files, themeKey: themeKeys[0] ?? '', scaleId, target, alsoBoard })
          } finally {
            setSaving(false)
          }
        }}
      >
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {ref ? 'שמירת ההדמיה (לאישור)' : 'שמירה בלוח העיצוב'}
      </button>
    </div>
  )
}

function ItemCard({
  item,
  folders,
  themes,
  onUpdate,
  onRemove,
  onAddToList,
}: {
  item: StudioItem
  folders: Folder[]
  themes: ThemeRef[]
  onUpdate: (id: string, patch: Partial<StudioItem>) => Promise<void>
  onRemove: (id: string) => Promise<void>
  onAddToList: (themeKey: string, section: SectionId, product: { title: string; url: string; image: string; note?: string }) => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState(item.note)
  const [copyTo, setCopyTo] = useState<string[]>([])
  const [section, setSection] = useState<SectionId>('magic')
  const [busy, setBusy] = useState(false)
  const names = item.themeKeys.map((k) => themes.find((t) => t.key === k)?.theme.name).filter(Boolean)
  return (
    <div className="rounded-3xl bg-white p-3">
      <button type="button" className="flex w-full gap-3 text-right" onClick={() => setOpen((v) => !v)}>
        {item.kind !== 'note' && <img referrerPolicy="no-referrer" src={item.image || PLACEHOLDER} alt="" className="h-16 w-16 shrink-0 rounded-2xl object-cover" />}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] text-[#3B302A]">{item.title || item.url || item.note}</span>
          {item.note && item.kind !== 'note' && <span className="block truncate text-xs text-[#8B8178]">{item.note}</span>}
          <span className="block truncate text-[11px] text-[#7E7469]">
            {[folders.find((f) => f.id === item.folderId)?.name, names.join(', '), item.price].filter(Boolean).join(' · ')}
          </span>
        </span>
      </button>
      {open && (
        <div className="mt-3 space-y-2 border-t border-[#F3EEE8] pt-3">
          <textarea className={`${field} h-16`} value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => note !== item.note && void onUpdate(item.id, { note })} placeholder="הערה" />
          <select className={field} value={item.folderId} onChange={(e) => void onUpdate(item.id, { folderId: e.target.value })}>
            <option value="">בלי תיקייה</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          <details className="rounded-2xl bg-[#FBF9F6] p-2">
            <summary className="flex cursor-pointer items-center gap-1.5 text-sm text-[#5F574F]">
              <Copy className="h-4 w-4" /> העתקה לחבילות נוספות
            </summary>
            <div className="mt-2 space-y-2">
              <PackagePicker themes={themes.filter((t) => !item.themeKeys.includes(t.key))} value={copyTo} onChange={setCopyTo} />
              <button type="button" className={secondary} disabled={!copyTo.length} onClick={() => void onUpdate(item.id, { themeKeys: [...item.themeKeys, ...copyTo] }).then(() => setCopyTo([]))}>
                הוספה ל-{copyTo.length} חבילות
              </button>
            </div>
          </details>
          {item.kind === 'product' && item.themeKeys.length > 0 && (
            <div className="rounded-2xl bg-[#FBF9F6] p-2">
              <p className="mb-1 text-xs text-[#6B6158]">הוספה לרשימת המוצרים של:</p>
              <div className="mb-2 grid grid-cols-3 gap-1">
                {SECTIONS.map((s) => (
                  <button key={s.id} type="button" onClick={() => setSection(s.id)} className={`rounded-xl px-1 py-1.5 text-[11px] ${section === s.id ? 'bg-[#8A6A52] text-white' : 'bg-white text-[#6B6158]'}`}>
                    {s.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1">
                {item.themeKeys.map((k) => (
                  <button
                    key={k}
                    type="button"
                    className={secondary}
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true)
                      try {
                        await onAddToList(k, section, { title: item.title, url: item.url, image: item.image, note: item.note })
                      } finally {
                        setBusy(false)
                      }
                    }}
                  >
                    {themes.find((t) => t.key === k)?.theme.name ?? k}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="flex gap-2">
            {item.url && (
              <a href={item.url} target="_blank" rel="noreferrer" className={secondary}>
                <ExternalLink className="h-4 w-4" /> פתיחה
              </a>
            )}
            <button type="button" className={`${secondary} mr-auto text-[#A05A5A]`} onClick={() => confirm('למחוק מהסטודיו?') && void onRemove(item.id)}>
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function Board({
  items,
  folders,
  themes,
  onUpdate,
  onRemove,
  onAddToList,
  onFolders,
  onReload,
  onAddNote,
}: {
  items: StudioItem[]
  folders: Folder[]
  themes: ThemeRef[]
  onUpdate: (id: string, patch: Partial<StudioItem>) => Promise<void>
  onRemove: (id: string) => Promise<void>
  onAddToList: (themeKey: string, section: SectionId, product: { title: string; url: string; image: string; note?: string }) => Promise<void>
  onFolders: (folders: Folder[]) => void
  onReload: () => Promise<void>
  onAddNote: (note: string, folderId: string) => Promise<void>
}) {
  const [folder, setFolder] = useState('all')
  const [kind, setKind] = useState<'all' | StudioItem['kind']>('all')
  const [q, setQ] = useState('')
  const [newFolder, setNewFolder] = useState('')
  const [addingFolder, setAddingFolder] = useState(false)
  const [folderMessage, setFolderMessage] = useState('')
  const [note, setNote] = useState('')
  const [importing, setImporting] = useState(false)
  const shown = items.filter(
    (i) =>
      (folder === 'all' || (folder === 'none' ? !i.folderId : i.folderId === folder)) &&
      (kind === 'all' || i.kind === kind) &&
      (!q.trim() || `${i.title} ${i.note} ${i.url}`.toLowerCase().includes(q.trim().toLowerCase())),
  )
  const chip = (on: boolean) => `shrink-0 rounded-full px-3 py-1.5 text-xs ${on ? 'bg-[#3B302A] text-white' : 'bg-white text-[#6B6158]'}`
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 rounded-2xl bg-white px-3 py-2">
        <Search className="h-4 w-4 text-[#7E7469]" />
        <input className="w-full bg-transparent py-1.5 text-sm focus:outline-none" value={q} onChange={(e) => setQ(e.target.value)} placeholder="חיפוש בלוח" />
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        <button type="button" className={chip(folder === 'all')} onClick={() => setFolder('all')}>
          הכל ({items.length})
        </button>
        {folders.map((f) => (
          <button key={f.id} type="button" className={chip(folder === f.id)} onClick={() => setFolder(f.id)}>
            {f.name} ({items.filter((i) => i.folderId === f.id).length})
          </button>
        ))}
        <button type="button" className={chip(folder === 'none')} onClick={() => setFolder('none')}>
          בלי תיקייה
        </button>
      </div>
      <div className="flex gap-2">
        {(
          [
            ['all', 'הכל'],
            ['product', 'מוצרים'],
            ['image', 'הדמיות'],
            ['note', 'הערות'],
          ] as const
        ).map(([id, text]) => (
          <button key={id} type="button" className={chip(kind === id)} onClick={() => setKind(id)}>
            {text}
          </button>
        ))}
      </div>
      <div className="space-y-2">
        {shown.length === 0 && <p className="py-6 text-center text-sm text-[#7E7469]">אין פריטים כאן עדיין.</p>}
        {shown.map((item) => (
          <ItemCard key={item.id} item={item} folders={folders} themes={themes} onUpdate={onUpdate} onRemove={onRemove} onAddToList={onAddToList} />
        ))}
      </div>
      <div className={`${card} space-y-2`}>
        <p className="text-sm font-medium">הערה חדשה</p>
        <textarea className={`${field} h-20`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="רעיון, השראה, מה לחפש…" />
        <button type="button" className={secondary} disabled={!note.trim()} onClick={() => void onAddNote(note.trim(), folder.length > 4 ? folder : '').then(() => setNote(''))}>
          הוספה ללוח
        </button>
      </div>
      <div className={`${card} space-y-2`}>
        <p className="text-sm font-medium">תיקיות</p>
        <div className="flex gap-2">
          <input className={field} value={newFolder} onChange={(e) => setNewFolder(e.target.value)} placeholder="שם תיקייה חדשה" />
          <button
            type="button"
            className={secondary}
            disabled={!newFolder.trim() || addingFolder}
            onClick={async () => {
              const name = newFolder.trim()
              if (folders.some((f) => f.name.trim().toLowerCase() === name.toLowerCase())) {
                setFolderMessage(`כבר יש תיקייה בשם "${name}"`)
                return
              }
              setAddingFolder(true)
              setFolderMessage('')
              try {
                const { folders: next } = await apiFetch<{ folders: Folder[] }>('/api/admin/studio/folders', { body: { name } })
                onFolders(next)
                setNewFolder('')
                setFolderMessage(`התיקייה "${name}" נוספה`)
              } catch (err) {
                setFolderMessage(err instanceof Error ? err.message : 'ההוספה נכשלה')
              } finally {
                setAddingFolder(false)
              }
            }}
          >
            {addingFolder ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {addingFolder ? 'מוסיפה…' : 'הוספה'}
          </button>
        </div>
        {folderMessage && <p className="text-xs text-[#6B6158]">{folderMessage}</p>}
        {folders.map((f) => (
          <div key={f.id} className="flex items-center justify-between text-sm text-[#6B6158]">
            {f.name}
            <button
              type="button"
              aria-label="מחיקת תיקייה"
              onClick={async () => {
                if (!confirm(`למחוק את התיקייה "${f.name}"? הפריטים יישארו בלי תיקייה.`)) return
                const { folders: next } = await apiFetch<{ folders: Folder[] }>(`/api/admin/studio/folders/${f.id}`, { method: 'DELETE' })
                onFolders(next)
                await onReload()
              }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
      <div className={`${card} space-y-2 text-sm`}>
        <p className="font-medium">ייבוא מ-Raindrop</p>
        <p className="text-xs text-[#8B8178]">ב-Raindrop: הגדרות ← ייצוא ← CSV. התיקיות, ההערות והתמונות עוברות; קישורים שכבר קיימים לא ייובאו פעמיים.</p>
        <label className={`${secondary} cursor-pointer`}>
          {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} בחירת קובץ CSV
          <input
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              if (!file) return
              setImporting(true)
              try {
                const { added } = await apiFetch<{ added: number }>('/api/admin/studio/import', { body: { csv: await file.text() } })
                await onReload()
                alert(`יובאו ${added} פריטים`)
              } catch (err) {
                alert(err instanceof Error ? err.message : 'הייבוא נכשל')
              } finally {
                setImporting(false)
              }
            }}
          />
        </label>
      </div>
    </div>
  )
}

function NewTheme({
  colorScaleIds,
  colorScaleNames,
  onSave,
}: {
  colorScaleIds: string[]
  colorScaleNames: Record<string, string>
  onSave: (input: { theme: { name: string; gender: CatalogGender; ageId: PackageAgeGroupId; concept: string }; scales: string[] }) => Promise<void>
}) {
  const [gender, setGender] = useState<CatalogGender>('girl')
  const [ageId, setAgeId] = useState<PackageAgeGroupId>('0-2')
  const [name, setName] = useState('')
  const [concept, setConcept] = useState('')
  const [scales, setScales] = useState<string[]>(colorScaleIds.slice(0, 4))
  const [saving, setSaving] = useState(false)
  const taken = THEME_CATALOG[gender][ageId].some((t) => t.name.trim() === name.trim())
  const seg = (on: boolean) => `rounded-xl px-3 py-2 text-sm ${on ? 'bg-[#8A6A52] text-white' : 'bg-[#FBF9F6] text-[#6B6158]'}`
  return (
    <div className="space-y-4">
      <div className={`${card} space-y-3`}>
        <div className="flex gap-2">
          {CATALOG_GENDERS.map((g) => (
            <button key={g.id} type="button" className={seg(gender === g.id)} onClick={() => setGender(g.id)}>
              {g.label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          {PACKAGE_AGE_GROUPS.map((a) => (
            <button key={a.id} type="button" className={seg(ageId === a.id)} onClick={() => setAgeId(a.id)}>
              {a.label}
            </button>
          ))}
        </div>
        <input className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder="שם החבילה (למשל Boho Baby)" />
        {taken && <p className="text-xs text-[#A05A5A]">כבר יש חבילה בשם הזה במגדר ובגיל האלה</p>}
        <textarea className={`${field} h-24`} value={concept} onChange={(e) => setConcept(e.target.value)} placeholder="הקונספט העיצובי" />
      </div>
      <div className={card}>
        <p className="mb-2 text-sm font-medium">סקאלות גוונים</p>
        <div className="flex flex-wrap gap-2">
          {colorScaleIds.map((id) => (
            <button key={id} type="button" className={seg(scales.includes(id))} onClick={() => setScales((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))}>
              {colorScaleNames[id] ?? id}
            </button>
          ))}
        </div>
      </div>
      <button
        type="button"
        className={primary}
        disabled={saving || !name.trim() || taken || !scales.length}
        onClick={async () => {
          setSaving(true)
          try {
            await onSave({ theme: { name: name.trim(), gender, ageId, concept: concept.trim() }, scales })
          } finally {
            setSaving(false)
          }
        }}
      >
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} יצירת החבילה
      </button>
    </div>
  )
}
