import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { ThemeShoppingCategory, ThemeShoppingItem } from '../../data/themePackages'
import { apiFetch } from '../../utils/backend'
import { useRoomWorkspace } from '../../utils/useRoomWorkspace'
import { compressPhoto } from '../RoomVisualizer'
import { MeetElla } from '../MeetElla'

/**
 * Mix & Match V7 (approved 22.12): four categories only — wall art (3), rug (3), ceiling lamp (3), main-wall shade (4).
 * The studio's original is the default; the alternatives are only the ones curated for this collection in the builder
 * (shopping item `alternatives`, wall `wallShadeOptions`). Nothing is invented: a category without data is not shown.
 */
export type MixKey = 'art' | 'rug' | 'lamp'
export type Shade = { name: string; code?: string; hex: string }
export type MixCategory = { key: MixKey; label: string; original: ThemeShoppingItem; options: ThemeShoppingItem[] }
export type MixChoices = Partial<Record<MixKey | 'shade', number>>
type MixRoom = { /** The saved alternatives in words (read by Ella). */ picked?: string[]; choices?: MixChoices; saved?: MixChoices; result?: { id: string; choices: MixChoices; layoutNote?: string } }
type MixStore = Record<string, MixRoom>

const MATCH: Record<MixKey, { label: string; test: RegExp }> = {
  art: { label: 'תמונות ואיורי קיר', test: /תמונ|איור|פוסטר|הדפס|print|poster|wall art/i },
  rug: { label: 'שטיח', test: /שטיח|\brug\b|carpet/i },
  lamp: { label: 'אהיל תקרה', test: /אהיל|מנורת תקרה|נברשת|תאורת תקרה|pendant|ceiling/i },
}

