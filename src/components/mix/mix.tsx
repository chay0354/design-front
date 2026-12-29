import { useEffect, useState, type ReactNode } from 'react'
import { supabase } from '../../lib/supabase'
import type { ThemeShoppingCategory, ThemeShoppingItem } from '../../data/themePackages'
import { isPaintItem } from '../../utils/paint'

/**
 * Mix & Match (V9.3): four groups only — wall art (3), rug (3), ceiling lamp (3), main-wall shade (4).
 * The studio's original is the default; the alternatives are only the ones curated for this collection in the builder
 * (shopping item `alternatives`, wall `wallShadeOptions`). A group without data is not shown.
 * The server (`/api/rooms/design`) is the only writer; everything here reads.
 */
export type MixKey = 'art' | 'rug' | 'lamp'
export type GroupKey = MixKey | 'shade'
export type Shade = { name: string; code?: string; hex: string }
export type MixCategory = { key: MixKey; label: string; original: ThemeShoppingItem; options: ThemeShoppingItem[] }
export type MixChoices = Partial<Record<GroupKey, number>>
/** One of the four groups as the family sees it: products and shades alike. */
export type MixGroup = { key: GroupKey; label: string; short: string; options: { name: string; image?: string; hex?: string; code?: string }[] }
export type SavedMix = { saved?: MixChoices; approved?: { id: string } | null }
type MixStore = Record<string, SavedMix>

const MATCH: Record<MixKey, { label: string; short: string; test: RegExp }> = {
  art: { label: 'תמונות ואיורי קיר', short: 'תמונות קיר', test: /תמונ|איור|פוסטר|הדפס|print|poster|wall art/i },
  rug: { label: 'שטיח', short: 'שטיח', test: /שטיח|\brug\b|carpet/i },
  lamp: { label: 'אהיל תקרה', short: 'אהיל', test: /אהיל|מנורת תקרה|נברשת|תאורת תקרה|pendant|ceiling/i },
}
const isImage = (url?: string) => /^https?:\/\//.test((url || '').trim())

export function mixCategories(categories: ThemeShoppingCategory[]): MixCategory[] {
  const items = categories.flatMap((c) => c.items).filter((i) => !i.hidden)
  const out: MixCategory[] = []
  for (const key of Object.keys(MATCH) as MixKey[]) {
    const original = items.find((i) => MATCH[key].test.test(i.name) && isImage(i.image))
    if (!original) continue
    const alts = (original.alternatives || []).filter((a) => a.name && isImage(a.image)).slice(0, 2)
    out.push({ key, label: MATCH[key].label, original, options: [original, ...alts] })
  }
  return out
}

export function mixGroups(categories: ThemeShoppingCategory[], shades: Shade[]): MixGroup[] {
  return [
    ...mixCategories(categories).map((c) => ({ key: c.key, label: c.label, short: MATCH[c.key].short, options: c.options.map((o) => ({ name: o.name, image: o.image })) })),
    ...(shades.length ? [{ key: 'shade' as const, label: 'גוון הקיר המרכזי', short: 'גוון קיר', options: shades }] : []),
  ]
}

/** The paint row for the chosen shade: its name, code and swatch follow the choice, so the wrong shade is never ordered. */
function paintRow(item: ThemeShoppingItem, original: Shade, shade: Shade): ThemeShoppingItem {
  const central = /^(.*צבע לקיר המרכזי)\s*:/.exec(item.name)
  const name = item.name.includes(original.name) ? item.name.replace(original.name, shade.name) : central ? `${central[1]}: ${shade.name}` : `${item.name} · ${shade.name}`
  return {
    ...item,
    name: original.code && shade.code ? name.replace(original.code, shade.code) : name,
    image: '',
    images: undefined,
    swatchHex: shade.hex,
    notes: `הגוון שבחרתם: ${shade.name}${shade.code ? ` · קוד ${shade.code}` : ''}. יש לבחור אותו בעמוד הספק.`,
  }
}

/** The saved choices replace the original in the shopping list (never added as a duplicate). */
export function applyMix(categories: ThemeShoppingCategory[], mix: MixCategory[], saved: MixChoices | undefined, shades: Shade[] = []): ThemeShoppingCategory[] {
  if (!saved) return categories
  const swap = new Map<ThemeShoppingItem, ThemeShoppingItem>()
  for (const c of mix) {
    const pick = saved[c.key]
    if (pick && c.options[pick]) swap.set(c.original, { ...c.options[pick], quantity: c.original.quantity, alternatives: c.original.alternatives })
  }
  const shade = saved.shade ? shades[saved.shade] : undefined
  if (shade) {
    const paints = categories.flatMap((c) => c.items).filter((i) => !i.hidden && isPaintItem(i))
    // The central wall's paint: by the original shade's name, by its title, or the only paint on the list.
    const main = [paints.filter((i) => i.name.includes(shades[0].name)), paints.filter((i) => i.name.includes('צבע לקיר המרכזי')), paints.length === 1 ? paints : []].find((list) => list.length) || []
    for (const item of main) swap.set(item, paintRow(item, shades[0], shade))
  }
  if (!swap.size) return categories
  return categories.map((cat) => ({ ...cat, items: cat.items.map((item) => swap.get(item) ?? item) }))
}

