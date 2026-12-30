import { StudioPhoto } from './StudioPhoto'
import { categories, limits, rankProducts, type Board, type Product } from './model'
import { swapMain } from './moodboard'

/** Alternatives to the marked item only: approved library products of the same kind. The original stays until one is chosen. */
export function ItemAlternatives({ b, item, pool, update, select }: { b: Board; item: Product; pool: Product[]; update: (v: Partial<Board>) => void; select: (id: string) => void }) {
  const slot = categories.indexOf(item.category)
  const limit = slot >= 0 && slot < 3 ? limits[slot] - 1 : 0
  const inCategory = (id: string) => pool.find((p) => p.id === id)?.category === item.category
  const taken = b.options.filter((o) => inCategory(o.id))
  const locked = b.pieces.find((p) => p.id === item.id)?.locked
  const list = rankProducts(pool, b).filter((p) => p.category === item.category && p.status === 'approved' && p.facts?.availability !== 'out' && !b.pieces.some((x) => x.id === p.id))
  const ordered = [...list.filter((p) => taken.some((o) => o.id === p.id)), ...list.filter((p) => !taken.some((o) => o.id === p.id))].slice(0, 8)
  return (
    <section className="db-alts" aria-label={'חלופות ל' + item.title}>
      <h4>חלופות לפריט: {item.title}</h4>
      {!ordered.length && <p>אין בספרייה מוצר מאושר נוסף בקטגוריה {item.category}. אפשר להוסיף דרך ״הצעות AI״.</p>}
      <div>
        {ordered.map((p) => {
          const option = taken.some((o) => o.id === p.id)
          return (
            <article key={p.id} data-alt={option ? 'chosen' : 'free'}>
              <StudioPhoto src={p.image} alt={p.title} />
              <strong dir="auto">{p.title}</strong>
              <small>{[p.supplier, p.price].filter(Boolean).join(' · ')}</small>
              <button disabled={locked} onClick={() => { update(swapMain(b, item.id, p.id)); select(p.id) }}>בחירה כראשית</button>
              {limit > 0 && (option
                ? <button aria-pressed onClick={() => update({ options: b.options.filter((o) => o.id !== p.id) })}>ב־Mix &amp; Match ✓</button>
                : <button disabled={taken.length >= limit} onClick={() => update({ options: [...b.options, { id: p.id, approved: false }] })}>+ Mix &amp; Match</button>)}
            </article>
          )
        })}
      </div>
      {locked && <p>הפריט נעול. כדי להחליף אותו צריך קודם לשחרר את הנעילה.</p>}
      {limit > 0 && taken.length >= limit && <p>נבחרו {limit} חלופות, המספר המלא לקטגוריה. הסרה של אחת מפנה מקום.</p>}
    </section>
  )
}
