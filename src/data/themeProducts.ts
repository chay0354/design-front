import type { ColorScale } from './colorScales'
import type { CatalogGender, PackageAgeGroupId } from './packageCatalog'
import type { ThemeShoppingCategory, ThemeShoppingItem } from './themePackages'

/**
 * One product list per theme ("רשימת מוצרים ראשית"), inherited by every color
 * scale × wall type of the theme. Each version stores only its own adjustments
 * (replace / remove / add), so a product updated in the main list updates every
 * version that did not replace it.
 *
 * Adjustment layers, from the broadest to the most specific (later wins):
 *   wall:paint | wall:covering   — every color scale with that wall type
 *   scale:<scaleId>              — one color scale, both wall types
 *   variant:<scaleId>:<wall>     — one color scale with one wall type
 *
 * The wall item (paint color or wall covering) is always first in "מוצרי בסיס",
 * set per color scale × wall type.
 *
 * Stored as an app_packages row "theme-products:<gender>:<age>:<themeId>".
 * The backend mirrors resolveThemeProducts (design-back/src/lib/themeProducts.js).
 */

export type SectionId = 'base' | 'magic' | 'furniture'
export type WallType = 'paint' | 'covering'

export const SECTIONS: { id: SectionId; label: string }[] = [
  { id: 'base', label: 'מוצרי בסיס' },
  { id: 'magic', label: 'משלימים את הקסם' },
  { id: 'furniture', label: 'ריהוט משלים לבחירה' },
]
export const SECTION_LABEL: Record<SectionId, string> = { base: 'מוצרי בסיס', magic: 'משלימים את הקסם', furniture: 'ריהוט משלים לבחירה' }
export const WALL_LABEL: Record<WallType, string> = { paint: 'קיר בצביעה', covering: 'חיפוי קיר דקורטיבי' }
export const WALL_TYPES: WallType[] = ['paint', 'covering']

export interface ProductItem extends ThemeShoppingItem {
  id: string
}

export interface ProductLayer {
  replaced: Record<string, ProductItem>
  removed: string[]
  added: { section: SectionId; item: ProductItem }[]
}

export interface ThemeProducts {
  version: 1
  master: Record<SectionId, ProductItem[]>
  layers: Record<string, ProductLayer>
  /** `${scaleId}:${wall}` → the wall item for that version. */
  wallItems: Record<string, ProductItem>
  /** This theme's changes to the age-wide products (admin › מוצרים קבועים לפי גיל). */
  ageShared?: { removed: string[]; replaced: Record<string, ProductItem> }
}

export const THEME_PRODUCTS_PREFIX = 'theme-products:'
export const themeProductsRowId = (gender: CatalogGender, ageId: PackageAgeGroupId, themeId: string) =>
  `${THEME_PRODUCTS_PREFIX}${gender}:${ageId}:${themeId}`
export const isThemeProductsRowId = (id: string) => id.startsWith(THEME_PRODUCTS_PREFIX)

export const wallLayerKey = (wall: WallType) => `wall:${wall}`
export const scaleLayerKey = (scaleId: string) => `scale:${scaleId}`
export const variantLayerKey = (scaleId: string, wall: WallType) => `variant:${scaleId}:${wall}`
export const wallItemKey = (scaleId: string, wall: WallType) => `${scaleId}:${wall}`

/** The layers that apply to one version, broadest first. */
export const layersFor = (scaleId: string, wall: WallType) => [wallLayerKey(wall), scaleLayerKey(scaleId), variantLayerKey(scaleId, wall)]

export const newItemId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
export const emptyLayer = (): ProductLayer => ({ replaced: {}, removed: [], added: [] })
export const emptyThemeProducts = (): ThemeProducts => ({ version: 1, master: { base: [], magic: [], furniture: [] }, layers: {}, wallItems: {} })

export const normalizeWall = (value: string | undefined | null): WallType => (value === 'covering' ? 'covering' : 'paint')

/** Which of the three sections an older free-text category belongs to. */
export function sectionForCategory(name: string): SectionId {
  const text = String(name || '')
  if (/ריהוט/.test(text)) return 'furniture'
  if (/בסיס|טקסטיל|צבע|קיר|תאורה/.test(text)) return 'base'
  if (/משלימים את הקסם|קסם|אלמנט|עיצובי|דקור|קישוט/.test(text)) return 'magic'
  return 'magic'
}

const itemKey = (item: ThemeShoppingItem) => `${String(item.name || '').trim()}|${String(item.link || '').trim()}`

/** A stable id for an older item, so the same product keeps its id across versions. */
function stableId(item: ThemeShoppingItem) {
  let hash = 0
  for (const ch of itemKey(item)) hash = (hash * 31 + ch.charCodeAt(0)) | 0
  return `m${(hash >>> 0).toString(36)}`
}

