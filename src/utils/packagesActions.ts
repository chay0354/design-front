import { apiFetch } from './backend'
import { CATALOG_GENDERS, PACKAGE_AGE_GROUPS, THEME_CATALOG, findCatalogTheme, type CatalogGender, type PackageAgeGroupId } from '../data/packageCatalog'
import { setThemeColorScaleOverrides } from '../data/themeColorScales'
import {
  SECTIONS,
  emptyLayer,
  newItemId,
  variantLayerKey,
  type ProductItem,
  type SectionId,
  type ThemeProducts,
  type WallType,
} from '../data/themeProducts'

/**
 * Applies the changes the packages agent proposed, after the admin approves each one. Product
 * changes go through the same theme product lists the package editor saves.
 */

export interface AgentAction {
  type:
    | 'update_product'
    | 'add_product'
    | 'remove_product'
    | 'restore_product'
    | 'replace_link_everywhere'
    | 'copy_products'
    | 'set_theme_scales'
    | 'rename_theme'
    | 'check_links'
    | 'open_preview'
  label: string
  theme?: string
  fromTheme?: string
  toTheme?: string
  productId?: string
  section?: SectionId
  item?: Partial<ProductItem>
  changes?: Partial<Pick<ProductItem, 'name' | 'link' | 'image' | 'notes' | 'hidden'>>
  scaleId?: string
  wall?: WallType
  oldLink?: string
  newLink?: string
  mode?: 'replace' | 'append'
  scaleIds?: string[]
  name?: string
  packageId?: string
}

export interface ActionDeps {
  getThemeProducts: (gender: CatalogGender, ageId: PackageAgeGroupId, themeId: string) => { products: ThemeProducts; saved: boolean }
  saveThemeProducts: (gender: CatalogGender, ageId: PackageAgeGroupId, themeId: string, products: ThemeProducts, label: string) => Promise<void>
  renameTheme: (gender: CatalogGender, ageId: PackageAgeGroupId, themeId: string, name: string) => Promise<void>
  reload: () => Promise<void>
  colorScaleIds: string[]
}

const SECTION_IDS = SECTIONS.map((s) => s.id)

export function parseThemeKey(key: string | undefined) {
  const [gender, ageId, ...rest] = String(key || '').split(':')
  const themeId = rest.join(':')
  if (!CATALOG_GENDERS.some((g) => g.id === gender) || !PACKAGE_AGE_GROUPS.some((a) => a.id === ageId) || !themeId) {
    throw new Error(`נושא לא מוכר: ${key}`)
  }
  const theme = findCatalogTheme(gender as CatalogGender, ageId as PackageAgeGroupId, themeId)
  if (!theme) throw new Error(`הנושא ${key} לא נמצא בקטלוג`)
  return { gender: gender as CatalogGender, ageId: ageId as PackageAgeGroupId, themeId, theme }
}

const cleanItem = (raw: Partial<ProductItem> | undefined, id = newItemId()): ProductItem => {
  const name = String(raw?.name || '').trim()
  if (!name) throw new Error('חסר שם למוצר')
  return {
    id,
    name,
    link: String(raw?.link || '').trim(),
    image: String(raw?.image || '').trim(),
    notes: String(raw?.notes || '').trim(),
    ...(raw?.images?.length ? { images: raw.images } : {}),
  }
}

/** Every place a product id is stored in a theme list, so an edit reaches it wherever it lives. */
function editEverywhere(products: ThemeProducts, productId: string, edit: (item: ProductItem) => ProductItem): number {
  let found = 0
  for (const section of SECTION_IDS) {
    products.master[section] = products.master[section].map((item) => (item.id === productId ? (found++, edit(item)) : item))
  }
  for (const layer of Object.values(products.layers)) {
    for (const [masterId, item] of Object.entries(layer.replaced)) {
      if (item.id === productId || masterId === productId) {
        if (item.id === productId) {
          layer.replaced[masterId] = edit(item)
          found++
        }
      }
    }
    layer.added = layer.added.map((entry) => (entry.item.id === productId ? (found++, { ...entry, item: edit(entry.item) }) : entry))
  }
  for (const [k, item] of Object.entries(products.wallItems)) {
    if (item.id === productId || `wall:${k}` === productId) {
      products.wallItems[k] = edit(item)
      found++
    }
  }
  return found
}

const versionLayer = (products: ThemeProducts, scaleId: string, wall: WallType) => {
  const key = variantLayerKey(scaleId, wall)
  products.layers[key] = products.layers[key] ?? emptyLayer()
  return products.layers[key]
}

async function changeTheme(deps: ActionDeps, key: string | undefined, label: string, change: (products: ThemeProducts) => void) {
  const { gender, ageId, themeId } = parseThemeKey(key)
  const products = structuredClone(deps.getThemeProducts(gender, ageId, themeId).products)
  change(products)
  await deps.saveThemeProducts(gender, ageId, themeId, products, `סוכן החבילות: ${label}`)
}

