import { useState } from 'react'
import { AliexpressPicker, type FoundProduct } from '../components/admin/AliexpressPicker'
import { productKey } from '../utils/productKey'
import type { Add } from './Intake'
import { moodboardApproved } from './moodboard'
import { categories, limits, openPlan, planDone, piece, publicationIssues, shadeIssues, wallIssues, type Board, type PlanItem, type Product } from './model'

type Props = { b: Board; pool: Product[]; update: (v: Partial<Board>) => void; add: Add }

/** What to find for the collection. A line closes only when a real approved product from the library is connected to it. */
export function PlanPanel({ b, pool, update, add }: Props) {
  const plan = b.plan || []
  const [name, setName] = useState('')
  const [category, setCategory] = useState(categories[0])
  const openCount = openPlan(b).length
  function connect(item: PlanItem, productId: string) {
    const next = plan.map((x) => (x.id === item.id ? { ...x, productId } : x))
    if (item.alt) update({ plan: next, options: b.options.some((o) => o.id === productId) ? b.options : [...b.options, { id: productId, approved: false }] })
    else update({ plan: next, pieces: b.pieces.some((p) => p.id === productId) ? b.pieces : [...b.pieces, piece(productId, b.pieces.length)] })
  }
  /** Another approved product in the same place; the line stays closed with the new one. */
  function replace(item: PlanItem, productId: string) {
    const old = item.productId!
    update({
      plan: plan.map((x) => (x.id === item.id ? { ...x, productId } : x)),
      ...(item.alt
        ? { options: b.options.map((o) => (o.id === old ? { ...o, id: productId, approved: false } : o)) }
        : { pieces: b.pieces.map((p) => (p.id === old ? { ...p, id: productId, mountCm: undefined } : p)) }),
    })
  }
  /** Out of the collection: the line and its product on this board. The product itself stays in the library. */
  function remove(item: PlanItem) {
    if (!window.confirm('להסיר את ״' + item.name + '״ מהקולקציה? המוצר נשאר בספרייה.')) return
    update({
      plan: plan.filter((x) => x.id !== item.id),
      ...(item.alt ? { options: b.options.filter((o) => o.id !== item.productId) } : { pieces: b.pieces.filter((p) => p.id !== item.productId) }),
    })
  }
  /** A found product goes to the review queue; the line still closes only with an approved one. */
  const save = (item: PlanItem, p: FoundProduct) =>
    add({ kind: 'product', title: p.title, url: p.url, productKey: productKey(p.url), supplier: 'AliExpress', image: p.image, price: [p.price, p.currency].filter(Boolean).join(' '), note: [item.name, p.shop].filter(Boolean).join(' · '),
      facts: { productRating: p.rating, purchases: p.purchases, currency: p.currency, shipping: 'יש משלוח לישראל (לפי AliExpress)', source: 'AliExpress API', checkedAt: new Date().toISOString() } })
  const line = (item: PlanItem) => {
    const done = planDone(b, item)
    const product = pool.find((p) => p.id === item.productId)
    const used = new Set([...b.pieces, ...b.options].map((x) => x.id))
    const choices = pool.filter((p) => p.status === 'approved' && p.category === item.category && !used.has(p.id))
    const blocked = item.alt && !b.pieces.some((x) => pool.find((p) => p.id === x.id)?.category === item.category)
    return (
      <li key={item.id} data-plan-item={done ? 'done' : 'open'}>
        <span>
          <strong>{item.name}</strong>
          <small>{[item.category, item.supplier, item.alt && 'חלופה', item.concept && 'קונספט בלבד, צריך מוצר אמיתי'].filter(Boolean).join(' · ')}</small>
          {done && product && <small>✓ {product.title}</small>}
        </span>
        {!done && (blocked ? <small>יש לחבר קודם מוצר ראשי בקטגוריה</small> : choices.length ? (
          <select aria-label={'חיבור מוצר: ' + item.name} value="" onChange={(e) => connect(item, e.target.value)}>
            <option value="" disabled>חיבור מוצר מהספרייה</option>
            {choices.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        ) : <small>אין בספרייה מוצר מאושר בקטגוריה הזו</small>)}
        {done && choices.length > 0 && (
          <select aria-label={'החלפת מוצר: ' + item.name} value="" onChange={(e) => replace(item, e.target.value)}>
            <option value="" disabled>החלפה במוצר אחר</option>
            {choices.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        )}
        {done && <button aria-label={'הסרה: ' + item.name} onClick={() => remove(item)}>הסרה</button>}
        {!done && <button aria-label={'לא נדרש: ' + item.name} onClick={() => update({ plan: plan.filter((x) => x.id !== item.id) })}>לא נדרש</button>}
        {!done && (!item.supplier || item.supplier === 'AliExpress') && item.category !== 'צבע קיר' && <AliexpressPicker query={item.name} taken={pool.map((p) => p.url)} action="לתור הבדיקה" onPick={(p) => save(item, p)} />}
      </li>
    )
  }
  return (
    <details className="db-block" id="db-plan">
      <summary>רשימת הפריטים לקולקציה{plan.length ? ' · נשארו ' + openCount + ' מתוך ' + plan.length : ''}</summary>
      {!plan.length && <p>כאן אפשר לרשום מה צריך למצוא לקולקציה, ולחבר לכל שורה מוצר אמיתי מהספרייה.</p>}
      <ul className="db-plan">{plan.map(line)}</ul>
      <form className="db-row" onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim()) return
        update({ plan: [...plan, { id: crypto.randomUUID(), name: name.trim(), category }] })
        setName('')
      }}>
        <input aria-label="פריט חדש לרשימה" placeholder="פריט חדש לרשימה" value={name} onChange={(e) => setName(e.target.value)} />
        <select aria-label="קטגוריית הפריט" value={category} onChange={(e) => setCategory(e.target.value)}>{categories.map((c) => <option key={c}>{c}</option>)}</select>
        <button>הוספה</button>
      </form>
    </details>
  )
}

