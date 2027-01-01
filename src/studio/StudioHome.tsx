import { useEffect, useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import { apiFetch } from '../utils/backend'
import type { StudioItem } from '../pages/StudioPage'
import { PACKAGE_AGE_GROUPS } from '../data/packageCatalog'
import { Engine } from './Engine'
import { StudioPhoto } from './StudioPhoto'
import { useCuration } from './useCuration'
import { AUDIENCE } from './curation'
import { classify, requiresVerification, openPlan, type Board, type Product, type Workspace } from './model'
import { boardCover, boardState } from './StudioViews'
import type { CustomTheme } from '../data/customThemes'

/** A collection of the builder, or a package of the site that has no board in the builder. One list, each from its own single source. */
export type HomePackage = { key: string; name: string; age: string; gender: string; image: string; facts: string; live: boolean; draftKey: string }

/** The studio's working home: what waits for a decision, where the background work stands, and every collection in work. */
export function StudioHome({ items, themes, packages, refresh, openQueue, openBoard, openPackage }: {
  items: StudioItem[]; themes: CustomTheme[]; packages: HomePackage[]; refresh: () => Promise<void>
  openQueue: (q: 'products' | 'collections') => void; openBoard: (id: string) => void; openPackage: (key: string) => void
}) {
  const curation = useCuration(() => void refresh())
  const [doc, set] = useState<Workspace | null>()
  const [query, find] = useState('')
  const [age, ofAge] = useState('')
  useEffect(() => {
    let active = true
    apiFetch<{ workspace: Workspace | null }>('/api/admin/studio/builder').then((r) => { if (active) set(r.workspace ?? null) }).catch(() => { if (active) set(null) })
    return () => { active = false }
  }, [])
  const pool: Product[] = items.filter((x) => x.kind === 'product').map((x) => ({ ...x, ...classify(x), ...doc?.reviews[x.id] }))
  const products = pool.filter((x) => x.status === 'pending'&&!requiresVerification(x))
  const proposals = curation.state?.proposals.filter((x) => x.status === 'waiting') || []
  const q = query.trim().toLowerCase()
  const boards = (doc?.boards || []).map((b) => ({ b, state: boardState(b, themes) }))
  // A board that was sent to the site is the same collection as its package there: it is listed once, as the board.
  const sent = new Set(boards.map(({ b }) => b.draft).filter(Boolean))
  const rest = packages.filter((p) => !sent.has(p.draftKey))
  const fitsBoard = (b: Board) => (!age || b.age === age) && (!q || [b.name, b.nameEn, b.topic, b.world, b.concept].join(' ').toLowerCase().includes(q))
  const fitsPackage = (p: HomePackage) => (!age || p.age === age) && (!q || p.name.toLowerCase().includes(q))
  const row = (key: string, image: string | undefined, name: string, en: string, meta: string, facts: string, click: () => void) => (
    <button key={key} type="button" onClick={click} className="studio-package-row">
      <span className="studio-package-image"><StudioPhoto src={image} alt="" className="h-full w-full object-cover" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-normal">{name} {en && <bdi dir="ltr" lang="en" className="text-[#7E7469]">{en}</bdi>}</span>
        <span className="block text-xs text-[#7E7469]">{meta}</span>
        <span className="mt-1 block text-sm text-[#6B6158]">{facts}</span>
      </span>
      <ChevronLeft className="h-5 w-5 text-[#7E7469]" aria-hidden />
    </button>
  )
  const boardRow = ({ b, state }: typeof boards[number]) => {
    const open = openPlan(b).length
    return row(b.id, boardCover(b, pool), b.name || b.nameEn || 'בלי שם', b.nameEn && b.nameEn !== b.name ? b.nameEn : '', [AUDIENCE[b.gender], b.age, b.topic].filter(Boolean).join(' · '),
      [b.pieces.length + ' פריטים בלוח', b.assets.filter((a) => a.kind === 'render').length + ' הדמיות', state === 'draft' ? 'ממתינה לפרסום' : '', open ? 'חסרים ' + open : ''].filter(Boolean).join(' · '), () => openBoard(b.id))
  }
  const packageRow = (p: HomePackage) => row(p.key, p.image, p.name, '', [AUDIENCE[p.gender], p.age].join(' · '), p.facts, () => openPackage(p.key))
  const working = [...boards.filter((x) => x.state !== 'live' && fitsBoard(x.b)).map(boardRow), ...rest.filter((p) => !p.live && fitsPackage(p)).map(packageRow)]
  const live = [...boards.filter((x) => x.state === 'live' && fitsBoard(x.b)).map(boardRow), ...rest.filter((p) => p.live && fitsPackage(p)).map(packageRow)]
  return (
    <>
      <h3 className="studio-section-title">הצעות לאישור</h3>
      <div className="st-home-queues">
        <button type="button" onClick={() => openQueue('products')} data-queue="products">
          <span className="st-thumbs">{products.slice(0, 3).map((x) => <StudioPhoto key={x.id} src={x.image} alt="" />)}</span>
          <b>{products.length}</b> מוצרים לאישור
          {products.some((x) => x.category === 'מנורה') && <small>מהם {products.filter((x) => x.category === 'מנורה').length} גופי תאורה</small>}
        </button>
        <button type="button" onClick={() => openQueue('collections')} data-queue="collections">
          <span className="st-thumbs">{proposals.slice(0, 3).map((x) => <StudioPhoto key={x.id} src={Object.values(x.items).flat().map((id) => pool.find((y) => y.id === id && y.status !== 'rejected')?.image).find(Boolean)} alt="" />)}</span>
          <b>{proposals.length}</b> קולקציות לאישור
          {proposals[0] && <small>{proposals[0].name}</small>}
        </button>
      </div>
      {curation.state && <div className="db st st-home-engine"><Engine state={curation.state} busy={curation.busy} error={curation.error} send={curation.send} /></div>}
      <div className="st-home-find">
        <input aria-label="חיפוש חבילה" className="studio-field" value={query} onChange={(e) => find(e.target.value)} placeholder="חיפוש חבילה" />
        <select aria-label="גיל" className="studio-field" value={age} onChange={(e) => ofAge(e.target.value)}><option value="">כל הגילאים</option>{PACKAGE_AGE_GROUPS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</select>
      </div>
      <h3 className="studio-section-title">חבילות בעבודה · {working.length}</h3>
      <div className="studio-package-list">{working.length ? working : <p className="p-4 text-sm">{q || age ? 'לא נמצאו חבילות בעבודה שמתאימות לחיפוש.' : 'עדיין אין חבילה בעבודה.'}</p>}</div>
      {!!live.length && <><h3 className="studio-section-title">קולקציות שפורסמו · {live.length}</h3><div className="studio-package-list" data-live>{live}</div></>}
    </>
  )
}
