import { useState } from 'react'
import { apiFetch } from '../../utils/backend'
import { productKey } from '../../utils/productKey'
import { productImagePreviewSrc } from '../../utils/productImage'

export type FoundProduct = { id: string; title: string; image: string; url: string; price: string; currency: string; rating: string; purchases: string; shop: string }

/** Real products only: a search in AliExpress (ships to Israel), and each result enters only when it is picked. */
export function AliexpressPicker({ query, taken = [], action, onPick }: { query: string; taken?: string[]; action: string; onPick: (p: FoundProduct) => void | Promise<unknown> }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(query)
  const [found, setFound] = useState<FoundProduct[]>([])
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const used = new Set(taken.filter(Boolean).map(productKey))
  const run = async (work: () => Promise<void>) => {
    setBusy(true)
    setNote('')
    try { await work() } catch (err) { setNote(err instanceof Error ? err.message : 'הפעולה נכשלה') } finally { setBusy(false) }
  }
  const search = () => run(async () => {
    const r = await apiFetch<{ products?: FoundProduct[]; note?: string }>('/api/admin/studio/aliexpress-search', { body: { keywords: text.trim() } })
    const fresh = (r.products || []).filter((p) => !used.has(productKey(p.url)))
    setFound(fresh)
    setNote(fresh.length ? '' : r.note || 'לא נמצאו מוצרים חדשים. אפשר לנסח אחרת.')
  })
  if (!open) return <button type="button" className="min-h-[44px] text-sm underline" onClick={() => setOpen(true)}>חיפוש ב־AliExpress</button>
  return (
    <div className="mt-2 w-full border border-[#E8DED2] bg-white p-3 text-[#3C3834]" data-ali-picker>
      <div className="flex flex-wrap gap-2">
        <input aria-label="מה לחפש ב־AliExpress" className="min-h-[44px] min-w-0 flex-1 border border-[#DAD4CB] px-3 text-base" value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (text.trim() && !busy) void search() } }} />
        <button type="button" className="min-h-[44px] bg-[#7A5F44] px-4 text-white disabled:opacity-60" disabled={busy || !text.trim()} onClick={() => void search()}>{busy ? 'רגע…' : 'חיפוש'}</button>
        <button type="button" className="min-h-[44px] px-2 underline" onClick={() => setOpen(false)}>סגירה</button>
      </div>
      {note && <p role="status" className="mt-2 text-sm">{note}</p>}
      <ul className="m-0 list-none divide-y divide-[#E8DED2] p-0">
        {found.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-3 py-2" data-ali-result>
            <img src={productImagePreviewSrc(p.image)} alt="" referrerPolicy="no-referrer" loading="lazy" className="h-16 w-16 object-contain" />
            <span className="min-w-[140px] flex-1 text-sm">
              <a href={p.url} target="_blank" rel="noreferrer" dir="auto" className="block underline">{p.title}</a>
              <small>{[p.price && `${p.price} ${p.currency}`, p.rating && `דירוג ${p.rating}`, p.purchases && `${p.purchases} רכישות`].filter(Boolean).join(' · ')}</small>
            </span>
            <button type="button" className="min-h-[44px] border border-[#7A5F44] px-3 text-sm disabled:opacity-60" disabled={busy}
              onClick={() => void run(async () => { await onPick(p); setFound((list) => list.filter((x) => x !== p)) })}>{action}</button>
          </li>
        ))}
      </ul>
    </div>
  )
}
