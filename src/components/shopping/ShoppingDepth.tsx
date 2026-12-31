import { useMemo, useState } from 'react'
import type { ThemeShoppingItem } from '../../data/themePackages'
import { apiFetch } from '../../utils/backend'
import { trackedLink } from '../../utils/affiliate'
import { NIRLAT, isPaintItem, paintPlan, type KitName, type WallLayout } from '../../utils/paint'
import { sizedImage } from '../../utils/sizedImage'
import { GROUPS, budgetAmount, budgetTotals, ils, inBudget, isBought, priceOf, supplierOf, type Row } from './model'
import { MeetElla } from '../MeetElla'
import '../../styles/shopping-depth.css'

/**
 * The approved depth screens (Shopping / Budget / Paint V5): THE SHOPPING LIST, PURCHASE FLOW (bulk links, product
 * details and a link that does not work) and MY DESIGN BUDGET. All from the same rows and the same saved choices.
 */

export interface DepthContext {
  rows: Row[]
  packageId: string
  roomKey: string
  roomTitle: string
  collectionEn: string
  collectionHe: string
  hero?: string
  /** Paint row details: the studio's wall layout, the shade name and Nirlat's official code (not HEX). */
  paint?: { layout?: WallLayout; shadeName?: string; code?: string }
  customerName?: string
  syncNote?: string
  onBack: () => void
}

function Back({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="sd-back" onClick={onClick}>
      {label} →
    </button>
  )
}

function Thumb({ item, className = 'sd-thumb' }: { item: ThemeShoppingItem; className?: string }) {
  const src = item.variant?.image || item.image
  if (src && !/item-decor\.svg$/.test(src)) return <img className={className} alt={item.name} src={/^https?:/.test(src) ? sizedImage(src, 240, 75) : src} referrerPolicy="no-referrer" loading="lazy" />
  if (item.swatchHex) return <span className={`${className} sd-swatch`} role="img" aria-label={`דוגמית צבע: ${item.name}`} style={{ background: item.swatchHex }} />
  return <span className={`${className} sd-noimg`} aria-hidden />
}

const meta = (row: Row) =>
  [
    supplierOf(row.selected),
    row.selected.variant?.name ? `דגם: ${[row.selected.variant.name, row.selected.variant.color, row.selected.variant.size].filter((x, i, a) => x && a.indexOf(x) === i).join(' · ')}` : '',
    row.selected.dimensions,
    row.qty > 1 ? `${row.qty} יח׳` : '',
  ].filter(Boolean)

/* ------------------------------ paint details (closed by default, opens under the row) ------------------------------ */

function PaintDetails({ row, ctx }: { row: Row; ctx: DepthContext }) {
  const [open, setOpen] = useState(false)
  const plan = ctx.paint?.layout ? paintPlan(ctx.paint.layout) : null
  const kits: KitName[] = plan && plan.kit === 'EXTRA' ? ['ONE ROOM', 'EXTRA'] : ['ONE WALL', 'ONE ROOM']
  return (
    <div className="sd-paint" data-paint-details>
      <button type="button" className="sd-paint-toggle" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        פרטי הצבע והרכישה {open ? '⌃' : '⌄'}
      </button>
      {open && (
        <div className="sd-paint-box">
          {(ctx.paint?.shadeName || ctx.paint?.code) && (
            <p className="sd-paint-shade">
              גוון: {ctx.paint?.shadeName}
              {ctx.paint?.code ? ` | קוד נירלט ${ctx.paint.code}` : ''}
            </p>
          )}
          {plan && (
            <p className="sd-paint-calc" data-paint-litres={plan.litres}>
              לפי חדר ייחוס של הסטודיו (3.5×3.5 מ׳): כ־{plan.area} מ״ר לצביעה, {plan.litres} ליטר בשתי שכבות.
            </p>
          )}
          <div className="sd-kits">
            {kits.map((kit) => {
              const recommended = plan ? plan.kit === kit : false
              return (
                <div key={kit} className={`sd-kit${recommended ? ' is-recommended' : ''}`} data-kit={kit}>
                  <b dir="ltr">{kit}</b>
                  <span>
                    {NIRLAT.kits[kit].litres} ליטר{recommended && plan && plan.count > 1 ? ` × ${plan.count}` : ''}
                  </span>
                  {recommended && plan && <small>מומלץ לפריסה זו</small>}
                  <a href={(recommended || !plan) && row.selected.link && new RegExp(NIRLAT.kits[kit].litres + '|' + kit.replace(' ', '.?'), 'i').test(`${row.selected.name} ${row.selected.link} ${row.selected.dimensions || ''}`) ? trackedLink(row.selected, ctx.packageId) : NIRLAT.kits[kit].url} target="_blank" rel="noopener noreferrer">
                    לרכישת הערכה
                  </a>
                </div>
              )
            })}
          </div>
          <p>הכמות תלויה במידות השטח המיועד לצביעה.</p>
          <p>
            ייתכנו הבדלי גוון במסך.{' '}
            <a href={NIRLAT.samplesUrl} target="_blank" rel="noopener noreferrer">
              ניתן להזמין דוגמיות גוון מנירלט
            </a>
            .
          </p>
          <MeetElla variant="line" orderItemId={ctx.roomKey} screen="shopping" />
        </div>
      )}
    </div>
  )
}

