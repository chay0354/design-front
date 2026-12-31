import type { ThemePackage, ThemeShoppingItem } from '../../data/themePackages'
import { isPaintItem } from '../../utils/paint'

/**
 * One source for the shopping list and the budget (Shopping / Budget / Paint V5 §01–04):
 * the same rows, the same three professional groups in the same order, and two separate states per row —
 * `status` (bought / owned, the shopping list) and `budget` (chosen for the budget). One never changes the other.
 */

export type Role = 'essentials' | 'finishing' | 'furniture'

export const GROUPS: { role: Role; en: string; he: string; note: string; budgetNote: string }[] = [
  { role: 'essentials', en: 'DESIGN ESSENTIALS', he: 'עיקרי העיצוב', note: 'מעצבים בהדרגה? מומלץ להתחיל כאן.', budgetNote: 'מומלץ להתחיל כאן.' },
  { role: 'finishing', en: 'FINISHING TOUCHES', he: 'משלימים את הקסם', note: 'הפריטים הקטנים שמשלימים את העיצוב ואת האווירה.', budgetNote: 'פריטים קטנים שמשלימים את העיצוב.' },
  { role: 'furniture', en: 'OPTIONAL FURNITURE', he: 'ריהוט משלים לבחירה', note: 'בהתאם לצורך ובהתחשב בריהוט קיים בחדר.', budgetNote: 'רק אם יש צורך בחדר.' },
]

export type Choice = {
  qty?: number
  status?: 'owned' | 'bought' | 'removed'
  alternative?: number
  added?: boolean
  /** Chosen for the budget; undefined = the default for its group. Separate from `status`. */
  budget?: boolean
}
export type Choices = Record<string, Choice>

/**
 * The studio's role for an item when set; otherwise from the category and the product type.
 * Defaults (until the studio tags each item): furniture categories → optional furniture; textiles and small
 * styling pieces → finishing touches; paint, wall, posters, frames, rug, lamp and shelves → design essentials.
 */
export function roleOf(item: ThemeShoppingItem & { role?: Role }, category: string): Role {
  if (item.role === 'essentials' || item.role === 'finishing' || item.role === 'furniture') return item.role
  // The studio's groups (theme products: מוצרי בסיס / משלימים את הקסם / ריהוט משלים לבחירה) win.
  if (/ריהוט/.test(category)) return 'furniture'
  if (/משלימים|הקסם|finishing/i.test(category)) return 'finishing'
  if (/בסיס|עיקרי|essentials/i.test(category)) return 'essentials'
  const name = item.name || ''
  if ( /כורס|פוף|שידה|כוורת|ארון|מיטה(?! )|שולחן|כיסא|ספה/.test(name)) return 'furniture'
  if (isPaintItem(item) || /טפט|מדבק|פוסטר|תמונ|מסגר|שטיח|אהיל|מנורת תקרה|מדף|קרניז|וילון/.test(name)) return 'essentials'
  if (/טקסטיל/.test(category) || /כרית|שמיכ|כיסוי|מצע|סלסל|מנורת לילה|צמח|קשת|בובה|צעצוע/.test(name)) return 'finishing'
  return 'essentials'
}

/** A known price, or null when the item has none (never guessed, never shown as 0). */
export function priceOf(item: ThemeShoppingItem): number | null {
  const value = item.price
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : null
  if (typeof value !== 'string' || !/^\s*(?:₪|ILS|NIS)?\s*\d[\d,]*(?:\.\d+)?\s*(?:₪|ILS|NIS|ש״ח|ש"ח)?\s*$/i.test(value)) return null
  const n = Number(value.replace(/[^\d.]/g, ''))
  return Number.isFinite(n) && n > 0 ? n : null
}

export const originalQty = (item: ThemeShoppingItem) => Math.max(1, Number(item.quantity) || 1)

export interface Row {
  id: string
  category: string
  item: ThemeShoppingItem
  selected: ThemeShoppingItem
  choice: Choice
  qty: number
  role: Role
}

/** Same row ids as the basket saved before (category, name, index), so saved choices carry over. */
export function buildRows(categories: ThemePackage['shoppingCategories'], choices: Choices): Row[] {
  return categories.flatMap((category) =>
    category.items
      .filter((item) => !item.hidden)
      .map((item, index) => {
        const id = JSON.stringify([category.category, item.name, index])
        const choice = choices[id] || {}
        const selected = choice.alternative === undefined ? item : item.alternatives?.[choice.alternative] || item
        return { id, category: category.category, item, selected, choice, qty: choice.qty ?? originalQty(selected), role: roleOf(item, category.category) }
      }),
  )
}

/** Rows that belong on the list (optional extras only once the family added them). */
export const listedRows = (rows: Row[]) => rows.filter((row) => row.choice.status !== 'removed' && (!row.item.complementary || row.choice.added))

export const isBought = (row: Row) => row.choice.status === 'bought' || row.choice.status === 'owned'

/** Budget default: essentials and finishing touches chosen, optional furniture not. */
export const inBudget = (row: Row, draft: Record<string, boolean | undefined> = {}) => {
  const value = row.id in draft ? draft[row.id] : row.choice.budget
  return value ?? row.role !== 'furniture'
}

export function budgetTotals(rows: Row[], draft: Record<string, boolean | undefined> = {}) {
  const byRole = Object.fromEntries(GROUPS.map((g) => [g.role, { total: 0, missing: 0, chosen: 0, count: 0 }])) as Record<Role, { total: number; missing: number; chosen: number; count: number }>
  for (const row of rows) {
    const group = byRole[row.role]
    group.count += 1
    if (!inBudget(row, draft)) continue
    group.chosen += 1
    const price = priceOf(row.selected)
    if (price === null) group.missing += 1
    else group.total += price * row.qty
  }
  const total = GROUPS.reduce((sum, g) => sum + byRole[g.role].total, 0)
  const missing = GROUPS.reduce((sum, g) => sum + byRole[g.role].missing, 0)
  return { byRole, total, missing }
}

export const ils = (n: number) => `${Math.round(n).toLocaleString('he-IL')} ₪`

/** Unknown prices are named. A zero sum is shown only when nothing chosen is missing a price. */
export const budgetAmount = (total: number, missing: number) => (total > 0 ? ils(total) : missing > 0 ? 'טרם נקבע מחיר' : ils(0))

/** The supplier name for grouping and the bulk-open filter. */
export function supplierOf(item: ThemeShoppingItem): string {
  if (item.supplier?.trim()) return item.supplier.trim()
  try {
    const host = new URL(item.link).hostname.replace(/^www\.|^he\./, '')
    if (/aliexpress/.test(host)) return 'AliExpress'
    if (/ikea/.test(host)) return 'IKEA'
    if (/nirlat/.test(host)) return 'נירלט'
    if (/milega/.test(host)) return 'Milega'
    if (/next\./.test(host)) return 'NEXT'
    return host.split('.')[0]
  } catch {
    return ''
  }
}
