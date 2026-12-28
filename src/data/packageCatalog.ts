export type PackageAgeGroupId = '0-2' | '3-5' | '6-10' | '11-17'
export type CatalogGender = 'boy' | 'girl' | 'unisex'

export interface CatalogTheme {
  id: string
  name: string
  /** Existing package template id (e.g. animals → ספארי) */
  legacyBaseId?: string
  /** Added by the admin (see customThemes.ts), not built in. */
  custom?: boolean
  /** Earlier names of a renamed theme — purchases and saved answers still use them. */
  aliases?: string[]
  /** A draft: editable in the admin, not offered in the questionnaire yet. */
  hidden?: boolean
}

export interface PackageAgeGroup {
  id: PackageAgeGroupId
  label: string
  range: [number, number]
}

export const PACKAGE_AGE_GROUPS: PackageAgeGroup[] = [
  { id: '0-2', label: 'גילאי 0-2', range: [0, 2] },
  { id: '3-5', label: 'גילאי 3-5', range: [3, 5] },
  { id: '6-10', label: 'גילאי 6-10', range: [6, 10] },
  { id: '11-17', label: 'גילאי 11-17', range: [11, 17] },
]

export const CATALOG_GENDERS: { id: CatalogGender; label: string }[] = [
  { id: 'boy', label: 'בנים' },
  { id: 'girl', label: 'בנות' },
  { id: 'unisex', label: 'ניטרלי' },
]


/** Boys' room themes by age — from product hierarchy. */
export const BOY_THEME_CATALOG: Record<PackageAgeGroupId, CatalogTheme[]> = {
  '0-2': [
    { id: 'safari', name: 'ספארי', legacyBaseId: 'animals' },
    { id: 'adventures', name: 'הרפתקאות', legacyBaseId: 'adventures' },
    { id: 'sea-ships', name: 'ים וספינות', legacyBaseId: 'sea-ships' },
    { id: 'transport', name: 'כלי תחבורה', legacyBaseId: 'transport' },
  ],
  '3-5': [
    { id: 'junior-superheroes', name: "גיבורי על ג'וניור" },
    { id: 'dinosaurs', name: 'דינוזאורים' },
    { id: 'space', name: 'חלל' },
    { id: 'nature-explore', name: 'טבע וחקר' },
  ],
  '6-10': [
    { id: 'gamers', name: 'גיימרים' },
    { id: 'superheroes', name: 'גיבורי על' },
    { id: 'science', name: 'מדע וחקר' },
    { id: 'sports', name: 'כדורגל וספורט' },
  ],
  '11-17': [],
}

/** Girls' room themes by age — from product hierarchy. */
export const GIRL_THEME_CATALOG: Record<PackageAgeGroupId, CatalogTheme[]> = {
  '0-2': [
    { id: 'flowers-dream-garden', name: 'פרחים וגן חלומי' },
    { id: 'magical-forest-animals', name: 'חיות יער קסומות' },
    { id: 'moon-stars-sky', name: 'ירח, כוכבים ושמיים' },
    { id: 'sea-shells-treasures', name: 'ים, צדפים ואוצרות קטנים' },
  ],
  '3-5': [
    { id: 'fairies-magic-forest', name: 'פיות ויער קסום' },
    { id: 'fairytales-princesses', name: 'אגדות ונסיכות' },
    { id: 'unicorn-rainbow', name: 'חד קרן וקשת בענן' },
    { id: 'butterflies-birds', name: 'פרפרים וציפורים' },
  ],
  '6-10': [
    { id: 'floral-boho', name: 'בוהו פרחוני וסטייל טבעי' },
    { id: 'fashion-style', name: 'אופנה וסטייל' },
    { id: 'music-dance-stage', name: 'מוזיקה, ריקוד ובמה' },
    { id: 'sea-surfing-freedom', name: 'ים, גלישה וחופש' },
  ],
  '11-17': [],
}