/* ------------------------------ the shopping list ------------------------------ */

type Tab = 'all' | 'open' | 'bought'

export function ShoppingDepth({ ctx, onToggle, onBudget }: { ctx: DepthContext; onToggle: (id: string, bought: boolean) => void; onBudget: () => void }) {
  const [tab, setTab] = useState<Tab>('all')
  const [detail, setDetail] = useState<string | null>(null)
  const [bulk, setBulk] = useState(false)
  const rows = ctx.rows
  const shown = rows.filter((r) => (tab === 'all' ? true : tab === 'open' ? !isBought(r) : isBought(r)))
  const detailRow = rows.find((r) => r.id === detail)

  if (detailRow) return <ProductDetails row={detailRow} ctx={ctx} onBack={() => setDetail(null)} />
  if (bulk) return <BulkLinks rows={rows} ctx={ctx} onBack={() => setBulk(false)} />

  return (
    <div className="sd" data-shopping-depth>
      <Back label="חזרה לחבילת העיצוב" onClick={ctx.onBack} />
      <header className="sd-head">
        <div className="sd-ey">THE SHOPPING LIST</div>
        <h1>רשימת הקניות שלי</h1>
        <p>{ctx.roomTitle}</p>
        <p className="sd-collection" dir="ltr">
          {ctx.collectionEn || ctx.collectionHe}
        </p>
      </header>
      <div className="sd-tabs" role="tablist" aria-label="סינון הרשימה">
        {(
          [
            ['all', 'כל הפריטים'],
            ['open', 'טרם נרכשו'],
            ['bought', 'נרכשו'],
          ] as const
        ).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
      </div>
      {shown.length === 0 && <p className="sd-empty">{tab === 'bought' ? 'עדיין לא סומנו פריטים שנרכשו.' : 'כל הפריטים סומנו כנרכשו.'}</p>}
      {GROUPS.map((group) => {
        const groupRows = shown.filter((r) => r.role === group.role)
        if (!groupRows.length) return null
        return (
          <section key={group.role} className="sd-group" data-group={group.role}>
            <div className="sd-banner">
              <div className="sd-ey">{group.en}</div>
              <h2>{group.he}</h2>
              <p>{group.note}</p>
            </div>
            {groupRows.map((row) => (
              <article key={row.id} className={`sd-row${isBought(row) ? ' is-bought' : ''}`} data-shop-row>
                <Thumb item={row.selected} />
                <div className="sd-copy">
                  <button type="button" className="sd-name" onClick={() => setDetail(row.id)}>
                    {row.selected.name}
                  </button>
                  {meta(row).map((m) => (
                    <small key={m}>{m}</small>
                  ))}
                  {row.selected.notes && <small className="sd-note">{row.selected.notes}</small>}
                  {row.selected.variant?.name && !row.selected.variant.linkKeepsVariant && (
                    <small className="sd-variant" data-variant-guide>
                      בעמוד הספק יש לבחור את הדגם: {row.selected.variant.name}
                    </small>
                  )}
                  {row.selected.link && (
                    <a className="sd-buy" href={trackedLink(row.selected, ctx.packageId)} target="_blank" rel="noopener noreferrer">
                      לרכישה בחנות ←
                    </a>
                  )}
                  {isPaintItem(row.selected) && <PaintDetails row={row} ctx={ctx} />}
                </div>
                <input
                  type="checkbox"
                  className="sd-check"
                  aria-label={`סימון ${row.selected.name} כנרכש`}
                  checked={isBought(row)}
                  onChange={(e) => onToggle(row.id, e.target.checked)}
                />
              </article>
            ))}
          </section>
        )
      })}
      <button type="button" className="sd-outline" onClick={() => setBulk(true)} data-bulk-open>
        פתיחת קישורים מרוכזת
      </button>
      <button type="button" className="sd-budget-card" onClick={onBudget} data-budget-entry>
        <span className="sd-ey">YOUR DESIGN BUDGET</span>
        <b>התקציב שלי</b>
        <small>לפי בחירת הפריטים</small>
        <span className="sd-budget-cta">למחשבון התקציב</span>
      </button>
      <p className="sd-fine">סמנו ✓ ליד פריטים שכבר רכשתם, לנוחיותכם.</p>
      <p className="sd-fine">המחירים והזמינות נקבעים אצל הספקים. חלק מקישורי הרכישה עשויים לכלול שיתופי פעולה, ללא עלות נוספת עבורכם.</p>
      {ctx.syncNote && <p className="sd-fine">{ctx.syncNote}</p>}
    </div>
  )
}

/* ------------------------------ bulk links (one button, never automatic) ------------------------------ */

function BulkLinks({ rows, ctx, onBack }: { rows: Row[]; ctx: DepthContext; onBack: () => void }) {
  const [mode, setMode] = useState<'all' | 'open' | 'suppliers'>('open')
  const suppliers = useMemo(() => Array.from(new Set(rows.filter((r) => r.selected.link).map((r) => supplierOf(r.selected)).filter(Boolean))), [rows])
  const [picked, setPicked] = useState<string[]>([])
  const [opened, setOpened] = useState<{ name: string; url: string }[] | null>(null)
  const chosen = rows.filter((r) => /^https?:\/\//.test(r.selected.link || '') && (mode === 'all' || (mode === 'open' ? !isBought(r) : picked.includes(supplierOf(r.selected)))))
  const links = Array.from(new Map(chosen.map((r) => [trackedLink(r.selected, ctx.packageId), r.selected.name])).entries()).map(([url, name]) => ({ url, name }))
  const open = () => {
    let blocked = false
    for (const link of links.slice(0, 12)) {
      const w = window.open(link.url, '_blank', 'noopener')
      if (!w) blocked = true
    }
    void blocked
    // The same choice as a list of links, for phones and browsers that stop more than one tab.
    setOpened(links)
  }
  return (
    <div className="sd" data-bulk-links>
      <Back label="חזרה לרשימת הקניות" onClick={onBack} />
      <header className="sd-plain-head">
        <div className="sd-ey">THE SHOPPING LIST</div>
        <h1>פתיחת קישורים מרוכזת</h1>
        <p>אילו קישורים תרצו לפתוח?</p>
      </header>
      <div className="sd-options" role="radiogroup">
        {(
          [
            ['all', 'כל הפריטים'],
            ['open', 'פריטים שטרם נרכשו'],
            ['suppliers', 'בחירת ספקים'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className={`sd-option${mode === key ? ' is-on' : ''}`}>
            <input type="radio" name="bulk" checked={mode === key} onChange={() => setMode(key)} />
            {label}
          </label>
        ))}
        {mode === 'suppliers' &&
          suppliers.map((s) => (
            <label key={s} className="sd-supplier">
              <span dir="auto">{s}</span>
              <input type="checkbox" checked={picked.includes(s)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, s] : p.filter((x) => x !== s)))} />
            </label>
          ))}
      </div>
      <button type="button" className="sd-primary" disabled={!links.length} onClick={open}>
        פתיחת הקישורים שנבחרו{links.length ? ` (${links.length})` : ''}
      </button>
      {opened && (
        <div className="sd-linklist" data-link-list>
          <p>אם לא נפתחו כל הלשוניות, אפשר לפתוח מכאן:</p>
          {opened.map((l) => (
            <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer">
              {l.name} ←
            </a>
          ))}
        </div>
      )}
    </div>
  )
}

