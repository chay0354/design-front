import type { ColorScale } from '../data/colorScales'
import type { PackageContent } from '../contexts/DataContext'
import type { ThemePackage } from '../data/themePackages'
import {
  CATALOG_GENDERS,
  PACKAGE_AGE_GROUPS,
  THEME_CATALOG,
  type CatalogGender,
  type CatalogTheme,
  type PackageAgeGroupId,
} from '../data/packageCatalog'
import { getThemeColorScaleIds, themeCatalogKey } from '../data/themeColorScales'
import { SECTIONS, WALL_TYPES, WALL_LABEL, type ThemeProducts, type WallType } from '../data/themeProducts'
import { buildCatalogVariantId, catalogPathForPackageId, parseCatalogVariantId, parseVariantId } from './packageVariants'

/**
 * The whole package structure in one place, for the packages manager: every questionnaire path
 * (gender → age → theme → color scale → wall type) and the package a family on that path gets,
 * with what it holds. Built with the site's own resolution functions, so it shows exactly what
 * customers see.
 */

export interface Purchase {
  date: string
  customer: string
  packageId: string
  theme: string
  age: string
  gender: string
  color: string
  wall: string
  children: string
  archived: boolean
}
export interface LinkProblem {
  packageId: string
  item: string
  url: string
  status: string
  problem: string
  handled: boolean
}

export type Health = 'ok' | 'thin' | 'empty'
/** A package with fewer products than this is shown as thin. */
export const THIN_BELOW = 8

export interface VersionInfo {
  scaleId: string
  scaleName: string
  wall: WallType
  /** The package id a family on this path gets. */
  packageId: string
  items: number
  hasImage: boolean
  brokenLinks: string[]
  purchases: Purchase[]
  health: Health
}

/** Ready for a customer: enough products, a visualization, and no link known to be broken. */
export const isReady = (v: Pick<VersionInfo, 'health' | 'hasImage' | 'brokenLinks'>) => v.health === 'ok' && v.hasImage && !v.brokenLinks.length

export interface ThemeInfo {
  key: string
  gender: CatalogGender
  ageId: PackageAgeGroupId
  theme: CatalogTheme
  /** Has its own product list (otherwise built from older per-color packages, or empty). */
  saved: boolean
  products: ThemeProducts
  mainCount: number
  versions: VersionInfo[]
  purchases: number
  brokenLinks: number
  health: Health
}

export interface PackagesOverview {
  themes: ThemeInfo[]
  totals: { themes: number; offered: number; versions: number; empty: number; thin: number; ok: number; purchases: number; brokenLinks: number; noImage: number; ready: number }
  /** Purchases whose package is not on any current path (e.g. an older theme). */
  orphanPurchases: Purchase[]
}

interface Sources {
  colorScales: ColorScale[]
  getPackageById: (id: string) => ThemePackage | undefined
  getPackageContent: (id: string, options?: { wall?: string }) => PackageContent | null
  getThemeProducts: (gender: CatalogGender, ageId: PackageAgeGroupId, themeId: string) => { products: ThemeProducts; saved: boolean }
  purchases: Purchase[]
  linkProblems: LinkProblem[]
}

const healthOf = (items: number): Health => (items === 0 ? 'empty' : items < THIN_BELOW ? 'thin' : 'ok')
const worst = (list: Health[]): Health => (list.includes('empty') ? 'empty' : list.includes('thin') ? 'thin' : 'ok')

/** theme key + scale for a purchased package id (catalog or older id). */
function pathOfPackage(id: string) {
  const path = catalogPathForPackageId(id)
  const scaleId = parseCatalogVariantId(id)?.colorScaleId ?? parseVariantId(id)?.colorScaleId
  return path && scaleId ? { key: themeCatalogKey(path.gender, path.ageId, path.themeId), scaleId } : null
}

