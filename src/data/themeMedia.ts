import type { CatalogGender, PackageAgeGroupId } from './packageCatalog'
import type { WallType } from './themeProducts'

/**
 * Visualizations and teasers uploaded in the admin, per theme:
 *   teasers[scaleId]               — the 3×3 teaser shown before purchase (both wall types),
 *                                    teasers[`${scaleId}:${wall}`] for a wall-specific one
 *   renders[`${scaleId}:${wall}`]  — the room visualization for that color scale × wall type
 *
 * Stored as an app_packages row "theme-media:<gender>:<age>:<themeId>"; they win
 * over the images bundled with the site (designPackageImages.json).
 */

export interface RenderSlot {
  hero: string
  gallery: string[]
}

export interface ThemeMedia {
  teasers: Record<string, string>
  renders: Record<string, RenderSlot>
}

export const THEME_MEDIA_PREFIX = 'theme-media:'
export const themeMediaRowId = (gender: CatalogGender, ageId: PackageAgeGroupId, themeId: string) =>
  `${THEME_MEDIA_PREFIX}${gender}:${ageId}:${themeId}`
export const isThemeMediaRowId = (id: string) => id.startsWith(THEME_MEDIA_PREFIX)
export const renderKey = (scaleId: string, wall: WallType) => `${scaleId}:${wall}`
export const emptyThemeMedia = (): ThemeMedia => ({ teasers: {}, renders: {} })

let media: Record<string, ThemeMedia> = {}

export function setThemeMedia(rows: Record<string, ThemeMedia>) {
  media = rows
}

export function getThemeMedia(gender: CatalogGender, ageId: PackageAgeGroupId, themeId: string): ThemeMedia | undefined {
  return media[themeMediaRowId(gender, ageId, themeId)]
}

export function normalizeThemeMedia(value: unknown): ThemeMedia {
  const raw = (value && typeof value === 'object' ? value : {}) as Partial<ThemeMedia>
  const renders: Record<string, RenderSlot> = {}
  for (const [key, slot] of Object.entries(raw.renders ?? {})) {
    renders[key] = { hero: String(slot?.hero ?? ''), gallery: Array.isArray(slot?.gallery) ? slot.gallery.filter(Boolean) : [] }
  }
  const teasers: Record<string, string> = {}
  for (const [key, url] of Object.entries(raw.teasers ?? {})) if (url) teasers[key] = String(url)
  return { teasers, renders }
}

/** The teaser for a version: wall-specific if set, otherwise the scale's. */
export const teaserFor = (m: ThemeMedia | undefined, scaleId: string, wall?: WallType) =>
  (wall && m?.teasers[`${scaleId}:${wall}`]) || m?.teasers[scaleId] || ''

/** The visualization for a version; a missing covering one falls back to the paint one. */
export function renderFor(m: ThemeMedia | undefined, scaleId: string, wall?: WallType): RenderSlot | undefined {
  const exact = m?.renders[renderKey(scaleId, wall ?? 'paint')]
  if (exact?.hero) return exact
  const paint = m?.renders[renderKey(scaleId, 'paint')]
  return paint?.hero ? paint : undefined
}
