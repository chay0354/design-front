import type { CatalogGender, PackageAgeGroupId } from '../data/packageCatalog'
import type { StudioItem } from '../pages/StudioPage'
import type { SectionId } from '../data/themeProducts'
import type { RoomEditorialDetails } from '../data/themeMedia'
import { isWallLayout, type WallLayout } from '../utils/paint.ts'
import { lightingMissing } from './lighting.ts'
import { COMPOSITIONS, matrixStatus } from '../components/guides/mainWallEngine.ts'

export const categories = ['מנורה', 'שטיח', 'תמונות', 'צבע קיר', 'מיטה', 'מדף', 'וילון', 'ריהוט', 'אביזרים']
export const limits = [3, 3, 3, 4]
export const states = { pending: 'לבדיקה', approved: 'אושר', maybe: 'אולי', rejected: 'נדחה' }
export type Status = keyof typeof states
export const factFields = [
  ['code','קוד / מק״ט'], ['height','גובה בס״מ'], ['depth','עומק בס״מ'], ['diameter','קוטר בס״מ'],
  ['material','חומר'], ['pack','כמות באריזה'], ['coverage','כיסוי לאריזה במ״ר לפי יצרן'], ['productRating','דירוג מוצר'], ['storeRating','דירוג חנות (מתוך 100)'],
  ['storeYear','שנת פתיחת חנות'], ['purchases','רכישות'], ['reviews','מספר ביקורות'], ['shipping','משלוח לישראל'],
  ['shippingCost','עלות משלוח במטבע המקור'], ['variantPrice','מחיר וריאציה מאומת'], ['transparency','שקיפות בד'],
  ['voltage','מתח (V)'], ['frequency','תדר (Hz)'], ['connector','סוג חיבור (E27, GU10, USB…)'], ['colorTemp','גוון האור (K)'], ['israelFit','מתאים לישראל? (כן / לא, אחרי בדיקה)'],
  ['lightingKind','סוג תאורה (shade / fixed / plug / usb / bulb)'], ['verifiedModel','דגם או SKU שנבדק'], ['verifiedSource','כתובת מקור של הדגם שנבדק'], ['marketDelivery','משלוח לישראל (verified_match)'], ['marketRequirements','דרישות יבוא/תקינה ישימות (verified_match)'], ['childUse','שימוש בחדר ילדים (verified_match)'], ['manufacturerEvidence','ראיית מפרט יצרן/ספק מדויקת'], ['requirementsEvidence','מקור רשמי / בדיקה מקצועית'], ['fitting','תושבת והתאמה מכאנית'], ['powerSupply','ספק/דרייבר והתאמה'], ['earthing','הארקה/בידוד וסוג תקע לפי היצרן'], ['socketRating','בית נורה והספק מותר לפי היצרן'],
  ['source','מקור / שם קטלוג'], ['checkedAt','תאריך בדיקה']
] as const
export type ProductFacts = Partial<Record<typeof factFields[number][0] | 'width' | 'dimensions' | 'variants' | 'availability' | 'currency' | 'originalTitle' | VariantFact | SuggestedFact, string>>
/** The exact model chosen under a product link, and its processed catalog photo (variant picker). */
export type VariantFact = 'productId' | 'skuId' | 'variantName' | 'variantColor' | 'variantSize' | 'variantImage' | 'originalImage' | 'processedImage' | 'imageMethod' | 'imageState' | 'imageError' | 'sourceUrl' | 'affiliateLink' | 'linkStatus' | 'linkKeepsVariant' | 'supplierImages'
/** What the studio engine suggested when it found the product. A suggestion only: the designer's own review replaces it. */
export type SuggestedFact = 'sugCategory' | 'sugAge' | 'sugGender' | 'sugColors' | 'sugMaterials' | 'sugStyles' | 'sugThemes' | 'sugTags' | 'sugWhy' | 'sugFor' | 'sugBy' | 'sugSlot' | 'runId' | 'dnaVersion' | 'qualityScore' | 'photoVerified' | 'curationState' | 'curationIssues' | 'listingPrice' | 'searchMarket' | 'sugAesthetics'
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
  /** Optional, chosen after a rejection: why it does not fit. */
  reason?: string
  aestheticsTags?: string
  excludedCollections?: string[]
  feedback?: { at: string; version: string; kind: 'decision'|'tags'|'variant'|'photo'|'scope'; sku?: string; collectionId?: string; before: Record<string,unknown>; after: Record<string,unknown>; reason?: string }[]
}
export type Product = StudioItem & Review
export type Piece = { id: string; x: number; y: number; w: number; locked: boolean; qty: number; optional?: boolean; /** Independent editorial pose, relative to the moodboard composition. */ moodPose?: { x:number;y:number;w:number;rotation:number;z:number }; poseLocked?:boolean; productLocked?:boolean; visualCopies?: number; /** Installation height from the floor in cm, set by the studio for this age, product and room. */ mountCm?: number }
export type Choice = { id: string; approved: boolean; quantity?:number }
export type Asset = { kind: string; url: string; approved: boolean; at: string; angle?: number; engine?: string; seconds?: number; fix?: boolean; uploaded?: boolean; /** The moodboard JPEG that was sent with this request. */ moodboard?: string }
/** A wall shade of the package: the first is the studio's original, the next three are the Mix & Match alternatives. */
export type WallShade = { name: string; code?: string; hex: string; verified?: boolean }
/** A line in the collection's list: something to find. It is closed only by a real library product on the board. */
export type PlanItem = { id: string; name: string; category: string; supplier?: string; alt?: boolean; concept?: boolean; productId?: string }
/** A colour of the collection. `from` says where it came from: the wall, the colour scale, a product photo or the designer. */
export type PaletteColour = { hex: string; name: string; from: string }
/** A material of the collection, shown from a real photo: a product's own, or one the designer uploaded. */
export type Material = { id: string; name: string; image: string; productId?: string }
/** The clean JPEG of the moodboard, with exactly the state it was made from. */
export type MoodImage = { url: string; key: string; sha256: string; at: string; forSite?: boolean }
export type Board = {
  id: string
  name: string
  /** The English collection name: one with a character of its own, chosen by the studio. */
  nameEn?: string
  /** Both names as they were when the studio approved them (nameKey); editing either one opens the approval again. */
  nameApproved?: string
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
  /** THE MAIN WALL treatment. Once set it replaces wallMode / wallFinish. */
  wallLayout?: WallLayout
  /** C02 / C03 / C06 / CC1 / CC2, or NO_PICTURES when the studio decided on a wall without pictures. */
  composition?: string
  compositionSize?: number[]
  /** A conditional combination counts only while this equals compositionKey: any later change asks for the check again. */
  compositionReviewed?: string
  cornice?: boolean
  shades?: WallShade[]
  plan?: PlanItem[]
  world?: string
  topic?: string
  style?: string
  inspiration?: string
  palette?: PaletteColour[]
  /** Samples taken off the moodboard only. The wall shade, products and shopping list are not touched; one button brings them back. */
  removedPalette?: PaletteColour[]
  materials?: Material[]
  moodImage?: MoodImage
  /** What the moodboard looked like when the designer approved it (moodboardKey). */
  moodboard?: string
  createdAt?: string
  draftAt?: string
}
export const nameKey = (b: Pick<Board, 'name' | 'nameEn'>) => JSON.stringify([b.name.trim(), (b.nameEn || '').trim()])
export const nameApproved = (b: Board) => !!b.name.trim() && !!b.nameEn?.trim() && b.nameApproved === nameKey(b)
export type WallMode = 'single' | 'partial' | 'perimeter'
export type WallFinish = 'paint' | 'paint-stickers' | 'wallpaper'
export const wallModes: Record<WallMode, string> = { single: 'קיר אחד (ברירת מחדל)', partial: 'צבע חלקי', perimeter: 'צבע היקפי' }
export const wallFinishes: Record<WallFinish, string> = { paint: 'צבע', 'paint-stickers': 'צבע ומדבקות', wallpaper: 'טפט פשוט' }
const layoutInstructions: Record<WallLayout, string> = {
  'PD-W01': 'Paint the lower 120 cm of all four walls; keep the walls above it light.',
  'PD-W02': 'Paint the lower 120 cm of all four walls; above the paint line only, use the referenced wall stickers.',
  'PD-W03': 'Paint the lower 120 cm of all four walls; above the paint line use the referenced wallpaper on all walls.',
  'PD-W04': 'Paint one main wall from the floor up to two thirds of its height; keep everything else light.',
  'PD-W05': 'Paint one main wall in full height; keep the other walls plain.',
  'PD-W06': 'Paint all four walls in full height in the same shade; do not paint the ceiling.',
  'PD-W07': 'Paint the main wall in full, continuing exactly one metre onto each adjacent wall and one metre onto the ceiling, in the same shade.',
  'PD-W08': 'Use the referenced wallpaper on the full main wall and paint the other three walls in the matching shade.',
}
/** A horizontal moulding belongs only on the 120 cm paint line. */
export const canHaveCornice = (layout?: WallLayout) => layout === 'PD-W01' || layout === 'PD-W02' || layout === 'PD-W03'
/** The wall decision as an instruction for the render engine. A moulding appears only when the designer asked for one. */
export function wallInstruction(b: Pick<Board, 'wallMode' | 'wallFinish' | 'wallLayout' | 'cornice' | 'shades'>) {
  const shade = b.shades?.[0]
  const colour = shade ? ' Exact wall shade: ' + shade.hex + '.' : ''
  if (b.wallLayout) {
    const cornice = b.cornice && canHaveCornice(b.wallLayout) ? ' Add a slim horizontal moulding exactly on the paint line, in the wall shade.' : ' No cornices or mouldings.'
    return layoutInstructions[b.wallLayout] + colour + cornice
  }
  const where = { single: 'Paint one feature wall only; keep the other walls plain.', partial: 'Paint only part of the feature wall (for example the lower part), as a clean straight band.', perimeter: 'Paint all walls of the room in the chosen color.' }[b.wallMode || 'single']
  const finish = { paint: 'Use paint only.', 'paint-stickers': 'Use paint plus the referenced wall stickers.', wallpaper: 'Use a simple wallpaper on the feature wall instead of paint.' }[b.wallFinish || 'paint']
  return where + ' ' + finish + colour + ' No cornices, mouldings or complex wall works.'
}
export type Workspace = { version: 1; boards: Board[]; reviews: Record<string, Review>; searches: string[]; /** Every finish the studio used, so one removed from a collection can be chosen again. */ materials?: Material[] }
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
  const known = categories.indexOf(p.facts?.sugCategory || '')
  const kind = known >= 0 ? known : index
  return {
    status: 'pending',
    category: known >= 0 ? categories[known] : categories[index < 0 ? 8 : index],
    tags: [p.facts?.material, p.facts?.code, p.facts?.sugTags].filter(Boolean).join(', '),
    materialTags: p.facts?.material || p.facts?.sugMaterials || '',
    colorTags: p.facts?.sugColors || '',
    styleTags: p.facts?.sugStyles || '',
    aestheticsTags: p.facts?.sugAesthetics || '',
    themeTags: p.facts?.sugThemes || '',
    variant: p.facts?.variants || '',
    size: p.facts?.variantSize || p.facts?.dimensions || '',
    width: p.facts?.width || '',
    rating: p.facts?.productRating || '',
    shipping: p.facts?.shipping || '',
    ageTags: [...new Set(p.themeKeys.map(k=>k.split(':')[1]).filter(Boolean))].join(', ') || p.facts?.sugAge || '',
    genderTags: [...new Set(p.themeKeys.map(k=>k.split(':')[0]).filter(Boolean))].join(', ') || p.facts?.sugGender || '',
    section: kind === 4 || kind === 7 ? 'furniture' : kind < 0 || kind === 8 ? 'magic' : 'base',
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
    const p = rankProducts(products, b).find((p) => p.category === c && p.status === 'approved' && p.image && (!b.topic || (p.themeTags||'').split(',').map(x=>x.trim()).includes(b.topic) || (p.styleTags||'').split(',').map(x=>x.trim()).includes(b.style||'') && !p.themeTags))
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
  const tags = (v?:string) => (v||'').split(/[,،]/).map(x=>x.trim().toLowerCase()).filter(Boolean)
  const compatible = (p:Product) => (!p.ageTags||tags(p.ageTags).includes(board.age)) &&
    (!p.genderTags||tags(p.genderTags).includes(board.gender)||tags(p.genderTags).includes('unisex')||board.gender==='unisex') &&
    !p.excludedCollections?.includes(board.id)
  const score = (p:Product) => {
    const theme=tags(p.themeTags)
    const style=tags(p.styleTags)
    return (board.topic&&theme.includes(board.topic.toLowerCase())?8:0)+(board.style&&style.includes(board.style.toLowerCase())?4:0)+
      (Number(p.facts?.qualityScore)||0)*0.5+(p.status==='approved'?2:0)
  }
  return pool.filter(p=>p.status!=='rejected'&&p.status!=='maybe'&&compatible(p)).sort((a,b)=>score(b)-score(a))
}



