import { useEffect, useRef, useState } from 'react'
import { MixBoard, type MixGroup } from './mix'
import type { useDesign } from './useDesign'

type Props = {
  /** The visualization that was kept in My Room Story, rather than the latest draft. */
  saved: boolean
  design: ReturnType<typeof useDesign>
  groups: MixGroup[]
  collection: string
  onUpdate: () => void
  onChoices: () => void
  onRoom: () => void
  onShopping: () => void
  onStory: () => void
  onBack: () => void
}

export function ResultStep({ saved, design, groups, collection, onUpdate, onChoices, onRoom, onShopping, onStory, onBack }: Props) {
  const state = design.state!
  const picture = saved ? state.approved : state.result
  const kept = Boolean(picture && state.approved?.id === picture.id)
  const pending = !saved && design.pending
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)

  const approve = async () => {
    if (!picture || saving) return
    setSaving(true)
    setError(await design.approve(picture.id))
    setSaving(false)
  }

  return (
    <>
      <div className="yr-intro">
        <span className="yr-ey">YOUR ROOM, REIMAGINED</span>
        <h1>העיצוב שלכם, בחדר שלכם.</h1>
        <p>כל הקסם של חבילת העיצוב שבחרתם, עכשיו בחדר שלכם.</p>
      </div>

      {pending && (
        <div className="yr-pending" role="status" data-render-pending>
          <span aria-hidden="true">✦</span>
          <strong>אנחנו מלבישים את החדר שלכם…</strong>
          <p>זה לוקח בדרך כלל דקה או שתיים. אפשר לצאת ולחזור, ההדמיה תחכה לכם כאן.</p>
        </div>
      )}
      {!pending && !saved && design.renderError && (
        <div className="yr-error" role="alert" data-render-error>
          <p>{design.renderError}</p>
          <button type="button" className="yr-btn" onClick={onUpdate}>
            ניסיון נוסף
          </button>
        </div>
      )}

      {picture && (
        <>
          <button type="button" className="yr-zoom" onClick={() => dialog.current?.showModal()} data-result={picture.id}>
            {(pending || !picture.current) && !saved && <small>ההדמיה הקודמת</small>}
            <img src={picture.url} alt="הדמיית העיצוב בחדר שלכם" />
            <span>להגדלת ההדמיה</span>
          </button>
          <dialog ref={dialog} className="yr-dialog" aria-label="ההדמיה בגודל מלא" onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
            <button type="button" className="yr-link" onClick={() => dialog.current?.close()}>
              סגירה ×
            </button>
            <img src={picture.url} alt="ההדמיה בגודל מלא" />
          </dialog>
          <p className="yr-box center">{picture.assessment==='MEASURED_INPUT_CHECKED'?'בוצעה בדיקת התנגשויות בסיסית לנתונים שסופקו.':'המחשה משוערת להשראה בלבד.'} אין זו תוכנית מדודה או אישור התאמה ובטיחות; יש לבדוק מידות בפועל.</p>
          {picture.sample && <p className="yr-box center">ההדמיה על בסיס חדר לדוגמה. העמדת הריהוט היא הצעה בלבד, ויש לוודא את המידות וההתאמה לחדר שלכם בפועל.</p>}
          {!picture.current && !pending && (
            <div className="yr-box center" data-result-stale>
              <p>{picture.sameRoom ? 'הבחירות השתנו מאז ההדמיה האחרונה. עדכנו את ההדמיה בהתאם לבחירות.' : 'פרטי החדר או התמונה השתנו מאז ההדמיה האחרונה. עדכנו את ההדמיה כדי לראות את החדר המעודכן.'}</p>
              <button type="button" className="yr-btn primary" onClick={onUpdate}>
                לעדכון ההדמיה
              </button>
            </div>
          )}
        </>
      )}

      {picture && (
        <div className="yr-actions">
          {kept ? (
            <>
              <div className="yr-kept" data-result-kept>
                <span aria-hidden="true">✓</span>
                <div>
                  <strong>ההדמיה נשמרה ב־My Room Story</strong>
                  <p>לצד הבחירות בחבילה שלכם, בנפרד מתמונות החדר שבוצע.</p>
                  <button type="button" className="yr-link" onClick={onStory}>
                    לסיפור של החדר שלי
                  </button>
                </div>
              </div>
              <ExportRow key={picture.id} url={picture.url} collection={collection} sample={Boolean(picture.sample)} />
            </>
          ) : (
            picture.current && !pending && (
              <button type="button" className="yr-btn primary" disabled={saving} data-result-approve onClick={() => void approve()}>
                {saving ? 'שומרים…' : '✓ שמירת ההדמיה ב־My Room Story'}
              </button>
            )
          )}
          {error && (
            <p className="yr-error" role="alert">
              {error}
            </p>
          )}
          <div className="yr-retry">
            <h3>רוצים לדייק עוד קצת?</h3>
            <p>אפשר לנסות שילוב פריטים אחר מתוך החבילה שלכם או לראות את העיצוב מזווית צילום נוספת.</p>
            <button type="button" className="yr-btn white" onClick={onChoices}>
              שינוי פריטים ב־Mix &amp; Match
            </button>
            <button
              type="button"
              className="yr-btn white"
              data-result-angle
              onClick={() => {
                onRoom()
                window.setTimeout(() => document.querySelector('[data-room-capture]')?.scrollIntoView({ block: 'start' }), 80)
              }}
            >
              הדמיה מזווית צילום נוספת
            </button>
          </div>
        </div>
      )}

      {picture && (
        <>
          <h2 className="center">הבחירות בחבילה שלכם</h2>
          <MixBoard groups={groups} choices={picture.choices} />
        </>
      )}
      <button type="button" className="yr-btn primary" onClick={onShopping}>
        לרשימת הקניות שלי
      </button>
      <hr />
      <button type="button" className="yr-link center" onClick={onBack}>
        חזרה לחבילת העיצוב
      </button>
      <p className="yr-foot">
        <strong>כל הקסם בחבילת סטיילינג מוכנה לביצוע.</strong> ריהוט הבסיס, כמו מיטות וארונות, והצעות העמדתו הם להשראה ולהמחשה בלבד ואינם חלק מחבילת הסטיילינג. לפני רכישה או שינוי העמדה יש לוודא מידות ומרווחים בחדר בפועל.
      </p>
    </>
  )
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('image'))
    image.src = src
  })

