import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { supabase } from '../lib/supabase'
import { previewRoomImage, resolveDesignPackageImagesForPackage } from '../data/designPackageImages'
import { themePackages as staticPackages, visibleShoppingCategories, type ThemePackage } from '../data/themePackages'
import { colorScales as staticColorScales, type ColorScale } from '../data/colorScales'
import { setThemeColorScaleOverrides } from '../data/themeColorScales'
import {
  AGE_SHARED_PREFIX,
  ageSharedRowData,
  ageSharedRowId,
  emptyAgeSharedItems,
  isAgeSharedRowId,
  mergeAgeSharedItems,
  packageAgeGroup,
  type AgeSharedCategory,
  type AgeSharedItems,
} from '../data/ageSharedItems'
import { CUSTOM_THEMES_ROW_ID, applyCustomThemes, isCatalogRowId, type CustomTheme } from '../data/customThemes'
import { buildCollageShareUrl, collageStoragePath } from '../utils/collageShare'
import {
  BASE_PACKAGE_IDS,
  expandBasePackagesToVariants,
  getBasePackageId,
  hasCustomGallery,
  hasVariantPackages,
  isBasePackageId,
  mergeVariantsWithExisting,
  resolveMatchingPackage,
  resolvePackageById,
  resolvePackageGalleryImages,
  catalogPathForPackageId,
  parseCatalogVariantId,
  parseVariantId,
  resolveCatalogVariant,
} from '../utils/packageVariants'
import {
  deriveThemeProducts,
  isThemeProductsRowId,
  normalizeThemeProducts,
  normalizeWall,
  regroupCategories,
  resolveThemeProducts,
  themeProductsRowId,
  toShoppingCategories,
  adjustAgeShared,
  type ThemeProducts,
} from '../data/themeProducts'
import {
  THEME_NAMES_ROW_ID,
  applyThemeNames,
  findCatalogTheme,
  type CatalogGender,
  type PackageAgeGroupId,
  type ThemeNames,
} from '../data/packageCatalog'
import { getThemeColorScaleIds } from '../data/themeColorScales'
import { SITE_TEXTS_ROW_ID, applySiteTexts } from '../data/siteTexts'
import { EXTRA_PACKAGES_ROW_ID, applyExtraPackages } from '../data/extraPackages'
import { WALL_LIBRARY_ROW_ID, normalizeWallLibrary, type WallLibrary } from '../data/wallLibrary'
import { isThemeMediaRowId, normalizeThemeMedia, setThemeMedia, themeMediaRowId, type ThemeMedia } from '../data/themeMedia'

const staticBasePackages = staticPackages.filter((pkg) =>
  BASE_PACKAGE_IDS.includes(pkg.id as (typeof BASE_PACKAGE_IDS)[number]),
)

const supabaseRestUrl = import.meta.env.NEXT_PUBLIC_SUPABASE_URL as string
const supabaseRestKey = import.meta.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY as string

async function restGet<T>(path: string): Promise<T> {
  const res = await fetch(`${supabaseRestUrl}/rest/v1/${path}`, {
    headers: {
      apikey: supabaseRestKey,
      Authorization: `Bearer ${supabaseRestKey}`,
    },
  })
  if (!res.ok) {
    throw new Error(await res.text())
  }
  return res.json() as Promise<T>
}

/** Age-wide products, stored as their own app_packages rows ("age-shared:0-2", …). */
let latestAgeShared: AgeSharedItems = emptyAgeSharedItems()
/** Admin-added themes (app_packages row "catalog:custom-themes"). */
let latestCustomThemes: CustomTheme[] = []
/** Theme product lists (app_packages rows "theme-products:<gender>:<age>:<themeId>"). */
let latestThemeProducts: Record<string, ThemeProducts> = {}
/** Admin renames of built-in themes (app_packages row "catalog:theme-names"). */
let latestThemeNames: ThemeNames = {}
/** Visualizations and teasers per theme (app_packages rows "theme-media:…"). */
let latestThemeMedia: Record<string, ThemeMedia> = {}
/** Wall paints and coverings library (app_packages row "catalog:wall-library"). */
let latestWallLibrary: WallLibrary = { colors: [], coverings: [] }