/** A package cannot be publish-ready if an approved alternative lacks the same
 * evidence required from a primary item. Count only unique, approved, usable
 * products; an obsolete reference or a repeated item cannot satisfy a slot. */
export function publicationIssues(b: Board, pool: Product[]): string[] {
  const issues: string[] = []
  const primaryIds = new Set(b.pieces.map(x => x.id))
  const approvedOptions = b.options.filter(x => x.approved)
  const validProduct = (p: Product | undefined) => p?.status === 'approved' &&
    !supplierVerificationMissing(p).length &&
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
    // The fourth Mix & Match category is a shade, not a product, once the designer chose shades for the wall.
    if(i===3 && b.shades?.length){issues.push(...shadeIssues(b.shades));continue}
    const primary=b.pieces.find(x=>pool.find(p=>p.id===x.id)?.category===category)
    const count=(primary?1:0)+new Set(approvedOptions.filter(x=>!primaryIds.has(x.id)&&pool.some(p=>p.id===x.id&&p.category===category&&validProduct(p))).map(x=>x.id)).size
    if(count!==limits[i])issues.push(category+' '+count+'/'+limits[i])
    if(i===2 && primary) {
      const quantities=[primary.qty,...approvedOptions.filter(x=>!primaryIds.has(x.id)&&pool.some(p=>p.id===x.id&&p.category===category)).map(x=>x.quantity)]
      if(quantities.length!==3||![2,3,6].every(n=>quantities.includes(n)))issues.push('קומפוזיציות של 2 / 3 / 6 תמונות')
    }
  }
  for (const id of new Set([...b.pieces, ...approvedOptions].map((x) => x.id))) {
    const p = pool.find((x) => x.id === id)
    if(p&&supplierVerificationMissing(p).length)issues.push('אימות ספק חסר: '+p.title+' ('+supplierVerificationMissing(p).join(', ')+')')
    const open = p ? lightingMissing(p) : []
    if (open.length) issues.push('תאורה לבדיקה: ' + p!.title + ' (' + open.join(', ') + ')')
  }
  issues.push(...mountIssues(b, pool))
  if(b.pieces.some(x=>{const p=pool.find(y=>y.id===x.id);return p&&Number(p.width)>b.roomWidth}))issues.push('מוצר ראשי רחב מהקיר')
  issues.push(...wallIssues(b, pool))
  const open=openPlan(b)
  if(open.length)issues.push('פריטים פתוחים ברשימת הקולקציה: '+open.length)
  return issues
}

