import type { CatalogGender, PackageAgeGroupId } from './packageCatalog'
import type { PlacementPlan } from '../utils/placement'
import type { WallType } from './themeProducts'
import type { ThemeWallChoice } from './wallLibrary'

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

/** References for one version (color scale × wall type) used by the AI — never its own choices. */
export interface VersionRefs {
  colorCode?: string
  colorImage?: string
  coveringImage?: string
  extra?: string[]
  note?: string
}

/** An AI result waiting for the admin: shown only in the admin until approved. */
export interface AiDraft {
  url: string
  sourceUrl: string
  createdAt: string
  fixNote?: string
}

export interface RoomEditorialDetails {
  /** Older rows only: the English name now belongs to the theme itself (packageCatalog, customThemes). */
  englishName?: string
  concept?: string
  video?: string
  stills?: string[]
  closeups?: string[]
  shoppingImage?: string
  palette?: string[]
  /** The names of the palette's shades, in the same order. */
  paletteNames?: string[]
  wallName?: string
  wallCode?: string
  wallSupplier?: string
  wallLink?: string
  /** The verified HEX of the wall shade (entered by the studio; never derived from a colour name). */
  wallHex?: string
  /** Mix & Match: the studio's alternative shades for the main wall (name, code, verified HEX; up to 3). */
  wallShadeOptions?: { name: string; code?: string; hex: string }[]
  /** THE MAIN WALL: treatment PD-W01..PD-W08 set by the studio. */
  wallLayout?: string
  /** THE MAIN WALL: composition C02/C03/C06/CC1/CC2 (matrix-legal for the treatment). */
  composition?: string
  compositionSize?: number[]
  conciergeUrl?: string
  conciergeImage?: string
  midragUrl?: string
  placement?: PlacementPlan
}
export interface ThemeMedia {
  roomDetails?: Record<string, RoomEditorialDetails>
  teasers: Record<string, string>
  renders: Record<string, RenderSlot>
  /** Source images the AI versions are made from (usually the warm color scale). */
  sources?: { paint?: string; covering?: string; teaser?: string; scaleId?: string }
  /** `${scaleId}:${wall}` → references for that version. */
  refs?: Record<string, VersionRefs>
  /** A note for every AI version of this theme. */
  aiNote?: string
  /** Target ("teaser:<scale>" / "render:<scale>:<wall>") → result waiting for approval. */
  drafts?: Record<string, AiDraft>
  /** Paints and covering chosen for the theme from the wall library. */
  wall?: ThemeWallChoice
  /** Target → earlier approved images, newest first (compare / go back). */
  history?: Record<string, { url: string; at: string }[]>
  /** Target → marked by the admin as needing a fix. */
  flags?: Record<string, 'needs_fix'>
  /** What the Design Builder approved, kept as it was sent: a manual change here is a visible override that can be undone. */
  builder?: BuilderOrigin
}
export interface BuilderOrigin {
  at: string
  board: string
  /** Teasers the builder made without any text in the picture. */
  plainTeasers?: string[]
  teasers: Record<string, string>
  renders: Record<string, RenderSlot>
  roomDetails: Record<string, RoomEditorialDetails>
}

/** Fields the builder sends to a version's room details, with their names in the admin. */
export const BUILDER_FIELDS: Partial<Record<keyof RoomEditorialDetails, string>> = {
  concept: 'תיאור הקונספט', palette: 'פלטת הגוונים', placement: 'תוכנית המיקום', wallLayout: 'טיפול הקיר', composition: 'קומפוזיציית התמונות',
  compositionSize: 'מידת התמונות', wallName: 'שם הגוון', wallCode: 'קוד הגוון', wallSupplier: 'ספק הגוון', wallHex: 'HEX הגוון', wallShadeOptions: 'הגוונים החלופיים',
}
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
/** Where an image stands against the builder's own: 'same', 'overridden', or '' when the builder never set it. */
export function builderImage(m: ThemeMedia, target: string): { state: '' | 'same' | 'overridden'; url: string } {
  const [kind, scaleId, wall] = target.split(':')
  const read = (src?: Pick<ThemeMedia, 'teasers' | 'renders'>) => (kind === 'teaser' ? src?.teasers?.[scaleId] : src?.renders?.[`${scaleId}:${wall}`]?.hero) || ''
  const url = read(m.builder)
  return { url, state: !url ? '' : read(m) === url ? 'same' : 'overridden' }
}
/** The room details that differ from what the builder sent. */
export function builderOverrides(m: ThemeMedia, key: string) {
  const origin = m.builder?.roomDetails?.[key]
  if (!origin) return []
  return (Object.keys(BUILDER_FIELDS) as (keyof RoomEditorialDetails)[]).filter((f) => origin[f] !== undefined && !same(origin[f], m.roomDetails?.[key]?.[f]))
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
  return {
    teasers,
    renders,
    ...(raw.roomDetails ? { roomDetails: raw.roomDetails } : {}),
    ...(raw.sources ? { sources: raw.sources } : {}),
    ...(raw.refs ? { refs: raw.refs } : {}),
    ...(raw.aiNote ? { aiNote: raw.aiNote } : {}),
    ...(raw.drafts ? { drafts: raw.drafts } : {}),
    ...(raw.wall ? { wall: raw.wall } : {}),
    ...(raw.history ? { history: raw.history } : {}),
    ...(raw.flags ? { flags: raw.flags } : {}),
    ...(raw.builder ? { builder: raw.builder } : {}),
  }
}

export const hasNamePlate = (m: ThemeMedia | undefined, url: string) => Boolean(m?.builder?.plainTeasers?.includes(url))
/** The collection's own six colours, when the studio set all of them for this version. */
export const exactPalette = (details: RoomEditorialDetails | undefined) =>
  details?.palette?.length === 6 && details.palette.every((hex) => /^#[0-9a-f]{6}$/i.test(hex)) ? details.palette : undefined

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
