import { piece, type Board, type Choice, type Workspace } from './model.ts'
import { isWallLayout } from '../utils/paint.ts'

export type ProposalStatus = 'waiting' | 'approved' | 'maybe' | 'rejected'
export type Proposal = {
  id: string; status: ProposalStatus; at: string
  name: string; nameEn: string; story?: string; dnaVersion?:string; partial?:boolean
  world: string; topic: string; age: Board['age']; gender: Board['gender']; style: string; scale?: string; wallLayout?: string; materials?: string[]
  /** Part of the room → real products of the library, the leading one first. */
  items: Record<string, string[]>
  missing: { category: string; name: string }[]
}
export type Run = { visualApproved?: boolean; startedAt: string; endsAt: string; endedAt?: string; why?: string; lastTickAt: string | null; searches: number; found: number; filtered: number; known: number; added: number; lighting: number; collections: number; aiCalls: number }
export type CurationSettings = { hours: number; recurrence: 'once' | 'daily'; ages: Board['age'][]; gender: Board['gender']; maxProducts: number; maxPending: number; maxCollections: number; aiCalls: number; qualityThreshold?: number }
export type ScrapingStatus = { state: 'ok' | 'no_credits' | 'invalid_key' | 'not_configured' | 'unreachable'; remaining?: number; max?: number; renewalDate?: string | null }
export type Curation = {
  status: 'idle' | 'running' | 'paused' | 'stopped' | 'done'
  settings: CurationSettings
  run: Run | null
  runs: Run[]
  proposals: Proposal[]
  log: { at: string; text: string }[]
  blockers: { code: string; text: string; at: string }[]
  current: { topic: string; name: string; age: string } | null
  profile?: {version:string;qualityThreshold:number;sources:{name:string;role:string;status:string}[]}
  assessments?: {productId:string;title:string;image:string;url:string;topic:string;state:string;score:number|null;reasons:string[]}[]
  connections: { aliexpress: boolean; ai: boolean; scraping?: ScrapingStatus }
}
/** Older servers, or an answer that is not the engine's state: nothing is shown instead of a broken screen. */
export const isCuration = (v: unknown): v is Curation => !!v && Array.isArray((v as Curation).proposals) && !!(v as Curation).settings

const WITH_OPTIONS = ['lamp', 'rug', 'art']
/** An approved proposal becomes a draft in the builder: the same record id, nothing typed again, nothing published. */
export function boardFromProposal(p: Proposal, roomWidth: number, usable: (id: string) => boolean): Board {
  const parts = Object.entries(p.items).map(([slot, ids]) => [slot, ids.filter(usable)] as const).filter(([, ids]) => ids.length)
  const options: Choice[] = parts.filter(([slot]) => WITH_OPTIONS.includes(slot)).flatMap(([slot, ids]) =>
    ids.slice(1, 3).map((id, i) => ({ id, approved: false, ...(slot === 'art' ? { quantity: [3, 6][i] } : {}) })))
  return {
    id: p.id, name: p.name, nameEn: p.nameEn, concept: p.story || '', age: p.age, gender: p.gender, scale: p.scale || 'warm-natural',
    pieces: parts.map(([slot, ids], n) => ({ ...piece(ids[0], n), ...(slot === 'art' ? { qty: 2 } : {}) })),
    options, assets: [], base: '', roomWidth, world: p.world, topic: p.topic, style: p.style,
    ...(isWallLayout(p.wallLayout) ? { wallLayout: p.wallLayout } : {}),
    plan: p.missing.map((m) => ({ id: crypto.randomUUID(), name: m.name, category: m.category })),
    createdAt: new Date().toISOString(),
  }
}
/** The same id twice is the same collection: approving again never makes a second one. */
export const withBoard = (doc: Workspace, board: Board): Workspace => (doc.boards.some((b) => b.id === board.id) ? doc : { ...doc, boards: [board, ...doc.boards] })

export const AUDIENCE: Record<string, string> = { boy: 'בנים', girl: 'בנות', unisex: 'ניטרלי' }
export const STYLE_HE: Record<string, string> = { Vintage: 'וינטג׳', Nordic: 'נורדי', Country: 'כפרי', Contemporary: 'עכשווי' }
/** '96.1%' and '4.8' on one scale of five. */
export const stars = (rating: string) => (/%/.test(rating) ? parseFloat(rating) / 20 : parseFloat(rating)) || 0
