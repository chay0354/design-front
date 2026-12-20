import { FilePicker } from './FilePicker'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../contexts/DataContext'
import { apiFetch } from '../utils/backend'
import { emptyThemeProducts, newItemId } from '../data/themeProducts'
import { emptyThemeMedia } from '../data/themeMedia'
import { themeCatalogKey } from '../data/themeColorScales'
import { newCustomThemeId } from '../data/customThemes'
import { alternatives, limits, categories, type Product, type Board } from './model'

export function Options({ b, pool, update }: Props) {
  return (
    <>
      <div className="db-row db-suggest">
        <h3>חלופות לבחירת המעצב</h3>
        <button className="dark" onClick={() => update({ options: alternatives(b, pool) })}>
          הצעת חלופות מהספרייה
        </button>
      </div>
      {limits.map((limit, i) => {
        const group = pool.filter((p) => p.category === categories[i] && p.status === 'approved')
        const primary = group.find((p) => b.pieces.some((x) => x.id === p.id))
        const selected = b.options.filter((x) => group.some((p) => p.id === x.id))
        const free = group.filter((p) => !b.pieces.some((x) => x.id === p.id) && !selected.some((x) => x.id === p.id))
        return (
          <section key={i} className="db-block">
            <h3>
              {categories[i]} · <bdi dir="ltr">{primary ? selected.length + 1 : 0} / {limit}</bdi>
            </h3>
            {!primary ? (
              <p>יש להוסיף מוצר ראשי ללוח העיצוב</p>
            ) : (
              <div className="db-grid">
                <div>
                  {primary.image && <img src={primary.image} alt="" />}
                  {primary.title}
                  <small>בחירת המעצב</small>
                </div>
                {selected.map((x) => {
                  const p = group.find((y) => x.id === y.id)!
                  return (
                    <div key={p.id}>
                      {p.image && <img src={p.image} alt="" />}
                      {p.title}
                      <div className="db-row">
                        <button
                          aria-pressed={x.approved}
                          onClick={() =>
                            update({ options: b.options.map((o) => (o === x ? { ...o, approved: !o.approved } : o)) })
                          }
                        >
                          {x.approved ? 'אושר ✓' : 'אישור'}
                        </button>
                        <button
                          onClick={() =>
                            update({
                              options: b.options.flatMap((o) =>
                                o !== x ? [o] : free.length ? [{ id: free[0].id, approved: false }] : [],
                              ),
                            })
                          }
                        >
                          {free.length ? 'החלפה' : 'הסרה'}
                        </button>
                      </div>
                    </div>
                  )
                })}
                {selected.length < limit - 1 && free.length > 0 && (
                  <select
                    value=""
                    onChange={(e) => update({ options: [...b.options, { id: e.target.value, approved: false }] })}
                  >
                    <option value="" disabled>
                      בחירת חלופה
                    </option>
                    {free.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </section>
        )
      })}
    </>
  )
}

type Props = { b: Board; pool: Product[]; update: (v: Partial<Board>) => void }
export function Production({
  b,
  pool,
  update,
  busy,
  run,
  ready,
}: Props & { busy: boolean; run: (f: () => Promise<void>) => void; ready: boolean }) {
  const { uploadImage, colorScales, saveThemeProducts, saveThemeMedia, customThemes, saveCustomThemes } = useData()
  const [prompt, instruct] = useState('')
  const [kind, choose] = useState('render')
  const scale = colorScales.find((s) => s.id === b.scale)
  const picked = b.pieces.flatMap((x) => {
    const p = pool.find((y) => y.id === x.id)
    return p ? [{ ...p, quantity: x.qty, locked: x.locked }] : []
  })
  const hero = b.assets.find((a) => a.kind === 'render' && a.approved)?.url
  const teaser = b.assets.find((a) => a.kind === 'teaser' && a.approved)?.url
  const approved =
    picked.length === b.pieces.length &&
    picked.length > 0 &&
    picked.every((p) => p.status === 'approved' && /^https?:\/\//.test(p.url))
  const valid = approved && hero && teaser && scale && b.name.trim() && !b.draft
  const source = kind === 'render' ? b.base : hero
  const append = (url: string) =>
    update({
      assets: [
        { kind: kind === 'fix' ? 'render' : kind, url, approved: false, at: new Date().toISOString() },
        ...b.assets,
      ],
    })
  async function generate() {
    if (!source || !window.confirm('לשלוח בקשה למנוע ההדמיה? הפעולה עשויה לחייב את חשבון הסטודיו.')) return
    const refs = []
    for (const p of picked.filter((p) => p.image)) {
      if (p.image.startsWith('/') || p.image.includes('/package-images/')) refs.push(p.image)
      else {
        const stored = await apiFetch<{ url: string }>('/api/admin/products/store-image', { body: { url: p.image } })
        if (!stored.url) throw new Error('לא ניתן לשמור את תמונת המוצר ' + p.title)
        refs.push(stored.url)
      }
    }
    const result = await apiFetch<{ url: string }>('/api/admin/ai/generate', {
      body: {
        mode: kind === 'teaser' ? 'teaser' : 'touchup',
        sourceUrl: source,
        themeName: b.name,
        themeNote: b.concept,
        scale,
        refs: { extra: refs },
        prompt: [
          kind === 'render'
            ? 'Furnish the supplied room with the referenced products. Center window, 2.4m ceiling, natural Roman shade, bed in corner, no doorframe, realistic proportions.'
            : kind === 'angle'
              ? 'Show this exact approved room from another camera angle, keeping every object fixed.'
              : kind === 'teaser'
                ? 'Square collage using only the approved products.'
                : 'Only correct the requested detail.',
          prompt,
          ...picked.map((p, i) =>
            [p.title, p.variant, p.size, p.locked ? 'locked' : '', b.pieces[i].x + '%', b.pieces[i].y + '%'].join(' '),
          ),
        ].join('\n'),
      },
    })
    append(result.url)
  }
  const row = (p: Product) => ({
    name: p.title,
    link: p.url,
    image: p.image,
    price: p.price,
    supplier: p.supplier,
    dimensions: p.size,
    notes: [p.variant, p.note, p.guide, p.shipping].filter(Boolean).join(' · '),
  })
  async function draft() {
    if (!valid || !hero || !teaser || !window.confirm('ליצור חבילה חדשה ומוסתרת לבדיקה במערכת הניהול?')) return
    const id = newCustomThemeId(),
      key = themeCatalogKey(b.gender, b.age, id)
    const products = emptyThemeProducts(),
      media = emptyThemeMedia()
    const seen = new Set<string>()
    for (const p of picked) {
      const variants = seen.has(p.category)
        ? []
        : pool
            .filter(
              (x) =>
                x.category === p.category &&
                x.status === 'approved' &&
                b.options.some((o) => o.id === x.id && o.approved) &&
                !picked.some((y) => y.id === x.id),
            )
            .map(row)
      seen.add(p.category)
      products.master[p.section].push({ ...row(p), quantity: p.quantity, id: newItemId(), alternatives: variants })
    }
    media.renders[b.scale + ':paint'] = {
      hero,
      gallery: b.assets
        .filter((a) => a.kind === 'angle' && a.approved)
        .map((a) => a.url)
        .slice(0, 3),
    }
    media.teasers[b.scale] = teaser
    await saveThemeProducts(b.gender, b.age, id, products, b.name)
    await saveThemeMedia(b.gender, b.age, id, media, b.name)
    const settings = await apiFetch<{ themeColorScales?: Record<string, string[]> }>('/api/admin/settings')
    await apiFetch('/api/admin/settings', {
      method: 'PUT',
      body: { themeColorScales: { ...settings.themeColorScales, [key]: [b.scale] } },
    })
    await saveCustomThemes([
      ...customThemes,
      { id, gender: b.gender, ageId: b.age, name: b.name, concept: b.concept, hidden: true },
    ])
    update({ draft: key })
  }
  return (
    <>
      <section className="db-production">
      <h3>הדמיה וטיזר</h3>
      <div className="db-fields">
        <label>
          תמונת החדר המקורית
          <FilePicker caption="בחירת תמונה"
            accept="image/*"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) run(async () => update({ base: await uploadImage(f) }))
            }}
          />
        </label>
        <label>
          סוג התוצר
          <select value={kind} onChange={(e) => choose(e.target.value)}>
            <option value="render">הדמיה ראשית</option>
            <option value="fix">תיקון מקומי</option>
            <option value="angle">זווית נוספת</option>
            <option value="teaser">טיזר ריבועי</option>
          </select>
        </label>
      </div>
      {source && <img className="db-source" src={source} alt="מקור" />}
      <textarea
        placeholder="הוראות למנוע ההדמיה, זווית או תיקון נקודתי"
        value={prompt}
        onChange={(e) => instruct(e.target.value)}
      />
      <div className="db-row">
        <button
          className="dark"
          disabled={
            busy ||
            !source ||
            !approved ||
            !ready ||
            picked.filter((p) => p.image).length > 4 ||
            picked.some((p) => !p.image)
          }
          onClick={() => run(generate)}
        >
          יצירה באמצעות AI
        </button>
        <label>
          או העלאת תוצר מוכן
          <FilePicker caption="בחירת תמונה"
            accept="image/*"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) run(async () => append(await uploadImage(f)))
            }}
          />
        </label>
      </div>
      <p>
        ליצירה אוטומטית יש לבחור עד ארבעה מוצרים מאושרים עם תמונות וקישורים. לתיקון, זוויות וטיזר נדרשת הדמיה מאושרת.
      </p>
      </section>
      <div className="db-grid">
        {b.assets.map((a) => (
          <div key={a.at}>
            <a href={a.url} target="_blank" rel="noreferrer">
              <img src={a.url} alt="תצוגת התוצר" />
            </a>
            <small>{a.kind === 'render' ? 'הדמיה' : a.kind === 'angle' ? 'זווית' : 'טיזר'}</small>
            <button
              aria-pressed={a.approved}
              onClick={() =>
                update({
                  assets: b.assets.map((x) =>
                    x === a
                      ? { ...x, approved: !x.approved }
                      : x.kind === a.kind && a.kind !== 'angle'
                        ? { ...x, approved: false }
                        : x,
                  ),
                })
              }
            >
              {a.approved ? 'אושר ✓' : 'אישור'}
            </button>
          </div>
        ))}
      </div>
      <section className="db-block">
        <h3>רשימת רכישה ומדריך ביצוע</h3>
        {picked.map((p) => (
          <div className="db-row" key={p.id}>
            <span>
              {p.quantity} × {p.title} · {p.price || 'מחיר חסר'} {p.variant} {p.size} {p.guide}
            </span>
            {/^https?:\/\//.test(p.url) && (
              <a target="_blank" rel="noreferrer" href={p.url}>
                למוצר
              </a>
            )}
          </div>
        ))}
        <button onClick={() => window.print()}>הדפסה / שמירה כ־PDF</button>
      </section>
      {b.draft ? (
        <Link target="_blank" rel="noopener" to={'/admin?tab=packages&theme=' + encodeURIComponent(b.draft)}>
          פתיחת הטיוטה לבדיקה ופרסום במערכת הניהול ←
        </Link>
      ) : (
        <>
          <p>
            {!approved && 'נדרשים מוצרים מאושרים עם קישור. '}
            {!hero && 'חסרה הדמיה מאושרת. '}
            {!teaser && 'חסר טיזר מאושר. '}
          </p>
          <button disabled={!ready || !valid || busy} className="dark" onClick={() => run(draft)}>
            יצירת טיוטת חבילה חדשה
          </button>
        </>
      )}
    </>
  )
}
