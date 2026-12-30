import { Measurements } from './Measurements'
import { useEffect, useRef, useState } from 'react'
import { compressPhoto } from '../RoomVisualizer'
import type { RoomKid } from '../../utils/rooms'
import { useLiveFeatures } from '../../data/liveFeatures'
import { SaveError } from './MixMatchScreen'
import type { BedType, RoomProfile, Scenario, useDesign } from './useDesign'

const BED_TYPES: [BedType, string][] = [
  ['recommend', 'תמליצו לפי הגיל'],
  ['crib', 'מיטת תינוק'],
  ['transition', 'מיטת מעבר'],
  ['child', 'מיטת יחיד לילד/ה'],
  ['teen', 'מיטת נוער רחבה'],
  ['montessori','מיטת רצפה נמוכה'],['double','מיטה זוגית'],['bunk','מיטת קומותיים'],['trundle','מיטה נפתחת'],['loft','מיטה גבוהה'],
]
const SAMPLES: [string, string][] = [
  ['crib', 'חדר עם מיטת תינוק'],
  ['transition', 'חדר עם מיטת מעבר'],
  ['child', 'חדר עם מיטת יחיד לילד/ה'],
  ['teen', 'חדר עם מיטת נוער רחבה'],
  ['two-cribs', 'חדר עם שתי מיטות תינוק'],
  ['crib-child', 'חדר עם מיטת תינוק ומיטת ילדים'],
  ['two-beds', 'חדר עם שתי מיטות ילדים'],
  ['bunk', 'חדר עם מיטת קומותיים'],
  ['three', 'חדר עם שלושה מקומות שינה'],
  ['empty', 'חדר ריק'],
]
const SCENARIOS: [Scenario, string, string][] = [
  ['existing', 'החדר שלנו, כמו שהוא', 'נשאיר את ריהוט הבסיס הקיים.'],
  ['changes', 'החדר שלנו, עם כמה שינויים', 'נשאיר את מה שאוהבים ונבחן רעיונות למיטה או לארון שמתאימים להרכב החדר.'],
  ['new', 'חדר חדש, התחלה חדשה', 'נמחיש את הסטיילינג עם ריהוט בסיס שמתאים לגיל הילדים.'],
]
/** The same limits as the server. */
const MIN_CM = 100
const MAX_CM = 1500
const MAX_FILE = 30 * 1024 * 1024

const ageType = (age: number): BedType => (!Number.isFinite(age) ? 'recommend' : age < 2 ? 'crib' : age < 4 ? 'transition' : age < 11 ? 'child' : 'teen')
/** The neutral sample room that fits the children who sleep in the room. */
export function recommendedSample(profile: RoomProfile, ages: number[]): string {
  const types = ages.map((age, i) => {
    const bed = profile.beds[i]
    const keeps = profile.scenario === 'existing' || (profile.scenario === 'changes' && bed?.mode !== 'suggest')
    return keeps || !bed || bed.type === 'recommend' ? ageType(age) : bed.type
  })
  if (types.length >= 3) return 'three'
  if (types.length === 2) return types.every((t) => t === 'crib') ? 'two-cribs' : types.includes('crib') ? 'crib-child' : 'two-beds'
  return types[0]==='bunk'?'bunk':types[0]&&SAMPLES.some(([key])=>key===types[0])?types[0]:'empty'
}
export const sampleName = (id: string) => SAMPLES.find(([key]) => key === id)?.[1] || 'חדר לדוגמה'
const samplePicture = (id: string) => `/assets/rooms/room-${id}.webp`

function Choice({ name, checked, label, hint, onChange }: { name: string; checked: boolean; label: string; hint?: string; onChange: () => void }) {
  return (
    <label className="yr-choice">
      <input type="radio" name={name} checked={checked} onChange={onChange} />
      <span>
        <strong>{label}</strong>
        {hint && <small>{hint}</small>}
      </span>
    </label>
  )
}