function categoriesToSections(categories: ThemeShoppingCategory[]): Record<SectionId, ProductItem[]> {
  const sections: Record<SectionId, ProductItem[]> = { base: [], magic: [], furniture: [] }
  const seen = new Set<string>()
  for (const category of categories || []) {
    for (const item of category.items || []) {
      let id = stableId(item)
      while (seen.has(id)) id = `${id}x`
      seen.add(id)
      sections[sectionForCategory(category.category)].push({ ...item, id })
    }
  }
  return sections
}

/**
 * Builds the inherited structure from the per-color lists saved before this
 * change: the first color's list becomes the main list, and any other color
 * that differs keeps its differences as color-scale adjustments.
 */
export function deriveThemeProducts(variants: { scaleId: string; categories: ThemeShoppingCategory[] }[]): ThemeProducts {
  const result = emptyThemeProducts()
  const withItems = variants.filter((v) => (v.categories || []).some((c) => (c.items || []).length > 0))
  if (withItems.length === 0) return result
  result.master = categoriesToSections(withItems[0].categories)
  const masterKeys = new Map(SECTIONS.flatMap(({ id }) => result.master[id].map((item) => [itemKey(item), item.id] as const)))
  for (const variant of variants) {
    if (variant === withItems[0]) continue
    const sections = categoriesToSections(variant.categories)
    const keys = new Set(SECTIONS.flatMap(({ id }) => sections[id].map(itemKey)))
    const layer = emptyLayer()
    for (const [key, id] of masterKeys) if (!keys.has(key)) layer.removed.push(id)
    for (const { id: section } of SECTIONS) {
      for (const item of sections[section]) if (!masterKeys.has(itemKey(item))) layer.added.push({ section, item })
    }
    if (layer.removed.length || layer.added.length) result.layers[scaleLayerKey(variant.scaleId)] = layer
  }
  return result
}

export type ItemSource = 'master' | 'replaced' | 'added' | 'removed' | 'wall'

export interface ResolvedItem {
  item: ProductItem
  section: SectionId
  source: ItemSource
  /** The layer that set it (for replaced / added / removed). */
  layer?: string
  /** The main-list item it came from (for master / replaced / removed). */
  masterItem?: ProductItem
}

/** The default wall item: the scale's wall paint color, or nothing for a covering not set yet. */
export function defaultWallItem(scale: ColorScale | undefined, wall: WallType): ProductItem | null {
  if (wall !== 'paint' || !scale) return null
  const swatch = scale.colors.find((c) => /קיר/.test(c.roleLabel)) ?? scale.colors[0]
  if (!swatch) return null
  return {
    id: 'wall',
    name: `צבע לקיר המרכזי: ${swatch.name}`,
    link: '',
    notes: swatch.code ? `קוד גוון: ${swatch.code}` : '',
    image: '',
    ...(swatch.hex ? { swatchHex: swatch.hex } : {}),
  }
}

/**
 * The full list for one version (color scale × wall type), with where each item
 * comes from. Removed items are included (source "removed") for the admin;
 * customers use visibleSections / toShoppingCategories.
 */
export function resolveThemeProducts(
  products: ThemeProducts,
  scaleId: string,
  wall: WallType,
  scale?: ColorScale,
): Record<SectionId, ResolvedItem[]> {
  const out: Record<SectionId, ResolvedItem[]> = { base: [], magic: [], furniture: [] }
  const layerKeys = layersFor(scaleId, wall)
  const layers = layerKeys.map((key) => [key, products.layers[key]] as const).filter(([, layer]) => Boolean(layer)) as [string, ProductLayer][]

  for (const { id: section } of SECTIONS) {
    for (const masterItem of products.master[section] || []) {
      let resolved: ResolvedItem = { item: masterItem, section, source: 'master', masterItem }
      for (const [key, layer] of layers) {
        if (layer.removed.includes(masterItem.id)) resolved = { item: masterItem, section, source: 'removed', layer: key, masterItem }
        else if (layer.replaced[masterItem.id]) resolved = { item: layer.replaced[masterItem.id], section, source: 'replaced', layer: key, masterItem }
      }
      out[section].push(resolved)
    }
  }
  for (const [key, layer] of layers) {
    for (const { section, item } of layer.added) {
      // A more specific layer can remove or replace an item a broader one added.
      const later = layers.slice(layers.findIndex(([k]) => k === key) + 1)
      let resolved: ResolvedItem = { item, section, source: 'added', layer: key }
      for (const [laterKey, laterLayer] of later) {
        if (laterLayer.removed.includes(item.id)) resolved = { item, section, source: 'removed', layer: laterKey }
        else if (laterLayer.replaced[item.id]) resolved = { item: laterLayer.replaced[item.id], section, source: 'replaced', layer: laterKey }
      }
      out[section].push(resolved)
    }
  }

  const wallItem = products.wallItems[wallItemKey(scaleId, wall)] ?? defaultWallItem(scale, wall)
  if (wallItem) out.base.unshift({ item: wallItem, section: 'base', source: 'wall' })
  return out
}