/* ------------------------------ product details and a link that does not work ------------------------------ */

function ProductDetails({ row, ctx, onBack }: { row: Row; ctx: DepthContext; onBack: () => void }) {
  const item = row.selected
  const [state, setState] = useState<'idle' | 'searching' | 'found' | 'missing'>('idle')
  const [report, setReport] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle')
  const [savedImage, setSavedImage] = useState(false)
  const search = () => {
    setState('searching')
    // The studio's verified backup link for the same product; no automatic claim beyond that.
    window.setTimeout(() => setState(item.backupLink ? 'found' : 'missing'), 700)
  }
  const sendReport = async () => {
    setReport('sending')
    try {
      await apiFetch('/api/rooms/product-report', {
        method: 'POST',
        body: {
          packageId: ctx.packageId,
          roomKey: ctx.roomKey,
          itemId: row.id,
          itemName: item.name,
          category: row.category,
          variant: [item.variant?.name, item.variant?.color, item.variant?.size].filter(Boolean).join(' · '),
          supplier: supplierOf(item),
          link: item.link,
          customerName: ctx.customerName || '',
        },
      })
      setReport('sent')
    } catch {
      setReport('failed')
    }
  }
  const saveImage = async () => {
    const src = item.variant?.image || item.image
    if (!src) return
    try {
      const blob = await (await fetch(src, { mode: 'cors' })).blob()
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `${item.name.replace(/[^\p{L}\p{N}]+/gu, '-')}.jpg`
      a.click()
    } catch {
      window.open(src, '_blank', 'noopener')
    }
    setSavedImage(true)
  }
  return (
    <div className="sd" data-product-details>
      <Back label="חזרה לרשימת הקניות" onClick={onBack} />
      <header className="sd-plain-head">
        <div className="sd-ey">PRODUCT DETAILS</div>
        <h1>{item.name}</h1>
      </header>
      <Thumb item={item} className="sd-detail-img" />
      <div className="sd-detail-meta">
        {meta(row).map((m) => (
          <p key={m}>{m}</p>
        ))}
        {item.notes && <p>{item.notes}</p>}
      </div>
      {state === 'found' && item.backupLink ? (
        <a className="sd-primary" href={item.backupLink} target="_blank" rel="noopener noreferrer" data-backup-found>
          נמצא קישור מעודכן · לרכישה בחנות
        </a>
      ) : (
        item.link && (
          <a className="sd-primary" href={trackedLink(item, ctx.packageId)} target="_blank" rel="noopener noreferrer">
            לרכישה בחנות
          </a>
        )
      )}
      <div className="sd-problem">
        {state === 'missing' ? (
          <>
            <h2>לא הצלחנו לאתר קישור חלופי</h2>
            <p>{report === 'sent' ? 'עדכנו את הסטודיו. נעדכן אתכם במייל ונשלח את הקישור הנכון.' : 'עדכנו אותנו בלחיצה ונשלח את הקישור הנכון.'}</p>
            <button type="button" className="sd-outline" disabled={report === 'sending' || report === 'sent'} onClick={() => void sendReport()} data-report>
              {report === 'sending' ? 'שולחים…' : report === 'sent' ? 'הסטודיו עודכן ✓' : 'עדכון הסטודיו'}
            </button>
            {report === 'failed' && <p className="sd-error">השליחה לא הצליחה. אפשר לנסות שוב.</p>}
            <button type="button" className="sd-outline" onClick={() => void saveImage()} data-save-image>
              שמירת תמונת המוצר
            </button>
            {savedImage && (
              <p className="sd-fine" data-image-help>
                לחיפוש עצמאי באפליקציה או באתר AliExpress: פתחו את AliExpress, לחצו על סמל המצלמה בשדה החיפוש (אם זמין), והעלו את התמונה ששמרתם. אם חיפוש
                תמונה אינו זמין, חפשו לפי שם המוצר והמידות. לא מובטח מוצר זהה בתוצאות.
              </p>
            )}
          </>
        ) : (
          <>
            <h2>בעיה בקישור?</h2>
            <p>{state === 'searching' ? 'המערכת מנסה לאתר קישור חלופי למוצר.' : 'אם הקישור לא עובד, ננסה לאתר קישור חלופי לאותו מוצר.'}</p>
            <button type="button" className="sd-outline" disabled={state === 'searching'} onClick={search} data-link-problem>
              {state === 'searching' ? 'מחפשים קישור מעודכן…' : 'הקישור לא עובד'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}

/* ------------------------------ my design budget ------------------------------ */

export function BudgetDepth({ ctx, onSave }: { ctx: DepthContext; onSave: (draft: Record<string, boolean>) => Promise<void> | void }) {
  const [draft, setDraft] = useState<Record<string, boolean>>({})
  const [openGroup, setOpenGroup] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const rows = ctx.rows
  const totals = budgetTotals(rows, draft)
  const set = (ids: string[], value: boolean) => {
    setSaved(false)
    setDraft((d) => ({ ...d, ...Object.fromEntries(ids.map((id) => [id, value])) }))
  }
  return (
    <div className="sd sd-budget" data-budget-depth>
      <Back label="חזרה לחבילת העיצוב" onClick={ctx.onBack} />
      <header className="sd-budget-head">
        <h1 dir="ltr">My Design Budget</h1>
        <p>התקציב שלי</p>
      </header>
      {ctx.hero && <img className="sd-hero" alt={ctx.collectionHe} src={sizedImage(ctx.hero, 900, 75)} />}
      <p className="sd-collection" dir="ltr">
        {ctx.collectionEn || ctx.collectionHe}
      </p>
      <p className="sd-room">{ctx.roomTitle}</p>
      <div className="sd-total">
        <div>
          <b>התקציב המשוער שלכם</b>
          <small>לפי הפריטים שנבחרו</small>
        </div>
        <strong data-budget-total>{budgetAmount(totals.total, totals.missing)}</strong>
      </div>
      <p className="sd-intro">
        בחרו את הפריטים שתרצו לשלב בחדר.
        <br />
        תכננו את הרכישות בקצב שמתאים לכם.
      </p>
      {GROUPS.map((group) => {
        const groupRows = rows.filter((r) => r.role === group.role)
        if (!groupRows.length) return null
        const t = totals.byRole[group.role]
        const all = t.chosen === t.count
        const some = t.chosen > 0 && !all
        const image = groupRows.find((r) => r.selected.image && !/item-decor\.svg$/.test(r.selected.image))?.selected
        const isOpen = openGroup === group.role
        return (
          <section key={group.role} className="sd-bgroup" data-budget-group={group.role}>
            <div className="sd-bcard">
              {image ? <Thumb item={image} /> : <span className="sd-thumb sd-noimg" aria-hidden />}
              <div className="sd-bcopy">
                <div className="sd-ey">{group.en}</div>
                <h2>{group.he}</h2>
                <small>{group.budgetNote}</small>
              </div>
              <div className="sd-bsum">
                <b data-group-total>{budgetAmount(t.total, t.missing)}</b>
                <small>{t.chosen ? 'לפי הבחירה' : 'לא נכלל בתקציב'}</small>
              </div>
            </div>
            <div className="sd-bbar">
              <button type="button" className="sd-btoggle" aria-expanded={isOpen} onClick={() => setOpenGroup(isOpen ? null : group.role)}>
                {isOpen ? 'סגירת פירוט ⌃' : 'בחירת פריטים ⌄'}
              </button>
              <label className="sd-all">
                כל הפריטים
                <input
                  type="checkbox"
                  aria-label={`כל הפריטים: ${group.he}`}
                  checked={all}
                  data-state={all ? 'all' : some ? 'some' : 'none'}
                  ref={(el) => {
                    if (el) el.indeterminate = some
                  }}
                  onChange={() => set(groupRows.map((r) => r.id), !all)}
                />
              </label>
            </div>
            {isOpen &&
              groupRows.map((row) => {
                const price = priceOf(row.selected)
                return (
                  <div key={row.id} className="sd-brow" data-budget-row>
                    <Thumb item={row.selected} />
                    <div className="sd-copy">
                      <span className="sd-name-static">{row.selected.name}</span>
                      {meta(row).map((m) => (
                        <small key={m}>{m}</small>
                      ))}
                      <small className="sd-price">{price === null ? 'טרם נקבע מחיר' : ils(price * row.qty)}</small>
                    </div>
                    <input
                      type="checkbox"
                      className="sd-check"
                      aria-label={`בחירה לתקציב: ${row.selected.name}`}
                      checked={inBudget(row, draft)}
                      onChange={(e) => set([row.id], e.target.checked)}
                    />
                  </div>
                )
              })}
          </section>
        )
      })}
      <div className="sd-total sd-total-end">
        <div>
          <b>התקציב המשוער שלכם</b>
          <small>עלות המוצרים והחומרים בלבד</small>
        </div>
        <strong>{budgetAmount(totals.total, totals.missing)}</strong>
        <button
          type="button"
          className="sd-save"
          onClick={async () => {
            await onSave(draft)
            setSaved(true)
          }}
          data-budget-save
        >
          {saved ? 'הבחירות נשמרו ✓' : 'שמירת הבחירות שלי'}
        </button>
      </div>
      {totals.missing > 0 && (
        <p className="sd-partial" data-budget-partial>
          התקציב חלקי: {totals.missing} פריטים שנבחרו עדיין ללא מחיר ואינם נכללים בסכום.
        </p>
      )}
      <p className="sd-fine sd-box">לא כולל משלוח או עבודות בעלי מקצוע, כגון צביעה, הדבקת מדבקות, תלייה והתקנה.</p>
      <p className="sd-fine">המחירים משוערים ונקבעים אצל הספקים. פריטים ללא מחיר אינם נכללים בסכום.</p>
      {ctx.syncNote && <p className="sd-fine">{ctx.syncNote}</p>}
    </div>
  )
}
