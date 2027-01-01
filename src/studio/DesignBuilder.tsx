import { generationJob, generationReady, type QueueStatus } from './generationQueue'
import { defaults, type Preferences } from './StudioSetup'
import { apiFetch } from '../utils/backend'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowRight, FolderHeart, LayoutGrid, Sparkles, Undo2, Redo2, Wand2, Wrench } from 'lucide-react'
import { useData } from '../contexts/DataContext'
import { PACKAGE_AGE_GROUPS, CATALOG_GENDERS, allCatalogThemeNames, allEnglishNames } from '../data/packageCatalog'
import type { StudioItem } from '../pages/StudioPage'
import { blank, classify, nameApproved, nameKey, type Board, type Workspace } from './model'
import { useWorkspace } from './useWorkspace'
import { Intake, type Add } from './Intake'
import { Proposals } from './Proposals'
import { Directions } from './Directions'
import { Engine } from './Engine'
import { useCuration } from './useCuration'
import { Canvas, PieceTools } from './Canvas'
import { Items } from './Items'
import { Options, Production } from './Production'
import { WallPanel } from './WallPanel'
import { PlanPanel, Stages } from './CollectionPlan'
import { Inspiration, Moodboard, Palette, boardProducts } from './Moodboard.tsx'
import { materialCatalogue, moodContent, renderBlockers } from './moodboard.ts'
import { snapshotMoodboard } from './moodArt'
import { Collections, Control, MaterialLibrary, Suppliers, WallLibrary } from './StudioViews'
import { STYLES, WORLDS } from './worlds'
import { WOODLAND, woodlandBoard } from './collectionPlans'

