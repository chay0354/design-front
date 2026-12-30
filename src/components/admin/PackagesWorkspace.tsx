import { useEffect, useMemo, useState } from 'react'
import { MediaView } from '../../utils/media'
import { AlertCircle, ArrowLeft, Check, ImageOff, Layers, Loader2, Pencil, Plus, Search, Star, Trash2, X } from 'lucide-react'
import { apiFetch } from '../../utils/backend'
import { useData } from '../../contexts/DataContext'
import type { ColorScale } from '../../data/colorScales'
import { themePackages as staticPackages, type ThemePackage } from '../../data/themePackages'
import {
  CATALOG_GENDERS,
  PACKAGE_AGE_GROUPS,
  THEME_CATALOG,
  type CatalogGender,
  type CatalogTheme,
  type PackageAgeGroupId,
  allCatalogThemeNames,
  allEnglishNames,
  englishNameOf,
} from '../../data/packageCatalog'
import {
  THEME_COLOR_SCALE_MAP,
  getThemeColorScaleOverrides,
  setThemeColorScaleOverrides,
  themeCatalogKey,
} from '../../data/themeColorScales'
import {
  BASE_PACKAGE_IDS,
  buildCatalogVariantId,
  resolveCatalogVariant,
  resolveLegacyVariantId,
} from '../../utils/packageVariants'
import {
  MAPPING_STATUS,
  emptyThemeMapping,
  mergeMapping,
  type ExtraBookmark,
  type MappingStatus,
  type PackageMapping,
  type ThemeMapping,
} from '../../data/packageMapping'
import { AgeSharedItemsPanel } from './AgeSharedItemsPanel'
import { CustomThemeForm } from './CustomThemeForm'
import type { CustomTheme } from '../../data/customThemes'
import { ThemeProductsEditor } from './ThemeProductsEditor'
import { masterCount, wallItemKey, WALL_LABEL, type WallType } from '../../data/themeProducts'
import { ThemeMediaEditor } from './ThemeMediaEditor'
import { renderKey } from '../../data/themeMedia'
import { bundledDesignImages } from '../../data/designPackageImages'
import { countSharedItemsFor } from '../../data/ageSharedItems'
import { LoadingState, cardClass, inputClass, labelClass, primaryButton, secondaryButton } from './shared'
import { isExtraPick, toggleExtraPick, useExtraPicks } from '../../data/extraPackages'

interface ThemeRef {
  gender: CatalogGender
  ageId: PackageAgeGroupId
  theme: CatalogTheme
  key: string
}

const buildAllThemes = (): ThemeRef[] =>
  CATALOG_GENDERS.flatMap(({ id: gender }) =>
  PACKAGE_AGE_GROUPS.flatMap(({ id: ageId }) =>
    THEME_CATALOG[gender][ageId].map((theme) => ({ gender, ageId, theme, key: themeCatalogKey(gender, ageId, theme.id) })),
  ),
)

const GENDER_LABEL: Record<CatalogGender, string> = { boy: 'בנים', girl: 'בנות', unisex: 'ניטרלי' }
const basePackages = staticPackages.filter((pkg) => BASE_PACKAGE_IDS.includes(pkg.id as (typeof BASE_PACKAGE_IDS)[number]))

function Swatches({ scale, size = 'h-3 w-3' }: { scale?: ColorScale; size?: string }) {
  if (!scale) return null
  return (
    <span className="inline-flex -space-x-1 space-x-reverse" aria-hidden="true">
      {scale.colors.slice(0, 4).map((color) => (
        <span key={color.hex} className={`${size} rounded-full border border-white`} style={{ backgroundColor: color.hex }} />
      ))}
    </span>
  )
}

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((id, i) => id === b[i])

interface Props {
  drafts: Record<string, { draft: ThemePackage; updatedAt: string }>
  onOpenPackage: (pkg: ThemePackage) => void
  /** Theme to show when returning from the package editor. */
  initialThemeKey?: string | null
  onThemeChange?: (key: string | null) => void
}

/**
 * Admin "חבילות ותוכן": every theme in one place — its bookmark mapping, its color
 * scales (what the questionnaire offers) and its packages, each opening the editor.
 */