/** The whole picture, untouched, with a quiet strip under it: what it is, and the logo. */
export async function exportFile(url: string, collection: string, sample: boolean): Promise<File> {
  const response = await fetch(url)
  if (!response.ok) throw new Error('download')
  const source = URL.createObjectURL(await response.blob())
  try {
    const [picture, logo] = await Promise.all([loadImage(source), loadImage('/assets/logo-designed-to-grow.png')])
    const width = picture.naturalWidth
    const strip = Math.round(width * 0.085)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = picture.naturalHeight + strip
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('canvas')
    ctx.fillStyle = '#fffdfa'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(picture, 0, 0)
    const scale = Math.min((width * 0.2) / logo.naturalWidth, (strip * 0.8) / logo.naturalHeight)
    const margin = Math.round(width * 0.02)
    ctx.drawImage(logo, width - logo.naturalWidth * scale - margin, picture.naturalHeight + (strip - logo.naturalHeight * scale) / 2, logo.naturalWidth * scale, logo.naturalHeight * scale)
    ctx.fillStyle = '#7a5f44'
    ctx.font = `${Math.round(strip * 0.27)}px Heebo, Arial, sans-serif`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.direction = 'rtl'
    ctx.fillText(sample ? 'הדמיית עיצוב בחדר לדוגמה' : 'הדמיית עיצוב', margin, picture.naturalHeight + strip / 2)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.94))
    if (!blob) throw new Error('blob')
    return new File([blob], `Petite-Dreams-${collection.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'room'}.jpg`, { type: 'image/jpeg' })
  } finally {
    URL.revokeObjectURL(source)
  }
}
function download(file: File) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 2000)
}

function ExportRow({ url, collection, sample }: { url: string; collection: string; sample: boolean }) {
  // Prepared ahead: a phone opens the share sheet only straight from the tap.
  const [file, setFile] = useState<File | null>(null)
  const [note, setNote] = useState('')
  const first = useRef(url)
  useEffect(() => {
    let off = false
    exportFile(first.current, collection, sample)
      .then((f) => !off && setFile(f))
      .catch(() => !off && setNote('לא ניתן היה להכין את קובץ ההדמיה. נסו לרענן את המסך.'))
    return () => {
      off = true
    }
  }, [collection, sample])
  const save = (message: string) => {
    if (!file) return
    download(file)
    setNote(message)
  }
  const share = async () => {
    if (!file) return
    if (!navigator.canShare?.({ files: [file] })) return save('המכשיר הזה לא תומך בשיתוף ישיר, לכן הורדנו את התמונה. אפשר לצרף אותה ל־WhatsApp.')
    try {
      await navigator.share({ files: [file], title: 'Petite Dreams' })
      setNote('')
    } catch (err) {
      if ((err as Error).name !== 'AbortError') save('השיתוף לא נפתח, לכן הורדנו את התמונה. אפשר לצרף אותה ל־WhatsApp.')
    }
  }
  return (
    <div data-result-export>
      <div className="yr-two">
        <button type="button" className="yr-btn white" disabled={!file} data-export-download onClick={() => save('ההורדה התחילה.')}>
          הורדת תמונה לטלפון
        </button>
        <button type="button" className="yr-btn white" disabled={!file} data-export-share onClick={() => void share()}>
          שיתוף ל־WhatsApp ועוד
        </button>
      </div>
      <p className="yr-fine">התמונה מיוצאת עם לוגו Petite Dreams.</p>
      <p className="yr-status" role="status">
        {note}
      </p>
    </div>
  )
}