async function fetchPackagesFromDb(): Promise<ThemePackage[]> {
  const allRows = await restGet<{ id?: string; data: ThemePackage }[]>(
    'app_packages?select=id,data&order=sort_order',
  )
  const shared = emptyAgeSharedItems()
  for (const row of allRows) {
    if (!row.id || !isAgeSharedRowId(row.id)) continue
    const ageId = row.id.slice(AGE_SHARED_PREFIX.length) as PackageAgeGroupId
    if (ageId in shared) shared[ageId] = (row.data?.shoppingCategories ?? []) as AgeSharedCategory[]
  }
  latestAgeShared = shared
  const themesRow = allRows.find((row) => row.id === CUSTOM_THEMES_ROW_ID)
  latestCustomThemes = ((themesRow?.data as unknown as { themes?: CustomTheme[] })?.themes ?? [])
  applyCustomThemes(latestCustomThemes)
  latestThemeNames = ((allRows.find((row) => row.id === THEME_NAMES_ROW_ID)?.data as unknown as { names?: ThemeNames })?.names ?? {})
  applyThemeNames(latestThemeNames)
  const themeProducts: Record<string, ThemeProducts> = {}
  for (const row of allRows) {
    if (!row.id || !isThemeProductsRowId(row.id)) continue
    const products = normalizeThemeProducts((row.data as unknown as { products?: unknown })?.products)
    if (products) themeProducts[row.id] = products
  }
  latestThemeProducts = themeProducts
  const themeMedia: Record<string, ThemeMedia> = {}
  for (const row of allRows) {
    if (row.id && isThemeMediaRowId(row.id)) themeMedia[row.id] = normalizeThemeMedia((row.data as unknown as { media?: unknown })?.media)
  }
  latestThemeMedia = themeMedia
  setThemeMedia(themeMedia)
  latestWallLibrary = normalizeWallLibrary((allRows.find((row) => row.id === WALL_LIBRARY_ROW_ID)?.data as unknown as { library?: unknown })?.library)
  applyExtraPackages((allRows.find((row) => row.id === EXTRA_PACKAGES_ROW_ID)?.data as unknown as { picks?: unknown })?.picks)
  applySiteTexts((allRows.find((row) => row.id === SITE_TEXTS_ROW_ID)?.data as unknown as { texts?: unknown })?.texts)
  const rows = allRows.filter(
    (row) =>
      !row.id || (!isAgeSharedRowId(row.id) && !isCatalogRowId(row.id) && !isThemeProductsRowId(row.id) && !isThemeMediaRowId(row.id)),
  )
  return rows.map((row) => ({
    ...row.data,
    name: row.data.name.replaceAll(' — ', ', ').replaceAll('—', ','),
  }))
}

async function fetchColorScalesFromDb(): Promise<ColorScale[]> {
  const rows = await restGet<{ data: ColorScale }[]>(
    'app_color_scales?select=data&order=sort_order',
  )
  return rows.map((row) => row.data)
}

/** Admin-chosen color scales per theme (public setting). Missing or unreadable → built-in map. */
async function loadThemeColorScaleOverrides(): Promise<void> {
  try {
    const rows = await restGet<{ value: Record<string, string[]> }[]>(
      'app_settings?select=value&key=eq.theme_color_scales',
    )
    setThemeColorScaleOverrides(rows[0]?.value)
  } catch {
    setThemeColorScaleOverrides(null)
  }
}

export interface PackageContent {
  heroImage: string
  galleryImages: string[]
  shoppingCategories: ThemePackage['shoppingCategories']
  placementGuide: { element: string; wall: string; height: string; notes: string }[]
}