export function RoomStep({ design, kids, onCreate, onChoices }: { design: ReturnType<typeof useDesign>; kids: RoomKid[]; onCreate: () => void; onChoices: () => void }) {
  const state = design.state!
  const { profile, photo } = state
  const live = useLiveFeatures()
  const people = kids.length ? kids : [{ name: 'הילד/ה', age: NaN, gender: '' }]
  const ages = people.map((k) => (Number.isFinite(k.age) ? k.age : NaN))
  const recommended = recommendedSample(profile, ages)

  const change = (patch: Partial<RoomProfile>) => {
    const next = { ...profile, ...patch }
    if (next.geometry && !patch.geometry && next.geometry.complete) {
      next.geometry = { ...next.geometry, complete:false }
    }
    void design.change({ profile: next })
    // A recommended sample follows the beds; one the family picked itself stays.
    const better = recommendedSample(next, ages)
    if (photo?.source === 'sample' && photo.sample === recommended && better !== recommended) void design.setPhoto({ sample: better })
  }
  const setBed = (index: number, patch: Partial<RoomProfile['beds'][number]>) =>
    change({ beds: people.map((_, i) => ({ ...(profile.beds[i] || { mode: 'keep', type: 'recommend' }), ...(i === index ? patch : {}) })) })
  const setScenario = (scenario: Scenario) => change({ scenario, layout: 'keep', wardrobe: 'keep' })

  const wardrobes: [RoomProfile['wardrobe'], string][] =
    profile.scenario === 'new'
      ? [['keep','לא נוסיף ארון; אם קיים נשאיר אותו'], ['suggest', 'נשמח לראות הצעה לארון מתאים'], ['none', 'לא מתכננים ארון בחדר']]
      : [['keep', 'נשאיר את הארון הקיים'], ['suggest', 'נשמח לראות הצעה לארון אחר'], ['none', 'ללא ארון בחדר']]

  return (
    <>
      <div className="yr-intro">
        <span className="yr-ey">YOUR ROOM</span>
        <h1>בואו נראה את העיצוב בחדר שלכם</h1>
        <p>כמה פרטים קצרים, תמונה אחת, והקסם קורה.</p>
      </div>
      <div className="yr-note">
        <strong>הקסם הוא בסטיילינג.</strong>
        <p>
          החבילה שלכם כוללת את פריטי הסטיילינג. מיטות וארונות שנציג הם רעיונות להשראה בלבד, ואת הריהוט הבסיסי בוחרים ורוכשים בנפרד.{live.masterclass && <> המלצות לבחירה נכונה מחכות לכם ב־<bdi>Furniture Masterclass</bdi>.</>}
        </p>
      </div>
      <fieldset className="yr-group" data-room-scenario>
        <legend>איך ייראה החדר שלכם?</legend>
        {SCENARIOS.map(([value, label, hint]) => (
          <Choice key={value} name="scenario" checked={profile.scenario === value} label={label} hint={hint} onChange={() => setScenario(value)} />
        ))}
      </fieldset>

      {profile.scenario !== 'existing' && (
        <div data-room-furniture>
          <h2>המיטות בחדר</h2>
          <p className="yr-sub">
            {profile.scenario === 'new'
              ? 'נציג בהדמיה רעיונות למיטות לפי גיל הילדים והשפה של החבילה.'
              : 'לכל ילד בחבילה בחרו אם להשאיר מיטה קיימת או לראות הצעה למיטה מתאימה, גם אם עדיין אין מיטה בחדר.'}
          </p>
          {people.map((kid, i) => {
            const bed = profile.beds[i] || { mode: 'keep', type: 'recommend' }
            const isNew = profile.scenario === 'new'
            const auto = isNew && bed.type === 'recommend'
            const showType = isNew ? !auto : bed.mode === 'suggest'
            return (
              <div className="yr-bed" key={i} data-bed={i}>
                <div className="yr-bed-title">
                  <strong>{kid.name}</strong>
                  {kids.length > 0 && <span>{Number.isFinite(kid.age)?`גיל ${kid.age}`:'גיל לא ידוע'}</span>}
                </div>
                {isNew ? (
                  <>
                    <Choice name={`bed-${i}`} checked={auto} label="נשמח לקבל השראה למיטה מתאימה לפי הגיל" onChange={() => setBed(i, { type: 'recommend' })} />
                    <Choice name={`bed-${i}`} checked={!auto} label="אנחנו יודעים איזה סוג מיטה נרצה" onChange={() => setBed(i, { type: ageType(ages[i]) })} />
                  </>
                ) : (
                  <>
                    <Choice name={`bed-${i}`} checked={bed.mode === 'keep'} label="נשאיר את המיטה הקיימת" onChange={() => setBed(i, { mode: 'keep' })} />
                    <Choice name={`bed-${i}`} checked={bed.mode === 'suggest'} label="נשמח לראות הצעה למיטה מתאימה, להשראה" onChange={() => setBed(i, { mode: 'suggest' })} />
                  </>
                )}
                {showType && (
                  <label className="yr-field">
                    סוג המיטה שתרצו לראות בהדמיה
                    <select value={bed.type} aria-label={`סוג מיטה עבור ${kid.name}`} onChange={(e) => setBed(i, { type: e.target.value as BedType })}>
                      {BED_TYPES.slice(isNew ? 1 : 0).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {(isNew || showType) && <details className="yr-sub"><summary>מידות חיצוניות בפועל (אם ידועות)</summary><div className="grid grid-cols-2 gap-2">{([['width','רוחב'],['length','אורך'],['height','גובה'],['openWidth','רוחב בפתיחה']] as const).filter(([key])=>key!=='openWidth'||bed.type==='trundle').map(([key,label])=><label key={key}>{label} בס״מ<input className="w-full border p-2" type="number" min={1} max={1500} defaultValue={bed.actual?.[key]??''} onBlur={e=>setBed(i,{actual:{...bed.actual,[key]:e.target.value?Number(e.target.value):null}})}/></label>)}</div></details>}
                {(auto || (!isNew && showType)) && <p className="yr-sub">נשלב הצעה עיצובית להשראה על בסיס תמונת החדר, לפי גיל הילד והשפה של החבילה.</p>}
              </div>
            )
          })}
          <h2>ומה לגבי הארון?</h2>
          {wardrobes.map(([value, label]) => (
            <Choice key={value} name="wardrobe" checked={profile.wardrobe === value} label={label} onChange={() => change({ wardrobe: value })} />
          ))}
          <p className="yr-sub yr-brown">נשלב את ההצעות לריהוט להשראה בתוך הדמיית החדר, לצד פריטי חבילת הסטיילינג שלכם.</p>
        </div>
      )}

      <hr />
      <h2>מה מידות החדר?</h2>
      <div className="yr-two">
        <Size label="אורך בס״מ" example="350" value={profile.length} disabled={profile.skip} onSave={(length) => change({ length })} />
        <Size label="רוחב בס״מ" example="300" value={profile.width} disabled={profile.skip} onSave={(width) => change({ width })} />
      </div>
      <label className="yr-check">
        <input type="checkbox" checked={profile.skip} data-skip-size onChange={(e) => change({ skip: e.target.checked })} /> אמלא מידות בהמשך
      </label>
      {!profile.skip && !!profile.width && !!profile.length && photo?.source === "personal" && <Measurements value={profile.geometry} count={people.length} save={geometry=>change({geometry})} />}
      {profile.geometry && !profile.skip && photo?.source==='personal' && state.assessment &&
        <p role="status" className="yr-sub">{state.assessment.message}</p>}
      {profile.skip && <p className="yr-sub">אפשר להמשיך להמחשה משוערת אם ניתן להציג שינוי בטוח. היא אינה בדיקת התאמה.</p>}

      {profile.scenario === 'changes' && (
        <div data-room-layout>
          <hr />
          <h2>תרצו לבחון שינוי בסידור הריהוט?</h2>
          <Choice name="layout" checked={profile.layout === 'keep'} label="לא, נשאיר את הסידור הקיים" onChange={() => change({ layout: 'keep' })} />
          <Choice name="layout" checked={profile.layout === 'change'} label="כן, נשמח לבחון סידור אחר" onChange={() => change({ layout: 'change' })} />
          {profile.layout === 'change' && (
            <p className="yr-hint">
              הצעות העמדה הן המלצה בלבד. יש לוודא מידות, מעברים ופתיחת דלתות בחדר בפועל לפני רכישה או שינוי.
              {(profile.skip || !profile.length || !profile.width) && ' ללא מידות ההמחשה משוערת בלבד, בכפוף לבדיקת בטיחות.'}
            </p>
          )}
        </div>
      )}
      <p className="yr-sub">ריהוט בסיס והצעות להעמדתו הם להמחשה בלבד. לפני רכישה או שינוי העמדה, יש לוודא את המידות החיצוניות של הריהוט ואת המרווחים בחדר בפועל.</p>

      <Capture design={design} recommended={recommended} onCreate={onCreate} />
      <button type="button" className="yr-link center" onClick={onChoices}>
        חזרה לבחירת הפריטים בחבילה
      </button>
    </>
  )
}

/** One side of the room. A number outside a real room's range (metres, millimetres, a typo) is explained, not saved. */
function Size({ label, example, value, disabled, onSave }: { label: string; example: string; value: number | null; disabled: boolean; onSave: (value: number | null) => void }) {
  const [text, setText] = useState(value ? String(value) : '')
  const [bad, setBad] = useState(false)
  const typed = useRef(false)
  useEffect(() => {
    if (!typed.current) setText(value ? String(value) : '')
  }, [value])
  const parse = (raw: string) => (raw.trim() ? Number(raw) : null)
  const valid = (n: number | null) => n === null || (Number.isFinite(n) && n >= MIN_CM && n <= MAX_CM)
  const update = (raw: string) => {
    typed.current = true
    setText(raw)
    const n = parse(raw)
    if (valid(n)) setBad(false)
    const next = valid(n) && n ? Math.round(n) : null
    // What is saved is never an older number than the one on the screen.
    if (next !== value) onSave(next)
  }
  return (
    <label className="yr-field">
      {label}
      <input type="text" inputMode="numeric" dir="ltr" placeholder={`למשל ${example}`} value={text} disabled={disabled} aria-invalid={bad} onChange={(e) => update(e.target.value.replace(/[^\d.]/g, ''))} onBlur={() => setBad(!valid(parse(text)))} />
      {bad && !disabled && <small className="yr-bad">בסנטימטרים, בין {MIN_CM} ל־{MAX_CM}. לדוגמה: 3.5 מטר הם 350.</small>}
    </label>
  )
}

const isPhone = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/i.test(navigator.userAgent))

function Capture({ design, recommended, onCreate }: { design: ReturnType<typeof useDesign>; recommended: string; onCreate: () => void }) {
  const state = design.state!
  const { photo } = state
  const cameraRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const session = useRef(0)
  const [live, setLive] = useState<'' | 'opening' | 'ready'>('')
  const [fallback, setFallback] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [local, setLocal] = useState('')

  const stop = () => {
    session.current += 1
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
    setLive('')
  }
  useEffect(() => {
    const end = () => {
      session.current += 1
      stream.current?.getTracks().forEach((t) => t.stop())
    }
    window.addEventListener('pagehide', end)
    return () => {
      window.removeEventListener('pagehide', end)
      end()
    }
  }, [])

  const upload = async (file: File | undefined) => {
    if (!file) return // a cancelled picker keeps the current photo
    setError('')
    if (file.size > MAX_FILE) return setError('הקובץ גדול מ־30MB. נסו תמונה קטנה יותר.')
    setUploading(true)
    try {
      const image = await compressPhoto(file)
      setLocal(image)
      await design.setPhoto({ image })
    } catch {
      setError('לא הצלחנו לפתוח את התמונה. נסו לבחור JPG או PNG מהגלריה.')
    } finally {
      setLocal('')
      setUploading(false)
    }
  }
  const openCamera = async () => {
    if (isPhone() || !navigator.mediaDevices?.getUserMedia) {
      setFallback(true)
      cameraRef.current?.click()
      return
    }
    stop()
    setFallback(false)
    setLive('opening')
    const mine = ++session.current
    try {
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } }, audio: false })
      if (mine !== session.current) return media.getTracks().forEach((t) => t.stop())
      stream.current = media
      if (videoRef.current) {
        videoRef.current.srcObject = media
        await videoRef.current.play()
      }
      if (mine === session.current) setLive('ready')
    } catch {
      if (mine !== session.current) return
      stop()
      setFallback(true)
    }
  }
  const shoot = () => {
    const video = videoRef.current
    if (!video?.videoWidth) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d')?.drawImage(video, 0, 0)
    canvas.toBlob((blob) => {
      stop()
      if (blob) void upload(new File([blob], 'room.jpg', { type: 'image/jpeg' }))
    }, 'image/jpeg', 0.92)
  }

  const sample = photo?.source === 'sample' ? photo.sample : ''
  const personal = photo?.source === 'personal'
  const shown = local || (sample ? samplePicture(sample) : photo?.url || '')
  const warnings = personal && !uploading
    ? [
        photo.width < 1000 || photo.height < 600 ? 'התמונה קטנה יחסית. אם אפשר, נסו צילום חד ורחב יותר.' : '',
        photo.height > photo.width ? 'צילום לרוחב או מהפינה יעזור לראות חלק גדול יותר מהחדר.' : '',
      ].filter(Boolean)
    : []

  return (
    <div className="yr-capture" data-room-capture>
      <span className="yr-camera" aria-hidden="true">
        <i />
      </span>
      <h2>עכשיו מצלמים את החדר</h2>
      <p className="yr-sub">צילום אחד טוב, והעיצוב שלכם מקבל חיים.</p>
      <div className="yr-guide">
        <CameraGuide />
        <div>
          <strong>ככה נוכל לראות את החדר היטב</strong>
          <p>צלמו לרוחב, מפתח הדלת או מהפינה הרחוקה ביותר, כך שכמה שיותר קירות, פתחים וריהוט ייכנסו לתמונה.</p>
        </div>
      </div>
      <div className="yr-upload" data-room-photo={uploading ? 'uploading' : photo?.source || 'none'}>
        {shown ? <img src={shown} alt={sample ? sampleName(sample) : 'תמונת החדר שלכם'} /> : (
          <>
            <strong>תמונת החדר שלכם</strong>
            <p>כאן תוכלו לראות את התמונה שבחרתם.</p>
          </>
        )}
        {sample && !uploading && <small>חדר לדוגמה · {sampleName(sample)}</small>}
      </div>
      <p className="yr-status" role="status">
        {uploading ? 'שומרים את התמונה…' : sample ? '✓ נבחר חדר לדוגמה' : personal ? '✓ התמונה התקבלה' : ''}
      </p>
      {warnings.length > 0 && <p className="yr-hint">{warnings.join(' ')}</p>}

      <div className="yr-live" hidden={!live}>
        <video ref={videoRef} playsInline muted aria-label="תצוגת מצלמה" />
        <p role="status">{live === 'ready' ? 'מקמו את החדר במסגרת וצלמו.' : 'פותחים את המצלמה…'}</p>
        <div className="yr-two">
          <button type="button" className="yr-btn primary" disabled={live !== 'ready'} onClick={shoot}>
            צילום תמונה
          </button>
          <button type="button" className="yr-btn" onClick={stop}>
            ביטול
          </button>
        </div>
      </div>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden data-room-camera onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; void upload(file) }} />
      {!live && (
        <button type="button" className="yr-btn primary" disabled={uploading} onClick={() => void openCamera()}>
          <span className="yr-mini" aria-hidden="true" />
          צילום במצלמה
        </button>
      )}
      <label className={`yr-btn white${uploading ? ' off' : ''}`}>
        בחירת תמונה מהגלריה
        <input type="file" accept="image/*,.heic,.heif" disabled={uploading} data-room-gallery onClick={stop} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; void upload(file) }} />
      </label>
      {fallback && !live && (
        <div className="yr-fallback">
          המצלמה לא נפתחה כאן? אפשר לצלם במצלמת הטלפון ולבחור את התמונה מהגלריה.{' '}
          <button type="button" className="yr-link" onClick={() => cameraRef.current?.click()}>
            לפתיחת מצלמת המכשיר
          </button>
        </div>
      )}
      <div className="yr-example">
        <h3>אין לכם תמונה של החדר כרגע?</h3>
        <p>תוכלו לראות את העיצוב בחדר לדוגמה המותאם להרכב החדר שלכם.</p>
        {sample ? (
          <label className="yr-field">
            חדר הדוגמה
            <select value={sample} onChange={(e) => void design.setPhoto({ sample: e.target.value })}>
              {[...SAMPLES].sort((a, b) => Number(b[0] === recommended) - Number(a[0] === recommended)).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                  {id === recommended ? ' · מותאם להרכב החדר' : ''}
                </option>
              ))}
            </select>
            <small>העמדת הריהוט בחדר לדוגמה היא הצעה בלבד. יש לוודא את המידות וההתאמה בחדר שלכם בפועל.</small>
          </label>
        ) : (
          <button type="button" className="yr-btn white" disabled={uploading} data-room-sample onClick={() => { stop(); setError(''); void design.setPhoto({ sample: recommended }) }}>
            להדמיה בחדר לדוגמה
          </button>
        )}
      </div>
      {photo && !uploading && (
        <button type="button" className="yr-link center" data-room-remove onClick={() => void design.setPhoto({})}>
          הסרת התמונה
        </button>
      )}
      {error && (
        <p className="yr-error" role="alert">
          {error}
        </p>
      )}
      <SaveError design={design} />
      <p className="yr-fine" data-room-ready>
        {state.renderAvailable===false?'ההדמיות ממתינות לבדיקות קבלה.':state.missing || (sample ? 'בחדר לדוגמה אין צורך להזין מידות.' : '')}
      </p>
      <button type="button" className="yr-btn primary big" data-room-create disabled={state.renderAvailable===false || Boolean(state.missing) || uploading || design.pending} onClick={onCreate}>
        {design.pending ? 'אנחנו מלבישים את החדר שלכם…' : 'ליצירת ההדמיה שלי'} <span aria-hidden="true">✦</span>
      </button>
      <p className="yr-fine">התמונה נשמרת בחשבון שלכם בלבד ואינה מתפרסמת. ליצירת ההדמיה היא נשלחת ל־Gemini של Google. מומלץ לצלם בלי ילדים בתמונה.</p>
    </div>
  )
}

