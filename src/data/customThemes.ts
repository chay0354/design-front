import { THEME_CATALOG, type CatalogGender, type CatalogTheme, type PackageAgeGroupId } from './packageCatalog'

/**
 * Themes the admin adds ("נושא חדש" in admin › חבילות, מוצרים וקישורים).
 *
 * Stored as one app_packages row ("catalog:custom-themes") so they share the
 * packages table's public read / admin write rules, and merged into
 * THEME_CATALOG at load so the questionnaire, packages and admin screens treat
 * them like the built-in themes.
 */

export const CUSTOM_THEMES_ROW_ID = 'catalog:custom-themes'
export const isCatalogRowId = (id: string) => id.startsWith('catalog:')

export interface CustomTheme {
  id: string
  name: string
  /** The English collection name, approved in the studio. */
  nameEn?: string
  gender: CatalogGender
  ageId: PackageAgeGroupId
  /** The design concept shown on the package page. */
  concept: string
  /** Hidden themes stay saved but are not offered on the site. */
  hidden?: boolean
}

let current: CustomTheme[] = []

// Ids must not contain "-boy-" / "-3-5-" etc., which mark the gender and age in package ids.
export const newCustomThemeId = () => `custom${Date.now().toString(36)}`

/** Puts the admin's themes into the catalog (replacing the previous set). */
export function applyCustomThemes(themes: CustomTheme[] | null | undefined) {
  current = Array.isArray(themes) ? themes.filter((t) => t && t.id && t.name && t.gender && t.ageId) : []
  for (const byAge of Object.values(THEME_CATALOG)) {
    for (const ageId of Object.keys(byAge) as PackageAgeGroupId[]) {
      byAge[ageId] = byAge[ageId].filter((theme) => !theme.custom)
    }
  }
  for (const theme of current) {
    const list = THEME_CATALOG[theme.gender]?.[theme.ageId]
    if (!list || list.some((t) => t.id === theme.id)) continue
    // Drafts (hidden) stay in the catalog for the admin; the questionnaire leaves them out.
    list.push({ id: theme.id, name: theme.name, ...(theme.nameEn ? { nameEn: theme.nameEn } : {}), custom: true, ...(theme.hidden ? { hidden: true } : {}) } satisfies CatalogTheme)
  }
}

export const getCustomThemes = () => current

/** The concept of an admin-added theme, by its name or by a package id that starts with its id. */
export function customThemeConcept({ themeName = '', packageId = '' }: { themeName?: string; packageId?: string }): string {
  const theme = current.find(
    (t) => (themeName && t.name.trim() === themeName.trim()) || (packageId && (packageId === t.id || packageId.startsWith(`${t.id}-`))),
  )
  return theme?.concept?.trim() || ''
}