export async function applyAgentAction(action: AgentAction, deps: ActionDeps): Promise<string> {
  switch (action.type) {
    case 'update_product': {
      if (!action.productId || !action.changes) throw new Error('חסר מוצר או שינוי')
      const changes = Object.fromEntries(
        Object.entries(action.changes).filter(([k]) => ['name', 'link', 'image', 'notes', 'hidden'].includes(k)),
      ) as Partial<ProductItem>
      await changeTheme(deps, action.theme, action.label, (products) => {
        if (!editEverywhere(products, action.productId!, (item) => ({ ...item, ...changes }))) throw new Error('המוצר לא נמצא ברשימה')
      })
      return 'עודכן'
    }
    case 'add_product': {
      const section = SECTION_IDS.includes(action.section as SectionId) ? (action.section as SectionId) : 'magic'
      const item = cleanItem(action.item)
      await changeTheme(deps, action.theme, action.label, (products) => {
        if (action.scaleId && action.wall) versionLayer(products, action.scaleId, action.wall).added.push({ section, item })
        else products.master[section].push(item)
      })
      return 'נוסף'
    }
    case 'remove_product': {
      if (!action.productId) throw new Error('חסר מוצר')
      const id = action.productId
      await changeTheme(deps, action.theme, action.label, (products) => {
        if (action.scaleId && action.wall) {
          const layer = versionLayer(products, action.scaleId, action.wall)
          if (!layer.removed.includes(id)) layer.removed.push(id)
          return
        }
        let found = false
        for (const section of SECTION_IDS) {
          const before = products.master[section].length
          products.master[section] = products.master[section].filter((item) => item.id !== id)
          found ||= before !== products.master[section].length
        }
        for (const layer of Object.values(products.layers)) {
          const before = layer.added.length
          layer.added = layer.added.filter((entry) => entry.item.id !== id)
          found ||= before !== layer.added.length
          layer.removed = layer.removed.filter((r) => r !== id)
          delete layer.replaced[id]
        }
        if (!found) throw new Error('המוצר לא נמצא ברשימה')
      })
      return 'הוסר'
    }
    case 'restore_product': {
      if (!action.productId || !action.scaleId || !action.wall) throw new Error('חסרים פרטים')
      await changeTheme(deps, action.theme, action.label, (products) => {
        const layer = versionLayer(products, action.scaleId!, action.wall!)
        layer.removed = layer.removed.filter((r) => r !== action.productId)
      })
      return 'הוחזר'
    }
    case 'replace_link_everywhere': {
      const oldLink = String(action.oldLink || '').trim()
      const newLink = String(action.newLink || '').trim()
      if (!oldLink || !/^https?:\/\//.test(newLink)) throw new Error('חסר קישור ישן או חדש')
      let themes = 0
      for (const { id: gender } of CATALOG_GENDERS) {
        for (const { id: ageId } of PACKAGE_AGE_GROUPS) {
          for (const theme of THEME_CATALOG[gender][ageId]) {
            const products = structuredClone(deps.getThemeProducts(gender, ageId, theme.id).products)
            let changed = false
            const swap = (item: ProductItem) => {
              if ((item.link || '').trim() !== oldLink) return item
              changed = true
              return { ...item, link: newLink }
            }
            for (const section of SECTION_IDS) products.master[section] = products.master[section].map(swap)
            for (const layer of Object.values(products.layers)) {
              for (const k of Object.keys(layer.replaced)) layer.replaced[k] = swap(layer.replaced[k])
              layer.added = layer.added.map((entry) => ({ ...entry, item: swap(entry.item) }))
            }
            for (const k of Object.keys(products.wallItems)) products.wallItems[k] = swap(products.wallItems[k])
            if (changed) {
              await deps.saveThemeProducts(gender, ageId, theme.id, products, `סוכן החבילות: ${action.label}`)
              themes++
            }
          }
        }
      }
      if (!themes) throw new Error('הקישור לא נמצא באף נושא')
      return `הוחלף ב-${themes} נושאים`
    }
    case 'copy_products': {
      const from = parseThemeKey(action.fromTheme)
      const source = deps.getThemeProducts(from.gender, from.ageId, from.themeId).products
      await changeTheme(deps, action.toTheme, action.label, (products) => {
        for (const section of SECTION_IDS) {
          const copies = source.master[section].map((item) => ({ ...structuredClone(item), id: newItemId() }))
          products.master[section] = action.mode === 'append' ? [...products.master[section], ...copies] : copies
        }
      })
      return 'הועתק'
    }
    case 'set_theme_scales': {
      const { gender, ageId, themeId } = parseThemeKey(action.theme)
      const ids = (action.scaleIds ?? []).filter((id) => deps.colorScaleIds.includes(id))
      if (!ids.length) throw new Error('לא נבחרו סקלות צבע קיימות')
      const settings = await apiFetch<{ themeColorScales: Record<string, string[]> | null }>('/api/admin/settings')
      const next = { ...(settings.themeColorScales ?? {}), [`${gender}:${ageId}:${themeId}`]: ids }
      await apiFetch('/api/admin/settings', { method: 'PUT', body: { themeColorScales: next } })
      setThemeColorScaleOverrides(next)
      await deps.reload()
      return 'הסקלות עודכנו'
    }
    case 'rename_theme': {
      const { gender, ageId, themeId } = parseThemeKey(action.theme)
      const name = String(action.name || '').trim()
      if (!name) throw new Error('חסר שם')
      await deps.renameTheme(gender, ageId, themeId, name)
      return 'השם עודכן'
    }
    case 'check_links': {
      let message = ''
      for (let round = 0; round < 30; round += 1) {
        const result = await apiFetch<{ run: { checked_links: number; total_links: number }; remaining: number }>('/api/admin/links/run', { body: {} })
        message = `נבדקו ${result.run.checked_links} מתוך ${result.run.total_links} קישורים`
        if (result.remaining === 0) break
      }
      return message
    }
    case 'open_preview': {
      if (!action.packageId) throw new Error('חסרה חבילה')
      window.open(`/package/${encodeURIComponent(action.packageId)}?preview=1&wall=${action.wall === 'covering' ? 'covering' : 'paint'}`, '_blank', 'noopener')
      return 'נפתח'
    }
    default:
      throw new Error('פעולה לא מוכרת')
  }
}