/** Unisex room themes by age — from product hierarchy. */
export const UNISEX_THEME_CATALOG: Record<PackageAgeGroupId, CatalogTheme[]> = {
  '0-2': [
    { id: 'nordic-forest', name: 'יער נורדי' },
    { id: 'clouds-dreams', name: 'עננים וחלומות' },
    { id: 'pastel-safari', name: 'ספארי פסטל' },
    { id: 'beaches-shells', name: 'חופים וצדפים' },
  ],
  '3-5': [
    { id: 'camping-nature', name: 'קמפינג וטבע' },
    { id: 'underwater', name: 'מתחת למים' },
    { id: 'sky-stars', name: 'שמיים וכוכבים' },
    { id: 'circus-magic', name: 'קרקס וקסם' },
  ],
  '6-10': [
    { id: 'journeys-discovery', name: 'מסעות וגילוי' },
    { id: 'nature-adventure', name: 'הרפתקה בטבע' },
    { id: 'music-world', name: 'עולם המוזיקה' },
    { id: 'creation-inspiration', name: 'יצירה והשראה' },
  ],
  '11-17': [],
}

export const THEME_CATALOG: Record<CatalogGender, Record<PackageAgeGroupId, CatalogTheme[]>> = {
  boy: BOY_THEME_CATALOG,
  girl: GIRL_THEME_CATALOG,
  unisex: UNISEX_THEME_CATALOG,
}

export function getCatalogThemes(gender: CatalogGender, ageId: PackageAgeGroupId): CatalogTheme[] {
  return THEME_CATALOG[gender][ageId]
}

export function findCatalogTheme(
  gender: CatalogGender,
  ageId: PackageAgeGroupId,
  themeId: string,
): CatalogTheme | undefined {
  return getCatalogThemes(gender, ageId).find((theme) => theme.id === themeId)
}

export function getAgeGroup(ageId: PackageAgeGroupId): PackageAgeGroup {
  return PACKAGE_AGE_GROUPS.find((group) => group.id === ageId)!
}

export function getAgeGroupIdForAge(age: number): PackageAgeGroupId {
  if (age <= 2) return '0-2'
  if (age <= 5) return '3-5'
  if (age <= 10) return '6-10'
  return '11-17'
}

/** Existing families keep access to the 6–10 collection until 11–17 themes are explicitly published. */
export function catalogAgeForSelection(gender:CatalogGender, age:number, themeName?:string):PackageAgeGroupId {
  const ageId=getAgeGroupIdForAge(age)
  if(ageId!=='11-17')return ageId
  const themes=getCatalogThemes(gender,ageId)
  if(themeName){if(themes.some(t=>themeHasName(t,themeName)))return ageId;if(getCatalogThemes(gender,'6-10').some(t=>themeHasName(t,themeName)))return '6-10'}
  return themes.some(t=>!t.hidden)?ageId:'6-10'
}

/** Whether any 11-17 theme is offered to families (none is built in; the studio adds them in the admin). */
export const teenThemesPublished = () =>
  Object.values(THEME_CATALOG).some((byAge) => byAge['11-17'].some((theme) => !theme.hidden))

export function getQuestionnaireThemesForChild(
  gender: CatalogGender,
  age: number,
): CatalogTheme[] {
  // Drafts are not offered to families.
  return getCatalogThemes(gender, catalogAgeForSelection(gender,age)).filter((theme) => !theme.hidden)
}

export function findCatalogThemeByName(
  gender: CatalogGender,
  age: number,
  themeName: string,
): CatalogTheme | undefined {
  const ageId = catalogAgeForSelection(gender,age,themeName)
  return getCatalogThemes(gender, ageId).find((theme) => themeHasName(theme, themeName))
}

/** The theme's current name, or one of its earlier names. */
export const themeHasName = (theme: CatalogTheme, name: string) => {
  const value = String(name || '').trim()
  return Boolean(value) && (theme.name.trim() === value || (theme.aliases ?? []).some((alias) => alias.trim() === value))
}

/** Today's name for a theme name saved earlier (e.g. on a purchase); unchanged when unknown. */
export function currentThemeName(name: string): string {
  for (const byAge of Object.values(THEME_CATALOG)) {
    for (const themes of Object.values(byAge)) {
      const theme = themes.find((t) => themeHasName(t, name))
      if (theme) return theme.name
    }
  }
  return name
}

