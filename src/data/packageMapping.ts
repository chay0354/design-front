/**
 * Package mapping: for each site theme (gender:age:themeId), the matching theme in the
 * bookmarks, its status, how many items it has, and notes. Edited in admin › "חבילות ותוכן"
 * and saved to app_settings.package_mapping; these are the defaults it starts from.
 */

export type MappingStatus = 'match' | 'rename' | 'images' | 'none' | 'extra'

export interface ThemeMapping {
  /** Theme name in the bookmarks (raindrop). Empty when there is none. */
  bookmarkName: string
  status: MappingStatus
  aliexpressItems: number
  otherItems: number
  /** Images and files (inspiration material, not product links). */
  files: number
  note: string
  /** Color scales suggested by the girls' color map, when different from the site's. */
  suggestedColorScales?: string[]
}

export interface ExtraBookmark extends ThemeMapping {
  gender: 'boy' | 'girl' | 'unisex'
  ageGroup: '0-2' | '3-5' | '6-10' | '11-17'
}

export interface PackageMapping {
  themes: Record<string, ThemeMapping>
  extras: ExtraBookmark[]
}

export const MAPPING_STATUS: Record<MappingStatus, { label: string; tone: 'ok' | 'warn' | 'info' | 'muted' }> = {
  match: { label: 'מתאים', tone: 'ok' },
  rename: { label: 'שם שונה, לאישור', tone: 'warn' },
  images: { label: 'רק תמונות', tone: 'info' },
  none: { label: 'אין נתונים', tone: 'muted' },
  extra: { label: 'לא בקטלוג, לאישור', tone: 'warn' },
}

export const needsReview = (status: MappingStatus) => status === 'rename' || status === 'extra' || status === 'images'

export const emptyThemeMapping = (): ThemeMapping => ({
  bookmarkName: '',
  status: 'none',
  aliexpressItems: 0,
  otherItems: 0,
  files: 0,
  note: '',
})

