import type { CatalogGender, PackageAgeGroupId } from '../data/packageCatalog'
import type { StudioItem } from '../pages/StudioPage'
import type { SectionId } from '../data/themeProducts'

export const categories = ['מנורה', 'שטיח', 'תמונות', 'צבע קיר', 'מיטה', 'מדף', 'וילון', 'ריהוט', 'אביזרים']
export const limits = [3, 3, 3, 4]
export const states = { pending: 'לבדיקה', approved: 'אושר', maybe: 'אולי', rejected: 'נדחה' }
export type Status = keyof typeof states
export type Review = {
  status: Status
  category: string
  tags: string
  variant: string
  size: string
  width: string
  rating: string
  shipping: string
  section: SectionId
  guide: string
}
export type Product = StudioItem & Review
export type Piece = { id: string; x: number; y: number; w: number; locked: boolean; qty: number }
export type Choice = { id: string; approved: boolean }
export type Asset = { kind: string; url: string; approved: boolean; at: string }
export type Board = {
  id: string
  name: string
  concept: string
  age: PackageAgeGroupId
  gender: CatalogGender
  scale: string
  pieces: Piece[]
  options: Choice[]
  assets: Asset[]
  base: string
  roomWidth: number
  draft?: string
}
export type Workspace = { version: 1; boards: Board[]; reviews: Record<string, Review>; searches: string[] }
export function blank(): Board {
  return {
    id: crypto.randomUUID(),
    name: 'חדר חדש',
    concept: '',
    age: '0-2',
    gender: 'unisex',
    scale: 'warm-natural',
    pieces: [],
    options: [],
    assets: [],
    base: '',
    roomWidth: 350,
  }
}
export function classify(p: StudioItem): Review {
  const t = p.title + ' ' + p.note
  const index = [
    /מנור|תאורה|lamp|light/i,
    /שטיח|rug|carpet/i,
    /פוסטר|תמונ|מסגר|print|frame/i,
    /נירלט|צבע קיר|paint/i,
    /מיטה|מיטת|bed|crib/i,
    /מדף|מדפ|shelf/i,
    /וילון|curtain/i,
    /שיד|כיסא|ארון|chair/i,
  ].findIndex((r) => r.test(t))
  return {
    status: 'pending',
    category: categories[index < 0 ? 8 : index],
    tags: '',
    variant: '',
    size: '',
    width: '',
    rating: '',
    shipping: '',
    section: index === 4 || index === 7 ? 'furniture' : index < 0 ? 'magic' : 'base',
    guide: '',
  }
}
export function piece(id: string, n: number): Piece {
  return { id, w: 26, x: 4 + (n % 3) * 33, y: 5 + Math.floor((n % 9) / 3) * 31, locked: false, qty: 1 }
}
export function suggest(products: Product[], b: Board) {
  const result = b.pieces.slice()
  for (const c of categories) {
    if (result.some((x) => products.some((p) => p.id === x.id && p.category === c))) continue
    const p = rankProducts(products, b).find((p) => p.category === c && p.status === 'approved' && p.image)
    if (p) result.push(piece(p.id, result.length))
  }
  return result
}
export function amounts(p: Product) {
  const value = p.price.replace(/,/g, '').match(/\d+(?:\.\d+)?/g)
  return value?.length === 1 ? Number(value[0]) : null
}
export function alternatives(b: Board, products: Product[]) {
  const ids = new Set(b.pieces.map((p) => p.id))
  const out: Choice[] = []
  limits.forEach((max, i) => {
    const pool = products.filter((p) => p.category === categories[i] && p.status === 'approved')
    const picked = pool.find((p) => ids.has(p.id))
    if (!picked) return
    const rest = pool.filter((p) => !ids.has(p.id))
    rest.sort(
      (a, b2) =>
        Number(b.options.some((x) => x.id === b2.id && x.approved)) -
        Number(b.options.some((x) => x.id === a.id && x.approved)),
    )
    for (const p of rest.slice(0, max - 1))
      out.push(b.options.find((x) => x.id === p.id) ?? { id: p.id, approved: false })
  })
  return out
}

// Rank candidates by explicit preferences. Never replace a product already
// selected by the designer, and never infer missing attributes or prices.
export function rankProducts(pool: Product[], board: Board) {
  const weight = new Map<string, number>()
  const features = (p: Product) => [p.supplier, ...p.tags.split(/[,،]/)].map((s) => s.trim()).filter(Boolean)
  for (const p of pool) {
    const vote = p.status === 'approved' ? 1 : p.status === 'rejected' ? -1 : 0
    for (const key of features(p)) weight.set(key, (weight.get(key) ?? 0) + vote)
  }
  const tokens = [board.age, board.gender, ...board.concept.split(/[\s,]+/)].filter((t) => t.length > 1)
  const score = (p: Product) =>
    features(p).reduce((sum, k) => sum + (weight.get(k) ?? 0), 0) +
    tokens.filter((t) => [p.title, p.tags, p.note].join(' ').includes(t)).length * 5
  return [...pool].sort((a, b) => score(b) - score(a))
}