/** The sketch's work stages, computed from the board itself. Free navigation: a stage never blocks another. */
export function Stages({ b, pool, open }: { b: Board; pool: Product[]; open: (tab: number) => void }) {
  const has = (kind: string) => b.assets.filter((a) => a.kind === kind && a.approved)
  const angles = new Set(has('angle').map((a, i) => a.angle || i + 1)).size
  const products = b.pieces.map((x) => pool.find((p) => p.id === x.id))
  const mix = publicationIssues(b, pool).filter((x) => x.startsWith('חלופה') || x.startsWith('קומפוזיציות') || categories.slice(0, limits.length - 1).some((c) => x.startsWith(c + ' ')))
  const stages: [string, boolean, number, string?][] = [
    ['כיוון עיצובי', !!b.name.trim() && b.name !== 'חדר חדש' && !!b.concept.trim(), 2, 'db-direction'],
    ['בחירת פריטים', products.length > 0 && products.every((p) => p?.status === 'approved') && !openPlan(b).length, 2, b.plan?.length ? 'db-plan' : 'db-items'],
    ['קיר וגוונים', !wallIssues(b, pool).length && !shadeIssues(b.shades || []).length, 2, 'db-wall'],
    ['מודבורד', moodboardApproved(b), 2, 'db-moodboard'],
    ['חלופות', b.pieces.length > 0 && !mix.length, 2, 'db-mix'],
    ['הדמיה ראשית', !!has('render').length, 2, 'db-render'],
    ['גלריה', angles >= 3, 2, 'db-render'],
    ['טיזר', !!has('teaser').length, 2, 'db-render'],
    ['טיוטה באתר', !!b.draft, 2, 'db-publish'],
  ]
  const now = stages.findIndex(([, done]) => !done)
  return (
    <details className="st-stages"><summary>שלב: {now < 0 ? 'הכול הושלם' : stages[now][0]}<span>שלבי עבודה · קפיצה לחלק בעמוד</span></summary>
    <ol className="db-stages" aria-label="שלבי עבודה">
      {stages.map(([label, done, tab, target], i) => (
        <li key={label}>
          <button aria-label={'שלב ' + (i + 1) + ': ' + label + (done ? ', הושלם' : '')} aria-current={i === now ? 'step' : undefined} data-done={done} onClick={() => {
            open(tab)
            if (target) requestAnimationFrame(() => {
              const el = document.getElementById(target)
              if (el instanceof HTMLDetailsElement) el.open = true
              el?.scrollIntoView({ block: 'start' })
            })
          }}>
            <span aria-hidden>{done ? '✓' : i + 1}</span>{label}
          </button>
        </li>
      ))}
    </ol></details>
  )
}