export const DEFAULT_PACKAGE_MAPPING: PackageMapping = {
  themes: {
  "boy:0-2:safari": {
    "bookmarkName": "ספארי",
    "status": "match",
    "aliexpressItems": 4,
    "otherItems": 0,
    "files": 5,
    "note": ""
  },
  "boy:0-2:adventures": {
    "bookmarkName": "הרפתקאות",
    "status": "match",
    "aliexpressItems": 1,
    "otherItems": 0,
    "files": 2,
    "note": ""
  },
  "boy:0-2:sea-ships": {
    "bookmarkName": "ים וספנות",
    "status": "images",
    "aliexpressItems": 0,
    "otherItems": 0,
    "files": 2,
    "note": "שם שונה (ספנות / ספינות). בסימניות רק תמונות."
  },
  "boy:0-2:transport": {
    "bookmarkName": "כלי תחבורה",
    "status": "images",
    "aliexpressItems": 0,
    "otherItems": 0,
    "files": 1,
    "note": "בסימניות רק תמונה אחת, אין קישורי מוצר."
  },
  "boy:3-5:junior-superheroes": {
    "bookmarkName": "גיבורי על ג'וניור",
    "status": "match",
    "aliexpressItems": 14,
    "otherItems": 7,
    "files": 3,
    "note": ""
  },
  "boy:3-5:dinosaurs": {
    "bookmarkName": "דינוזאורים",
    "status": "match",
    "aliexpressItems": 10,
    "otherItems": 1,
    "files": 1,
    "note": ""
  },
  "boy:3-5:space": {
    "bookmarkName": "חלל",
    "status": "match",
    "aliexpressItems": 12,
    "otherItems": 9,
    "files": 2,
    "note": "חלק מהסימניות הן כתובות גולמיות או תגית (\"#חלל\"), צריך להשלים שם."
  },
  "boy:3-5:nature-explore": {
    "bookmarkName": "טבע וחקר",
    "status": "match",
    "aliexpressItems": 14,
    "otherItems": 1,
    "files": 1,
    "note": "חלק מהסימניות הן כתובות גולמיות, צריך להשלים שם."
  },
  "boy:6-10:gamers": {
    "bookmarkName": "גיימרים",
    "status": "match",
    "aliexpressItems": 15,
    "otherItems": 5,
    "files": 1,
    "note": ""
  },
  "boy:6-10:superheroes": {
    "bookmarkName": "גיבורי על מארוול",
    "status": "rename",
    "aliexpressItems": 16,
    "otherItems": 4,
    "files": 1,
    "note": "שם שונה: באתר \"גיבורי על\", בסימניות \"גיבורי על מארוול\"."
  },
  "boy:6-10:science": {
    "bookmarkName": "מדע וחקר",
    "status": "match",
    "aliexpressItems": 15,
    "otherItems": 4,
    "files": 1,
    "note": ""
  },
  "boy:6-10:sports": {
    "bookmarkName": "כדורגל וספורט",
    "status": "match",
    "aliexpressItems": 13,
    "otherItems": 5,
    "files": 2,
    "note": ""
  },
  "girl:0-2:flowers-dream-garden": {
    "bookmarkName": "פרחים וגן חלומי",
    "status": "match",
    "aliexpressItems": 11,
    "otherItems": 0,
    "files": 1,
    "note": "",
    "suggestedColorScales": [
      "elegant-grays",
      "warm-natural",
      "soft-pinks",
      "happy-colorful"
    ]
  },
  "girl:0-2:magical-forest-animals": {
    "bookmarkName": "חיות יער קסומות",
    "status": "match",
    "aliexpressItems": 5,
    "otherItems": 0,
    "files": 0,
    "note": "",
    "suggestedColorScales": [
      "elegant-grays",
      "warm-natural",
      "soft-pinks",
      "fresh-greens"
    ]
  },
  "girl:0-2:moon-stars-sky": {
    "bookmarkName": "",
    "status": "none",
    "aliexpressItems": 0,
    "otherItems": 0,
    "files": 0,
    "note": "אין סימניות לנושא הזה.",
    "suggestedColorScales": [
      "elegant-grays",
      "warm-natural",
      "soft-pinks",
      "calming-blues"
    ]
  },
  "girl:0-2:sea-shells-treasures": {
    "bookmarkName": "ים, צדפים ואוצרות קטנים",
    "status": "match",
    "aliexpressItems": 2,
    "otherItems": 0,
    "files": 0,
    "note": "",
    "suggestedColorScales": [
      "elegant-grays",
      "warm-natural",
      "soft-pinks",
      "calming-blues"
    ]
  },
  "girl:3-5:fairies-magic-forest": {
    "bookmarkName": "פיות ויער קסום",
    "status": "match",
    "aliexpressItems": 1,
    "otherItems": 0,
    "files": 0,
    "note": "פריט אחד בלבד.",
    "suggestedColorScales": [
      "elegant-grays",
      "warm-natural",
      "soft-pinks",
      "fresh-greens"
    ]
  },
  "girl:3-5:fairytales-princesses": {
    "bookmarkName": "",
    "status": "none",
    "aliexpressItems": 0,
    "otherItems": 0,
    "files": 0,
    "note": "אין סימניות לנושא הזה.",
    "suggestedColorScales": [
      "elegant-grays",
      "warm-natural",
      "soft-pinks",
      "happy-colorful"
    ]
  },
  "girl:3-5:unicorn-rainbow": {
    "bookmarkName": "",
    "status": "none",
    "aliexpressItems": 0,
    "otherItems": 0,
    "files": 0,
    "note": "אין סימניות לנושא הזה.",
    "suggestedColorScales": [
      "elegant-grays",
      "warm-natural",
      "soft-pinks",
      "happy-colorful"
    ]
  },
  "girl:3-5:butterflies-birds": {
    "bookmarkName": "פרפרים וציפורים",
    "status": "match",
    "aliexpressItems": 2,
    "otherItems": 0,
    "files": 0,
    "note": "",
    "suggestedColorScales": [
      "elegant-grays",
      "warm-natural",
      "happy-colorful",
      "fresh-greens"
    ]
  },
  "girl:6-10:floral-boho": {
    "bookmarkName": "",
    "status": "none",
    "aliexpressItems": 0,
    "otherItems": 0,
    "files": 0,
    "note": "אין סימניות לגיל הזה.",
    "suggestedColorScales": [
      "elegant-grays",
      "warm-natural",
      "soft-pinks",
      "happy-colorful"
    ]
  },
  "girl:6-10:fashion-style": {
    "bookmarkName": "",
    "status": "none",
    "aliexpressItems": 0,
    "otherItems": 0,
    "files": 0,
    "note": "אין סימניות לגיל הזה.",
    "suggestedColorScales": [
      "elegant-grays",
      "warm-natural",
      "fresh-greens",
      "happy-colorful"
    ]
  },
  "girl:6-10:music-dance-stage": {
    "bookmarkName": "",
    "status": "none",
    "aliexpressItems": 0,
    "otherItems": 0,
    "files": 0,
    "note": "אין סימניות לגיל הזה.",
    "suggestedColorScales": [
      "elegant-grays",
      "warm-natural",
      "fresh-greens",
      "happy-colorful"
    ]
  },
  "girl:6-10:sea-surfing-freedom": {
    "bookmarkName": "",
    "status": "none",
    "aliexpressItems": 0,
    "otherItems": 0,
    "files": 0,
    "note": "אין סימניות לגיל הזה.",
    "suggestedColorScales": [
      "elegant-grays",
      "warm-natural",
      "sunny-yellows",
      "happy-colorful"
    ]
  },
  "unisex:0-2:nordic-forest": {
    "bookmarkName": "יער נורדי",
    "status": "match",
    "aliexpressItems": 10,
    "otherItems": 0,
    "files": 1,
    "note": ""
  },
  "unisex:0-2:clouds-dreams": {
    "bookmarkName": "עננים וחלומות",
    "status": "match",
    "aliexpressItems": 16,
    "otherItems": 10,
    "files": 1,
    "note": ""
  },
  "unisex:0-2:pastel-safari": {
    "bookmarkName": "ספארי פסטל",
    "status": "match",
    "aliexpressItems": 6,
    "otherItems": 0,
    "files": 0,
    "note": ""
  },
  "unisex:0-2:beaches-shells": {
    "bookmarkName": "חופים וצדפים",
    "status": "match",
    "aliexpressItems": 8,
    "otherItems": 0,
    "files": 0,
    "note": ""
  },
  "unisex:3-5:camping-nature": {
    "bookmarkName": "קמפינג וטבע",
    "status": "match",
    "aliexpressItems": 1,
    "otherItems": 0,
    "files": 0,
    "note": "פריט אחד בלבד."
  },
  "unisex:3-5:underwater": {
    "bookmarkName": "מתחת למים",
    "status": "match",
    "aliexpressItems": 2,
    "otherItems": 0,
    "files": 0,
    "note": ""
  },
  "unisex:3-5:sky-stars": {
    "bookmarkName": "",
    "status": "none",
    "aliexpressItems": 0,
    "otherItems": 0,
    "files": 0,
    "note": "אין סימניות לנושא הזה."
  },
  "unisex:3-5:circus-magic": {
    "bookmarkName": "",
    "status": "none",
    "aliexpressItems": 0,
    "otherItems": 0,
    "files": 0,
    "note": "אין סימניות לנושא הזה."
  },
  "unisex:6-10:journeys-discovery": {
    "bookmarkName": "",
    "status": "none",
    "aliexpressItems": 0,
    "otherItems": 0,
    "files": 0,
    "note": "אין סימניות לגיל הזה."
  },
  "unisex:6-10:nature-adventure": {
    "bookmarkName": "",
    "status": "none",
    "aliexpressItems": 0,
    "otherItems": 0,
    "files": 0,
    "note": "אין סימניות לגיל הזה."
  },
  "unisex:6-10:music-world": {
    "bookmarkName": "",
    "status": "none",
    "aliexpressItems": 0,
    "otherItems": 0,
    "files": 0,
    "note": "אין סימניות לגיל הזה."
  },
  "unisex:6-10:creation-inspiration": {
    "bookmarkName": "",
    "status": "none",
    "aliexpressItems": 0,
    "otherItems": 0,
    "files": 0,
    "note": "אין סימניות לגיל הזה."
  }
},
  extras: [
  {
    "gender": "girl",
    "ageGroup": "0-2",
    "bookmarkName": "וינטג' כפרי",
    "status": "extra",
    "aliexpressItems": 6,
    "otherItems": 0,
    "files": 0,
    "note": "לא קיים בקטלוג של בנות 0-2. להוסיף נושא, או לשייך לנושא קיים?"
  },
  {
    "gender": "unisex",
    "ageGroup": "0-2",
    "bookmarkName": "תוספת רכישות לחיפוי קיר דקורטיבי",
    "status": "extra",
    "aliexpressItems": 1,
    "otherItems": 0,
    "files": 0,
    "note": "נראה כפריט ולא כנושא. להוסיף כפריט לאחד הנושאים?"
  }
] as ExtraBookmark[],
}

/** Saved edits on top of the defaults, so a theme never saved still shows its starting values. */
export function mergeMapping(saved: Partial<PackageMapping> | null | undefined): PackageMapping {
  const themes: Record<string, ThemeMapping> = {}
  for (const [key, value] of Object.entries(DEFAULT_PACKAGE_MAPPING.themes)) themes[key] = { ...value }
  for (const [key, value] of Object.entries(saved?.themes ?? {})) themes[key] = { ...emptyThemeMapping(), ...themes[key], ...value }
  return { themes, extras: Array.isArray(saved?.extras) ? saved!.extras : DEFAULT_PACKAGE_MAPPING.extras.map((e) => ({ ...e })) }
}