/** The id of the theme with this name (current or earlier), in any gender or age. */
export function themeIdForName(name: string): string | undefined {
  for (const byAge of Object.values(THEME_CATALOG)) {
    for (const themes of Object.values(byAge)) {
      const theme = themes.find((t) => themeHasName(t, name))
      if (theme) return theme.id
    }
  }
  return undefined
}

/**
 * Admin renames of built-in themes (app_packages row "catalog:theme-names"):
 * "gender:age:themeId" → { name, aliases }. The built-in name always stays an alias.
 */
export type ThemeNames = Record<string, { name: string; aliases?: string[] }>
export const THEME_NAMES_ROW_ID = 'catalog:theme-names'
const BUILT_IN_NAMES = new Map<CatalogTheme, string>()

export function applyThemeNames(names: ThemeNames | null | undefined) {
  for (const gender of CATALOG_GENDERS) {
    for (const group of PACKAGE_AGE_GROUPS) {
      for (const theme of THEME_CATALOG[gender.id][group.id]) {
        if (theme.custom) continue
        if (!BUILT_IN_NAMES.has(theme)) BUILT_IN_NAMES.set(theme, theme.name)
        const builtIn = BUILT_IN_NAMES.get(theme)!
        const rename = names?.[`${gender.id}:${group.id}:${theme.id}`]
        const name = rename?.name?.trim()
        theme.name = name || builtIn
        theme.aliases = name ? [...new Set([builtIn, ...(rename?.aliases ?? [])].filter((a) => a && a !== name))] : []
      }
    }
  }
}

export function allCatalogThemeNames(): string[] {
  const names = new Set<string>()
  for (const gender of CATALOG_GENDERS) {
    for (const ageGroup of PACKAGE_AGE_GROUPS) {
      for (const theme of THEME_CATALOG[gender.id][ageGroup.id]) {
        names.add(theme.name)
      }
    }
  }
  return [...names].sort((a, b) => a.localeCompare(b, 'he'))
}

/** English collection names (shown in Georgia above the Hebrew name); unknown or custom themes show Hebrew only. */
const THEME_ENGLISH_NAMES: Record<string, string> = {
  safari: 'Safari',
  adventures: 'Adventures',
  'sea-ships': 'Sea & Ships',
  transport: 'On the Move',
  'junior-superheroes': 'Junior Superheroes',
  dinosaurs: 'Dinosaurs',
  space: 'Outer Space',
  'nature-explore': 'Nature Explorers',
  gamers: 'Gamers',
  superheroes: 'Superheroes',
  science: 'Science Lab',
  sports: 'Football & Sports',
  'flowers-dream-garden': 'Dreamy Garden',
  'magical-forest-animals': 'Enchanted Forest',
  'moon-stars-sky': 'Moon & Stars',
  'sea-shells-treasures': 'Seashell Treasures',
  'fairies-magic-forest': 'Fairy Forest',
  'fairytales-princesses': 'Fairytales & Princesses',
  'unicorn-rainbow': 'Unicorns & Rainbows',
  'butterflies-birds': 'Butterflies & Birds',
  'floral-boho': 'Floral Boho',
  'fashion-style': 'Fashion & Style',
  'music-dance-stage': 'Music & Dance',
  'sea-surfing-freedom': 'Surf & Sea',
  'nordic-forest': 'Nordic Forest',
  'clouds-dreams': 'Clouds & Dreams',
  'pastel-safari': 'Pastel Safari',
  'beaches-shells': 'Beaches & Shells',
  'camping-nature': 'Camping & Nature',
  underwater: 'Under the Sea',
  'sky-stars': 'Sky & Stars',
  'circus-magic': 'Circus Magic',
  'journeys-discovery': 'Journeys & Discovery',
  'nature-adventure': 'Nature Adventure',
  'music-world': 'World of Music',
  'creation-inspiration': 'Create & Inspire',
}

export function themeEnglishName(name: string): string {
  const id = themeIdForName(name)
  return (id && THEME_ENGLISH_NAMES[id]) || ''
}
