import { defaults, type Preferences } from './StudioSetup'
import { useState } from 'react'
import { ArrowRight, Undo2, Layers, LayoutGrid, PanelsTopLeft, Shuffle, Send } from 'lucide-react'
import { useData } from '../contexts/DataContext'
import { PACKAGE_AGE_GROUPS, CATALOG_GENDERS } from '../data/packageCatalog'
import type { StudioItem } from '../pages/StudioPage'
import { blank, classify, type Board } from './model'
import { useWorkspace } from './useWorkspace'
import { Intake, type Add } from './Intake'
import { Canvas } from './Canvas'
import { Options, Production } from './Production'
import './builder.css'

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
  const { colorScales } = useData()
  const [tab, open] = useState(firstTab)
  const [id, select] = useState('')
  const [busy, wait] = useState(false)
  const [notice, notify] = useState('')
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
      v.base ||
      v.pieces?.some(
        (p, i) =>
          p.id !== b.pieces[i]?.id || p.w !== b.pieces[i]?.w || p.x !== b.pieces[i]?.x || p.y !== b.pieces[i]?.y,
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
    if (copy) Object.assign(next, { ...b, id: next.id, name: b.name + ' · גרסה נוספת', assets: [], draft: undefined })
    change({ ...doc, boards: [next, ...doc.boards] })
    select(next.id)
    open(2)
  }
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
      <p role="status">
        {busy ? 'בעבודה…' : error ? 'הסנכרון נעצר' : saving ? 'שומר שינויים…' : 'מסונכרן'} ·{' '}
        {pool.filter((x) => x.status === 'approved').length} מוצרים מאושרים
      </p>
      {warning}
      {notice && <p role="alert">{notice}</p>}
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
        {tab < 2 ? (
          <Intake minRating={preferences.minRating} key={tab} library={tab === 1} pool={pool} doc={doc} change={change} add={add} patch={patch} />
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
            </div>
            <details className="db-block">
              <summary>פרטי החדר והצבעים</summary>
              <div className="db-fields">
                <label>
                  שם החדר
                  <input value={b.name} onChange={(e) => update({ name: e.target.value })} />
                </label>
                <label>
                  קונספט
                  <input value={b.concept} onChange={(e) => update({ concept: e.target.value })} />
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
            {b.draft && <p>הלוח הועבר לטיוטה. שינויים נוספים כאן נשארים בסטודיו.</p>}
            {tab === 2 ? (
              <Canvas key={b.id} b={b} pool={pool} update={update} />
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