export function mixCategories(categories: ThemeShoppingCategory[]): MixCategory[] {
  const items = categories.flatMap((c) => c.items).filter((i) => !(i as { hidden?: boolean }).hidden)
  const out: MixCategory[] = []
  for (const key of Object.keys(MATCH) as MixKey[]) {
    const original = items.find((i) => MATCH[key].test.test(i.name) && /^https?:\/\//.test(i.image || ''))
    if (!original) continue
    const alts = (original.alternatives || []).filter((a) => a.name && /^https?:\/\//.test(a.image || '')).slice(0, 2)
    out.push({ key, label: MATCH[key].label, original, options: [original, ...alts] })
  }
  return out
}

/** The saved choices replace the original in the shopping list (never added as a duplicate). */
export function applyMix(categories: ThemeShoppingCategory[], mix: MixCategory[], saved: MixChoices | undefined): ThemeShoppingCategory[] {
  if (!saved) return categories
  const swap = new Map<ThemeShoppingItem, ThemeShoppingItem>()
  for (const c of mix) {
    const pick = saved[c.key]
    if (pick && c.options[pick]) swap.set(c.original, { ...c.options[pick], quantity: c.original.quantity, alternatives: c.original.alternatives })
  }
  if (!swap.size) return categories
  return categories.map((cat) => ({ ...cat, items: cat.items.map((item) => swap.get(item) ?? item) }))
}

const mixCacheKey = (userId: string, roomKey: string) => `pd-mix:${userId}:${roomKey}`

export function useMix(userId: string, roomKey: string) {
  return useRoomWorkspace<MixStore>(userId, roomKey, 'mix', mixCacheKey(userId, roomKey), () => {
    try {
      return JSON.parse(localStorage.getItem(mixCacheKey(userId, roomKey)) || '{}') as MixStore
    } catch {
      return {}
    }
  })
}

/** Wraps a consumer of the shopping list so it sees the saved Mix & Match alternatives. */
export function WithMix({ userId, roomKey, packageId, categories, children }: { userId: string; roomKey: string; packageId: string; categories: ThemeShoppingCategory[]; children: (categories: ThemeShoppingCategory[], shade?: number) => ReactNode }) {
  const [store] = useMix(userId, roomKey)
  const saved = store[packageId]?.saved
  return <>{children(applyMix(categories, mixCategories(categories), saved), saved?.shade)}</>
}

type Props = {
  userId: string
  roomKey: string
  packageId: string
  collectionEn: string
  hero?: string
  categories: ThemeShoppingCategory[]
  shades: Shade[]
  onBack: () => void
}

const photoKey = (userId: string, roomKey: string) => `pd-mix-photo:${userId}:${roomKey}`

export function MixMatchScreen({ userId, roomKey, packageId, collectionEn, hero, categories, shades, onBack }: Props) {
  const mix = mixCategories(categories)
  const [store, setStore, status] = useMix(userId, roomKey)
  const room = store[packageId] || {}
  const choices: MixChoices = room.choices || room.saved || {}
  const [step, setStep] = useState<'choices' | 'room' | 'result'>(room.result ? 'result' : 'choices')
  const [photo, setPhoto] = useState<string | null>(() => {
    try {
      return localStorage.getItem(photoKey(userId, roomKey))
    } catch {
      return null
    }
  })
  const [keepLayout, setKeepLayout] = useState(true)
  const [layoutNote, setLayoutNote] = useState(room.result?.layoutNote || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [resultUrl, setResultUrl] = useState('')
  const [pending, setPending] = useState<{ id: string; url: string; choices: MixChoices } | null>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)

  const savedResultId = room.result?.id
  useEffect(() => {
    if (!savedResultId) return
    let off = false
    apiFetch<{ imageUrl: string }>(`/api/rooms/visualization/${savedResultId}`)
      .then((r) => !off && setResultUrl(r.imageUrl))
      .catch(() => {})
    return () => {
      off = true
    }
  }, [savedResultId])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [step])

  const update = (patch: Partial<MixRoom>) => setStore((s) => ({ ...s, [packageId]: { ...(s[packageId] || {}), ...patch } }))
  const pick = (key: MixKey | 'shade', index: number) => update({ choices: { ...choices, [key]: index } })
  const chosenItem = (c: MixCategory) => c.options[choices[c.key] ?? 0] || c.original
  const chosenShade = shades[choices.shade ?? 0]
  const summary = [...mix.map((c) => chosenItem(c).name), ...(chosenShade ? [chosenShade.name] : [])]

  const pickedNames = (c: MixChoices) => [
    ...mix.flatMap((m) => (c[m.key] && m.options[c[m.key]!] ? [`${m.label}: ${m.options[c[m.key]!].name}`] : [])),
    ...(c.shade && shades[c.shade] ? [`גוון לקיר המרכזי: ${shades[c.shade].name}`] : []),
  ]
  const saveChoices = () => {
    update({ saved: { ...choices }, picked: pickedNames(choices) })
    setNotice('הבחירות נשמרו. רשימת הקניות עודכנה.')
  }

  const onFile = async (file: File | undefined) => {
    if (!file) return // cancelled picker: keep the current photo
    setError('')
    try {
      const data = await compressPhoto(file)
      setPhoto(data)
      try {
        localStorage.setItem(photoKey(userId, roomKey), data)
      } catch {}
    } catch {
      setError('לא הצלחנו לקרוא את התמונה. נסו תמונה אחרת (JPG או PNG).')
    }
  }

  const generate = async () => {
    if (!photo || busy) return
    setBusy(true)
    setError('')
    try {
      const products = mix.map((c) => chosenItem(c)).map((p) => ({ imageUrl: p.image, name: p.name }))
      const data = await apiFetch<{ id: string; imageUrl: string }>('/api/rooms/mix-match', {
        body: {
          packageId,
          image: photo,
          products,
          wallColor: chosenShade ? { name: chosenShade.name, hex: chosenShade.hex } : undefined,
          layoutNote: keepLayout ? '' : layoutNote.trim(),
        },
      })
      // The earlier visualization stays until this one is saved.
      setPending({ id: data.id, url: data.imageUrl, choices: { ...choices } })
      setStep('result')
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      setError(message && !/load failed|failed to fetch|networkerror/i.test(message) ? message : 'לא הצלחנו ליצור את ההדמיה. התמונה והבחירות נשמרו, נסו שוב.')
    } finally {
      setBusy(false)
    }
  }

  const saveResult = () => {
    if (!pending) return
    update({ saved: pending.choices, picked: pickedNames(pending.choices), result: { id: pending.id, choices: pending.choices, layoutNote: keepLayout ? '' : layoutNote.trim() } })
    setResultUrl(pending.url)
    setPending(null)
    setNotice('ההדמיה והבחירות נשמרו. רשימת הקניות עודכנה.')
  }

  const steps = [
    ['choices', 'בחירת פריטים'],
    ['room', 'החדר שלכם'],
    ['result', 'ההדמיה שלי'],
  ] as const
  const stepIndex = steps.findIndex(([k]) => k === step)
  const shownChoices = pending?.choices || room.result?.choices || choices
  const shownUrl = pending?.url || resultUrl

  return (
    <main className="pd-mix" dir="rtl" data-mix-screen data-step={step}>
      <button type="button" className="pd-depth-back" onClick={onBack}>
        חזרה לחבילת העיצוב
      </button>
      <ol className="pd-mix-steps" aria-label="שלבי Mix & Match">
        {steps.map(([key, label], i) => (
          <li key={key} className={i <= stepIndex ? 'on' : ''} aria-current={key === step ? 'step' : undefined}>
            {label}
          </li>
        ))}
      </ol>
      <p className="sr-only" aria-live="polite">
        {notice}
      </p>

      {step === 'choices' && (
        <>
          <div className="pd-mix-lead">
            <div className="ey">MIX &amp; MATCH</div>
            <h1>העיצוב שלנו. הבחירה שלכם.</h1>
            <p>נגיעה אישית לעיצוב שבחרנו עבורכם.</p>
          </div>
          {hero && <img className="pd-mix-hero" src={hero} alt="העיצוב המקורי של הסטודיו" />}
          <div className="pd-mix-collection">
            <strong dir="ltr">{collectionEn}</strong>
            <small>העיצוב המקורי של הסטודיו</small>
          </div>
          <h2 className="pd-mix-h2">בחרו את הפריטים שלכם</h2>
          <p className="pd-mix-intro">אהבתם חלופה? החליפו את הבחירה המקורית. כל החלופות נבחרו בקפידה עבור הקולקציה. פריט אחד בכל קטגוריה.</p>
          {mix.every((c) => c.options.length < 2) && shades.length < 2 && (
            <p className="pd-mix-empty" data-mix-empty>
              החלופות לחבילה זו בהכנה בסטודיו. בינתיים אפשר לראות את העיצוב המקורי בחדר שלכם.
            </p>
          )}
          {mix.map((c) => (
            <fieldset key={c.key} className="pd-mix-cat" data-mix-cat={c.key}>
              <legend>{c.label}</legend>
              <div className="pd-mix-opts">
                {c.options.map((o, i) => (
                  <label key={`${o.image}-${i}`} className={(choices[c.key] ?? 0) === i ? 'on' : ''}>
                    <input type="radio" name={`mix-${c.key}`} checked={(choices[c.key] ?? 0) === i} onChange={() => pick(c.key, i)} />
                    <img src={o.image} alt="" referrerPolicy="no-referrer" loading="lazy" />
                    <span>{o.name}</span>
                    <small>{i === 0 ? 'בחירת הסטודיו' : 'חלופת הסטודיו'}</small>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          {shades.length > 0 && (
            <fieldset className="pd-mix-cat" data-mix-cat="shade">
              <legend>גוון לקיר המרכזי</legend>
              <div className="pd-mix-opts shades">
                {shades.map((s, i) => (
                  <label key={s.hex + i} className={(choices.shade ?? 0) === i ? 'on' : ''}>
                    <input type="radio" name="mix-shade" checked={(choices.shade ?? 0) === i} onChange={() => pick('shade', i)} />
                    <i style={{ background: s.hex }} aria-hidden />
                    <span>{s.name}</span>
                    <small>{i === 0 ? 'בחירת הסטודיו' : 'חלופת הסטודיו'}</small>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {summary.length > 0 && (
            <section className="pd-mix-summary" data-mix-summary>
              <h2>הבחירות שלכם</h2>
              <p>{summary.join(' | ')}</p>
              <small>ראו את הבחירות בהדמיה. לאחר שמירה, הפריטים יעודכנו ברשימת הקניות שלכם.</small>
            </section>
          )}
          <MeetElla variant="full" orderItemId={roomKey} screen="mix" />
          <button type="button" className="cta primary" disabled={!summary.length} onClick={() => setStep('room')}>
            להמחשת העיצוב בחדר שלי
          </button>
          <button type="button" className="cta" disabled={!summary.length} onClick={saveChoices} data-save-choices>
            שמירת הבחירות בלבד
          </button>
          {notice && <p className="pd-mix-notice">{notice}</p>}
          {status === 'local' && <small className="pd-mix-fine">נשמר במכשיר זה, יסונכרן כשיהיה חיבור.</small>}
        </>
      )}

      {step === 'room' && (
        <>
          <div className="pd-mix-lead plain">
            <div className="ey">YOUR ROOM</div>
            <h1>העיצוב שלכם, בחדר שלכם.</h1>
            <p>{photo ? 'תמונת החדר התקבלה. איך תרצו להמשיך?' : 'העלו תמונה של החדר כפי שהוא היום, ונראה איך העיצוב משתלב בו.'}</p>
          </div>
          <h2 className="pd-mix-h3">תמונת החדר שלכם</h2>
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden data-mix-camera onChange={(e) => void onFile(e.target.files?.[0]).then(() => (e.target.value = ''))} />
          <input ref={galleryRef} type="file" accept="image/*" hidden data-mix-gallery onChange={(e) => void onFile(e.target.files?.[0]).then(() => (e.target.value = ''))} />
          {photo ? (
            <>
              <img className="pd-mix-photo" src={photo} alt="תמונת החדר שלכם" data-mix-photo />
              <button type="button" className="pd-mix-link" onClick={() => galleryRef.current?.click()}>
                החלפת תמונה
              </button>
              <fieldset className="pd-mix-layout">
                <legend>האם תרצו לשנות משהו בסידור החדר?</legend>
                <label className={keepLayout ? 'on' : ''}>
                  <input type="radio" name="mix-layout" checked={keepLayout} onChange={() => setKeepLayout(true)} />
                  <span>להשאיר את הסידור הקיים</span>
                  <small>המיטה, הארון ומיקומם נשארים כפי שהם.</small>
                </label>
                <label className={!keepLayout ? 'on' : ''}>
                  <input type="radio" name="mix-layout" checked={!keepLayout} onChange={() => setKeepLayout(false)} data-mix-change-layout />
                  <span>לבחון שינוי בסידור או בריהוט</span>
                  <small>אלה תוכל לעזור לכם למצוא העמדה מתאימה.</small>
                </label>
              </fieldset>
              {!keepLayout && (
                <div className="pd-mix-ella" data-mix-ella>
                  <div className="ella-msg">
                    <strong dir="ltr">Ella</strong>
                    <p>מה תרצו לשנות בסידור? למשל: להעביר את המיטה לקיר מול החלון. אם יש מידות, כתבו אותן. אציע שינוי רק לפי מה שתכתבו.</p>
                  </div>
                  <label className="client-msg">
                    <span className="sr-only">השינוי שתרצו לבחון</span>
                    <textarea value={layoutNote} maxLength={400} onChange={(e) => setLayoutNote(e.target.value)} placeholder="כתבו כאן" />
                  </label>
                  <button type="button" className="pd-mix-link" onClick={() => setKeepLayout(true)}>
                    חזרה לסידור הקיים
                  </button>
                </div>
              )}
              <button type="button" className="cta primary" disabled={busy || (!keepLayout && !layoutNote.trim())} onClick={() => void generate()} data-mix-generate>
                {busy ? 'יוצרים את ההדמיה…' : 'ליצירת ההדמיה'}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="pd-mix-drop" onClick={() => galleryRef.current?.click()}>
                <span aria-hidden>⇧</span>
                <strong>העלאת תמונת החדר</strong>
                <small>צלמו מפתח החדר, בזווית רחבה ככל האפשר.</small>
              </button>
              <button type="button" className="cta primary" onClick={() => cameraRef.current?.click()}>
                צילום החדר במצלמה
              </button>
              <button type="button" className="cta" onClick={() => galleryRef.current?.click()}>
                בחירת תמונה מהגלריה
              </button>
              <small className="pd-mix-fine">כדאי שיראו את הקירות, הפתחים והרהיטים הקיימים.</small>
              <button type="button" className="cta" disabled>
                המשך
              </button>
            </>
          )}
          {error && (
            <p className="pd-mix-error" role="alert" data-mix-error>
              {error}
            </p>
          )}
          <button type="button" className="cta" onClick={() => setStep('choices')}>
            חזרה לבחירות שלי
          </button>
        </>
      )}

      {step === 'result' && (
        <>
          <div className="pd-mix-lead plain">
            <div className="ey">YOUR ROOM, REIMAGINED</div>
            <h1>החדר שלכם, בעיצוב שלכם.</h1>
            <p>העיצוב שבחרתם, בתוך החדר שלכם.</p>
          </div>
          {photo && (
            <>
              <h2 className="pd-mix-h3">החדר שלכם היום</h2>
              <img className="pd-mix-photo" src={photo} alt="החדר שלכם היום" />
            </>
          )}
          <h2 className="pd-mix-h3">החדר שלכם עם העיצוב</h2>
          {shownUrl ? <img className="pd-mix-photo" src={shownUrl} alt="החדר שלכם עם העיצוב" data-mix-result /> : <p className="pd-mix-empty">טוענים את ההדמיה…</p>}
          <h2 className="pd-mix-h3">הבחירות שלכם ששולבו בהדמיה</h2>
          <div className="pd-mix-chosen">
            {mix.map((c) => {
              const item = c.options[shownChoices[c.key] ?? 0] || c.original
              return (
                <figure key={c.key}>
                  <img src={item.image} alt="" referrerPolicy="no-referrer" />
                  <figcaption>{item.name}</figcaption>
                </figure>
              )
            })}
          </div>
          {shades[shownChoices.shade ?? 0] && (
            <p className="pd-mix-shade">
              <i style={{ background: shades[shownChoices.shade ?? 0].hex }} aria-hidden />
              {shades[shownChoices.shade ?? 0].name}
            </p>
          )}
          {pending ? (
            <>
              <button type="button" className="cta primary" onClick={saveResult} data-mix-save-result>
                שמירת ההדמיה והבחירות שלי
              </button>
              <small className="pd-mix-fine">הבחירות יישמרו גם ברשימת הקניות שלכם.</small>
            </>
          ) : (
            notice && <p className="pd-mix-notice">{notice}</p>
          )}
          <hr />
          <h2 className="pd-mix-h2">רוצים לנסות שילוב אחר?</h2>
          <p className="pd-mix-intro">חזרו לבחירות שלכם, בחרו חלופות אחרות וצפו בהדמיה מעודכנת. תמונת החדר תישמר.</p>
          <button type="button" className="cta" onClick={() => setStep('choices')} data-mix-update>
            לעדכון הבחירות וההדמיה
          </button>
          <small className="pd-mix-fine">ההדמיה להמחשה ולהשראה בלבד. יש לוודא מידות והתאמה לפני רכישה.</small>
        </>
      )}
    </main>
  )
}
