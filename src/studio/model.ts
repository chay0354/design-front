import type { CatalogGender, PackageAgeGroupId } from '../data/packageCatalog'
import type { StudioItem } from '../pages/StudioPage'
import type { SectionId } from '../data/themeProducts'

export const categories = ['מנורה', 'שטיח', 'תמונות', 'צבע קיר', 'מיטה', 'מדף', 'וילון', 'ריהוט', 'אביזרים']
export const limits = [3, 3, 3, 4]
export const states = { pending: 'לבדיקה', approved: 'אושר', maybe: 'אולי', rejected: 'נדחה' }
export type Status = keyof typeof states
export const factFields = [
  ['code','קוד / מק״ט'], ['height','גובה בס״מ'], ['depth','עומק בס״מ'], ['diameter','קוטר בס״מ'],
  ['material','חומר'], ['pack','כמות באריזה'], ['coverage','כיסוי לאריזה במ״ר לפי יצרן'], ['productRating','דירוג מוצר'], ['storeRating','דירוג חנות (מתוך 100)'],
  ['storeYear','שנת פתיחת חנות'], ['purchases','רכישות'], ['reviews','מספר ביקורות'], ['shipping','משלוח לישראל'],
  ['shippingCost','עלות משלוח במטבע המקור'], ['variantPrice','מחיר וריאציה מאומת'], ['transparency','שקיפות בד'],
  ['source','מקור / שם קטלוג'], ['checkedAt','תאריך בדיקה']
] as const
export type ProductFacts = Partial<Record<typeof factFields[number][0] | 'width' | 'dimensions' | 'variants' | 'availability' | 'currency' | 'originalTitle' | VariantFact, string>>
/** The exact model chosen under a product link, and its processed catalog photo (variant picker). */
export type VariantFact = 'productId' | 'skuId' | 'variantName' | 'variantColor' | 'variantSize' | 'variantImage' | 'originalImage' | 'processedImage' | 'imageMethod' | 'imageState' | 'imageError' | 'sourceUrl' | 'affiliateLink' | 'linkStatus' | 'linkKeepsVariant' | 'supplierImages'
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
  ageTags?: string
  genderTags?: string
  locationTags?: string
  colorTags?: string
  styleTags?: string
  extraCategories?: string
  themeTags?: string
  materialTags?: string
}
export type Product = StudioItem & Review
export type Piece = { id: string; x: number; y: number; w: number; locked: boolean; qty: number; optional?: boolean }
export type Choice = { id: string; approved: boolean; quantity?:number }
export type Asset = { kind: string; url: string; approved: boolean; at: string; angle?: number; engine?: string; seconds?: number; fix?: boolean; uploaded?: boolean }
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
  roomHeight?: number
  collectionId?: string
  scaleMode?: boolean
  angleTarget?: number
  wallWidth?: number
  wallHeight?: number
  draft?: string
  wallMode?: WallMode
  wallFinish?: WallFinish
  createdAt?: string
  draftAt?: string
}
export type WallMode = 'single' | 'partial' | 'perimeter'
export type WallFinish = 'paint' | 'paint-stickers' | 'wallpaper'
export const wallModes: Record<WallMode, string> = { single: 'קיר אחד (ברירת מחדל)', partial: 'צבע חלקי', perimeter: 'צבע היקפי' }
export const wallFinishes: Record<WallFinish, string> = { paint: 'צבע', 'paint-stickers': 'צבע ומדבקות', wallpaper: 'טפט פשוט' }
/** The wall decision as an instruction for the render engine (no cornices, ever). */
export function wallInstruction(b: Pick<Board, 'wallMode' | 'wallFinish'>) {
  const where = { single: 'Paint one feature wall only; keep the other walls plain.', partial: 'Paint only part of the feature wall (for example the lower part), as a clean straight band.', perimeter: 'Paint all walls of the room in the chosen color.' }[b.wallMode || 'single']
  const finish = { paint: 'Use paint only.', 'paint-stickers': 'Use paint plus the referenced wall stickers.', wallpaper: 'Use a simple wallpaper on the feature wall instead of paint.' }[b.wallFinish || 'paint']
  return where + ' ' + finish + ' No cornices, mouldings or complex wall works.'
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
    createdAt: new Date().toISOString(),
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
    tags: [p.facts?.material, p.facts?.code].filter(Boolean).join(', '),
    materialTags: p.facts?.material || '',
    variant: p.facts?.variants || '',
    size: p.facts?.dimensions || '',
    width: p.facts?.width || '',
    rating: p.facts?.productRating || '',
    shipping: p.facts?.shipping || '',
    ageTags: [...new Set(p.themeKeys.map(k=>k.split(':')[1]).filter(Boolean))].join(', '),
    genderTags: [...new Set(p.themeKeys.map(k=>k.split(':')[0]).filter(Boolean))].join(', '),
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
    const pool = rankProducts(products,b).filter((p) => p.category === categories[i] && p.status === 'approved' && p.facts?.availability!=='out' && (!Number(p.width)||Number(p.width)<=b.roomWidth))
    const picked = pool.find((p) => ids.has(p.id))
    if (!picked) return
    const rest = pool.filter((p) => !ids.has(p.id))
    rest.sort(
      (a, b2) =>
        Number(b.options.some((x) => x.id === b2.id && x.approved)) -
        Number(b.options.some((x) => x.id === a.id && x.approved)),
    )
    for (const p of rest.slice(0, max - 1))
      out.push(b.options.find((x) => x.id === p.id) ?? { id: p.id, approved: false, ...(i===2?{quantity:[2,3,6].filter(n=>n!==b.pieces.find(x=>x.id===picked.id)?.qty)[rest.indexOf(p)]}: {}) })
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


/** A package cannot be publish-ready if an approved alternative lacks the same
 * evidence required from a primary item. Count only unique, approved, usable
 * products; an obsolete reference or a repeated item cannot satisfy a slot. */
export function publicationIssues(b: Board, pool: Product[]): string[] {
  const issues: string[] = []
  const primaryIds = new Set(b.pieces.map(x => x.id))
  const approvedOptions = b.options.filter(x => x.approved)
  const validProduct = (p: Product | undefined) => p?.status === 'approved' &&
    /^https?:\/\//i.test(p.url) && !!p.image && amounts(p) !== null &&
    !!(p.size || p.width || p.facts?.dimensions || p.facts?.height || p.facts?.diameter) &&
    !!p.guide.trim() && p.facts?.availability !== 'out' &&
    (!Number(p.width) || Number(p.width) <= b.roomWidth)
  const seen = new Set<string>()
  for (const opt of approvedOptions) {
    const p = pool.find(x => x.id === opt.id)
    if (primaryIds.has(opt.id) || seen.has(opt.id) || !validProduct(p) ||
        !p || !categories.slice(0, limits.length).includes(p.category) ||
        !b.pieces.some(x => pool.find(y => y.id === x.id)?.category === p.category)) {
      issues.push('חלופה לא מוכנה: ' + (p?.title || 'מוצר חסר'))
    }
    seen.add(opt.id)
  }
  for (let i=0; i<limits.length; i++) {
    const category=categories[i]
    const primary=b.pieces.find(x=>pool.find(p=>p.id===x.id)?.category===category)
    const count=(primary?1:0)+new Set(approvedOptions.filter(x=>!primaryIds.has(x.id)&&pool.some(p=>p.id===x.id&&p.category===category&&validProduct(p))).map(x=>x.id)).size
    if(count!==limits[i])issues.push(category+' '+count+'/'+limits[i])
    if(i===2 && primary) {
      const quantities=[primary.qty,...approvedOptions.filter(x=>!primaryIds.has(x.id)&&pool.some(p=>p.id===x.id&&p.category===category)).map(x=>x.quantity)]
      if(quantities.length!==3||![2,3,6].every(n=>quantities.includes(n)))issues.push('קומפוזיציות של 2 / 3 / 6 תמונות')
    }
  }
  if(b.pieces.some(x=>{const p=pool.find(y=>y.id===x.id);return p&&Number(p.width)>b.roomWidth}))issues.push('מוצר ראשי רחב מהקיר')
  return issues
}
