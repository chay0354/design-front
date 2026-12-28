import { useSyncExternalStore } from 'react'
import { supabase } from '../lib/supabase'
import { THEME_CATALOG, catalogAgeForSelection, themeHasName, type CatalogGender, type CatalogTheme, type PackageAgeGroupId } from './packageCatalog'
import type { ChildInfo } from '../utils/auth'

/**
 * "חבילות אקסטרה": themes the admin chose to suggest to families who already bought.
 * Stored as one app_packages row ("catalog:extra-packages"), public read / admin write.
 */
export const EXTRA_PACKAGES_ROW_ID = 'catalog:extra-packages'

export interface ExtraPick {
  gender: CatalogGender
  ageId: PackageAgeGroupId
  themeId: string
  /** A short line shown with the suggestion. */
  note?: string
}

let picks: ExtraPick[] = []
let version = 0
const listeners = new Set<() => void>()
const notify = () => {
  version += 1
  for (const listener of listeners) listener()
}

export function applyExtraPackages(value: unknown) {
  picks = Array.isArray(value) ? value.filter((p): p is ExtraPick => Boolean(p && p.gender && p.ageId && p.themeId)) : []
  notify()
}

export function useExtraPicks() {
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => version,
  )
  return picks
}

export const isExtraPick = (gender: CatalogGender, ageId: PackageAgeGroupId, themeId: string) =>
  picks.some((p) => p.gender === gender && p.ageId === ageId && p.themeId === themeId)

export async function saveExtraPackages(next: ExtraPick[]) {
  const { error } = await supabase.from('app_packages').upsert({
    id: EXTRA_PACKAGES_ROW_ID,
    sort_order: 100007,
    data: { id: EXTRA_PACKAGES_ROW_ID, name: 'חבילות אקסטרה', picks: next },
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
  applyExtraPackages(next)
}

export async function toggleExtraPick(pick: ExtraPick) {
  const exists = isExtraPick(pick.gender, pick.ageId, pick.themeId)
  await saveExtraPackages(
    exists ? picks.filter((p) => !(p.gender === pick.gender && p.ageId === pick.ageId && p.themeId === pick.themeId)) : [...picks, pick],
  )
}

/** Was this theme already bought (for this room, or at all when no room is given)? Archived purchases count too. */
export function themeBought(children: ChildInfo[], theme: CatalogTheme, roomId?: string): boolean {
  return children.some(
    (child) =>
      (!roomId || child.roomId === roomId) &&
      ((child.theme && themeHasName(theme, child.theme)) || child.packageId === theme.id || child.packageId?.startsWith(`${theme.id}-`)),
  )
}

export interface ExtraSuggestion {
  theme: CatalogTheme
  gender: CatalogGender
  ageId: PackageAgeGroupId
  note?: string
  /** Picked by the admin (otherwise: another theme for the same age). */
  picked: boolean
}

/**
 * Suggestions for a family: the admin's extra packages that fit their children's age and gender
 * and were not bought yet, then other themes for the same ages. At most `limit`.
 */
export function extraSuggestions(children: ChildInfo[], kids: { age: number; gender: string }[], limit = 3): ExtraSuggestion[] {
  const out: ExtraSuggestion[] = []
  const seen = new Set<string>()
  const groups = kids.map((kid) => ({
    // Teenagers are offered the 6-10 collections until collections of their own are published.
    ageId: catalogAgeForSelection(kid.gender === 'boy' || kid.gender === 'girl' ? kid.gender : 'unisex', kid.age),
    genders: (kid.gender === 'boy' || kid.gender === 'girl' ? [kid.gender, 'unisex'] : ['unisex', 'boy', 'girl']) as CatalogGender[],
  }))
  const add = (gender: CatalogGender, ageId: PackageAgeGroupId, theme: CatalogTheme, picked: boolean, note?: string) => {
    const key = `${gender}:${ageId}:${theme.id}`
    if (seen.has(key) || theme.hidden || themeBought(children, theme)) return
    seen.add(key)
    out.push({ theme, gender, ageId, note, picked })
  }
  for (const group of groups) {
    for (const pick of picks) {
      if (pick.ageId !== group.ageId || !group.genders.includes(pick.gender)) continue
      const theme = THEME_CATALOG[pick.gender]?.[pick.ageId]?.find((t) => t.id === pick.themeId)
      if (theme) add(pick.gender, pick.ageId, theme, true, pick.note)
    }
  }
  for (const group of groups) {
    for (const gender of group.genders.slice(0, 1)) {
      for (const theme of THEME_CATALOG[gender]?.[group.ageId] ?? []) add(gender, group.ageId, theme, false)
    }
  }
  return out.slice(0, limit)
}
