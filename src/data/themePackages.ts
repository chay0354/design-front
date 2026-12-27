import type { RoomEditorialDetails } from './themeMedia'
import rawPackages from './themePackages.json'

export interface ThemeShoppingItem {
  name: string
  price?: number | string
  quantity?: number
  supplier?: string
  dimensions?: string
  alternatives?: ThemeShoppingItem[]
  complementary?: boolean
  link: string
  backupLink?: string
  notes?: string
  room?: string
  image: string
  /** A paint item's real color (from the package's color scale), shown as its swatch when there is no photo. */
  swatchHex?: string
  /** More images after the main one, in display order. */
  images?: string[]
  /** For AI-cleaned images: cleaned image → the original photo (both kept in our storage). */
  originals?: Record<string, string>
  /** The model chosen on a page with several (the link opens with it selected). */
  variant?: {
    name: string
    skuId: string
    /** As the supplier lists them, for the shopping-list instruction ("בחרו בעמוד הספק: …"). */
    color?: string
    size?: string
    /** The supplier's own picture of this model. */
    image?: string
    /** The affiliate redirect was checked and opens this model selected. */
    linkKeepsVariant?: boolean
  }
  /** Hidden from customers without deleting it. */
  hidden?: boolean
  /** Affiliate link made for `affiliateFor` (the link at the time); customers get it instead of `link`. */
  affiliateLink?: string
  affiliateFor?: string
  affiliateStatus?: string
  affiliateMessage?: string
}

export interface ThemeShoppingCategory {
  category: string
  items: ThemeShoppingItem[]
}

export interface ThemePackage {
  id: string
  frozenAt?: string
  frozenRoomDetails?: RoomEditorialDetails
  frozenTeaser?: string
  name: string
  theme: string
  questionnaireTheme: string
  englishName?: string
  roomVideo?: string
  closeUpImages?: string[]
  shoppingImage?: string
  conciergeUrl?: string
  conciergeImage?: string
  midragUrl?: string
  price: number
  gender: 'boy' | 'girl' | 'unisex'
  ageRange: [number, number]
  colorPalette: string[]
  description: string
  previewImage: string
  includes: string[]
  heroImage: string
  galleryImages: string[]
  shoppingCategories: ThemeShoppingCategory[]
}

/** Spreadsheet section labels for a color scale, not products. The chosen scale stays in the package header. */
function isScaleMarker(name: string): boolean {
  return /לסקל/.test(name)
}

/** Shopping list as customers see it: hidden items, scale labels, and empty categories removed. */
export function visibleShoppingCategories(categories: ThemeShoppingCategory[]): ThemeShoppingCategory[] {
  return categories
    .filter((category) => !isScaleMarker(category.category))
    .map((category) => ({
      ...category,
      items: category.items.filter((item) => !item.hidden && !isScaleMarker(item.name)),
    }))
    .filter((category) => category.items.length > 0)
}

export const themePackages = rawPackages as unknown as ThemePackage[]