export function DesignBuilder({
  preferences = defaults, firstTab = 2, openKey = '', queue = 'products', fresh = false,
  items,
  add,
  refresh,
  close,
  patch,
}: {
  preferences?: Preferences
  firstTab?: number
  /** A package key or board id from the admin: opens that collection straight away. */
  openKey?: string
  /** Which approval queue opens first. */
  queue?: 'products' | 'collections'
  /** "New package" on the home page: one new draft, here. */
  fresh?: boolean
  items: StudioItem[]
  add: Add
  patch: (id: string, v: Partial<StudioItem>) => Promise<void>
  refresh: () => Promise<void>
  close: () => void
}) {
  const { doc, error, saving, change, retry, conflict, reload, undo, canUndo, redo, canRedo } = useWorkspace(refresh, preferences.width)
  const { colorScales, customThemes, uploadImage } = useData()
  const curation = useCuration(() => void refresh())
  const [line, setLine] = useState(queue)
  const made = useRef(false)
  // Alternatives (3) and production (4) are parts of the create page: they open it at the right place.
  const [tab, setTab] = useState(firstTab === 3 || firstTab === 4 ? 2 : firstTab)
  const [id, select] = useState('')
  const [marked, mark] = useState('')
  const [tools, showTools] = useState(false)
  const jump = (target: string) => requestAnimationFrame(() => document.getElementById(target)?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
  function open(to: number, target = '') {
    setTab(to === 3 || to === 4 ? 2 : to)
    showTools(false)
    notify('')
    const place = target || (to === 3 ? 'db-mix' : to === 4 ? 'db-render' : '')
    if (place) jump(place)
    else window.scrollTo(0, 0)
  }
  const [versions,setVersions]=useState<{at:string;revision:string;workspace:Workspace}[]|null>(null)
  const [collection,setCollection]=useState(false)
  const [scales,selectScales]=useState<string[]>([])
  const [busy, wait] = useState(false)
  const [notice, notify] = useState('')
  const [names, setNames] = useState<{ he: string; en: string; description: string }[]>([])
  useEffect(() => {
    if (!fresh || !doc || made.current) return
    made.current = true
    const next = { ...blank(), roomWidth: preferences.width }
    change({ ...doc, boards: [next, ...doc.boards] })
    select(next.id)
  }, [fresh, doc, change, preferences.width])
  const warning = error && (
    <div role="alert">
      {error}{' '}
      {conflict ? (
        <button
          onClick={() => {
            if (confirm('למחוק שינויים מקומיים שלא נשמרו ולטעון את הגרסה מהשרת?')) reload()
          }}
        >
          טעינה מהשרת
        </button>
      ) : (
        <button onClick={retry}>ניסיון נוסף</button>
      )}
    </div>
  )
  if (!doc)
    return (
      <div className="db">
        <button onClick={close}>חזרה לסטודיו</button>
        {warning || 'טוען את הסטודיו…'}
      </div>
    )
  const b = doc.boards.find((x) => x.id === id) ?? (openKey ? doc.boards.find((x) => !id && (x.id === openKey || x.draft === openKey)) : undefined) ?? doc.boards[0]
  // The defaults fill a field that an older saved review does not have: every part of the page reads the same product.
  const pool = items.filter((x) => x.kind === 'product').map((x) => ({ ...x, ...classify(x), ...doc.reviews[x.id] }))
  const preferred = preferences.suppliers.toLowerCase().split(',').map(s=>s.trim()).filter(Boolean)
  if(preferred.length){
    const priority=(supplier:string)=>Number(preferred.some(s=>supplier?.toLowerCase().includes(s)))
    pool.sort((a,b)=>priority(b.supplier)-priority(a.supplier))
  }
  function update(v: Partial<Board>) {
    if (!doc) return
    if(('topic' in v&&v.topic!==b.topic||'world' in v&&v.world!==b.world) && (b.topic||b.concept) && (b.nameEn||b.name!=='חדר חדש')){
      if(!confirm('שינוי עולם או נושא ישנה את הקונספט של הטיוטה ואת אישור השם. להמשיך?'))return
      if(b.draft){notify('הקולקציה כבר הועברה לחבילה. יש לשכפל לגרסה חדשה לפני שינוי נושא.');return}
      v={...v,name:'טיוטת קולקציה',nameEn:undefined,nameApproved:undefined,concept:'',moodboard:undefined,moodImage:undefined}
      setNames([])
    }

    const invalidate =
      v.scale ||
      v.base || v.roomHeight || v.roomWidth || v.concept !== undefined || v.wallMode || v.wallFinish || 'wallLayout' in v || 'cornice' in v || (v.shades && v.shades[0]?.hex !== b.shades?.[0]?.hex) ||
      v.pieces?.some(
        (p, i) =>
          p.id !== b.pieces[i]?.id || p.qty !== b.pieces[i]?.qty || p.w !== b.pieces[i]?.w || p.x !== b.pieces[i]?.x || p.y !== b.pieces[i]?.y || p.mountCm !== b.pieces[i]?.mountCm,
      ) ||
      (v.pieces && v.pieces.length !== b.pieces.length) || moodContent({ ...b, ...v }) !== moodContent(b)
    const assets = invalidate ? b.assets.map((x) => ({ ...x, approved: false })) : b.assets
    const materials = v.materials ? materialCatalogue(doc.materials, ...doc.boards.map((x) => x.materials), v.materials) : doc.materials
    change({ ...doc, ...(materials ? { materials } : {}), boards: doc.boards.map((x) => (x === b ? { ...b, assets, ...v } : x)) }, !v.draft)
  }
  async function run(f: () => Promise<void>) {
    wait(true)
    notify('')
    try {
      await f()
    } catch (e) {
      notify(String(e))
    } finally {
      wait(false)
    }
  }
  function create(copy: boolean) {
    if (!doc) return
    const next = {...blank(), roomWidth:preferences.width}
    if (copy) Object.assign(next, { ...b, id: next.id, name: b.name + ' · גרסה נוספת', nameApproved: undefined, moodboard: undefined, moodImage: undefined, assets: [], draft: undefined, draftAt: undefined, createdAt: next.createdAt })
    change({ ...doc, boards: [next, ...doc.boards] })
    select(next.id)
    open(2)
  }
  function batch(){
    if(!doc||b.scale!=='warm-natural'||!b.assets.some(a=>a.kind==='render'&&a.approved))return
    const collectionId=b.collectionId||b.id
    const targets=colorScales.filter(s=>scales.includes(s.id)&&s.id!==b.scale&&!doc.boards.some(x=>x.collectionId===collectionId&&x.scale===s.id))
    const next=targets.map(scale=>{
      const used=new Set<string>()
      const pieces=b.pieces.flatMap(p=>{
        const original=pool.find(x=>x.id===p.id)
        if(!original)return []
        const candidate=pool.find(x=>x.category===original.category&&x.status==='approved'&&!used.has(x.id)&&x.colorTags?.split(',').map(v=>v.trim().toLowerCase()).some(v=>v===scale.id||v===scale.name.toLowerCase()))
        // Keep only explicitly neutral/locked products. Colour-dependent
        // products without a recorded real variant stay missing for review.
        const chosen=p.locked||original.colorTags?.split(',').map(v=>v.trim()).includes('ניטרלי')?original:candidate
        if(!chosen)return []
        used.add(chosen.id);return [{...p,id:chosen.id}]
      })
      return {...blank(),collectionId,name:b.name+' · '+scale.name,nameEn:b.nameEn,age:b.age,gender:b.gender,scale:scale.id,base:b.base,roomWidth:b.roomWidth,roomHeight:b.roomHeight,wallMode:b.wallMode,wallFinish:b.wallFinish,wallLayout:b.wallLayout,composition:b.composition,compositionSize:b.compositionSize,compositionReviewed:b.compositionReviewed,materials:b.materials,cornice:b.cornice,concept:b.concept,world:b.world,topic:b.topic,style:b.style,inspiration:b.inspiration,pieces,assets:[],options:[]}
    })
    if(next.length){change({...doc,boards:[...next,...doc.boards.map(x=>x.id===b.id?{...x,collectionId}:x)]});select(next[0].id);notify('נוצרו '+next.length+' גרסאות בתור העבודה. פריטים בלי וריאציה מאומתת לא הועתקו.');setCollection(false);selectScales([])}
  }
  async function enqueueCollection(){
    if(!doc||!b.collectionId)return
    const boards=doc.boards.filter(x=>x.collectionId===b.collectionId&&!x.draft&&!x.assets.some(a=>a.kind==='render'&&a.approved)&&generationReady(x,pool,x.base)&&!renderBlockers(x).length).slice(0,6)
    if(!boards.length){notify('אין לוחות בקולקציה שמוכנים להפקה. לכל גרסה צריך מוצרים מאושרים, תמונת חדר, טיפול קיר, גוון ומודבורד מאושר.');return}
    const status=await apiFetch<QueueStatus>('/api/admin/studio/queue')
    const cost=status.estimatedUsd*boards.length
    if(!confirm('לשלוח '+boards.length+' לוחות מוכנים לתור הרקע? אומדן כולל $'+cost.toFixed(2)+' USD. רק הדמיות ראשיות; זוויות וטיזרים אחרי אישור.'))return
    const jobs=[]
    // Every colour version gets its own moodboard picture, drawn from its own choices.
    for(const board of boards){
      const {image}=await snapshotMoodboard(board,boardProducts(board,pool),(f)=>uploadImage(f,'package-gallery'))
      jobs.push(await generationJob(board,pool,colorScales.find(s=>s.id===board.scale),'render',board.base,'',1,image))
    }
    await apiFetch('/api/admin/studio/queue',{body:{jobs,confirmed:true,maxEstimatedUsd:cost}})
    notify(boards.length+' לוחות נשלחו לתור ההפקה השמור בשרת.')
  }
  const openBoard = (boardId: string, to = 2) => { select(boardId); open(to) }
  const nav = [
    [2, 'יצירה', Wand2],
    [5, 'הקולקציות שלי', FolderHeart],
    [0, 'הצעות AI', Sparkles],
    [1, 'ספרייה', LayoutGrid],
  ] as const
  const extra = [[8, 'ספריית טיפולי קיר'], [9, 'חומרים וטקסטורות'], [6, 'מקורות וספקים'], [7, 'הפקה ובקרה']] as const
  const inTools = extra.some(([n]) => n === tab)
  const scale = colorScales.find((x) => x.id === b.scale)
  const products = pool.filter((x) => x.status === 'pending').length
  const proposals = curation.state?.proposals.filter((x) => x.status === 'waiting').length || 0
  const waiting = products + proposals
  return (
    <main className="db st">
      <header className="st-top">
        <button className="st-back" disabled={busy || saving} onClick={close}><ArrowRight size={18} aria-hidden />סטודיו</button>
        <img src="/assets/logo-designed-to-grow.png" alt="Petite Dreams" />
        <nav aria-label="כלי עיצוב">
          {nav.map(([n, label, Icon]) => (
            <button key={n} aria-pressed={tab === n && !tools} onClick={() => open(n)}>
              <Icon aria-hidden size={19} strokeWidth={1.5} />{label}{n === 0 && waiting > 0 && <i aria-hidden>{waiting}</i>}
            </button>
          ))}
          <button aria-pressed={tools || inTools} aria-expanded={tools} onClick={() => showTools(!tools)}><Wrench aria-hidden size={19} strokeWidth={1.5} />כלי סטודיו</button>
        </nav>
        <button className="st-undo" disabled={!canUndo || busy} onClick={undo}><Undo2 size={16} aria-hidden />ביטול</button>
        <button className="st-undo" disabled={!canRedo || busy} onClick={redo}><Redo2 size={16} aria-hidden />ביצוע מחדש</button>
      </header>
      {tools && (
        <div className="st-toolmenu" role="group" aria-label="כלי הסטודיו">
          {extra.map(([n, label]) => <button key={n} aria-pressed={tab === n} onClick={() => open(n)}>{label}</button>)}
          <button disabled={saving||busy||conflict} onClick={()=>{showTools(false);if(versions)setVersions(null);else void run(async()=>{const result=await apiFetch<{entries:typeof versions}>('/api/admin/studio/history');setVersions(Array.isArray(result.entries)?result.entries:[])})}}>היסטוריית גרסאות</button>
        </div>
      )}
      <p role="status" className="st-status">{busy ? 'בעבודה…' : error ? 'הסנכרון נעצר' : saving ? 'שומר שינויים…' : 'מסונכרן'} · {pool.filter((x) => x.status === 'approved').length} מוצרים מאושרים</p>
      {warning}
      {notice && <p role="alert">{notice}</p>}

      {versions&&<section className="db-block db-panel"><h3>גרסאות שמורות בשרת</h3>{versions.length===0&&<p>אין גרסאות קודמות עדיין.</p>}{versions.map(v=><div className="db-row" key={v.revision}><span>{new Date(v.at).toLocaleString('he-IL')} · {v.workspace.boards.length} לוחות</span><button disabled={saving||busy||conflict} onClick={()=>{if(confirm('לשחזר את לוחות העבודה בלבד לגרסה זו? השחזור לא משנה חבילות שנרכשו.')){change({...v.workspace,boards:v.workspace.boards.map(x=>({...x,draft:doc.boards.find(y=>y.id===x.id)?.draft||x.draft}))});setVersions(null)}}}>שחזור</button></div>)}</section>}
      <fieldset disabled={busy || conflict}>
        {tab === 5 ? <Collections doc={doc} pool={pool} openBoard={openBoard} themes={customThemes} />
        : tab === 6 ? <Suppliers pool={pool} />
        : tab === 7 ? <Control doc={doc} pool={pool} openBoard={openBoard} />
        : tab === 8 ? <WallLibrary />
        : tab === 9 ? <MaterialLibrary materials={materialCatalogue(doc.materials, ...doc.boards.map((x) => x.materials))} boards={doc.boards} />
        : tab < 2 ? (
          <>
          {tab === 0 && curation.state && (
            <div className="st-queues" role="group" aria-label="הצעות לאישור">
              <button aria-pressed={line === 'products'} onClick={() => setLine('products')}>מוצרים לאישור <b>{products}</b></button>
              <button aria-pressed={line === 'collections'} onClick={() => setLine('collections')}>קולקציות לאישור <b>{proposals}</b></button>
            </div>
          )}
          {tab === 0 && curation.state && line === 'collections' ? <Proposals state={curation.state} busy={curation.busy || saving} send={curation.send} pool={pool} doc={doc} change={change} roomWidth={preferences.width} openBoard={openBoard} />
          : <Intake refresh={refresh} rules={preferences.rules} minRating={preferences.minRating} key={tab} library={tab === 1} pool={pool} doc={doc} change={change} add={add} patch={patch} saving={saving} saveError={error} retrySave={retry} />}
          {tab === 0 && curation.state && <Engine state={curation.state} busy={curation.busy} error={curation.error} send={curation.send} />}
          </>
        ) : (
          <>
            <div className="st-hello"><p dir="ltr">Petite Dreams Design Builder</p><h2>בואי ניצור קולקציה</h2></div>
            <div className="db-row db-boards">
              <select aria-label="בחירת לוח" value={b.id} onChange={(e) => { select(e.target.value); mark('') }}>
                {doc.boards.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
              <button onClick={() => create(false)}>+ קנבס חדש</button>
              <button onClick={() => create(true)}>שכפול</button>
              {!doc.boards.some((x) => x.name === WOODLAND && x.plan) && (
                <button onClick={() => {
                  const next = woodlandBoard()
                  change({ ...doc, boards: [next, ...doc.boards] })
                  openBoard(next.id)
                }}>טיוטת Enchanted Woodland</button>
              )}
            </div>
            {b.draft && <p>הקולקציה הועברה לאתר כטיוטה. שינויים נוספים כאן נשארים בסטודיו.</p>}
            <Stages b={b} pool={pool} open={open} />

            <section className="st-direction" id="db-direction" key={'direction' + b.id} aria-label="הכיוון העיצובי">
              <h3>הכיוון העיצובי</h3>
              <div className="st-fields">
                <label>
                  גיל
                  <select value={b.age} onChange={(e) => update({ age: e.target.value as Board['age'] })}>
                    {PACKAGE_AGE_GROUPS.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  עולם תוכן
                  <select value={b.world || ''} onChange={(e) => update({ world: e.target.value || undefined, topic: undefined })}>
                    <option value="">לא נבחר</option>
                    {Object.keys(WORLDS).map((w) => <option key={w}>{w}</option>)}
                  </select>
                </label>
                <label>
                  נושא
                  <input list="db-topics" placeholder="בחירה או נושא חדש" value={b.topic || ''} onChange={(e) => update({ topic: e.target.value || undefined })} />
                  <datalist id="db-topics">{(b.world ? WORLDS[b.world] || [] : Object.values(WORLDS).flat()).map((t) => <option key={t} value={t} />)}</datalist>
                </label>
                <label>
                  למי החדר?
                  <select value={b.gender} onChange={(e) => update({ gender: e.target.value as Board['gender'] })}>
                    {CATALOG_GENDERS.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  סגנון
                  <input list="db-styles" placeholder="בחירה או סגנון חדש" value={b.style || ''} onChange={(e) => update({ style: e.target.value || undefined })} />
                  <datalist id="db-styles">{STYLES.map((x) => <option key={x} value={x} />)}</datalist>
                </label>
              </div>
              <Directions b={b} update={update} />
              <div className="st-families" role="group" aria-label="משפחת צבעים">
                <strong>משפחת גוונים</strong>
                <div>
                  {colorScales.map((x) => (
                    <button key={x.id} aria-pressed={b.scale === x.id} onClick={() => update({ scale: x.id, ...(!b.palette?.length?{palette:x.colors.slice(0,6).map(c=>({name:c.name,hex:c.hex,from:'scale'}))}:{}) })}>
                      <i style={{ '--a': x.colors[0]?.hex, '--b': x.colors[2]?.hex || x.colors[1]?.hex } as CSSProperties} />{x.name}
                    </button>
                  ))}
                </div>
                {scale && <div className="st-strip" aria-label={'גווני ' + scale.name}>{scale.colors.slice(0, 6).map((c) => <span key={c.hex} style={{ background: c.hex }} title={c.name} />)}</div>}
              </div>
              <div className="st-names" data-name-suggestions>
                <div className="st-fields two">
                <label>
                  שם הקולקציה באנגלית
                  <input dir="ltr" lang="en" placeholder="Game On" value={b.nameEn || ''} onChange={(e) => update({ nameEn: e.target.value })} />
                </label>
                <label>
                  שם הקולקציה בעברית
                  <input value={b.name} onChange={(e) => update({ name: e.target.value })} />
                </label>
                </div>
                <label>
                  הסיפור של הקולקציה
                  <input value={b.concept} onChange={(e) => update({ concept: e.target.value })} />
                </label>
              <div className="db-row">
                <button
                  disabled={busy || (!b.concept.trim() && !b.topic && !b.pieces.length)}
                  onClick={() =>
                    run(async () => {
                      if (!confirm('לבקש הצעות לשם ולתיאור ממנוע ה־AI? ייתכן חיוב לפי שימוש.')) return
                      const scale = colorScales.find((s) => s.id === b.scale)
                      const result = await apiFetch<{ names: typeof names }>('/api/admin/studio/names', {
                        body: {
                          concept: [b.concept, b.world, b.topic, b.style].filter(Boolean).join(' · '),
                          age: b.age,
                          audience: b.gender,
                          colors: scale?.name || '',
                          taken: [...new Set([...allCatalogThemeNames(), ...allEnglishNames(), ...doc.boards.filter((x) => x.id !== b.id).flatMap((x) => [x.name, x.nameEn || ''])])].filter((n) => n && n !== b.name && n !== b.nameEn),
                          items: b.pieces.map((x) => pool.find((p) => p.id === x.id)?.title || '').filter(Boolean),
                        },
                      })
                      setNames(result.names || [])
                      if (!result.names?.length) notify('לא התקבלו הצעות חדשות. אפשר לנסות שוב או לכתוב שם ידנית.')
                    })
                  }
                >
                  הצעות לשם ולתיאור
                </button>
                <span data-name-state={nameApproved(b) ? 'approved' : 'open'}>
                  <strong>{b.name}</strong> <bdi dir="ltr" lang="en">{b.nameEn}</bdi> · {nameApproved(b) ? 'השם אושר' : b.nameEn?.trim() ? 'ממתין לאישור הסטודיו' : 'חסר שם באנגלית'}
                </span>
                {!nameApproved(b) && (
                  <button disabled={!b.name.trim() || !b.nameEn?.trim()} onClick={() => update({ nameApproved: nameKey(b) })}>
                    אישור שם הקולקציה
                  </button>
                )}
              </div>
              <div className="st-name-grid">{names.map((n) => (
                <div key={n.he}>
                  <button
                    onClick={() => {
                      update({ name: n.he, nameEn: n.en, nameApproved: undefined, concept: b.concept.trim() ? b.concept : n.description })
                      setNames([])
                    }}
                  >
                    <strong>{n.he}</strong> <bdi dir="ltr">{n.en}</bdi><small>{n.description}</small>
                  </button>
                </div>
              ))}</div>
              </div>
              <Inspiration b={b} update={update} />
            </section>

            <div className="st-title"><small>הקולקציה שלך</small><strong dir="auto">{b.nameEn?.trim() || b.name}</strong><span>{[b.topic, b.style, 'גיל ' + b.age, b.pieces.length + ' פריטים'].filter(Boolean).join(' · ')}</span></div>
            <div className="st-work">
              <Items key={'items' + b.id} b={b} pool={pool} update={update} id={marked} select={mark} showAlternatives={() => jump('db-item')} />
              <Moodboard key={'mood' + b.id} b={b} pool={pool} update={update} id={marked} select={mark} toRender={() => jump('db-render')} arrange={<Canvas b={b} pool={pool} update={update} id={marked} select={mark} />} />
            </div>
            {b.pieces.some((p) => p.id === marked) && (
              <section className="st-card" id="db-item" aria-label="הפריט המסומן">
                <PieceTools b={b} pool={pool} update={update} id={marked} select={mark} />
              </section>
            )}
            <PlanPanel key={'plan' + b.id} b={b} pool={pool} update={update} add={add} />
            <Palette key={'palette' + b.id} b={b} pool={pool} update={update} catalogue={materialCatalogue(doc.materials, ...doc.boards.map((x) => x.materials))} />
            <section className="st-card" id="db-mix" aria-label="Mix & Match"><Options b={b} pool={pool} update={update} /></section>
            <WallPanel key={'wall' + b.id} b={b} update={update} />
            <Production key={b.id} ready={!saving && !error} busy={busy} run={run} b={b} pool={pool} update={update} />
            <section className="st-card" id="db-versions" aria-label="גרסאות צבע">
              <div className="st-head"><h3>אותה קולקציה, צבעוניות אחרת</h3><button onClick={()=>setCollection(!collection)} aria-expanded={collection}>יצירת גרסאות צבע</button></div>
            {collection&&<section className="db-panel db-block"><h3>גרסאות צבע מתור העבודה</h3><p>תחילה יש לאשר את גרסת האב החמה. כל לוח חדש כולל רק וריאציות מוצר שתויגו בפועל למשפחת הצבע, ופריטים נעולים או ניטרליים. ההדמיות והטיזרים ממתינים לאישור נפרד.</p>{colorScales.filter(s=>s.id!==b.scale).map(s=><label key={s.id} className="db-check"><input type="checkbox" checked={scales.includes(s.id)} onChange={e=>selectScales(old=>e.target.checked?[...old,s.id]:old.filter(x=>x!==s.id))}/>{s.name}</label>)}<button className="dark" disabled={!scales.length||b.scale!=='warm-natural'||!b.assets.some(a=>a.kind==='render'&&a.approved)} onClick={batch}>יצירת לוחות בתור</button></section>}
            {b.collectionId&&<div className="db-row"><p>קולקציה · {doc.boards.filter(x=>x.collectionId===b.collectionId).length} גרסאות · {doc.boards.filter(x=>x.collectionId===b.collectionId&&x.draft).length} טיוטות</p><button disabled={saving||busy||!!error} onClick={()=>run(enqueueCollection)}>הפקת הלוחות המוכנים ברקע</button></div>}
            </section>
          </>
        )}
      </fieldset>
    </main>
  )
}