export function PackagesWorkspace({ drafts, onOpenPackage, initialThemeKey, onThemeChange }: Props) {
  const { packages, colorScales, getPackageContent, reload, ageSharedItems, customThemes, saveCustomThemes, getThemeProducts, renameTheme, getThemeMediaFor } = useData()
  // Rebuilt when the admin adds a theme.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ALL_THEMES = useMemo(buildAllThemes, [customThemes])
  const [mapping, setMapping] = useState<PackageMapping | null>(null)
  const [overrides, setOverrides] = useState<Record<string, string[]>>({})
  const [loadError, setLoadError] = useState('')
  const [selectedKey, setSelectedKey] = useState<string | null>(initialThemeKey ?? null)
  const [showExtras, setShowExtras] = useState(false)
  const [showAgeItems, setShowAgeItems] = useState(false)
  /** "נושא חדש" form: a new theme, or editing one the admin added. */
  const [themeForm, setThemeForm] = useState<{ theme?: CustomTheme } | null>(null)
  /** The theme whose product list is open. */
  const [productsKey, setProductsKey] = useState<string | null>(null)
  const [productsVersion, setProductsVersion] = useState<{ scaleId: string; wall: WallType } | undefined>(undefined)
  /** The theme whose visualizations and teasers are open. */
  const [mediaKey, setMediaKey] = useState<string | null>(null)
  const [gender, setGender] = useState<'all' | CatalogGender>('all')
  const [contentFilter, setContentFilter] = useState<'all' | 'empty'>('all')
  const [query, setQuery] = useState('')

  useEffect(() => {
    apiFetch<{ packageMapping: PackageMapping | null; themeColorScales: Record<string, string[]> }>('/api/admin/settings')
      .then((settings) => {
        setMapping(mergeMapping(settings.packageMapping))
        const saved = settings.themeColorScales ?? {}
        setOverrides(saved)
        setThemeColorScaleOverrides(saved)
      })
      .catch((err) => {
        // Without the server the screen still works from the defaults; saving will report the problem.
        setLoadError(err instanceof Error ? err.message : 'שגיאה בטעינה')
        setMapping(mergeMapping(null))
        setOverrides(getThemeColorScaleOverrides() as Record<string, string[]>)
      })
  }, [])

  const selectTheme = (key: string | null) => {
    setSelectedKey(key)
    setShowExtras(false)
    setShowAgeItems(false)
    setThemeForm(null)
    setProductsKey(null)
    setMediaKey(null)
    onThemeChange?.(key)
  }

  const saveTheme = async (theme: CustomTheme, scaleIds?: string[]) => {
    const exists = customThemes.some((t) => t.id === theme.id)
    await saveCustomThemes(exists ? customThemes.map((t) => (t.id === theme.id ? theme : t)) : [...customThemes, theme])
    const key = themeCatalogKey(theme.gender, theme.ageId, theme.id)
    if (scaleIds) await persist({ overrides: { ...overrides, [key]: scaleIds } })
    else await reload()
    selectTheme(key)
  }

  const deleteTheme = async (theme: CustomTheme) => {
    await saveCustomThemes(customThemes.filter((t) => t.id !== theme.id))
    const key = themeCatalogKey(theme.gender, theme.ageId, theme.id)
    const nextOverrides = { ...overrides }
    delete nextOverrides[key]
    await persist({ overrides: nextOverrides })
    selectTheme(null)
  }

  const scaleIdsFor = (key: string) => overrides[key] ?? THEME_COLOR_SCALE_MAP[key as keyof typeof THEME_COLOR_SCALE_MAP] ?? colorScales.map((s) => s.id)
  const scaleById = useMemo(() => new Map(colorScales.map((scale) => [scale.id, scale])), [colorScales])

  const variantsFor = (ref: ThemeRef) =>
    scaleIdsFor(ref.key)
      .map((scaleId) => scaleById.get(scaleId))
      .filter((scale): scale is ColorScale => Boolean(scale))
      .map((scale) => {
        const pkg = resolveCatalogVariant(packages, basePackages, colorScales, ref.theme, ref.gender, ref.ageId, scale.id)
        const catalogId = buildCatalogVariantId(ref.theme.id, ref.gender, ref.ageId, scale.id)
        const legacyId = resolveLegacyVariantId(ref.theme, ref.gender, ref.ageId, scale.id)
        const saved = packages.some((p) => p.id === catalogId || (legacyId && p.id === legacyId))
        const items = (pkg?.shoppingCategories ?? []).reduce((sum, c) => sum + c.items.filter((i) => !i.hidden).length, 0)
        return { scale, pkg, saved, items, hasDraft: Boolean(pkg && drafts[pkg.id]) }
      })

  /** Products really in the theme's packages (the fullest color), not the bookmark notes. */
  /** What each color scale of a theme has, for the readiness table. */
  const readinessFor = (ref: ThemeRef): ReadinessRow[] => {
    const media = getThemeMediaFor(ref.gender, ref.ageId, ref.theme.id)
    const products = getThemeProducts(ref.gender, ref.ageId, ref.theme.id).products
    const count = masterCount(products)
    return scaleIdsFor(ref.key)
      .map((id) => scaleById.get(id))
      .filter((scale): scale is ColorScale => Boolean(scale))
      .map((scale) => {
        const bundled = bundledDesignImages(ref.gender, ref.ageId, ref.theme.id, scale.id)
        return {
          scale,
          teaser: Boolean(media.teasers[scale.id] || bundled.teaser),
          paint: Boolean(media.renders[renderKey(scale.id, 'paint')]?.hero || (bundled.hero && bundled.hero !== bundled.teaser)),
          covering: Boolean(media.renders[renderKey(scale.id, 'covering')]?.hero),
          products: count === 0 ? 'missing' : products.wallItems[wallItemKey(scale.id, 'covering')] ? 'done' : 'no-covering',
        }
      })
  }

  /** What blocks publishing a draft: products and a paint visualization in every color scale. */
  const missingForPublish = (theme: CustomTheme): string[] => {
    const ref = ALL_THEMES.find((r) => r.theme.id === theme.id && r.gender === theme.gender && r.ageId === theme.ageId)
    if (!ref) return []
    const rows = readinessFor(ref)
    const missing: string[] = []
    if (!theme.nameEn?.trim()) missing.push('שם הקולקציה באנגלית')
    if (rows.some((r) => r.products === 'missing')) missing.push('מוצרים ברשימת המוצרים')
    const noPaint = rows.filter((r) => !r.paint).map((r) => r.scale.name)
    if (noPaint.length) missing.push(`הדמיית צביעה: ${noPaint.join(', ')}`)
    return missing
  }

  const productCountFor = (ref: ThemeRef) => masterCount(getThemeProducts(ref.gender, ref.ageId, ref.theme.id).products)

  if (!mapping) {
    return <LoadingState loading error="">{null}</LoadingState>
  }

  const mappingFor = (key: string) => mapping.themes[key] ?? emptyThemeMapping()
  const matchesFilters = (ref: ThemeRef) => {
    const m = mappingFor(ref.key)
    if (gender !== 'all' && ref.gender !== gender) return false
    if (contentFilter === 'empty' && productCountFor(ref) > 0) return false
    const q = query.trim()
    if (q && !ref.theme.name.includes(q) && !m.bookmarkName.includes(q)) return false
    return true
  }

  const stats = [
    { label: 'נושאים באתר', value: ALL_THEMES.length },
    { label: 'חבילות (נושא × גוון)', value: ALL_THEMES.reduce((sum, ref) => sum + scaleIdsFor(ref.key).length, 0) },
    { label: 'נושאים עם מוצרים', value: ALL_THEMES.filter((ref) => productCountFor(ref) > 0).length },
    { label: 'נושאים בלי מוצרים עדיין', value: ALL_THEMES.filter((ref) => productCountFor(ref) === 0).length },
  ]

  const selected = ALL_THEMES.find((ref) => ref.key === selectedKey) ?? null

  const persist = async (next: { mapping?: PackageMapping; overrides?: Record<string, string[]> }) => {
    await apiFetch('/api/admin/settings', {
      method: 'PUT',
      body: {
        ...(next.mapping ? { packageMapping: next.mapping } : {}),
        ...(next.overrides ? { themeColorScales: next.overrides } : {}),
      },
    })
    if (next.mapping) setMapping(next.mapping)
    if (next.overrides) {
      setOverrides(next.overrides)
      setThemeColorScaleOverrides(next.overrides)
      await reload()
    }
  }

  const pill = (active: boolean) =>
    `rounded-full border px-3 py-1 text-xs transition-colors ${
      active ? 'border-[#4A4A4A] bg-[#4A4A4A] text-white' : 'border-[#E8DED2] bg-white text-[#4A4A4A] hover:bg-[#F9F7F4]'
    }`

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-light text-[#4A4A4A]">חבילות, מוצרים וקישורים</h2>
        <p className="mt-1 text-sm text-[#6B6B6B]">
          כאן מוסיפים ומשנים <b>מוצרים וקישורי קנייה</b> בחבילות: בוחרים נושא מהרשימה ולוחצים על החבילה. כאן גם הגוונים של כל נושא.
        </p>
        {loadError && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-[#A05A5A]">
            <AlertCircle className="h-3.5 w-3.5" /> לא הצלחנו לטעון את ההגדרות השמורות ({loadError}). מוצגים ערכי ברירת המחדל.
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-sm border border-[#E8DED2] bg-white px-3 py-2.5">
            <b className="block text-xl font-semibold text-[#4A4A4A]">{stat.value}</b>
            <span className="text-[11px] text-[#6F6A64]">{stat.label}</span>
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
        <aside className="space-y-3">
          <button
            type="button"
            onClick={() => {
              setThemeForm({})
              setSelectedKey(null)
              setShowAgeItems(false)
              setShowExtras(false)
            }}
            className={`${primaryButton} w-full justify-center`}
          >
            <Plus className="h-4 w-4" /> נושא חדש
          </button>
          <BrokenImagesTool />
          <button
            type="button"
            onClick={() => {
              setThemeForm(null)
              setShowAgeItems(true)
              setShowExtras(false)
              setSelectedKey(null)
            }}
            className={`flex w-full items-center gap-3 rounded-sm border px-3 py-2.5 text-right ${
              showAgeItems ? 'border-[#8B7340] bg-[#F3EDE5]' : 'border-[#E8DED2] bg-white hover:bg-[#FBF8F4]'
            }`}
          >
            <Layers className="h-5 w-5 shrink-0 text-[#8B7340]" strokeWidth={1.5} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-[#3C3834]">מוצרים קבועים לפי גיל</span>
              <span className="block text-[11px] text-[#6F6A64]">
                מוצר אחד שנכנס לכל החבילות באותו גיל ·{' '}
                {Object.values(ageSharedItems).reduce((sum, cats) => sum + cats.reduce((s2, c) => s2 + c.items.length, 0), 0)} מוצרים
              </span>
            </span>
          </button>

          <label className="relative block">
            <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#8C8177]" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="חיפוש נושא" className={`${inputClass} pr-9`} />
          </label>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'boy', 'girl', 'unisex'] as const).map((g) => (
              <button key={g} type="button" className={pill(gender === g)} onClick={() => setGender(g)}>
                {g === 'all' ? 'הכל' : GENDER_LABEL[g]}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'כל הנושאים'],
                ['empty', 'נושאים בלי מוצרים'],
              ] as const
            ).map(([id, label]) => (
              <button key={id} type="button" className={pill(contentFilter === id)} onClick={() => setContentFilter(id)}>
                {label}
              </button>
            ))}
          </div>

          <div className="max-h-[70vh] space-y-3 overflow-y-auto pe-1">
            {CATALOG_GENDERS.filter(({ id }) => gender === 'all' || gender === id).map(({ id: g }) => (
              <div key={g}>
                <p className="mb-1 text-xs font-medium text-[#6F6A64]">{GENDER_LABEL[g]}</p>
                {PACKAGE_AGE_GROUPS.map(({ id: ageId, label }) => {
                  const refs = ALL_THEMES.filter((ref) => ref.gender === g && ref.ageId === ageId && matchesFilters(ref))
                  if (refs.length === 0) return null
                  return (
                    <div key={ageId} className="mb-2 overflow-hidden rounded-sm border border-[#E8DED2] bg-white">
                      <p className="border-b border-[#F0EBE4] bg-[#FBF8F4] px-3 py-1.5 text-[11px] text-[#6F6A64]">{label}</p>
                      {refs.map((ref) => {
                        const count = productCountFor(ref)
                        const active = ref.key === selectedKey && !showExtras && !showAgeItems
                        return (
                          <button
                            key={ref.key}
                            type="button"
                            onClick={() => selectTheme(ref.key)}
                            className={`flex w-full items-center gap-2 border-b border-[#F5F0EA] px-3 py-2 text-right last:border-0 ${
                              active ? 'bg-[#F3EDE5]' : 'hover:bg-[#FBF8F4]'
                            }`}
                          >
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-1.5 truncate text-sm text-[#3C3834]">
                                {ref.theme.name}
                                {ref.theme.custom && <span className="rounded-full bg-[#EEF3E8] px-1.5 text-[10px] text-[#55634A]">נוסף ידנית</span>}
                                {ref.theme.hidden && <span className="rounded-full bg-[#FBF4E6] px-1.5 text-[10px] text-[#8B6A2B]">טיוטה</span>}
                              </span>
                              <span className={`mt-0.5 block text-[11px] ${count ? 'text-[#6F6A64]' : 'text-[#B07A4F]'}`}>
                                {count ? `${count} מוצרים בחבילה` : 'אין מוצרים עדיין'}
                              </span>
                            </span>
                            <span className="flex shrink-0 gap-0.5">
                              {scaleIdsFor(ref.key).map((id) => (
                                <span key={id} className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: scaleById.get(id)?.colors[0]?.hex ?? '#ddd' }} />
                              ))}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setShowExtras(true)
              setShowAgeItems(false)
              setSelectedKey(null)
            }}
            className={`w-full rounded-sm border px-3 py-2.5 text-right text-sm ${showExtras ? 'border-[#C8B6A6] bg-[#F3EDE5]' : 'border-dashed border-[#D9CBBE] bg-white hover:bg-[#FBF8F4]'}`}
          >
            נושאים בסימניות שאינם באתר ({mapping.extras.length})
          </button>
        </aside>

        <section>
          {selected && !showAgeItems && !showExtras && (!themeForm || themeForm.theme?.id === selected.theme.id) && (
            <ThemeSetupSteps
              active={themeForm ? 'details' : mediaKey === selected.key ? 'media' : productsKey === selected.key ? 'products' : 'overview'}
              readiness={readinessFor(selected)}
              productCount={productCountFor(selected)}
              draft={Boolean(customThemes.find((t) => t.id === selected.theme.id)?.hidden)}
              custom={Boolean(selected.theme.custom)}
              onGo={(step) => {
                setThemeForm(null)
                setMediaKey(null)
                setProductsKey(null)
                if (step === 'products') {
                  setProductsVersion(undefined)
                  setProductsKey(selected.key)
                } else if (step === 'media') setMediaKey(selected.key)
                else if (step === 'details') {
                  const theme = customThemes.find((t) => t.id === selected.theme.id)
                  if (theme) setThemeForm({ theme })
                }
              }}
            />
          )}
          {themeForm ? (
            <CustomThemeForm
              key={themeForm.theme?.id ?? 'new'}
              theme={themeForm.theme}
              colorScales={colorScales}
              onSave={saveTheme}
              onDelete={deleteTheme}
              onCancel={() => setThemeForm(null)}
              missing={themeForm.theme ? missingForPublish(themeForm.theme) : []}
            />
          ) : showAgeItems ? (
            <AgeSharedItemsPanel />
          ) : showExtras ? (
            <ExtrasPanel extras={mapping.extras} onSave={(extras) => persist({ mapping: { ...mapping, extras } })} />
          ) : selected && mediaKey === selected.key ? (
            <ThemeMediaEditor
              key={selected.key}
              gender={selected.gender}
              ageId={selected.ageId}
              theme={selected.theme}
              scaleIds={scaleIdsFor(selected.key).filter((id) => scaleById.has(id))}
              colorScales={colorScales}
              onClose={() => setMediaKey(null)}
            />
          ) : selected && productsKey === selected.key ? (
            <ThemeProductsEditor
              key={`${selected.key}:${productsVersion ? `${productsVersion.scaleId}:${productsVersion.wall}` : 'master'}`}
              initialVersion={productsVersion}
              gender={selected.gender}
              ageId={selected.ageId}
              theme={selected.theme}
              scaleIds={scaleIdsFor(selected.key).filter((id) => scaleById.has(id))}
              colorScales={colorScales}
              onClose={() => setProductsKey(null)}
            />
          ) : selected ? (
            <ThemePanel
              key={selected.key}
              themeRef={selected}
              mapping={mappingFor(selected.key)}
              scaleIds={scaleIdsFor(selected.key)}
              defaultScaleIds={THEME_COLOR_SCALE_MAP[selected.key as keyof typeof THEME_COLOR_SCALE_MAP] ?? []}
              colorScales={colorScales}
              variants={variantsFor(selected)}
              sharedCount={countSharedItemsFor(ageSharedItems, selected.ageId, selected.gender)}
              onManageShared={() => {
                setShowAgeItems(true)
                setSelectedKey(null)
              }}
              imageFor={(pkg) => getPackageContent(pkg.id)?.heroImage || pkg.heroImage}
              onOpenPackage={onOpenPackage}
              productCount={productCountFor(selected)}
              onRename={
                selected.theme.custom ? undefined : (name, en) => renameTheme(selected.gender, selected.ageId, selected.theme.id, name, en)
              }
              onEditProducts={(version) => {
                setProductsVersion(version)
                setProductsKey(selected.key)
              }}
              onEditMedia={() => setMediaKey(selected.key)}
              readiness={readinessFor(selected)}
              onEditTheme={
                selected.theme.custom
                  ? () => {
                      const theme = customThemes.find((t) => t.id === selected.theme.id)
                      if (theme) setThemeForm({ theme })
                    }
                  : undefined
              }
              onSave={async (nextMapping, nextScaleIds) => {
                const defaults = THEME_COLOR_SCALE_MAP[selected.key as keyof typeof THEME_COLOR_SCALE_MAP] ?? []
                const nextOverrides = { ...overrides }
                if (sameList(nextScaleIds, defaults)) delete nextOverrides[selected.key]
                else nextOverrides[selected.key] = nextScaleIds
                const scalesChanged = !sameList(nextScaleIds, scaleIdsFor(selected.key))
                await persist({
                  mapping: { ...mapping, themes: { ...mapping.themes, [selected.key]: nextMapping } },
                  ...(scalesChanged ? { overrides: nextOverrides } : {}),
                })
              }}
            />
          ) : (
            <div className="flex min-h-64 flex-col items-center justify-start rounded-sm border border-dashed border-[#D9C9B4] bg-[#FBF9F6] p-8 text-center text-sm leading-7 text-[#5F574F]">
              <p className="mb-2 text-base font-medium text-[#3C3834]">איך מוסיפים מוצרים וקישורים לחבילה?</p>
              <p className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#4A4A4A] text-xs text-white">1</span>
                בוחרים נושא מהרשימה
                <ArrowLeft className="h-4 w-4 rotate-180 text-[#8B7340]" />
              </p>
              <p className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#4A4A4A] text-xs text-white">2</span>
                לוחצים ״עריכת מוצרים וקישורים״ — רשימה אחת לכל הגוונים
              </p>
              <p className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#4A4A4A] text-xs text-white">3</span>
                מוסיפים מוצר בקטגוריה, מדביקים קישור ולוחצים ״שמירה ופרסום לאתר״
              </p>
              <p className="mt-3 text-xs text-[#6F6A64]">מוצר שצריך להופיע בכל החבילות של גיל מסוים? ״מוצרים קבועים לפי גיל״ בראש הרשימה.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

interface Variant {
  scale: ColorScale
  pkg: ThemePackage | undefined
  saved: boolean
  items: number
  hasDraft: boolean
}

/** Name ideas for an existing collection. Nothing is saved until the studio picks one and presses save. */
function NameIdeas({ themeRef, onPick }: { themeRef: ThemeRef; onPick: (he: string, en: string) => void }) {
  const [ideas, setIdeas] = useState<{ he: string; en: string; description: string }[]>([])
  const [state, setState] = useState<'' | 'busy' | string>('')
  const ask = async () => {
    if (!confirm('לבקש הצעות לשם ממנוע ה־AI? ייתכן חיוב לפי שימוש.')) return
    setState('busy')
    try {
      const result = await apiFetch<{ names: typeof ideas }>('/api/admin/studio/names', {
        body: { concept: themeRef.theme.name, age: themeRef.ageId, audience: themeRef.gender, taken: [...allCatalogThemeNames(), ...allEnglishNames()] },
      })
      setIdeas(result.names || [])
      setState(result.names?.length ? '' : 'לא התקבלו הצעות. אפשר לנסות שוב.')
    } catch (err) {
      setState(err instanceof Error ? err.message : 'הבקשה נכשלה')
    }
  }
  return (
    <div className="space-y-1 text-sm" data-name-ideas>
      <button type="button" className={secondaryButton} disabled={state === 'busy'} onClick={ask}>
        {state === 'busy' ? 'חושבים...' : 'הצעות לשם'}
      </button>
      {state && state !== 'busy' && <p className="text-xs text-[#A05A5A]">{state}</p>}
      {ideas.map((idea) => (
        <button key={idea.en + idea.he} type="button" className="block w-full border border-[#E8DED2] bg-white p-2 text-right" onClick={() => onPick(idea.he, idea.en)}>
          <bdi dir="ltr" lang="en">{idea.en}</bdi> · {idea.he}
          <small className="block text-[#6F6A64]">{idea.description}</small>
        </button>
      ))}
    </div>
  )
}

function ThemePanel({
  themeRef,
  mapping,
  scaleIds,
  defaultScaleIds,
  colorScales,
  variants,
  sharedCount,
  onManageShared,
  imageFor,
  onOpenPackage,
  onSave,
  onEditTheme,
  productCount,
  onEditProducts,
  onRename,
  onEditMedia,
  readiness,
}: {
  onEditMedia: () => void
  readiness: ReadinessRow[]
  onRename?: (name: string, en: string) => Promise<void>
  productCount: number
  onEditProducts: (version?: { scaleId: string; wall: WallType }) => void
  onEditTheme?: () => void
  themeRef: ThemeRef
  sharedCount: number
  onManageShared: () => void
  mapping: ThemeMapping
  scaleIds: string[]
  defaultScaleIds: string[]
  colorScales: ColorScale[]
  variants: Variant[]
  imageFor: (pkg: ThemePackage) => string
  onOpenPackage: (pkg: ThemePackage) => void
  onSave: (mapping: ThemeMapping, scaleIds: string[]) => Promise<void>
}) {
  const [form, setForm] = useState<ThemeMapping>(mapping)
  const [scales, setScales] = useState<string[]>(scaleIds)
  const [editingScales, setEditingScales] = useState(false)
  const [showMapping, setShowMapping] = useState(false)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [renamingEn, setRenamingEn] = useState('')
  const [renameError, setRenameError] = useState('')
  const [renameSaving, setRenameSaving] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const dirty = JSON.stringify(form) !== JSON.stringify(mapping) || !sameList(scales, scaleIds)
  const set = (partial: Partial<ThemeMapping>) => setForm((current) => ({ ...current, ...partial }))
  const scaleName = (id: string) => colorScales.find((s) => s.id === id)?.name ?? id
  const suggestion = form.suggestedColorScales?.filter((id) => colorScales.some((s) => s.id === id)) ?? []
  const suggestionDiffers = suggestion.length > 0 && !sameList([...suggestion].sort(), [...scales].sort())

  const toggleScale = (id: string) =>
    setScales((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id].slice(0, 6)))

  const save = async () => {
    if (scales.length === 0) {
      setMessage({ ok: false, text: 'יש לבחור לפחות גוון אחד' })
      return
    }
    setSaving(true)
    setMessage(null)
    try {
      await onSave(form, scales)
      setEditingScales(false)
      setMessage({ ok: true, text: 'נשמר' })
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'השמירה נכשלה' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs text-[#6F6A64]">
            {GENDER_LABEL[themeRef.gender]} · גילאי {themeRef.ageId}
          </p>
          <h3 className="text-2xl font-light text-[#3C3834]">{themeRef.theme.name}</h3>
        </div>
        {/^studio/.test(themeRef.theme.id) && (
          <a className={secondaryButton} href={'/studio?builder=1&collection=' + encodeURIComponent([themeRef.gender, themeRef.ageId, themeRef.theme.id].join(':'))}>עריכה ב־Petite Studio</a>
        )}
        {onEditTheme && (
          <button type="button" className={secondaryButton} onClick={onEditTheme}>
            <Pencil className="h-3.5 w-3.5" /> שם, קונספט ופרסום
          </button>
        )}
        <ExtraPickToggle gender={themeRef.gender} ageId={themeRef.ageId} themeId={themeRef.theme.id} />
        {onRename && renaming === null && (
          <button type="button" className={secondaryButton} onClick={() => { setRenaming(themeRef.theme.name); setRenamingEn(englishNameOf(themeRef.theme)) }}>
            <Pencil className="h-3.5 w-3.5" /> שינוי שם הקולקציה
          </button>
        )}
      </header>
      {onRename && renaming !== null && (
        <div className={`${cardClass} space-y-2`}>
          <label className="block">
            <span className={labelClass}>שם חדש לנושא — מתעדכן בשאלון, בעמודי החבילה, בתשלום ובאזור האישי</span>
            <input className={inputClass} value={renaming} onChange={(e) => setRenaming(e.target.value)} autoFocus />
          </label>
          <label className="block">
            <span className={labelClass}>שם הקולקציה באנגלית — מתעדכן באותם מקומות</span>
            <input className={inputClass} dir="ltr" lang="en" data-rename-en value={renamingEn} onChange={(e) => setRenamingEn(e.target.value)} />
          </label>
          <NameIdeas themeRef={themeRef} onPick={(he, en) => { setRenaming(he); setRenamingEn(en) }} />
          <p className="text-xs text-[#6F6A64]">בטיזרים שהועלו כתמונה השם מודפס בתוך התמונה, ולכן אחרי שינוי שם צריך להעלות להם טיזר מעודכן.</p>
          {themeRef.theme.aliases && themeRef.theme.aliases.length > 0 && (
            <p className="text-xs text-[#6F6A64]">שמות קודמים (רכישות ישנות ממשיכות להיות מזוהות לפיהם): {themeRef.theme.aliases.join(', ')}</p>
          )}
          {renameError && <p className="text-xs text-[#A05A5A]">{renameError}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              className={primaryButton}
              disabled={renameSaving || !renaming.trim() || !renamingEn.trim() || (renaming.trim() === themeRef.theme.name && renamingEn.trim() === englishNameOf(themeRef.theme))}
              onClick={async () => {
                const name = renaming.trim()
                const taken = THEME_CATALOG[themeRef.gender][themeRef.ageId].some((t) => t.id !== themeRef.theme.id && t.name.trim() === name)
                if (taken) {
                  setRenameError(`כבר יש נושא בשם "${name}" ב${GENDER_LABEL[themeRef.gender]} ${themeRef.ageId}`)
                  return
                }
                setRenameSaving(true)
                setRenameError('')
                try {
                  await onRename(name, renamingEn.trim())
                  setRenaming(null)
                } catch (err) {
                  setRenameError(err instanceof Error ? `השמירה נכשלה: ${err.message}` : 'השמירה נכשלה')
                } finally {
                  setRenameSaving(false)
                }
              }}
            >
              {renameSaving ? 'שומרים...' : 'שמירת השם'}
            </button>
            <button type="button" className={secondaryButton} onClick={() => { setRenaming(null); setRenameError('') }}>
              ביטול
            </button>
          </div>
        </div>
      )}

      {/* 1. Products — one list for the whole theme */}
      <ReadinessTable rows={readiness} onMedia={onEditMedia} onProducts={onEditProducts} />

      <button
        type="button"
        onClick={() => onEditProducts()}
        className="flex w-full flex-wrap items-center justify-between gap-3 rounded-sm border border-[#C8B6A6] bg-[#F9F5EF] p-4 text-right transition-colors hover:bg-[#F3EDE5]"
      >
        <span>
          <span className="block text-base font-medium text-[#3C3834]">מוצרים וקישורים של הנושא</span>
          <span className="block text-sm text-[#5F574F]">
            {productCount ? `${productCount} מוצרים ברשימה הראשית` : 'אין מוצרים עדיין'} · רשימה אחת לכל הגוונים וסוגי הקיר, עם התאמות לכל גרסה
          </span>
        </span>
        <span className={primaryButton}>
          <Pencil className="h-3.5 w-3.5" /> עריכת מוצרים וקישורים
        </span>
      </button>

      <button
        type="button"
        onClick={onEditMedia}
        className="flex w-full flex-wrap items-center justify-between gap-3 rounded-sm border border-[#C8B6A6] bg-[#F9F5EF] p-4 text-right transition-colors hover:bg-[#F3EDE5]"
      >
        <span>
          <span className="block text-base font-medium text-[#3C3834]">הדמיות וטיזרים</span>
          <span className="block text-sm text-[#5F574F]">טיזר לכל גוון והדמיה לכל גוון × סוג קיר · כולל העלאה מרוכזת עם שיוך אוטומטי</span>
        </span>
        <span className={primaryButton}>
          <Pencil className="h-3.5 w-3.5" /> ניהול הדמיות וטיזרים
        </span>
      </button>

      {/* 2. Packages per color: details */}
      <div className={cardClass}>
        <h4 className="mb-1 text-base font-medium text-[#4A4A4A]">פרטי החבילה לפי גוון</h4>
        <p className="mb-3 text-sm text-[#5F574F]">חבילה אחת לכל גוון: שם, מחיר, תיאור ותמונות נוספות.</p>
        <p className="mb-3 flex flex-wrap items-center gap-2 rounded-sm bg-[#F3EDE5] px-3 py-2 text-xs text-[#5F574F]">
          <Layers className="h-3.5 w-3.5 text-[#8B7340]" />
          {sharedCount > 0
            ? `בנוסף, ${sharedCount} מוצרים קבועים לגילאי ${themeRef.ageId} מתווספים אוטומטית לכל אחת מהחבילות.`
            : `אין עדיין מוצרים קבועים לגילאי ${themeRef.ageId}.`}
          <button type="button" onClick={onManageShared} className="underline underline-offset-2 hover:text-[#3C3834]">
            ניהול מוצרים קבועים
          </button>
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {variants.map(({ scale, pkg, saved, hasDraft }) => (
            <button
              key={scale.id}
              type="button"
              disabled={!pkg}
              onClick={() => pkg && onOpenPackage(pkg)}
              className="group flex items-center gap-3 rounded-sm border border-[#E8DED2] bg-[#FDFCFB] p-2.5 text-right transition-colors hover:border-[#C8B6A6] hover:bg-white disabled:opacity-50"
            >
              <span className="h-16 w-16 shrink-0 overflow-hidden rounded-sm bg-[#F3EEE8]">
                {pkg && imageFor(pkg) && <MediaView src={imageFor(pkg)} className="h-full w-full object-cover" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 text-sm text-[#3C3834]">
                  {scale.name}
                  <Swatches scale={scale} />
                </span>
                <span className="mt-0.5 block text-xs text-[#6F6A64]">
                  {scale.colors.slice(0, 3).map((c) => c.name).join(' · ')}
                </span>
                <span className="mt-1 flex gap-1">
                  {hasDraft && <span className="rounded-full bg-[#FBF4E6] px-2 py-0.5 text-[10px] text-[#8B6A2B]">טיוטה לא מפורסמת</span>}
                  {!saved && <span className="rounded-full bg-[#F7F4F0] px-2 py-0.5 text-[10px] text-[#8B8178]">ברירת מחדל, טרם נשמרה</span>}
                </span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#D9C9B4] bg-white px-2.5 py-1 text-xs text-[#8B7340] group-hover:border-[#8B7340] group-hover:bg-[#F9F5EF]">
                <Pencil className="h-3.5 w-3.5" /> פרטי החבילה
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* 2. Color scales */}
      <div className={cardClass}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h4 className="text-base font-medium text-[#4A4A4A]">גוונים</h4>
            <p className="text-xs text-[#6F6A64]">אלה הגוונים שהשאלון מציע בנושא הזה, וכל גוון הוא חבילה.</p>
          </div>
          {!editingScales && (
            <button type="button" className={secondaryButton} onClick={() => setEditingScales(true)}>
              <Pencil className="h-3.5 w-3.5" /> שינוי גוונים
            </button>
          )}
        </div>

        {editingScales ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {colorScales.map((scale) => {
                const index = scales.indexOf(scale.id)
                const on = index >= 0
                return (
                  <button
                    key={scale.id}
                    type="button"
                    onClick={() => toggleScale(scale.id)}
                    className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${
                      on ? 'border-[#8B7340] bg-[#F3EDE5] text-[#3C3834]' : 'border-[#E8DED2] bg-white text-[#6F6A64]'
                    }`}
                  >
                    {on && <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#8B7340] text-[10px] text-white">{index + 1}</span>}
                    <Swatches scale={scale} />
                    {scale.name}
                  </button>
                )
              })}
            </div>
            <p className="text-xs text-[#6F6A64]">המספר הוא סדר ההצגה בשאלון. מומלץ 4 גוונים.</p>
            <div className="flex gap-2">
              {!sameList(scales, defaultScaleIds) && defaultScaleIds.length > 0 && (
                <button type="button" className={secondaryButton} onClick={() => setScales(defaultScaleIds)}>
                  חזרה לגוונים המקוריים
                </button>
              )}
              <button
                type="button"
                className={secondaryButton}
                onClick={() => {
                  setScales(scaleIds)
                  setEditingScales(false)
                }}
              >
                ביטול
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {scales.map((id, index) => (
              <span key={id} className="inline-flex items-center gap-2 rounded-full border border-[#E8DED2] bg-white px-3 py-1.5 text-sm text-[#3C3834]">
                <span className="text-[11px] text-[#7E7469]">{index + 1}</span>
                <Swatches scale={colorScales.find((s) => s.id === id)} />
                {scaleName(id)}
              </span>
            ))}
          </div>
        )}

        {suggestionDiffers && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-sm bg-[#FBF4E6] px-3 py-2 text-xs text-[#8B6A2B]">
            <span>במפת הגוונים מופיע: {suggestion.map(scaleName).join(', ')}</span>
            <button
              type="button"
              className="rounded-full border border-[#E9D3A8] bg-white px-2.5 py-0.5 hover:bg-[#FFFBF3]"
              onClick={() => {
                setScales(suggestion)
                setEditingScales(true)
              }}
            >
              להחיל
            </button>
          </div>
        )}
      </div>

      {/* 3. Bookmark mapping — internal notes, never shown on the site */}
      <div className={cardClass}>
        <button type="button" className="flex w-full items-center justify-between text-right" onClick={() => setShowMapping((v) => !v)}>
          <span>
            <h4 className="text-base font-medium text-[#4A4A4A]">מיפוי לסימניות</h4>
            <span className="text-xs text-[#6F6A64]">הערות פנימיות על חומרי המקור (הסימניות). לא מוצג באתר ולא משפיע על החבילות.</span>
          </span>
          <span className="shrink-0 text-xs text-[#8B7340]">{showMapping ? 'הסתרה' : 'הצגה'}</span>
        </button>
        {showMapping && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label>
            <span className={labelClass}>שם הנושא בסימניות</span>
            <input className={inputClass} value={form.bookmarkName} onChange={(e) => set({ bookmarkName: e.target.value })} placeholder="אין" />
          </label>
          <label>
            <span className={labelClass}>סטטוס</span>
            <select className={inputClass} value={form.status} onChange={(e) => set({ status: e.target.value as MappingStatus })}>
              {(Object.keys(MAPPING_STATUS) as MappingStatus[]).map((status) => (
                <option key={status} value={status}>
                  {MAPPING_STATUS[status].label}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-3 gap-2 sm:col-span-2">
            {(
              [
                ['aliexpressItems', 'מוצרים מ-AliExpress'],
                ['otherItems', 'מוצרים מחנויות אחרות'],
                ['files', 'תמונות וקבצים'],
              ] as const
            ).map(([field, label]) => (
              <label key={field}>
                <span className={labelClass}>{label}</span>
                <input
                  type="number"
                  min="0"
                  className={inputClass}
                  value={form[field]}
                  onChange={(e) => set({ [field]: Math.max(0, Number(e.target.value) || 0) } as Partial<ThemeMapping>)}
                />
              </label>
            ))}
          </div>
          <label className="sm:col-span-2">
            <span className={labelClass}>הערה</span>
            <textarea className={`${inputClass} min-h-16`} value={form.note} onChange={(e) => set({ note: e.target.value })} placeholder="מה עוד צריך לבדוק או לאשר" />
          </label>
        </div>
        )}
      </div>

      <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center gap-3 rounded-sm border border-[#E8DED2] bg-white px-3 py-3 shadow-[0_-6px_16px_rgba(90,70,50,0.06)]">
        <button type="button" className={primaryButton} disabled={!dirty || saving} onClick={save}>
          {saving ? 'שומרים...' : 'שמירת שינויים'}
        </button>
        {dirty && (
          <button
            type="button"
            className={secondaryButton}
            onClick={() => {
              setForm(mapping)
              setScales(scaleIds)
              setEditingScales(false)
            }}
          >
            ביטול שינויים
          </button>
        )}
        {message && (
          <span className={`flex items-center gap-1 text-sm ${message.ok ? 'text-[#4F6B47]' : 'text-[#A05A5A]'}`}>
            {message.ok ? <Check className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
            {message.text}
          </span>
        )}
        {!sameList(scales, scaleIds) && (
          <span className="text-xs text-[#8B6A2B]">שינוי הגוונים ישפיע על השאלון באתר מיד אחרי השמירה.</span>
        )}
      </div>
    </div>
  )
}

function ExtrasPanel({ extras, onSave }: { extras: ExtraBookmark[]; onSave: (extras: ExtraBookmark[]) => Promise<void> }) {
  const [rows, setRows] = useState<ExtraBookmark[]>(extras)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const dirty = JSON.stringify(rows) !== JSON.stringify(extras)
  const update = (index: number, partial: Partial<ExtraBookmark>) =>
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...partial } : row)))

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-2xl font-light text-[#3C3834]">נושאים בסימניות שאינם באתר</h3>
        <p className="text-sm text-[#6B6B6B]">נושאים או פריטים שמופיעים בסימניות ואין להם נושא מקביל באתר. כאן מחליטים מה לעשות איתם.</p>
      </div>
      {rows.map((row, index) => (
        <div key={index} className={`${cardClass} space-y-3`}>
          <div className="flex items-start gap-2">
            <div className="grid flex-1 gap-3 sm:grid-cols-3">
              <label className="sm:col-span-3">
                <span className={labelClass}>שם בסימניות</span>
                <input className={inputClass} value={row.bookmarkName} onChange={(e) => update(index, { bookmarkName: e.target.value })} />
              </label>
              <label>
                <span className={labelClass}>מגדר</span>
                <select className={inputClass} value={row.gender} onChange={(e) => update(index, { gender: e.target.value as ExtraBookmark['gender'] })}>
                  {CATALOG_GENDERS.map((g) => (
                    <option key={g.id} value={g.id}>
                      {GENDER_LABEL[g.id]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className={labelClass}>גיל</span>
                <select className={inputClass} value={row.ageGroup} onChange={(e) => update(index, { ageGroup: e.target.value as ExtraBookmark['ageGroup'] })}>
                  {PACKAGE_AGE_GROUPS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className={labelClass}>מוצרים</span>
                <input
                  type="number"
                  min="0"
                  className={inputClass}
                  value={row.aliexpressItems + row.otherItems}
                  onChange={(e) => update(index, { aliexpressItems: Math.max(0, Number(e.target.value) || 0), otherItems: 0 })}
                />
              </label>
              <label className="sm:col-span-3">
                <span className={labelClass}>הערה / החלטה</span>
                <textarea className={`${inputClass} min-h-14`} value={row.note} onChange={(e) => update(index, { note: e.target.value })} />
              </label>
            </div>
            <button
              type="button"
              aria-label="מחיקה"
              className="mt-6 text-[#8C8177] hover:text-[#A05A5A]"
              onClick={() => setRows((current) => current.filter((_, i) => i !== index))}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      ))}
      <button
        type="button"
        className={secondaryButton}
        onClick={() => setRows((current) => [...current, { ...emptyThemeMapping(), status: 'extra', gender: 'unisex', ageGroup: '0-2' }])}
      >
        <Plus className="h-3.5 w-3.5" /> הוספת שורה
      </button>
      <div className="flex items-center gap-3 border-t border-[#E8DED2] pt-3">
        <button
          type="button"
          className={primaryButton}
          disabled={!dirty || saving}
          onClick={async () => {
            setSaving(true)
            setMessage('')
            try {
              await onSave(rows)
              setMessage('נשמר')
            } catch (err) {
              setMessage(err instanceof Error ? err.message : 'השמירה נכשלה')
            } finally {
              setSaving(false)
            }
          }}
        >
          {saving ? 'שומרים...' : 'שמירת שינויים'}
        </button>
        {dirty && (
          <button type="button" className={secondaryButton} onClick={() => setRows(extras)}>
            <X className="h-3.5 w-3.5" /> ביטול
          </button>
        )}
        {message && <span className="text-sm text-[#6B6B6B]">{message}</span>}
      </div>
    </div>
  )
}

interface ReadinessRow {
  scale: ColorScale
  teaser: boolean
  paint: boolean
  covering: boolean
  products: 'done' | 'no-covering' | 'missing'
}

/** One row per color scale: what is ready for publishing and what is missing; a cell opens its editor. */
function ReadinessTable({
  rows,
  onMedia,
  onProducts,
}: {
  rows: ReadinessRow[]
  onMedia: () => void
  onProducts: (version?: { scaleId: string; wall: WallType }) => void
}) {
  const cell = (ok: boolean, text: string, onClick: () => void) => (
    <button
      type="button"
      onClick={onClick}
      className={`w-full rounded-sm px-2 py-1.5 text-xs transition-colors ${ok ? 'bg-[#F1F6EE] text-[#4F6B47] hover:bg-[#E6EFE1]' : 'bg-[#FBF4E6] text-[#8B6A2B] hover:bg-[#F6EAD2]'}`}
    >
      {text}
    </button>
  )
  const complete = rows.filter((r) => r.teaser && r.paint && r.covering && r.products === 'done').length
  return (
    <div className={cardClass}>
      <h4 className="mb-1 flex items-center justify-between text-base font-medium text-[#4A4A4A]">
        מוכנות לפרסום
        <span className="text-xs font-normal text-[#6F6A64]">
          {complete} מתוך {rows.length} גוונים מוכנים
        </span>
      </h4>
      <p className="mb-3 text-xs text-[#6F6A64]">לחיצה על תא פותחת את המקום שבו משלימים אותו.</p>
      <p className="mb-1 text-[11px] text-[#7E7469] sm:hidden">← גוללים את הטבלה הצידה לראות את כל העמודות</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[30rem] border-separate border-spacing-1 text-center text-xs">
          <thead>
            <tr className="text-[#6B6B6B]">
              <th className="text-right font-normal">גוון</th>
              <th className="font-normal">טיזר</th>
              <th className="font-normal">הדמיה · {WALL_LABEL.paint}</th>
              <th className="font-normal">הדמיה · {WALL_LABEL.covering}</th>
              <th className="font-normal">מוצרים ולינקים</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.scale.id}>
                <td className="text-right text-sm text-[#3C3834]">{row.scale.name}</td>
                <td>{cell(row.teaser, row.teaser ? 'קיים' : 'חסר', onMedia)}</td>
                <td>{cell(row.paint, row.paint ? 'קיים' : 'חסר', onMedia)}</td>
                <td>{cell(row.covering, row.covering ? 'קיים' : 'חסר', onMedia)}</td>
                <td>
                  {cell(
                    row.products === 'done',
                    row.products === 'done' ? 'הושלם' : row.products === 'missing' ? 'אין מוצרים' : 'חסר פריט חיפוי',
                    () => onProducts(row.products === 'no-covering' ? { scaleId: row.scale.id, wall: 'covering' } : undefined),
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** Admin: suggest this theme as an "extra package" to families who did not buy it yet. */
function ExtraPickToggle({ gender, ageId, themeId }: { gender: CatalogGender; ageId: PackageAgeGroupId; themeId: string }) {
  useExtraPicks()
  const [busy, setBusy] = useState(false)
  const on = isExtraPick(gender, ageId, themeId)
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={busy}
      title="מוצג ללקוחות שעוד לא רכשו את הנושא, באזור האישי"
      className={`${secondaryButton} ${on ? '!border-[#C08A2B] !bg-[#FFF6E0]' : ''}`}
      onClick={async () => {
        setBusy(true)
        try {
          await toggleExtraPick({ gender, ageId, themeId })
        } catch (err) {
          alert(err instanceof Error ? err.message : 'השמירה נכשלה')
        } finally {
          setBusy(false)
        }
      }}
    >
      <Star className={`h-3.5 w-3.5 ${on ? 'fill-[#C08A2B] text-[#C08A2B]' : ''}`} /> {on ? 'מוצע כחבילת אקסטרה' : 'להציע כחבילת אקסטרה'}
    </button>
  )
}

type SetupStep = 'overview' | 'details' | 'products' | 'media'

/** One place to set up a theme: the steps stay on top, with what is done and what is missing. */
function ThemeSetupSteps({
  active,
  readiness,
  productCount,
  draft,
  custom,
  onGo,
}: {
  active: SetupStep
  readiness: ReadinessRow[]
  productCount: number
  draft: boolean
  custom: boolean
  onGo: (step: SetupStep) => void
}) {
  const mediaDone = readiness.length > 0 && readiness.every((r) => r.teaser && r.paint)
  const productsDone = productCount > 0 && readiness.every((r) => r.products !== 'missing')
  const steps: { id: SetupStep; label: string; done: boolean; hint: string }[] = [
    { id: 'overview', label: 'סקירה ומוכנות', done: productsDone && mediaDone, hint: 'מה מוכן בכל גוון' },
    ...(custom ? [{ id: 'details' as const, label: 'שם, קונספט ופרסום', done: !draft, hint: draft ? 'טיוטה' : 'מפורסם' }] : []),
    { id: 'products', label: 'מוצרים וקישורים', done: productsDone, hint: productCount ? `${productCount} מוצרים` : 'עוד אין מוצרים' },
    { id: 'media', label: 'הדמיות וטיזרים', done: mediaDone, hint: `${readiness.filter((r) => r.teaser && r.paint).length}/${readiness.length} גוונים` },
  ]
  return (
    <nav aria-label="הקמת החבילה" className="mb-4 grid gap-1.5 sm:grid-flow-col sm:auto-cols-fr" data-setup-steps>
      {steps.map((step, index) => (
        <button
          key={step.id}
          type="button"
          aria-current={active === step.id ? 'step' : undefined}
          onClick={() => onGo(step.id)}
          className={`flex items-center gap-2 rounded-sm border px-3 py-2 text-right text-sm ${
            active === step.id ? 'border-[#4A4A4A] bg-[#4A4A4A] text-white' : 'border-[#E8DED2] bg-white text-[#4A4A4A] hover:bg-[#F9F7F4]'
          }`}
        >
          <span
            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] ${
              step.done ? 'bg-[#55634A] text-white' : active === step.id ? 'bg-white text-[#4A4A4A]' : 'bg-[#F3EDE5] text-[#8B7340]'
            }`}
          >
            {step.done ? <Check className="h-3 w-3" /> : index + 1}
          </span>
          <span className="min-w-0">
            <span className="block truncate">{step.label}</span>
            <span className={`block text-[11px] ${active === step.id ? 'text-white/70' : 'text-[#6F6A64]'}`}>{step.hint}</span>
          </span>
        </button>
      ))}
    </nav>
  )
}

interface RepairReport {
  checked: number
  broken: { rowId: string; label: string; url: string }[]
  moved: { rowId: string; label: string; url: string }[]
  fixedRows: number
  applied: boolean
}

/** Finds images in the packages that no longer load, and fixes them in one step. */
function BrokenImagesTool() {
  const { reload } = useData()
  const [report, setReport] = useState<RepairReport | null>(null)
  const [busy, setBusy] = useState(false)
  const run = async (apply: boolean) => {
    if (apply && !confirm('לתקן? תמונות שעדיין נטענות יועתקו לאחסון של האתר, ותמונות שכבר לא קיימות יוסרו (האתר יציג במקומן את התמונות שלו).')) return
    setBusy(true)
    try {
      const result = await apiFetch<RepairReport>('/api/admin/images/repair', { body: { apply } })
      setReport(result)
      if (apply) await reload()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'הבדיקה נכשלה')
    } finally {
      setBusy(false)
    }
  }
  const problems = report ? report.broken.length + report.moved.length : 0
  return (
    <div className="rounded-sm border border-[#E8DED2] bg-white px-3 py-2.5 text-sm" data-broken-images>
      <button type="button" disabled={busy} onClick={() => void run(false)} className="flex w-full items-center gap-2 text-right text-[#4A4A4A]">
        {busy ? <Loader2 className="h-4 w-4 animate-spin text-[#8B7340]" /> : <ImageOff className="h-4 w-4 text-[#8B7340]" />}
        בדיקת תמונות שבורות
      </button>
      {report && (
        <div className="mt-2 space-y-1.5 text-xs text-[#5F574F]">
          {report.applied ? (
            <p className="text-[#55634A]">תוקן: {report.fixedRows} חבילות עודכנו.</p>
          ) : problems === 0 ? (
            <p className="text-[#55634A]">כל {report.checked} התמונות נטענות.</p>
          ) : (
            <>
              <p>
                מתוך {report.checked} תמונות: {report.broken.length} לא נטענות{report.moved.length ? `, ${report.moved.length} שמורות באחסון ישן` : ''}.
              </p>
              <ul className="max-h-32 list-disc overflow-y-auto pr-4">
                {[...report.broken, ...report.moved].slice(0, 30).map((b, i) => (
                  <li key={i} className="truncate" title={b.url}>
                    {b.label}
                  </li>
                ))}
              </ul>
              <button type="button" disabled={busy} onClick={() => void run(true)} className={`${primaryButton} w-full justify-center`}>
                תיקון אוטומטי
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
