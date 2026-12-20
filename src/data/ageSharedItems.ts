import type { ThemeShoppingCategory, ThemeShoppingItem } from './themePackages'
import { getAgeGroupIdForAge, type CatalogGender, type PackageAgeGroupId } from './packageCatalog'
import { SECTIONS, SECTION_LABEL, sectionForCategory } from './themeProducts'

/**
 * Products added once per age group (admin › "חבילות ותוכן" › "מוצרים קבועים לפי גיל")
 * that appear automatically in every package of that age.
 *
 * Stored as one app_packages row per age ("age-shared:0-2", …) so they share the
 * packages table's public read / admin write rules and its broken-link checks.
 */

export const AGE_SHARED_PREFIX = 'age-shared:'
export const ageSharedRowId = (ageId: PackageAgeGroupId) => `${AGE_SHARED_PREFIX}${ageId}`
export const isAgeSharedRowId = (id: string) => id.startsWith(AGE_SHARED_PREFIX)

export interface AgeSharedItem extends ThemeShoppingItem {
  /** Genders that get this product; empty or missing = every gender. */
  genders?: CatalogGender[]
}

export interface AgeSharedCategory {
  category: string
  items: AgeSharedItem[]
}

export type AgeSharedItems = Record<PackageAgeGroupId, AgeSharedCategory[]>

export const emptyAgeSharedItems = (): AgeSharedItems => ({ '0-2': [], '3-5': [], '6-10': [], '11-17': [] })

/** The row stored in app_packages for one age group. */
export function ageSharedRowData(ageId: PackageAgeGroupId, categories: AgeSharedCategory[]) {
  return {
    id: ageSharedRowId(ageId),
    name: `מוצרים קבועים · גילאי ${ageId}`,
    ageGroup: ageId,
    shoppingCategories: categories,
  }
}

const appliesTo = (item: AgeSharedItem, gender: CatalogGender | string) =>
  !item.hidden && (!item.genders || item.genders.length === 0 || item.genders.includes(gender as CatalogGender))

/** How many visible shared products a package of this age and gender receives. */
export function countSharedItemsFor(shared: AgeSharedItems, ageId: PackageAgeGroupId, gender: CatalogGender | string) {
  return (shared[ageId] ?? []).reduce((sum, c) => sum + c.items.filter((i) => appliesTo(i, gender)).length, 0)
}

/**
 * Adds the age's shared products to a package's shopping list: into the category
 * with the same name when there is one, otherwise as a new category at the end.
 * Products the package already lists (same link) are not added twice.
 */
export function mergeAgeSharedItems(
  categories: ThemeShoppingCategory[],
  shared: AgeSharedItems,
  ageId: PackageAgeGroupId,
  gender: CatalogGender | string,
): ThemeShoppingCategory[] {
  const extra = shared[ageId] ?? []
  if (extra.length === 0) return categories

  const result = categories.map((category) => ({ ...category, items: [...category.items] }))
  const links = new Set(result.flatMap((c) => c.items.map((i) => i.link.trim())).filter(Boolean))

  for (const sharedCategory of extra) {
    const items = sharedCategory.items
      .filter((item) => appliesTo(item, gender))
      .filter((item) => !item.link.trim() || !links.has(item.link.trim()))
      .map(({ genders: _genders, ...item }) => item)
    if (items.length === 0) continue
    // Packages show three fixed sections; an age-wide product joins the matching one.
    const name = SECTION_LABEL[sectionForCategory(sharedCategory.category)]
    const existing = result.find((c) => c.category.trim() === name)
    if (existing) existing.items.push(...items)
    else result.push({ category: name, items })
  }
  const order = (category: string) => {
    const index = SECTIONS.findIndex((section) => section.label === category.trim())
    return index < 0 ? SECTIONS.length : index
  }
  return result.sort((a, b) => order(a.category) - order(b.category))
}

/** The age group of a package (from its age range). */
export const packageAgeGroup = (ageRange: [number, number]): PackageAgeGroupId => getAgeGroupIdForAge(ageRange[0])