/** A basketball hoop: its height is always a decision for this age, product and room, never a fixed number. */
export const isHoop = (p?: Pick<Product, 'title' | 'tags'>) => !!p && /(סל|לוח|חישוק|טבעת|מתקן)[^,·]{0,12}כדורסל|כדורסל[^,·]{0,12}(סל|לוח|חישוק|טבעת)|סל קליעה|basketball (hoop|rim|net|board)|\bhoop\b/i.test(p.title + ' ' + p.tags)
export function mountIssues(b: Board, pool: Product[]) {
  const out: string[] = []
  for (const piece of b.pieces) {
    const p = pool.find((x) => x.id === piece.id)
    if (!p) continue
    if (isHoop(p) && !piece.mountCm) out.push('גובה התקנה לפי גיל, מוצר וחדר: ' + p.title)
    else if (piece.mountCm && piece.mountCm >= (b.roomHeight || 240)) out.push('גובה התקנה מעל התקרה: ' + p.title)
  }
  return out
}

export function supplierVerificationMissing(p: Product): string[] {
  if(!p.facts?.sugBy && !p.facts?.dnaVersion)return []
  const f=p.facts||{}
  return [!f.skuId&&'SKU', !f.variantPrice&&'מחיר דגם', !(f.variantSize||f.dimensions||f.width||f.height)&&'מידות דגם', f.availability!=='in'&&'מלאי',f.marketDelivery!=='verified_match'&&'משלוח לישראל', !p.image&&'תמונה', !f.checkedAt&&'תאריך אימות'].filter(Boolean) as string[]
}
export const requiresVerification = (p: Product) => p.status==='pending'&&!!p.facts?.sugBy&&(p.facts?.photoVerified!=='yes'||supplierVerificationMissing(p).length>0||p.facts?.curationState!=='qualified')
export const isHex = (value: string) => /^#[0-9a-f]{6}$/i.test(value)
export function shadeIssues(shades: WallShade[]) {
  const out: string[] = []
  if (shades.length !== 4) out.push('גווני קיר ' + shades.length + '/4')
  if (new Set(shades.map((s) => s.hex.toUpperCase())).size !== shades.length) out.push('גוון קיר שחוזר פעמיים')
  const open = shades.filter((s) => !s.verified || !isHex(s.hex)).length
  if (open) out.push('גווני קיר שלא אומתו: ' + open)
  return out
}
export function wallIssues(b: Board, pool: Product[]) {
  if (!isWallLayout(b.wallLayout)) return ['טיפול קיר מתוך שמונת הטיפולים המאושרים']
  const out: string[] = []
  const onBoard = (re: RegExp) => b.pieces.some((x) => { const p = pool.find((y) => y.id === x.id); return !!p && re.test(p.title + ' ' + p.tags) })
  if (b.wallLayout === 'PD-W02' && !onBoard(/מדבק|sticker|decal/i)) out.push('טיפול הקיר דורש מדבקות בלוח')
  if ((b.wallLayout === 'PD-W03' || b.wallLayout === 'PD-W08') && !onBoard(/טפט|wallpaper/i)) out.push('טיפול הקיר דורש טפט בלוח')
  out.push(...compositionIssues(b))
  if (!b.shades?.length) out.push('גווני קיר 0/4')
  return out
}
export const NO_PICTURES = 'none'
export const compositionKey = (b: Pick<Board, 'wallLayout' | 'composition' | 'compositionSize'>) => [b.wallLayout, b.composition, (b.compositionSize || []).join('x')].join(':')
/** Still open in the central-wall composition: not decided, blocked by the matrix, or conditional and not checked for this exact choice. */
export function compositionIssues(b: Pick<Board, 'wallLayout' | 'composition' | 'compositionSize' | 'compositionReviewed'>): string[] {
  if (!b.composition) return ['קומפוזיציית תמונות לקיר המרכזי']
  if (b.composition === NO_PICTURES || !b.wallLayout) return []
  const found = legalCompositions(b.wallLayout).find((c) => c.id === b.composition)
  if (!found) return ['הקומפוזיציה לא מתאימה לטיפול הקיר']
  return found.status === 'conditional' && b.compositionReviewed !== compositionKey(b) ? ['בדיקת ההתאמה של הקומפוזיציה למקטע הקיר'] : []
}
/** Compositions the approved matrix allows for a treatment (a blocked one is never offered). */
export function legalCompositions(layout: WallLayout) {
  return Object.entries(COMPOSITIONS as Record<string, { name: string; sizes: number[][] }>)
    .map(([id, c]) => ({ id, ...c, status: matrixStatus(layout.replace('PD-', ''), id) as string }))
    .filter((c) => c.status !== 'blocked')
}
export const planDone = (b: Board, item: PlanItem) =>
  !!item.productId && (item.alt ? b.options : b.pieces).some((x) => x.id === item.productId)
export const openPlan = (b: Board) => (b.plan || []).filter((item) => !planDone(b, item))

/** The wall decision as the package fields the customer screens read, so it is never typed again in the admin. */
export function wallDetails(b: Board): Partial<RoomEditorialDetails> {
  // The first shade is the studio's original: if it is not verified, an alternative must not take its place.
  const main = b.shades?.[0]?.verified ? b.shades[0] : undefined
  const rest = (b.shades || []).slice(1).filter((s) => s.verified)
  return {
    ...(b.wallLayout ? { wallLayout: b.wallLayout } : {}),
    ...(b.composition && b.composition !== NO_PICTURES ? { composition: b.composition } : {}),
    ...(b.compositionSize ? { compositionSize: b.compositionSize } : {}),
    ...(main ? { wallName: main.name || main.code || main.hex, wallHex: main.hex, ...(main.code ? { wallCode: main.code, wallSupplier: 'נירלט' } : {}) } : {}),
    ...(main && rest.length ? { wallShadeOptions: rest.slice(0, 3).map((s) => ({ name: s.name || s.code || s.hex, ...(s.code ? { code: s.code } : {}), hex: s.hex })) } : {}),
  }
}