export function buildPackagesOverview(src: Sources): PackagesOverview {
  const broken = new Map<string, LinkProblem>()
  for (const l of src.linkProblems) if (l.status === 'broken' && !l.handled) broken.set(l.url.trim(), l)
  const purchasesByPath = new Map<string, Purchase[]>()
  const orphanPurchases: Purchase[] = []
  for (const p of src.purchases) {
    if (p.archived) continue
    const path = pathOfPackage(p.packageId)
    if (!path) {
      orphanPurchases.push(p)
      continue
    }
    const wall: WallType = p.wall === 'covering' ? 'covering' : 'paint'
    const k = `${path.key}|${path.scaleId}|${wall}`
    purchasesByPath.set(k, [...(purchasesByPath.get(k) ?? []), p])
  }
  const matched = new Set<string>()

  const themes: ThemeInfo[] = []
  for (const { id: gender } of CATALOG_GENDERS) {
    for (const { id: ageId } of PACKAGE_AGE_GROUPS) {
      for (const theme of THEME_CATALOG[gender][ageId]) {
        const key = themeCatalogKey(gender, ageId, theme.id)
        const { products, saved } = src.getThemeProducts(gender, ageId, theme.id)
        const scaleIds = (getThemeColorScaleIds(gender, ageId, theme.id) ?? src.colorScales.map((s) => s.id)).filter((id) =>
          src.colorScales.some((s) => s.id === id),
        )
        const versions: VersionInfo[] = []
        for (const scaleId of scaleIds) {
          const pkg = src.getPackageById(buildCatalogVariantId(theme.id, gender, ageId, scaleId))
          const packageId = pkg?.id ?? buildCatalogVariantId(theme.id, gender, ageId, scaleId)
          for (const wall of WALL_TYPES) {
            const content = src.getPackageContent(packageId, { wall })
            const items = (content?.shoppingCategories ?? []).flatMap((c) => c.items)
            const pathKey = `${key}|${scaleId}|${wall}`
            matched.add(pathKey)
            versions.push({
              scaleId,
              scaleName: src.colorScales.find((s) => s.id === scaleId)?.name ?? scaleId,
              wall,
              packageId,
              items: items.length,
              hasImage: Boolean(content?.heroImage),
              brokenLinks: [...new Set(items.map((i) => (i.link || '').trim()).filter((link) => broken.has(link)))],
              purchases: purchasesByPath.get(pathKey) ?? [],
              health: healthOf(items.length),
            })
          }
        }
        themes.push({
          key,
          gender,
          ageId,
          theme,
          saved,
          products,
          mainCount: SECTIONS.reduce((sum, { id }) => sum + products.master[id].length, 0),
          versions,
          purchases: versions.reduce((sum, v) => sum + v.purchases.length, 0),
          brokenLinks: new Set(versions.flatMap((v) => v.brokenLinks)).size,
          health: versions.length ? worst(versions.map((v) => v.health)) : 'empty',
        })
      }
    }
  }
  // Purchases on a path that is no longer offered (e.g. a color scale removed from the theme).
  for (const [k, list] of purchasesByPath) if (!matched.has(k)) orphanPurchases.push(...list)

  const offered = themes.filter((t) => !t.theme.hidden)
  const versions = offered.flatMap((t) => t.versions)
  return {
    themes,
    orphanPurchases,
    totals: {
      themes: themes.length,
      offered: offered.length,
      versions: versions.length,
      empty: versions.filter((v) => v.health === 'empty').length,
      thin: versions.filter((v) => v.health === 'thin').length,
      ok: versions.filter((v) => v.health === 'ok').length,
      purchases: src.purchases.filter((p) => !p.archived).length,
      brokenLinks: new Set(offered.flatMap((t) => t.versions.flatMap((v) => v.brokenLinks))).size,
      noImage: versions.filter((v) => !v.hasImage).length,
      ready: versions.filter(isReady).length,
    },
  }
}

const one = (item: { name?: string; link?: string; image?: string; notes?: string; hidden?: boolean }) =>
  [item.name, item.link || '(no link)', item.image ? 'img' : 'no-img', item.notes ? `note: ${item.notes}` : '', item.hidden ? 'HIDDEN' : '']
    .filter(Boolean)
    .join(' | ')

