import { generationJob, generationReady, type QueueStatus } from './generationQueue'
import { defaults, type Preferences } from './StudioSetup'
import { apiFetch } from '../utils/backend'
import { useState } from 'react'
import { ArrowRight, Undo2, Layers, LayoutGrid, PanelsTopLeft, Shuffle, Send } from 'lucide-react'
import { useData } from '../contexts/DataContext'
import { PACKAGE_AGE_GROUPS, CATALOG_GENDERS, allCatalogThemeNames, allEnglishNames } from '../data/packageCatalog'
import type { StudioItem } from '../pages/StudioPage'
import { blank, classify, nameApproved, nameKey, wallModes, wallFinishes, type Board, type WallMode, type WallFinish, type Workspace } from './model'
import { useWorkspace } from './useWorkspace'
import { Intake, type Add } from './Intake'
import { Canvas } from './Canvas'
import { Options, Production } from './Production'
import { WallPanel } from './WallPanel'
import { PlanPanel, Stages } from './CollectionPlan'
import { Moodboard } from './Moodboard'
import { Collections, Control, Suppliers } from './StudioViews'
import { STYLES, WORLDS } from './worlds'
import { WOODLAND, woodlandBoard } from './collectionPlans'

export function DesignBuilder({
  preferences = defaults, firstTab = 0,
  items,
  add,
  refresh,
  close,
  patch,
}: {
  preferences?: Preferences
  firstTab?: number
  items: StudioItem[]
  add: Add
  patch: (id: string, v: Partial<StudioItem>) => Promise<void>
  refresh: () => Promise<void>
  close: () => void
}) {
  const { doc, error, saving, change, retry, conflict, reload, undo, canUndo } = useWorkspace(refresh, preferences.width)
  const { colorScales, customThemes } = useData()
  const [tab, open] = useState(firstTab)
  const [id, select] = useState('')
  const [versions,setVersions]=useState<{at:string;revision:string;workspace:Workspace}[]|null>(null)
  const [collection,setCollection]=useState(false)
  const [scales,selectScales]=useState<string[]>([])
  const [busy, wait] = useState(false)
  const [notice, notify] = useState('')
  const [names, setNames] = useState<{ he: string; en: string; description: string }[]>([])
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
  const b = doc.boards.find((x) => x.id === id) ?? doc.boards[0]
  const pool = items.filter((x) => x.kind === 'product').map((x) => ({ ...x, ...(doc.reviews[x.id] ?? classify(x)) }))
  const preferred = preferences.suppliers.toLowerCase().split(',').map(s=>s.trim()).filter(Boolean)
  if(preferred.length){
    const priority=(supplier:string)=>Number(preferred.some(s=>supplier?.toLowerCase().includes(s)))
    pool.sort((a,b)=>priority(b.supplier)-priority(a.supplier))
  }
  function update(v: Partial<Board>) {
    if (!doc) return
    const invalidate =
      v.scale ||
      v.base || v.roomHeight || v.roomWidth || v.concept !== undefined || v.wallMode || v.wallFinish || 'wallLayout' in v || 'cornice' in v || (v.shades && v.shades[0]?.hex !== b.shades?.[0]?.hex) ||
      v.pieces?.some(
        (p, i) =>
          p.id !== b.pieces[i]?.id || p.qty !== b.pieces[i]?.qty || p.w !== b.pieces[i]?.w || p.x !== b.pieces[i]?.x || p.y !== b.pieces[i]?.y || p.mountCm !== b.pieces[i]?.mountCm,
      ) ||
      (v.pieces && v.pieces.length !== b.pieces.length)
    const assets = invalidate ? b.assets.map((x) => ({ ...x, approved: false })) : b.assets
    change({ ...doc, boards: doc.boards.map((x) => (x === b ? { ...b, assets, ...v } : x)) }, !v.draft)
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
    if (copy) Object.assign(next, { ...b, id: next.id, name: b.name + ' · גרסה נוספת', nameApproved: undefined, moodboard: undefined, assets: [], draft: undefined, draftAt: undefined, createdAt: next.createdAt })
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
      return {...blank(),collectionId,name:b.name+' · '+scale.name,nameEn:b.nameEn,age:b.age,gender:b.gender,scale:scale.id,base:b.base,roomWidth:b.roomWidth,roomHeight:b.roomHeight,wallMode:b.wallMode,wallFinish:b.wallFinish,wallLayout:b.wallLayout,composition:b.composition,compositionSize:b.compositionSize,cornice:b.cornice,concept:b.concept,world:b.world,topic:b.topic,style:b.style,inspiration:b.inspiration,pieces,assets:[],options:[]}
    })
    if(next.length){change({...doc,boards:[...next,...doc.boards.map(x=>x.id===b.id?{...x,collectionId}:x)]});select(next[0].id);notify('נוצרו '+next.length+' גרסאות בתור העבודה. פריטים בלי וריאציה מאומתת לא הועתקו.');setCollection(false);selectScales([])}
  }
  async function enqueueCollection(){
    if(!doc||!b.collectionId)return
    const boards=doc.boards.filter(x=>x.collectionId===b.collectionId&&!x.draft&&!x.assets.some(a=>a.kind==='render'&&a.approved)&&generationReady(x,pool,x.base)).slice(0,6)
    if(!boards.length){notify('אין לוחות בקולקציה שמוכנים להפקה — יש לאשר מוצרים ותמונת מקור.');return}
    const status=await apiFetch<QueueStatus>('/api/admin/studio/queue')
    const cost=status.estimatedUsd*boards.length
    if(!confirm('לשלוח '+boards.length+' לוחות מוכנים לתור הרקע? אומדן כולל $'+cost.toFixed(2)+' USD. רק הדמיות ראשיות; זוויות וטיזרים אחרי אישור.'))return
    const jobs=[]
    for(const board of boards)jobs.push(await generationJob(board,pool,colorScales.find(s=>s.id===board.scale),'render',board.base))
    await apiFetch('/api/admin/studio/queue',{body:{jobs,confirmed:true,maxEstimatedUsd:cost}})
    notify(boards.length+' לוחות נשלחו לתור ההפקה השמור בשרת.')
  }
  const openBoard = (boardId: string, to = 2) => { select(boardId); open(to); window.scrollTo(0, 0) }
  const tabs = [['סינון',Layers],['ספרייה',LayoutGrid],['לוח עיצוב',PanelsTopLeft],['חלופות',Shuffle],['הפקה',Send]] as const
  return (
    <main className="db">
      <div className="db-top">
        <button disabled={busy || saving} onClick={close}>
          <ArrowRight size={18} />
          סטודיו
        </button>
        <h2 dir="ltr">Design Builder</h2>
        <button disabled={!canUndo || busy} onClick={undo}>
          <Undo2 size={16} />
          ביטול
        </button>
      </div>
      <div className="db-status-line"><p role="status">
        {busy ? 'בעבודה…' : error ? 'הסנכרון נעצר' : saving ? 'שומר שינויים…' : 'מסונכרן'} ·{' '}
        {pool.filter((x) => x.status === 'approved').length} מוצרים מאושרים
      </p>      <button className="db-history-toggle" disabled={saving||busy||conflict} onClick={()=>versions?setVersions(null):run(async()=>{const result=await apiFetch<{entries:typeof versions}>('/api/admin/studio/history');setVersions(Array.isArray(result.entries)?result.entries:[])})}>היסטוריית גרסאות</button></div>
      {warning}
      {notice && <p role="alert">{notice}</p>}

      {versions&&<section className="db-block db-panel"><h3>גרסאות שמורות בשרת</h3>{versions.length===0&&<p>אין גרסאות קודמות עדיין.</p>}{versions.map(v=><div className="db-row" key={v.revision}><span>{new Date(v.at).toLocaleString('he-IL')} · {v.workspace.boards.length} לוחות</span><button disabled={saving||busy||conflict} onClick={()=>{if(confirm('לשחזר את לוחות העבודה בלבד לגרסה זו? השחזור לא משנה חבילות שנרכשו.')){change({...v.workspace,boards:v.workspace.boards.map(x=>({...x,draft:doc.boards.find(y=>y.id===x.id)?.draft||x.draft}))});setVersions(null)}}}>שחזור</button></div>)}</section>}
      <fieldset disabled={busy || conflict}>
        <nav aria-label="כלי עיצוב">
          {tabs.map(([t, Icon], i) => (
            <button
              key={t}
              aria-pressed={i === tab}
              onClick={() => {
                window.scrollTo(0,0)
                open(i)
                notify('')
              }}
            >
              <Icon aria-hidden size={20} strokeWidth={1.5}/>
              {t}
            </button>
          ))}
        </nav>
        <nav className="db-manage" aria-label="ניהול הסטודיו">
          {(['הקולקציות שלי', 'מקורות וספקים', 'הפקה ובקרה'] as const).map((t, i) => (
            <button key={t} aria-pressed={tab === 5 + i} onClick={() => { window.scrollTo(0, 0); open(5 + i); notify('') }}>{t}</button>
          ))}
        </nav>
        {tab === 5 ? <Collections doc={doc} pool={pool} openBoard={openBoard} themes={customThemes} />
        : tab === 6 ? <Suppliers pool={pool} />
        : tab === 7 ? <Control doc={doc} pool={pool} openBoard={openBoard} />
        : tab < 2 ? (
          <Intake refresh={refresh} rules={preferences.rules} minRating={preferences.minRating} key={tab} library={tab === 1} pool={pool} doc={doc} change={change} add={add} patch={patch} saving={saving} saveError={error} retrySave={retry} />
        ) : (
          <>
            <div className="db-row db-boards">
              <select aria-label="בחירת לוח" value={b.id} onChange={(e) => select(e.target.value)}>
                {doc.boards.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
              <button onClick={() => create(false)}>+ לוח חדש</button>
              <button onClick={() => create(true)}>שכפול</button>
              {!doc.boards.some((x) => x.name === WOODLAND && x.plan) && (
                <button onClick={() => {
                  const next = woodlandBoard()
                  change({ ...doc, boards: [next, ...doc.boards] })
                  select(next.id)
                  open(2)
                }}>טיוטת Enchanted Woodland</button>
              )}
              <button onClick={()=>setCollection(!collection)} aria-expanded={collection}>יצירת קולקציה</button>
            </div>
            {collection&&<section className="db-panel db-block"><h3>גרסאות צבע מתור העבודה</h3><p>תחילה יש לאשר את גרסת האב החמה. כל לוח חדש כולל רק וריאציות מוצר שתויגו בפועל למשפחת הצבע, ופריטים נעולים או ניטרליים. ההדמיות והטיזרים ממתינים לאישור נפרד.</p>{colorScales.filter(s=>s.id!==b.scale).map(s=><label key={s.id} className="db-check"><input type="checkbox" checked={scales.includes(s.id)} onChange={e=>selectScales(old=>e.target.checked?[...old,s.id]:old.filter(x=>x!==s.id))}/>{s.name}</label>)}<button className="dark" disabled={!scales.length||b.scale!=='warm-natural'||!b.assets.some(a=>a.kind==='render'&&a.approved)} onClick={batch}>יצירת לוחות בתור</button></section>}
            {b.collectionId&&<div className="db-row"><p>קולקציה · {doc.boards.filter(x=>x.collectionId===b.collectionId).length} גרסאות · {doc.boards.filter(x=>x.collectionId===b.collectionId&&x.draft).length} טיוטות</p><button disabled={saving||busy||!!error} onClick={()=>run(enqueueCollection)}>הפקת הלוחות המוכנים ברקע</button></div>}
            <Stages b={b} pool={pool} open={open} />
            <details className="db-block" id="db-direction" key={'direction' + b.id}>
              <summary>פרטי החדר והצבעים</summary>
              <div className="db-fields">
                <label>
                  שם החדר
                  <input value={b.name} onChange={(e) => update({ name: e.target.value })} />
                </label>
                <label>
                  שם הקולקציה באנגלית
                  <input dir="ltr" lang="en" placeholder="Game On" value={b.nameEn || ''} onChange={(e) => update({ nameEn: e.target.value })} />
                </label>
                <label>
                  קונספט
                  <input value={b.concept} onChange={(e) => update({ concept: e.target.value })} />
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
                  סגנון
                  <input list="db-styles" placeholder="בחירה או סגנון חדש" value={b.style || ''} onChange={(e) => update({ style: e.target.value || undefined })} />
                  <datalist id="db-styles">{STYLES.map((x) => <option key={x} value={x} />)}</datalist>
                </label>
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
                  קהל
                  <select value={b.gender} onChange={(e) => update({ gender: e.target.value as Board['gender'] })}>
                    {CATALOG_GENDERS.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.label}
                      </option>
                    ))}
                  </select>
                </label>
                {!b.wallLayout && <>
                <label>
                  צביעת קירות
                  <select value={b.wallMode || 'single'} onChange={(e) => update({ wallMode: e.target.value as WallMode })}>
                    {(Object.keys(wallModes) as WallMode[]).map((k) => (
                      <option key={k} value={k}>
                        {wallModes[k]}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  גימור הקיר
                  <select value={b.wallFinish || 'paint'} onChange={(e) => update({ wallFinish: e.target.value as WallFinish })}>
                    {(Object.keys(wallFinishes) as WallFinish[]).map((k) => (
                      <option key={k} value={k}>
                        {wallFinishes[k]}
                      </option>
                    ))}
                  </select>
                </label>
                </>}
                <label>
                  משפחת צבעים
                  <select value={b.scale} onChange={(e) => update({ scale: e.target.value })}>
                    {colorScales.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </details>
            <WallPanel key={'wall' + b.id} b={b} update={update} />
            <PlanPanel key={'plan' + b.id} b={b} pool={pool} update={update} add={add} />
            <section className="db-block" data-name-suggestions>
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
              <p>השם המאושר בעברית ובאנגלית, ההדמיות, הטיזר וששת הגוונים עוברים יחד לחבילה, וכל האתר נשען עליהם.</p>
              {names.map((n) => (
                <div className="db-row" key={n.he}>
                  <span>
                    <strong>{n.he}</strong> <bdi dir="ltr">{n.en}</bdi>
                    <small>{n.description}</small>
                  </span>
                  <button
                    onClick={() => {
                      update({ name: n.he, nameEn: n.en, nameApproved: undefined, concept: b.concept.trim() ? b.concept : n.description })
                      setNames([])
                    }}
                  >
                    בחירה
                  </button>
                </div>
              ))}
            </section>
            {b.draft && <p>הלוח הועבר לטיוטה. שינויים נוספים כאן נשארים בסטודיו.</p>}
            {tab === 2 ? (
              <>
                <Canvas key={b.id} b={b} pool={pool} update={update} />
                <Moodboard key={'mood' + b.id} b={b} pool={pool} update={update} />
              </>
            ) : tab === 3 ? (
              <Options b={b} pool={pool} update={update} />
            ) : (
              <Production
                key={b.id}
                ready={!saving && !error}
                busy={busy}
                run={run}
                b={b}
                pool={pool}
                update={update}
              />
            )}
          </>
        )}
      </fieldset>
    </main>
  )
}