/** What customers see: three sections in order, without removed or hidden items. */
export function toShoppingCategories(resolved: Record<SectionId, ResolvedItem[]>): ThemeShoppingCategory[] {
  return SECTIONS.map(({ id, label }) => ({
    category: label,
    items: resolved[id]
      .filter((r) => r.source !== 'removed' && !r.item.hidden)
      .map(({ item }) => {
        const { id: _id, ...rest } = item
        return rest
      }),
  })).filter((category) => category.items.length > 0)
}

/** Older free-text categories, regrouped into the three sections (for packages without a theme list). */
export function regroupCategories(categories: ThemeShoppingCategory[]): ThemeShoppingCategory[] {
  const sections = categoriesToSections(categories)
  return SECTIONS.map(({ id, label }) => ({
    category: label,
    items: sections[id].map(({ id: _id, ...rest }) => rest),
  })).filter((category) => category.items.length > 0)
}

/** Every link in the theme list (main list, adjustments, wall items) — for counting and link checks. */
export function allThemeLinks(products: ThemeProducts): string[] {
  const links: string[] = []
  const push = (item?: ThemeShoppingItem) => item?.link?.trim() && links.push(item.link.trim())
  for (const { id } of SECTIONS) products.master[id].forEach(push)
  for (const layer of Object.values(products.layers)) {
    Object.values(layer.replaced).forEach(push)
    layer.added.forEach(({ item }) => push(item))
  }
  Object.values(products.wallItems).forEach(push)
  return links
}

/** How many products the main list holds (the number shown next to the theme). */
export const masterCount = (products: ThemeProducts) =>
  SECTIONS.reduce((sum, { id }) => sum + products.master[id].filter((item) => !item.hidden).length, 0)

/** Version keys in display order: each color scale with paint, then with covering. */
export const versionKeys = (scaleIds: string[]) => scaleIds.flatMap((scaleId) => WALL_TYPES.map((wall) => ({ scaleId, wall })))

/** Does any layer other than `exceptLayer` change this item? (to warn before a broad change) */
export function localAdjustments(products: ThemeProducts, itemId: string, exceptLayer: string): string[] {
  return Object.entries(products.layers)
    .filter(([key, layer]) => key !== exceptLayer && (layer.removed.includes(itemId) || Boolean(layer.replaced[itemId])))
    .map(([key]) => key)
}

/** The key of an age-wide product inside a theme's adjustments. */
export const ageSharedKey = (item: ThemeShoppingItem) => (item.link?.trim() ? `link:${item.link.trim()}` : `name:${item.name.trim()}`)

/** Age-wide products as this theme shows them: some removed, some replaced. */
export function adjustAgeShared<T extends { category: string; items: ThemeShoppingItem[] }>(categories: T[], products: ThemeProducts | undefined): T[] {
  const adjust = products?.ageShared
  if (!adjust || (!adjust.removed.length && !Object.keys(adjust.replaced).length)) return categories
  return categories.map((category) => ({
    ...category,
    items: category.items
      .filter((item) => !adjust.removed.includes(ageSharedKey(item)))
      .map((item) => {
        const replacement = adjust.replaced[ageSharedKey(item)]
        if (!replacement) return item
        const { id: _id, ...rest } = replacement
        return { ...item, ...rest }
      }),
  }))
}

export function normalizeThemeProducts(value: unknown): ThemeProducts | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Partial<ThemeProducts>
  const base = emptyThemeProducts()
  for (const { id } of SECTIONS) base.master[id] = Array.isArray(raw.master?.[id]) ? raw.master![id] : []
  for (const [key, layer] of Object.entries(raw.layers ?? {})) {
    base.layers[key] = {
      replaced: layer?.replaced && typeof layer.replaced === 'object' ? layer.replaced : {},
      removed: Array.isArray(layer?.removed) ? layer.removed : [],
      added: Array.isArray(layer?.added) ? layer.added : [],
    }
  }
  base.wallItems = raw.wallItems && typeof raw.wallItems === 'object' ? raw.wallItems : {}
  if (raw.ageShared) {
    base.ageShared = {
      removed: Array.isArray(raw.ageShared.removed) ? raw.ageShared.removed : [],
      replaced: raw.ageShared.replaced && typeof raw.ageShared.replaced === 'object' ? raw.ageShared.replaced : {},
    }
  }
  return base
}

/**
 * The real color of a "צבע לקיר המרכזי: <name>" item, read from the package's own color scale by the paint's name.
 * Returns undefined when the scale has no such color: never a guess from the name.
 */
export function paintSwatchHex(item: { name: string; image?: string; swatchHex?: string }, scale: ColorScale | undefined): string | undefined {
  if (item.swatchHex) return item.swatchHex
  const m = /^צבע לקיר[^:]*:\s*(.+)$/.exec(item.name.trim())
  if (!m || !scale) return undefined
  const name = m[1].trim()
  return scale.colors.find((c) => c.name.trim() === name)?.hex || undefined
}