/** The structure as compact text for the packages agent. */
export function overviewForAgent(overview: PackagesOverview, colorScales: ColorScale[], ageShared: Record<string, { category: string; items: { name: string; link?: string }[] }[]>): string {
  const lines: string[] = []
  lines.push('COLOR SCALES (id: name — questionnaire keywords):')
  for (const s of colorScales) lines.push(`- ${s.id}: ${s.name} — ${s.questionnaireKeywords.join(', ')}`)
  lines.push('')
  lines.push('AGE-WIDE PRODUCTS (added to every package of the age group):')
  for (const [ageId, cats] of Object.entries(ageShared)) {
    const items = cats.flatMap((c) => c.items.map((i) => `${i.name}${i.link ? ` (${i.link})` : ''}`))
    lines.push(`- ${ageId}: ${items.length ? items.join('; ') : '(none)'}`)
  }
  lines.push('')
  lines.push(`THEMES (${overview.themes.length}). Package health: empty = 0 products, thin = under ${THIN_BELOW}, ok.`)
  for (const t of overview.themes) {
    lines.push('')
    lines.push(
      `## ${t.key} "${t.theme.name}"${t.theme.aliases?.length ? ` (earlier names: ${t.theme.aliases.join(', ')})` : ''} — ${t.theme.hidden ? 'HIDDEN (not offered)' : 'offered'}${t.theme.custom ? ', added by admin' : ''}${t.theme.legacyBaseId ? `, older base: ${t.theme.legacyBaseId}` : ''} — own list saved: ${t.saved ? 'yes' : 'no'} — purchases: ${t.purchases}`,
    )
    for (const { id: section } of SECTIONS) {
      const items = t.products.master[section]
      if (items.length) lines.push(`  main/${section}: ${items.map((i) => `#${i.id} ${one(i)}`).join(' ;; ')}`)
    }
    if (!t.mainCount) lines.push('  main list: EMPTY')
    for (const [layerKey, layer] of Object.entries(t.products.layers)) {
      const parts: string[] = []
      if (layer.removed.length) parts.push(`removed: ${layer.removed.map((id) => `#${id}`).join(', ')}`)
      const replaced = Object.entries(layer.replaced)
      if (replaced.length) parts.push(`replaced: ${replaced.map(([id, item]) => `#${id} → #${item.id} ${one(item)}`).join(' ;; ')}`)
      if (layer.added.length) parts.push(`added: ${layer.added.map(({ section, item }) => `[${section}] #${item.id} ${one(item)}`).join(' ;; ')}`)
      if (parts.length) lines.push(`  layer ${layerKey}: ${parts.join(' | ')}`)
    }
    for (const [k, item] of Object.entries(t.products.wallItems)) lines.push(`  wall item ${k}: #${item.id} ${one(item)}`)
    for (const v of t.versions) {
      lines.push(
        `  version ${v.scaleId}/${v.wall} (${v.scaleName}, ${WALL_LABEL[v.wall]}): package ${v.packageId} — ${v.items} products (${v.health}) — visualization: ${v.hasImage ? 'yes' : 'no'}${v.brokenLinks.length ? ` — broken links: ${v.brokenLinks.join(', ')}` : ''}${v.purchases.length ? ` — bought by: ${v.purchases.map((p) => `${p.customer || '?'} (${p.date}, ${p.children})`).join('; ')}` : ''}`,
      )
    }
  }
  if (overview.orphanPurchases.length) {
    lines.push('')
    lines.push('PURCHASES NOT ON A CURRENT PATH:')
    for (const p of overview.orphanPurchases) lines.push(`- ${p.date} ${p.customer}: ${p.packageId} (${p.theme}, ${p.gender}, ${p.age}, ${p.color}, ${p.wall})`)
  }
  return lines.join('\n')
}