const cacheKey = (userId: string, roomKey: string) => `pd-mix:${userId}:${roomKey}`
const readCache = (userId: string, roomKey: string): MixStore => {
  try {
    return JSON.parse(localStorage.getItem(cacheKey(userId, roomKey)) || '{}') as MixStore
  } catch {
    return {}
  }
}
/** The last known choices, so the list does not flash the original while it loads. */
export function rememberMix(userId: string, roomKey: string, packageId: string, value: SavedMix) {
  try {
    localStorage.setItem(cacheKey(userId, roomKey), JSON.stringify({ ...readCache(userId, roomKey), [packageId]: value }))
  } catch {}
}

export async function fetchMix(userId: string, roomKey: string): Promise<{ store: MixStore; at?: string; failed?: boolean }> {
  const { data, error } = await supabase.from('room_workspace').select('payload, updated_at').eq('user_id', userId).eq('room_key', roomKey).eq('kind', 'mix').maybeSingle()
  if (error) return { store: readCache(userId, roomKey), failed: true }
  return { store: (data?.payload as MixStore | undefined) || {}, at: data?.updated_at as string | undefined }
}

export function useSavedMix(userId: string, roomKey: string, packageId: string): SavedMix {
  const [saved, setSaved] = useState<SavedMix>(() => readCache(userId, roomKey)[packageId] || {})
  useEffect(() => {
    let off = false
    fetchMix(userId, roomKey)
      .then(({ store, failed }) => {
        if (off || failed) return
        const room = store[packageId] || {}
        const value = { saved: room.saved, approved: room.approved ? { id: room.approved.id } : null }
        setSaved(value)
        rememberMix(userId, roomKey, packageId, value)
      })
      .catch(() => {})
    return () => {
      off = true
    }
  }, [userId, roomKey, packageId])
  return saved
}

/** Wraps a consumer of the room's choices so it sees the saved alternatives and the chosen shade. */
export function WithMix({ userId, roomKey, packageId, categories, shades, children }: { userId: string; roomKey: string; packageId: string; categories: ThemeShoppingCategory[]; shades: Shade[]; children: (categories: ThemeShoppingCategory[], shade: Shade | undefined, mix: SavedMix) => ReactNode }) {
  const mix = useSavedMix(userId, roomKey, packageId)
  return <>{children(applyMix(categories, mixCategories(categories), mix.saved, shades), shades[mix.saved?.shade ?? 0], mix)}</>
}

/** A product picture or a shade. */
export function Visual({ option }: { option: MixGroup['options'][number] }) {
  return option.hex ? <i className="visual" style={{ background: option.hex }} aria-hidden="true" /> : <img className="visual" src={option.image} alt="" referrerPolicy="no-referrer" loading="lazy" />
}
const tagOf = (index: number) => (index ? 'הבחירה שלכם' : 'בחירת הסטודיו')

/** The four choices together (2×2). */
export function MixBoard({ groups, choices, changed }: { groups: MixGroup[]; choices: MixChoices; changed?: GroupKey }) {
  return (
    <div className="yr-board" data-mix-board>
      {groups.map((g) => {
        const index = choices[g.key] ?? 0
        const option = g.options[index] || g.options[0]
        return (
          <div key={`${g.key}-${index}`} className={`yr-tile${changed === g.key ? ' changed' : ''}`} data-tile={g.key}>
            <Visual option={option} />
            <div>
              <small>{g.short}</small>
              <strong>{option.name}</strong>
              <em>{tagOf(index)}</em>
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** The same choices as a strip of small cards (package page). */
export function MixStrip({ groups, choices }: { groups: MixGroup[]; choices: MixChoices }) {
  return (
    <div className="yr-strip" data-mix-strip>
      {groups.map((g) => {
        const index = choices[g.key] ?? 0
        return (
          <figure key={g.key}>
            <Visual option={g.options[index] || g.options[0]} />
            <figcaption>
              {g.short}
              <small>{tagOf(index)}</small>
            </figcaption>
          </figure>
        )
      })}
    </div>
  )
}
