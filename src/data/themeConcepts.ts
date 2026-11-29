/**
 * "הקונספט העיצובי" text for each theme, shown on the package page.
 * Keyed by the theme name as it appears in the questionnaire (e.g. "דינוזאורים").
 * Themes without an entry fall back to the package description.
 */
export const THEME_CONCEPTS: Record<string, string> = {}

export function themeConcept(themeName: string, fallback = ''): string {
  return THEME_CONCEPTS[themeName.trim()] || fallback
}
