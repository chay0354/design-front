/**
 * Paint quantities and Nirlat kits (Shopping / Budget / Paint V5, sections 05–07).
 *
 * The eight approved wall layouts PD-W01…W08 (internal codes, never shown to customers), the studio reference
 * room 3.5×3.5 m (perimeter 14 m, height 2.70–3.00 m), Nirlat's answer of 13 m² per litre for one coat, two coats
 * required. Planning factors (ours, not Nirlat's): 75% practical efficiency and a 10% studio reserve, so
 * Q = A_net × 1.10 / 4.875 litres. Up to 2 L → ONE WALL, over 2 and up to 5 L → ONE ROOM, above 5 L → a larger
 * verified pack or a matching top-up. Supplier values live here once, so a change updates every room.
 */

export type WallLayout = 'PD-W01' | 'PD-W02' | 'PD-W03' | 'PD-W04' | 'PD-W05' | 'PD-W06' | 'PD-W07' | 'PD-W08'

export const WALL_LAYOUTS: Record<WallLayout, { name: string; description: string }> = {
  'PD-W01': { name: 'צביעה תחתונה היקפית', description: 'צביעה תחתונה בכל היקף החדר בגובה 120 ס״מ, חלק מעל.' },
  'PD-W02': { name: 'צביעה תחתונה ומדבקות', description: 'צביעה תחתונה היקפית בגובה 120 ס״מ, מדבקות עדינות מעל לפי הקומפוזיציה.' },
  'PD-W03': { name: 'צביעה תחתונה וטפט', description: 'צביעה תחתונה היקפית בגובה 120 ס״מ, טפט מעל הצבע בכל ארבעת הקירות.' },
  'PD-W04': { name: 'קיר אחד, שני שליש', description: 'קיר אחד, מהרצפה עד 2/3 מגובהו.' },
  'PD-W05': { name: 'קיר אחד מלא', description: 'קיר אחד בגובה מלא.' },
  'PD-W06': { name: 'ארבעה קירות', description: 'כל ארבעת הקירות, ללא תקרה.' },
  'PD-W07': { name: 'קופסה פתוחה', description: 'קיר מלא, מטר מהקיר בכל צד ומטר בתקרה, באותו גוון.' },
  'PD-W08': { name: 'קיר טפט ושלושה קירות צבועים', description: 'טפט בקיר אחד מלא, שלושה קירות בגוון משלים.' },
}

export const isWallLayout = (value: unknown): value is WallLayout => typeof value === 'string' && value in WALL_LAYOUTS

/** H ceiling height, L main wall width, W room depth, P perimeter (metres). */
export interface RoomSize {
  H: number
  L: number
  W: number
  P: number
}

/** The studio's reference room (not a verified average): 3.5×3.5, height 2.70. */
export const REFERENCE_ROOM: RoomSize = { H: 2.7, L: 3.5, W: 3.5, P: 14 }

const LOWER = 1.2
const round2 = (n: number) => Math.round(n * 100) / 100

/** Gross painted area (before openings) of a layout, in m². */
export function paintArea(layout: WallLayout, room: RoomSize = REFERENCE_ROOM): number {
  const { H, L, W, P } = room
  switch (layout) {
    case 'PD-W01':
    case 'PD-W02':
    case 'PD-W03':
      return round2(P * LOWER)
    case 'PD-W04':
      return round2((L * 2 * H) / 3)
    case 'PD-W05':
      return round2(L * H)
    case 'PD-W06':
      return round2(P * H)
    case 'PD-W07': {
      const d = Math.min(1, W)
      return round2(L * H + 2 * d * H + L * d)
    }
    case 'PD-W08':
      return round2((P - L) * H)
  }
}

/** Gross wallpaper area where the layout has one (W03 above the lower paint, W08 one full wall). */
export function wallpaperArea(layout: WallLayout, room: RoomSize = REFERENCE_ROOM): number {
  if (layout === 'PD-W03') return round2(room.P * (room.H - LOWER))
  if (layout === 'PD-W08') return round2(room.L * room.H)
  return 0
}

/** Supplier data, kept in one place (Nirlat, Sharon's answer: 13 m²/L one coat; two coats required). */
export const NIRLAT = {
  coveragePerLitre: 13,
  coats: 2,
  efficiency: 0.75,
  reserve: 0.1,
  status: 'supplier_confirmed' as const,
  samplesUrl: 'https://nirlat.com/order-samples/',
  kits: {
    'ONE WALL': { litres: 2, url: 'https://nirlat.com/product/חבילת-צביעה-one-wall/' },
    'ONE ROOM': { litres: 5, url: 'https://nirlat.com/product/one-room-colored/' },
    EXTRA: { litres: 10, url: 'https://nirlat.com/product/אקווניר-extra/' },
  },
}

export type KitName = keyof typeof NIRLAT.kits

/** Practical m² per litre (13 / 2 × 0.75 = 4.875). */
export const practicalCoverage = () => (NIRLAT.coveragePerLitre / NIRLAT.coats) * NIRLAT.efficiency

/** Litres needed for a net area, with the studio reserve. */
export function litresFor(area: number): number {
  return round2((area * (1 + NIRLAT.reserve)) / practicalCoverage())
}

/** The largest area a kit covers in practice, reserve included (ONE WALL 8.86 m², ONE ROOM 22.16 m²). */
export const kitMaxArea = (kit: KitName) => round2((NIRLAT.kits[kit].litres * practicalCoverage()) / (1 + NIRLAT.reserve))

/** Up to 2 L → ONE WALL; over 2 up to 5 → ONE ROOM; above 5 → the 10 L pack (verified product), rounded up. */
export function recommendedKit(litres: number): { kit: KitName; count: number } {
  if (litres <= NIRLAT.kits['ONE WALL'].litres) return { kit: 'ONE WALL', count: 1 }
  if (litres <= NIRLAT.kits['ONE ROOM'].litres) return { kit: 'ONE ROOM', count: 1 }
  return { kit: 'EXTRA', count: Math.ceil(litres / NIRLAT.kits.EXTRA.litres) }
}

export interface PaintPlan {
  layout: WallLayout
  area: number
  wallpaper: number
  litres: number
  kit: KitName
  count: number
}

export function paintPlan(layout: WallLayout, room: RoomSize = REFERENCE_ROOM, openings = 0): PaintPlan {
  const area = Math.max(0, round2(paintArea(layout, room) - openings))
  const litres = litresFor(area)
  return { layout, area, wallpaper: wallpaperArea(layout, room), litres, ...recommendedKit(litres) }
}

/** A shopping row is paint when it says so, or carries a paint swatch. */
export const isPaintItem = (item: { name?: string; swatchHex?: string; supplier?: string }) =>
  Boolean(item.swatchHex) || /צבע לקיר|צבע קיר|^צבע\b|נירלט|nirlat|paint/i.test(`${item.name || ''} ${item.supplier || ''}`)