/** The approved diagram: bed and wardrobe in the corners, the camera in the middle of the doorway facing into the room. */
function CameraGuide() {
  return (
    <svg viewBox="0 0 360 285" role="img" aria-label="תרשים במבט על: מצלמה במרכז פתח הדלת, העדשה פונה באלכסון לתוך החדר; מיטה וארון צמודים לפינות">
      <rect x="30" y="20" width="300" height="230" fill="#fdfbf7" />
      <path d="M260 250H30V20H330V250H315" fill="none" stroke="#a49785" strokeWidth="5" />
      <path d="M150 20H244" stroke="#8ca5a4" strokeWidth="7" />
      <path d="M279 235L35 105L230 26Z" fill="#b7aa91" opacity=".26" />
      <rect x="34" y="24" width="70" height="119" rx="3" fill="#e0d4c1" stroke="#a49785" strokeWidth="2" />
      <rect x="42" y="32" width="54" height="25" rx="2" fill="#fffdfa" stroke="#c5b9a6" />
      <rect x="281" y="24" width="46" height="108" fill="#ddd5c8" stroke="#a49785" strokeWidth="2" />
      <path d="M281 78H327" stroke="#b7aa98" />
      <path d="M315 250V195" stroke="#a49785" strokeWidth="2.5" />
      <path d="M260 250A55 55 0 0 1 315 195" stroke="#a49785" strokeWidth="1.5" fill="none" />
      <path d="M279 235L154 86" stroke="#92795c" strokeDasharray="5 4" strokeWidth="1.7" />
      <path d="M154 86L157 98M154 86L166 91" stroke="#92795c" strokeWidth="1.7" strokeLinecap="round" />
      <g transform="translate(291 250) rotate(-40)">
        <rect x="-19" y="-8" width="38" height="19" rx="3" fill="#7a5f44" />
        <rect x="-9" y="-19" width="18" height="12" rx="2" fill="#7a5f44" />
        <path d="M-8 -17H8" stroke="#f0e5d4" strokeWidth="3" />
        <rect x="10" y="-4" width="5" height="5" rx="1" fill="#d8c7b0" />
      </g>
    </svg>
  )
}
