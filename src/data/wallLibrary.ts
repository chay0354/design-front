/**
 * Central library of wall paints and decorative wall coverings (admin › "צבעים וחיפויים").
 * Entered once and reused by every theme: the AI uses the exact reference images,
 * and the wall item in the product list is filled from it automatically.
 * Stored as the app_packages row "catalog:wall-library".
 */

export interface PaintColor {
  id: string
  name: string
  code: string
  image: string
  /** Color scales this paint belongs to. */
  scaleIds: string[]
  link: string
}

export interface CoveringVariant {
  id: string
  colorName: string
  /** The real product photo in this color — the AI uses exactly this. */
  image: string
  scaleIds: string[]
  link: string
}

export interface CoveringPattern {
  id: string
  name: string
  link: string
  dimensions: string
  /** How to show it in visualizations (height, direction…). */
  notes: string
  variants: CoveringVariant[]
}

export interface WallLibrary {
  colors: PaintColor[]
  coverings: CoveringPattern[]
}

export const WALL_LIBRARY_ROW_ID = 'catalog:wall-library'
export const emptyWallLibrary = (): WallLibrary => ({ colors: [], coverings: [] })
export const libraryId = (prefix: string) => `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`

export function normalizeWallLibrary(value: unknown): WallLibrary {
  const raw = (value && typeof value === 'object' ? value : {}) as Partial<WallLibrary>
  return {
    colors: Array.isArray(raw.colors) ? raw.colors.map((c) => ({ id: c.id, name: c.name ?? '', code: c.code ?? '', image: c.image ?? '', scaleIds: c.scaleIds ?? [], link: c.link ?? '' })) : [],
    coverings: Array.isArray(raw.coverings)
      ? raw.coverings.map((p) => ({
          id: p.id,
          name: p.name ?? '',
          link: p.link ?? '',
          dimensions: p.dimensions ?? '',
          notes: p.notes ?? '',
          variants: Array.isArray(p.variants) ? p.variants.map((v) => ({ id: v.id, colorName: v.colorName ?? '', image: v.image ?? '', scaleIds: v.scaleIds ?? [], link: v.link ?? '' })) : [],
        }))
      : [],
  }
}

/** A theme's choice of paints and covering (kept with its visualizations). */
export interface ThemeWallChoice {
  /** The covering pattern of the theme. */
  coveringId?: string
  /** Per color scale: a specific paint, or a different covering pattern. */
  perScale?: Record<string, { colorId?: string; coveringId?: string }>
  /** Where the covering goes when made from the painted base. */
  coveringHeight?: string
  coveringWalls?: string
}

/** The paint for a color scale: the theme's choice, else the first library paint of that scale. */
export function paintFor(library: WallLibrary, choice: ThemeWallChoice | undefined, scaleId: string): PaintColor | undefined {
  const chosen = choice?.perScale?.[scaleId]?.colorId
  return (chosen && library.colors.find((c) => c.id === chosen)) || library.colors.find((c) => c.scaleIds.includes(scaleId))
}

/** The covering (pattern + its color for the scale) — undefined variant means a missing reference. */
export function coveringFor(library: WallLibrary, choice: ThemeWallChoice | undefined, scaleId: string) {
  const patternId = choice?.perScale?.[scaleId]?.coveringId || choice?.coveringId
  const pattern = library.coverings.find((p) => p.id === patternId)
  const variant = pattern?.variants.find((v) => v.scaleIds.includes(scaleId))
  return { pattern, variant }
}