export interface CollageUploadResult {
  id: string
  imageUrl: string
  shareUrl: string
}

interface DataContextValue {
  packages: ThemePackage[]
  colorScales: ColorScale[]
  loading: boolean
  persisted: boolean
  reload: () => Promise<void>
  getPackageById: (id: string) => ThemePackage | undefined
  findMatchingPackages: (
    gender: 'boy' | 'girl' | 'unisex',
    age: number,
    theme?: string,
    colorPreference?: string,
  ) => ThemePackage[]
  /** Content of one package; `wall` picks the wall version ("paint" / "covering") of its products. */
  getPackageContent: (id: string, options?: { wall?: string }) => PackageContent | null
  /** The theme's product list: saved, or built from the per-color lists saved before. */
  getThemeProducts: (gender: CatalogGender, ageId: PackageAgeGroupId, themeId: string) => { products: ThemeProducts; saved: boolean }
  /** Visualizations and teasers of a theme (uploaded in the admin). */
  wallLibrary: WallLibrary
  saveWallLibrary: (library: WallLibrary) => Promise<void>
  getThemeMediaFor: (gender: CatalogGender, ageId: PackageAgeGroupId, themeId: string) => ThemeMedia
  saveThemeMedia: (gender: CatalogGender, ageId: PackageAgeGroupId, themeId: string, media: ThemeMedia, label: string) => Promise<void>
  saveThemeProducts: (
    gender: CatalogGender,
    ageId: PackageAgeGroupId,
    themeId: string,
    products: ThemeProducts,
    label: string,
  ) => Promise<void>
  getColorScaleForPreference: (preference: string) => ColorScale
  savePackage: (pkg: ThemePackage, sortOrder?: number) => Promise<void>
  /** Products shown automatically in every package of an age group. */
  ageSharedItems: AgeSharedItems
  saveAgeSharedItems: (ageId: PackageAgeGroupId, categories: AgeSharedCategory[]) => Promise<void>
  /** Themes the admin added (merged into the catalog). */
  customThemes: CustomTheme[]
  saveCustomThemes: (themes: CustomTheme[]) => Promise<void>
  /** Renames a built-in theme everywhere; its earlier names keep matching old purchases. */
  renameTheme: (gender: CatalogGender, ageId: PackageAgeGroupId, themeId: string, name: string) => Promise<void>
  /** Saves admin edits without publishing them to customers. */
  savePackageDraft: (pkg: ThemePackage) => Promise<void>
  discardPackageDraft: (id: string) => Promise<void>
  loadPackageDrafts: () => Promise<Record<string, { draft: ThemePackage; updatedAt: string }>>
  deletePackage: (id: string) => Promise<void>
  saveColorScale: (scale: ColorScale, sortOrder?: number) => Promise<void>
  deleteColorScale: (id: string) => Promise<void>
  seedFromStatic: () => Promise<void>
  uploadImage: (file: File, folder?: 'package-gallery' | 'product' | 'site-media') => Promise<string>
  uploadCollage: (file: File) => Promise<CollageUploadResult>
}

const DataContext = createContext<DataContextValue | null>(null)

function getStaticVariants(scales: ColorScale[] = staticColorScales): ThemePackage[] {
  return expandBasePackagesToVariants(
    staticPackages.filter((pkg) => isBasePackageId(pkg.id)),
    scales,
  )
}

