import type { ThemeShoppingCategory } from '../data/themePackages'

/** What the family really chose, for My Room Story. Derived from the list and Mix & Match; never copied or inferred. */
export type ChosenItem = { name: string; image?: string; status: 'bought' | 'owned' | 'chosen'; how: string }
type Row = { item: ThemeShoppingCategory['items'][number]; selected: ThemeShoppingCategory['items'][number]; choice: { status?: string; alternative?: number; added?: boolean } }

/** `mixed` holds the names of the alternatives picked in Mix & Match. A row nobody touched is not a choice. */
export function chosenItems(rows: Row[], mixed: Set<string>): ChosenItem[] {
  return rows.flatMap((row) => {
    const { status, alternative, added } = row.choice
    if (status === 'removed') return []
    const swapped = mixed.has(row.item.name)
    if (status !== 'bought' && status !== 'owned' && alternative === undefined && !added && !swapped) return []
    return [{
      name: row.selected.name,
      image: row.selected.image,
      status: status === 'bought' || status === 'owned' ? status : 'chosen',
      how: swapped ? 'חלופה מ־Mix & Match' : alternative !== undefined ? 'חלופה שבחרתם' : added ? 'תוספת שבחרתם' : 'מרשימת הקניות',
    } satisfies ChosenItem]
  })
}