function matchScale(scales: ColorScale[], preference: string): ColorScale {
  if (preference) {
    for (const scale of scales) {
      if (scale.questionnaireKeywords.some((keyword) => preference.includes(keyword))) {
        return scale
      }
    }
  }
  return scales[0]
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [packages, setPackages] = useState<ThemePackage[]>(getStaticVariants())
  const [ageSharedItems, setAgeSharedItems] = useState<AgeSharedItems>(emptyAgeSharedItems())
  const [customThemes, setCustomThemes] = useState<CustomTheme[]>([])
  const [themeProducts, setThemeProducts] = useState<Record<string, ThemeProducts>>({})
  const [themeMediaRows, setThemeMediaRows] = useState<Record<string, ThemeMedia>>({})
  const [wallLibrary, setWallLibrary] = useState<WallLibrary>({ colors: [], coverings: [] })
  const [colorScales, setColorScales] = useState<ColorScale[]>(staticColorScales)
  const [loading, setLoading] = useState(true)
  const [persisted, setPersisted] = useState(false)

  const reload = useCallback(async () => {
    try {
      const fetchData = Promise.all([
        fetchPackagesFromDb(),
        fetchColorScalesFromDb(),
        loadThemeColorScaleOverrides(),
      ])
      const timeout = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Data load timeout')), 8000),
      )
      const [loaded, scalesLoaded] = await Promise.race([fetchData, timeout])
      setAgeSharedItems(latestAgeShared)
      setCustomThemes(latestCustomThemes)
      setThemeProducts(latestThemeProducts)
      setThemeMediaRows(latestThemeMedia)
      setWallLibrary(latestWallLibrary)

      if (loaded.length > 0) {
        const scales = scalesLoaded.length > 0 ? scalesLoaded : staticColorScales
        setPackages(
          hasVariantPackages(loaded)
            ? loaded
            : mergeVariantsWithExisting(
                staticPackages.filter((pkg) => isBasePackageId(pkg.id)),
                loaded,
                scales,
              ),
        )
        setPersisted(true)
      } else {
        setPackages(getStaticVariants())
        setPersisted(false)
      }

      if (scalesLoaded.length > 0) {
        setColorScales(scalesLoaded)
      } else {
        setColorScales(staticColorScales)
      }
    } catch {
      setPackages(getStaticVariants())
      setColorScales(staticColorScales)
      setPersisted(false)
    }
  }, [])

  useEffect(() => {
    reload().finally(() => setLoading(false))
  }, [reload])

  const getPackageById = useCallback(
    (id: string) => resolvePackageById(id, packages, staticBasePackages, colorScales),
    [packages, colorScales],
  )

  const findMatchingPackages = useCallback(
    (gender: 'boy' | 'girl' | 'unisex', age: number, theme?: string, colorPreference?: string) => {
      const basePackages = staticPackages.filter((pkg) =>
        BASE_PACKAGE_IDS.includes(pkg.id as (typeof BASE_PACKAGE_IDS)[number]),
      )

      const matched = resolveMatchingPackage(
        packages,
        basePackages,
        colorScales,
        gender,
        age,
        theme,
        colorPreference,
      )
      if (matched) return [matched]

      const fallback = packages.filter((pkg) => {
        const genderMatch =
          pkg.gender === gender || pkg.gender === 'unisex' || gender === 'unisex'
        const ageMatch = age >= pkg.ageRange[0] && age <= pkg.ageRange[1]
        return genderMatch && ageMatch
      })

      return fallback.length > 0 ? fallback : packages
    },
    [packages, colorScales],
  )

  const getThemeProducts = useCallback(
    (gender: CatalogGender, ageId: PackageAgeGroupId, themeId: string) => {
      const saved = themeProducts[themeProductsRowId(gender, ageId, themeId)]
      if (saved) return { products: saved, saved: true }
      const theme = findCatalogTheme(gender, ageId, themeId)
      const scaleIds = getThemeColorScaleIds(gender, ageId, themeId) ?? colorScales.map((scale) => scale.id)
      const variants = theme
        ? scaleIds
            .filter((scaleId) => colorScales.some((scale) => scale.id === scaleId))
            .map((scaleId) => {
              const pkg = resolveCatalogVariant(packages, staticBasePackages, colorScales, theme, gender, ageId, scaleId)
              return { scaleId, categories: pkg.shoppingCategories ?? [] }
            })
        : []
      return { products: deriveThemeProducts(variants), saved: false }
    },
    [themeProducts, packages, colorScales],
  )

  /** The products of one package version, in the three sections, with the age-wide products. */
  const shoppingFor = useCallback(
    (pkg: ThemePackage, id: string, wall: string | undefined) => {
      const catalog = parseCatalogVariantId(id)
      const path = catalogPathForPackageId(id)
      const scaleId = catalog?.colorScaleId ?? parseVariantId(id)?.colorScaleId
      const themeList = path && scaleId ? getThemeProducts(path.gender, path.ageId, path.themeId).products : undefined
      const base =
        path && scaleId
          ? toShoppingCategories(
              resolveThemeProducts(
                getThemeProducts(path.gender, path.ageId, path.themeId).products,
                scaleId,
                normalizeWall(wall),
                colorScales.find((scale) => scale.id === scaleId),
              ),
            )
          : regroupCategories(pkg.shoppingCategories)
      // The theme can remove or replace age-wide products for itself.
      const ageId = packageAgeGroup(pkg.ageRange)
      const shared = { ...ageSharedItems, [ageId]: adjustAgeShared(ageSharedItems[ageId] ?? [], themeList) }
      return visibleShoppingCategories(mergeAgeSharedItems(base, shared, ageId, pkg.gender))
    },
    [getThemeProducts, colorScales, ageSharedItems],
  )

  const getPackageContent = useCallback(
    (id: string, options?: { wall?: string }): PackageContent | null => {
      const pkg = resolvePackageById(id, packages, staticBasePackages, colorScales)
      if (!pkg) return null
      const stored = resolvePackageGalleryImages(pkg, packages)
      const design = resolveDesignPackageImagesForPackage(id, {
        gender: pkg.gender,
        age: pkg.ageRange[0],
        themeName: pkg.questionnaireTheme || pkg.theme,
        wall: options?.wall,
      })
      const designHero = previewRoomImage(design)
      const designGallery = design.gallery.filter((url) => url && url !== designHero && !/\/teaser-/.test(url))
      // A saved product collage must not cover the current room photo on the package or payment screens.
      const heroImage = designHero || (stored.heroImage !== design.teaser && !/\/teaser-/.test(stored.heroImage) ? stored.heroImage : '')
      const galleryImages = designHero
        ? designGallery
        : stored.galleryImages.filter((url) => url && url !== heroImage && url !== design.teaser && !/\/teaser-/.test(url))
      return {
        heroImage,
        galleryImages,
        shoppingCategories: shoppingFor(pkg, id, options?.wall),
        placementGuide: [],
      }
    },
    // themeMediaRows: uploaded images change the result through the media module.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [packages, colorScales, shoppingFor, themeMediaRows],
  )

  const getThemeMediaFor = useCallback(
    (gender: CatalogGender, ageId: PackageAgeGroupId, themeId: string) =>
      themeMediaRows[themeMediaRowId(gender, ageId, themeId)] ?? { teasers: {}, renders: {} },
    [themeMediaRows],
  )

  const saveWallLibrary = useCallback(async (library: WallLibrary) => {
    const { error } = await supabase.from('app_packages').upsert({
      id: WALL_LIBRARY_ROW_ID,
      sort_order: 100005,
      data: { id: WALL_LIBRARY_ROW_ID, name: 'ספריית צבעים וחיפויים', library },
      updated_at: new Date().toISOString(),
    })
    if (error) throw error
    latestWallLibrary = library
    setWallLibrary(library)
  }, [])

  const saveThemeMedia = useCallback(
    async (gender: CatalogGender, ageId: PackageAgeGroupId, themeId: string, media: ThemeMedia, label: string) => {
      const id = themeMediaRowId(gender, ageId, themeId)
      const { error } = await supabase.from('app_packages').upsert({
        id,
        sort_order: 100004,
        data: { id, name: `הדמיות וטיזרים · ${label}`, kind: 'theme-media', gender, ageId, themeId, label, media },
        updated_at: new Date().toISOString(),
      })
      if (error) throw error
      latestThemeMedia = { ...latestThemeMedia, [id]: media }
      setThemeMedia(latestThemeMedia)
      setThemeMediaRows(latestThemeMedia)
    },
    [],
  )

  const renameTheme = useCallback(
    async (gender: CatalogGender, ageId: PackageAgeGroupId, themeId: string, name: string) => {
      const theme = findCatalogTheme(gender, ageId, themeId)
      if (!theme) throw new Error('הנושא לא נמצא')
      const key = `${gender}:${ageId}:${themeId}`
      const oldName = theme.name
      const previous = latestThemeNames[key]
      const names: ThemeNames = {
        ...latestThemeNames,
        [key]: { name: name.trim(), aliases: [...new Set([...(previous?.aliases ?? []), oldName])].filter((a) => a !== name.trim()) },
      }
      const { error } = await supabase.from('app_packages').upsert({
        id: THEME_NAMES_ROW_ID,
        sort_order: 100003,
        data: { id: THEME_NAMES_ROW_ID, name: 'שמות נושאים ששונו בלוח הניהול', names },
        updated_at: new Date().toISOString(),
      })
      if (error) throw error
      // The theme's saved packages carry the name too (package name, theme, questionnaire theme).
      const prefix = `${themeId}-${gender}-${ageId}-`
      const legacyIds = theme.legacyBaseId && gender === 'boy' && ageId === '0-2' ? `${theme.legacyBaseId}-boy-` : null
      const rows = packages
        .filter((pkg) => pkg.id.startsWith(prefix) || (legacyIds && pkg.id.startsWith(legacyIds)))
        .map((pkg) => ({
          id: pkg.id,
          data: {
            ...pkg,
            name: pkg.name.split(oldName).join(name.trim()),
            theme: pkg.theme === oldName ? name.trim() : pkg.theme,
            questionnaireTheme: pkg.questionnaireTheme === oldName ? name.trim() : pkg.questionnaireTheme,
          },
          updated_at: new Date().toISOString(),
        }))
      if (rows.length) {
        const { error: rowsError } = await supabase.from('app_packages').upsert(rows)
        if (rowsError) throw rowsError
      }
      latestThemeNames = names
      applyThemeNames(names)
      await reload()
    },
    [packages, reload],
  )

  const saveThemeProducts = useCallback(
    async (gender: CatalogGender, ageId: PackageAgeGroupId, themeId: string, products: ThemeProducts, label: string) => {
      const id = themeProductsRowId(gender, ageId, themeId)
      const { error } = await supabase.from('app_packages').upsert({
        id,
        sort_order: 100002,
        data: { id, name: `רשימת מוצרים · ${label}`, kind: 'theme-products', gender, ageId, themeId, label, products },
        updated_at: new Date().toISOString(),
      })
      if (error) throw error
      latestThemeProducts = { ...latestThemeProducts, [id]: products }
      setThemeProducts((current) => ({ ...current, [id]: products }))
    },
    [],
  )

  const saveCustomThemes = useCallback(async (themes: CustomTheme[]) => {
    const { error } = await supabase.from('app_packages').upsert({
      id: CUSTOM_THEMES_ROW_ID,
      sort_order: 100001,
      data: { id: CUSTOM_THEMES_ROW_ID, name: 'נושאים שנוספו בלוח הניהול', themes },
      updated_at: new Date().toISOString(),
    })
    if (error) throw error
    latestCustomThemes = themes
    applyCustomThemes(themes)
    setCustomThemes(themes)
  }, [])

  const saveAgeSharedItems = useCallback(
    async (ageId: PackageAgeGroupId, categories: AgeSharedCategory[]) => {
      const { error } = await supabase.from('app_packages').upsert({
        id: ageSharedRowId(ageId),
        sort_order: 100000,
        data: ageSharedRowData(ageId, categories),
        updated_at: new Date().toISOString(),
      })
      if (error) throw error
      setAgeSharedItems((current) => ({ ...current, [ageId]: categories }))
    },
    [],
  )

  const getColorScaleForPreference = useCallback(
    (preference: string) => matchScale(colorScales, preference),
    [colorScales],
  )

  const savePackage = useCallback(
    async (pkg: ThemePackage, sortOrder?: number) => {
      const packagesToSave: ThemePackage[] = [pkg]

      if (hasCustomGallery(pkg)) {
        const baseId = getBasePackageId(pkg)
        for (const sibling of packages) {
          if (sibling.id === pkg.id) continue
          if (getBasePackageId(sibling) !== baseId) continue
          if (hasCustomGallery(sibling)) continue
          packagesToSave.push({
            ...sibling,
            heroImage: pkg.heroImage,
            galleryImages: pkg.galleryImages,
          })
        }
      }

      const now = new Date().toISOString()
      const rows = packagesToSave.map((entry) => ({
        id: entry.id,
        sort_order: sortOrder ?? packages.findIndex((p) => p.id === entry.id),
        data: entry,
        updated_at: now,
        ...(entry.id === pkg.id ? { draft: null, draft_updated_at: null, published_at: now } : {}),
      }))

      const { error } = await supabase.from('app_packages').upsert(rows)
      if (error) throw error
      await reload()
    },
    [packages, reload],
  )

  const savePackageDraft = useCallback(
    async (pkg: ThemePackage) => {
      const now = new Date().toISOString()
      const { data: existing, error: readError } = await supabase
        .from('app_packages')
        .select('id')
        .eq('id', pkg.id)
        .maybeSingle()
      if (readError) throw readError
      if (existing) {
        const { error } = await supabase
          .from('app_packages')
          .update({ draft: pkg, draft_updated_at: now })
          .eq('id', pkg.id)
        if (error) throw error
        return
      }
      // First save of a default variant: keep what customers see today as the published version.
      const published = packages.find((p) => p.id === pkg.id) ?? pkg
      const { error } = await supabase.from('app_packages').insert({
        id: pkg.id,
        sort_order: Math.max(0, packages.findIndex((p) => p.id === pkg.id)),
        data: published,
        draft: pkg,
        draft_updated_at: now,
        updated_at: now,
      })
      if (error) throw error
    },
    [packages],
  )

  const discardPackageDraft = useCallback(async (id: string) => {
    const { error } = await supabase
      .from('app_packages')
      .update({ draft: null, draft_updated_at: null })
      .eq('id', id)
    if (error) throw error
  }, [])

  const loadPackageDrafts = useCallback(async () => {
    const { data, error } = await supabase
      .from('app_packages')
      .select('id, draft, draft_updated_at')
      .not('draft', 'is', null)
    if (error) return {}
    return Object.fromEntries(
      (data || []).map((row) => [row.id as string, { draft: row.draft as ThemePackage, updatedAt: row.draft_updated_at as string }]),
    )
  }, [])

  const deletePackage = useCallback(
    async (id: string) => {
      const { error } = await supabase.from('app_packages').delete().eq('id', id)
      if (error) throw error
      await reload()
    },
    [reload],
  )

  const saveColorScale = useCallback(
    async (scale: ColorScale, sortOrder?: number) => {
      const { error } = await supabase.from('app_color_scales').upsert({
        id: scale.id,
        sort_order: sortOrder ?? colorScales.findIndex((s) => s.id === scale.id),
        data: scale,
        updated_at: new Date().toISOString(),
      })
      if (error) throw error
      await reload()
    },
    [colorScales, reload],
  )

  const deleteColorScale = useCallback(
    async (id: string) => {
      const { error } = await supabase.from('app_color_scales').delete().eq('id', id)
      if (error) throw error
      await reload()
    },
    [reload],
  )

  const seedFromStatic = useCallback(async () => {
    let existing: ThemePackage[] = []
    try {
      existing = await fetchPackagesFromDb()
    } catch {
      existing = []
    }

    const variants = mergeVariantsWithExisting(
      staticPackages.filter((pkg) => isBasePackageId(pkg.id)),
      existing,
      staticColorScales,
    )

    const packageRows = variants.map((pkg, index) => ({
      id: pkg.id,
      sort_order: index,
      data: pkg,
      updated_at: new Date().toISOString(),
    }))
    const scaleRows = staticColorScales.map((scale, index) => ({
      id: scale.id,
      sort_order: index,
      data: scale,
      updated_at: new Date().toISOString(),
    }))

    const [pkgRes, scaleRes, deleteRes] = await Promise.all([
      supabase.from('app_packages').upsert(packageRows),
      supabase.from('app_color_scales').upsert(scaleRows),
      supabase.from('app_packages').delete().in('id', [...BASE_PACKAGE_IDS]),
    ])
    if (pkgRes.error) throw pkgRes.error
    if (scaleRes.error) throw scaleRes.error
    if (deleteRes.error) throw deleteRes.error
    await reload()
  }, [reload])

  const uploadImage = useCallback(async (file: File, folder: 'package-gallery' | 'product' | 'site-media' = 'package-gallery') => {
    const ext = file.name.split('.').pop() || 'png'
    const path = `${folder}/${crypto.randomUUID()}.${ext}`
    const { error } = await supabase.storage
      .from('package-images')
      .upload(path, file, { cacheControl: '3600', upsert: false })
    if (error) throw error
    const { data } = supabase.storage.from('package-images').getPublicUrl(path)
    return data.publicUrl
  }, [])

  const uploadCollage = useCallback(async (file: File): Promise<CollageUploadResult> => {
    const id = crypto.randomUUID()
    const path = collageStoragePath(id)
    const { error } = await supabase.storage
      .from('package-images')
      .upload(path, file, { cacheControl: '31536000', upsert: false, contentType: 'image/png' })
    if (error) throw error
    const { data } = supabase.storage.from('package-images').getPublicUrl(path)
    return {
      id,
      imageUrl: data.publicUrl,
      shareUrl: buildCollageShareUrl(id),
    }
  }, [])

  const value = useMemo(
    () => ({
      packages,
      colorScales,
      loading,
      persisted,
      reload,
      getPackageById,
      findMatchingPackages,
      getPackageContent,
      getColorScaleForPreference,
      savePackage,
      ageSharedItems,
      saveAgeSharedItems,
      customThemes,
      saveCustomThemes,
      renameTheme,
      getThemeProducts,
      saveThemeProducts,
      getThemeMediaFor,
      saveThemeMedia,
      wallLibrary,
      saveWallLibrary,
      savePackageDraft,
      discardPackageDraft,
      loadPackageDrafts,
      deletePackage,
      saveColorScale,
      deleteColorScale,
      seedFromStatic,
      uploadImage,
      uploadCollage,
    }),
    [
      packages,
      colorScales,
      loading,
      persisted,
      reload,
      getPackageById,
      findMatchingPackages,
      getPackageContent,
      getColorScaleForPreference,
      savePackage,
      ageSharedItems,
      saveAgeSharedItems,
      customThemes,
      saveCustomThemes,
      renameTheme,
      getThemeProducts,
      saveThemeProducts,
      getThemeMediaFor,
      saveThemeMedia,
      wallLibrary,
      saveWallLibrary,
      savePackageDraft,
      discardPackageDraft,
      loadPackageDrafts,
      deletePackage,
      saveColorScale,
      deleteColorScale,
      seedFromStatic,
      uploadImage,
      uploadCollage,
    ],
  )

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData() {
  const context = useContext(DataContext)
  if (!context) {
    throw new Error('useData must be used within DataProvider')
  }
  return context
}
