import { useMemo, useState, type ReactNode } from 'react'
import { sizedImage } from '../utils/sizedImage'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { Header } from '../components/Header'
import { DateField } from '../components/DateField'
import { PageLoading } from '../components/PageLoading'
import { useAuth } from '../contexts/AuthContext'
import { useData } from '../contexts/DataContext'
import { themeEnglishName } from '../data/packageCatalog'
import type { ThemePackage } from '../data/themePackages'
import { getChildPackageEntries, type ChildInfo, type FamilyMember } from '../utils/auth'
import { apiFetch } from '../utils/backend'
import { RETURNING_ROOM_DISCOUNT_PERCENT, UPGRADE_DISCOUNT_PERCENT, formatRoomNames, offerPriceText } from '../utils/questionnaire'
import {
  ageFromBirthDate,
  getAccountRooms,
  kidAgeAt,
  kidAgeToday,
  kidsAtPurchase,
  latestEntry,
  rememberBirthDates,
  sameKid,
  waitingKids,
  roomKids,
  packagePath,
  packagePreviewImage,
  packageThemeName,
  redesignPath,
  type AccountRoom,
  type RoomKid,
} from '../utils/rooms'
import { TextSignature } from '../components/v11/V11'
import { RoomCollectionImage } from '../components/v11/RoomCollectionImage'
import { resolveRoomTeaser } from '../components/v11/teaser'
import '../styles/family.css'
import '../styles/renewal.css'

/**
 * My Family (approved V13 + PD_07 screens, QA 22.12): one place to manage the children's rooms.
 * Room composition changes through the target room; a room is split by adding a room; nothing is deleted.
 * Every change is checked and saved by the server (design-back /api/rooms/...).
 */

type Kid = RoomKid
const kidId = (k: Kid) => `${k.name.trim()}|${k.birthDate || ''}`
const isGirl = (k: Kid) => k.gender === 'girl'
const ben = (k: Kid) => (isGirl(k) ? 'בת' : 'בן')
const todayLine = (k: Kid, purchaseDate = new Date().toISOString()) => `${k.name} · ${ben(k)} ${kidAgeToday(k, purchaseDate)}`
/** The age the package was chosen at: kept with the purchase, also after the room's children changed. */
const chosenAge = (kid: Kid, entry: ChildInfo) => (kidsAtPurchase(entry).find((k) => sameKid(k, kid)) ?? { age: kidAgeAt(kid, entry.purchaseDate) }).age

function Arrow() {
  return <span aria-hidden="true">←</span>
}

function Shell({ title, sub, update, star, children }: { title: string; sub?: ReactNode; update?: boolean; star?: boolean; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[#F8F6F2]">
      <Header />
      <main className={`pd-family ${update ? 'fam-upd' : 'fam-manage'}`} data-family-screen>
        <header className="fam-head">
          <div className="fam-serif" dir="ltr" lang="en">
            My Family
          </div>
          <h1>{title}</h1>
          {sub}
          {star && <TextSignature />}
        </header>
        {children}
      </main>
    </div>
  )
}

function Choice({ checked, onChange, title, note, type = 'checkbox', name, disabled }: { checked: boolean; onChange: () => void; title: string; note?: string; type?: 'checkbox' | 'radio'; name?: string; disabled?: boolean }) {
  return (
    <label className={`fam-choice ${checked ? 'on' : ''} ${disabled ? 'off' : ''}`}>
      <input type={type} name={name} checked={checked} onChange={onChange} disabled={disabled} />
      <span>
        <strong>{title}</strong>
        {note && <small>{note}</small>}
      </span>
    </label>
  )
}

function NewChildForm({ onDone, onBack }: { onDone: (kid: Kid) => void; onBack: () => void }) {
  const [name, setName] = useState('')
  const [birthDate, setBirthDate] = useState('')
  const [gender, setGender] = useState('')
  const age = ageFromBirthDate(birthDate)
  const valid = name.trim().length > 0 && age !== null && age <= 18
  return (
    <section className="fam-body" data-family-new-child>
      <h2 className="fam-h2">פרטי הילד או הילדה</h2>
      <label className="fam-field">
        <span>שם פרטי *</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="off" />
      </label>
      <label className="fam-field">
        <span>תאריך לידה *</span>
        <DateField required value={birthDate} max={new Date().toISOString().slice(0, 10)} onChange={setBirthDate} />
      </label>
      {age !== null && <p className="fam-age" data-draft-age>גיל נוכחי: {age} {age === 1 ? 'שנה' : 'שנים'}</p>}
      <fieldset className="fam-gender">
        <legend>עבור</legend>
        {[
          ['girl', 'ילדה'],
          ['boy', 'ילד'],
        ].map(([value, label]) => (
          <label key={value}>
            <input type="radio" name="new-kid-gender" checked={gender === value} onChange={() => setGender(value)} /> {label}
          </label>
        ))}
      </fieldset>
      <p className="fam-required">* שדות חובה</p>
      <button className="fam-cta" type="button" disabled={!valid} onClick={() => onDone({ name: name.trim(), birthDate, age: age ?? 0, gender })}>
        להמשך <Arrow />
      </button>
      <button className="fam-back" type="button" onClick={onBack}>
        <Arrow /> חזרה
      </button>
    </section>
  )
}

export function FamilyPage() {
  const navigate = useNavigate()
  const { user, loading, refreshProfile } = useAuth()
  const data = useData()
  const { packages, getPackageById, getPackageContent, loading: dataLoading } = data
  const [params, setParams] = useSearchParams()
  const view = params.get('view') || 'main'
  const roomParam = params.get('room') || ''
  const go = (next: Record<string, string>) => setParams(next)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const rooms = useMemo(() => (user ? getAccountRooms(user, packages, getPackageById) : []), [user, packages, getPackageById])
  const archivedEntries = useMemo(
    () => (user ? getChildPackageEntries(user, packages, getPackageById).filter((e) => e.child.archivedAt) : []),
    [user, packages, getPackageById],
  )
  if (loading || (user && dataLoading)) return <PageLoading />
  if (!user) return <Navigate to="/login" replace />

  const unassigned = (user.family || [])
    .filter((m) => !m.removedAt && !rooms.some((r) => r.kids.some((k) => sameKid(k, m))))
    // Moved out before the day of the age was kept: it is the purchase of the last room the child had.
    .map((m) => (m.birthDate || m.ageAt ? m : { ...m, ageAt: user.children.filter((c) => roomKids(c).some((k) => sameKid(k, m))).at(-1)?.purchaseDate }))
  const removed = (user.family || []).filter((m) => m.removedAt && !rooms.some((r) => r.kids.some((k) => sameKid(k, m))))
  const activeRoom = rooms.find((r) => (r.roomId || r.key) === roomParam)
  // A room whose designs are all in the archive: one of them can become its current design again.
  const waitingRoom = (() => {
    if (activeRoom || !roomParam || !['archive', 'confirm'].includes(view)) return undefined
    const entry = latestEntry(user.children, roomParam)
    const found = entry && archivedEntries.find((e) => e.child === entry)
    const kids = entry ? waitingKids(user, entry) : []
    return found && kids.length ? { key: roomParam, roomId: roomParam, kids, names: formatRoomNames(kids), pkg: found.pkg, entry: found.child, archived: [] } satisfies AccountRoom : undefined
  })()
  const room = activeRoom ?? waitingRoom
  const imageOf = (pkg: ThemePackage, entry?: ChildInfo) =>
    dataLoading ? '' : sizedImage(packagePreviewImage(getPackageContent(pkg.id, { wall: entry?.wallDesignOption })), 900, 72)
  /** The update screens show the collection picture (as approved); a package without one keeps its room picture. */
  const collectionImageOf = (pkg: ThemePackage, entry: ChildInfo) => {
    if (dataLoading) return ''
    const gender = (['boy', 'girl', 'unisex'] as const).find((g) => g === pkg.gender) ?? 'unisex'
    const teaser = resolveRoomTeaser(
      { gender, age: entry.age, theme: entry.theme || '', colorPreference: entry.colorPreference || '', wall: entry.wallDesignOption, package: pkg },
      data,
    ).image
    return teaser ? sizedImage(teaser, 900, 75) : imageOf(pkg, entry)
  }
  const english = (r: AccountRoom) => themeEnglishName(packageThemeName(r)) || r.pkg.englishName || packageThemeName(r)
  const archiveFor = (r?: AccountRoom) =>
    r?.roomId ? archivedEntries.filter((e) => e.child.roomId === r.roomId).sort((a, b) => b.child.purchaseDate.localeCompare(a.child.purchaseDate)) : []

  const call = async (path: string, body: unknown) => {
    setBusy(true)
    setError('')
    try {
      await apiFetch(path, { method: 'POST', body })
      await refreshProfile()
      return true
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'השינוי לא נשמר. כדאי לנסות שוב.')
      return false
    } finally {
      setBusy(false)
    }
  }
  const backToMain = (
    <button className="fam-back" type="button" onClick={() => go({})}>
      <Arrow /> חזרה לניהול חדרי הילדים
    </button>
  )
  const errorLine = error ? (
    <p className="fam-error" role="alert">
      {error}
    </p>
  ) : null

  const ctx: Ctx = { room, rooms, unassigned, busy, errorLine, backToMain, setError, call, go }

  // ------------------------------------------------------------------ main (V13)
  if (view === 'main' || (!room && ['compose', 'remove', 'update', 'ready', 'after', 'archive', 'confirm', 'done'].includes(view))) {
    return (
      <Shell
        title="ניהול חדרי הילדים"
        sub={<p className="fam-intro">כאן תוכלו לעדכן את הרכב החדרים ואת עיצובם, בהתאם לשינויים במשפחה.</p>}
      >
        {rooms.length > 0 && (
          <section className="fam-next split" data-family-next>
            <div className="fam-next-percent">
              <strong dir="ltr">{UPGRADE_DISCOUNT_PERCENT}%</strong>
              <small>לחברי המועדון</small>
            </div>
            <div>
              <h2>החדר הבא שלי</h2>
              <p>מרענון הסטיילינג ועד עיצוב מחדש</p>
              <p className="fam-offer">הנחה לחידוש חדר קיים</p>
              <p className="fam-offer" data-offer-price>{offerPriceText(UPGRADE_DISCOUNT_PERCENT)}</p>
            </div>
          </section>
        )}
        {rooms.map((r) => {
          const one = r.kids.length === 1 ? r.kids[0] : null
          return (
            <article className="fam-room" key={r.key} data-family-room={r.roomId || r.key}>
              <div className="fam-room-top">
                <div className="fam-room-copy">
                  <h2>החדר של {r.names}</h2>
                  <p className="fam-today">
                    {one ? `היום ${ben(one)} ${kidAgeToday(one, r.entry.purchaseDate)}` : r.kids.map((k) => `${k.name} ${kidAgeToday(k, r.entry.purchaseDate)}`).join(' · ')}
                  </p>
                  <hr />
                  <p className="fam-label">חבילת העיצוב הנוכחית</p>
                  <p className="fam-collection" dir="ltr" lang="en">
                    {english(r)}
                  </p>
                  <p className="fam-chosen">
                    {one
                      ? `נבחרה ${isGirl(one) ? 'כשהייתה בת' : 'כשהיה בן'} ${chosenAge(one, r.entry)}`
                      : `נבחרה ב-${new Date(r.entry.purchaseDate).getFullYear()}`}
                  </p>
                </div>
                <RoomCollectionImage className="fam-room-image" pkg={r.pkg} entry={r.entry} fallback={imageOf(r.pkg, r.entry)} />
              </div>
              <div className="fam-actions">
                <button className="fam-outline" type="button" disabled={!r.roomId} onClick={() => go({ view: 'compose', room: r.roomId || r.key })}>
                  עדכון הרכב החדר
                </button>
                <button className="fam-cta" type="button" onClick={() => go({ view: 'update', room: r.roomId || r.key })}>
                  עדכון העיצוב
                </button>
              </div>
              {r.roomId && (
                <button className="fam-link" type="button" onClick={() => go({ view: 'remove', room: r.roomId! })}>
                  הסרת חדר
                </button>
              )}
            </article>
          )
        })}
        {unassigned.length > 0 && (
          <section className="fam-unassigned" data-family-unassigned>
            <h2 className="fam-h3">ללא חדר פעיל כרגע</h2>
            {unassigned.map((m) => (
              <div className="fam-kidrow" key={kidId(m)}>
                <span>{todayLine(m)}</span>
                <button className="fam-small" type="button" onClick={() => go({ view: 'profile', kid: kidId(m) })}>
                  ניהול פרופיל
                </button>
              </div>
            ))}
            <p className="fam-note">אפשר לצרף לחדר קיים דרך ״עדכון הרכב החדר״, או לעצב עבורם חדר נוסף.</p>
          </section>
        )}
        {removed.length > 0 && (
          <details className="fam-unassigned fam-removed" data-family-removed>
            <summary>פרופילים שהוסרו מהניהול הפעיל</summary>
            {removed.map((m) => (
              <div className="fam-kidrow" key={kidId(m)}>
                <span>{todayLine(m)}</span>
                <button
                  className="fam-small"
                  type="button"
                  disabled={busy}
                  onClick={() => void call('/api/rooms/family/return-profile', { child: m })}
                >
                  החזרה לניהול הפעיל
                </button>
              </div>
            ))}
            <p className="fam-note">החבילות והתיעוד נשמרו. אחרי ההחזרה אפשר לשייך לחדר קיים או לעצב חדר חדש.</p>
            {errorLine}
          </details>
        )}
        <section className="fam-another" data-family-another>
          <img src="/assets/family/open-door.webp" alt="" />
          <div>
            <h2>חדר נוסף, עולם חדש</h2>
            <p>לעיצוב חדר נוסף לצד החדרים הקיימים.</p>
            {rooms.length > 0 && <p className="fam-offer strong" data-offer-price>{RETURNING_ROOM_DISCOUNT_PERCENT}% הנחה לחברי המועדון<br /><small>{offerPriceText(RETURNING_ROOM_DISCOUNT_PERCENT)}</small></p>}
            <button className="fam-cta" type="button" onClick={() => go({ view: 'add' })}>
              <span aria-hidden="true">+</span> <span>הוספת חדר נוסף</span>
            </button>
          </div>
        </section>
        <button className="fam-back" type="button" onClick={() => navigate('/account')}>
          <Arrow /> חזרה לאזור האישי
        </button>
      </Shell>
    )
  }

  // ------------------------------------------------------------------ composition (by target room)
  if (view === 'compose' && room) return <Compose key={room.key} ctx={ctx} />
  if (view === 'after' && room) {
    const many = room.kids.length > 1
    const left = (params.get('left') || '').split(',').filter(Boolean)
    const archive = archiveFor(room)
    return (
      <Shell title="הרכב החדר עודכן" sub={<p className="fam-room-name">החדר של {room.names}</p>}>
        <section className="fam-body" data-family-after>
          <p className="fam-note center">{room.kids.map((k) => `${k.name} ${ben(k)} ${kidAgeToday(k, room.entry.purchaseDate)}`).join(' · ')}</p>
          <RoomCollectionImage className="fam-hero" pkg={room.pkg} entry={room.entry} fallback={imageOf(room.pkg, room.entry)} />
          <p className="fam-collection center" dir="ltr" lang="en">
            {english(room)}
          </p>
          <p className="fam-label center">חבילת העיצוב הנוכחית</p>
          {left.map((name) => (
            <p className="fam-note center" key={name}>
              {name} לא משויך/ת כרגע לחדר פעיל.
            </p>
          ))}
          {many ? (
            <>
              <div className="fam-next small">
                <h2>החדר הבא שלי</h2>
                <p>עיצוב שמתאים לעולם של {room.kids.length === 2 ? 'שניהם' : 'כולם'}.</p>
                <p className="fam-offer" data-offer-price>{UPGRADE_DISCOUNT_PERCENT}% הנחה לחידוש חדר קיים<br />{offerPriceText(UPGRADE_DISCOUNT_PERCENT)}</p>
                <button className="fam-cta" type="button" onClick={() => go({ view: 'ready', room: roomParam })}>
                  לגלות את העיצוב הבא <Arrow />
                </button>
              </div>
              {archive.length > 0 && (
                <button className="fam-outline wide" type="button" onClick={() => go({ view: 'archive', room: roomParam })}>
                  בחירת חבילה מהארכיון <Arrow />
                </button>
              )}
              <p className="fam-note center">אפשר להמשיך עם העיצוב הנוכחי.</p>
            </>
          ) : (
            <button className="fam-cta" type="button" onClick={() => go({ view: 'update', room: roomParam })}>
              לעדכון העיצוב <Arrow />
            </button>
          )}
          {backToMain}
        </section>
      </Shell>
    )
  }

  // ------------------------------------------------------------------ remove a room
  if (view === 'remove' && room) return <RemoveRoom key={room.key} ctx={ctx} />

  // ------------------------------------------------------------------ add a room
  if (view === 'add') return <AddRoom ctx={ctx} />

  // ------------------------------------------------------------------ profile with no active room
  if (view === 'profile') {
    const member = unassigned.find((m) => kidId(m) === params.get('kid'))
    if (!member) return <Navigate to="/account/family" replace />
    return (
      <Shell title="ניהול פרופיל" sub={<p className="fam-room-name">{member.name}</p>}>
        <section className="fam-body" data-family-profile>
          <div className="fam-kidrow">
            <span>{todayLine(member)}</span>
          </div>
          <h2 className="fam-h3">הסרת פרופיל מהניהול הפעיל</h2>
          <p className="fam-note center">הפרופיל לא יופיע בניהול חדרי הילדים. תזכורות והצעות עיצוב עבורו ייפסקו.</p>
          <p className="fam-note center muted">החבילות והתיעוד הקודם יישמרו בארכיון.</p>
          {errorLine}
          <button
            className="fam-outline wide"
            type="button"
            disabled={busy}
            onClick={async () => {
              if (await call('/api/rooms/family/remove-profile', { child: member })) go({})
            }}
          >
            <Arrow /> הסרת פרופיל מהניהול הפעיל
          </button>
          <button className="fam-back" type="button" onClick={() => go({})}>
            <Arrow /> ביטול
          </button>
        </section>
      </Shell>
    )
  }

  // ------------------------------------------------------------------ update the design (entry)
  if (view === 'update' && room) {
    const archive = archiveFor(room)
    return (
      <Shell title="עדכון העיצוב" update>
        <section className="fam-body" data-family-update>
          <RoomCard room={room} image={collectionImageOf(room.pkg, room.entry)} english={english(room)} note="העיצוב הקיים נשמר עד לאישור השינוי." />
          <h2 className="fam-h2 big">החדר הבא שלי</h2>
          <p className="fam-note center dark">עיצוב לאהבות של היום.</p>
          <div className="fam-split">
            <div className="fam-split-copy">
              <h3>עיצוב מחדש</h3>
              <p>
                חבילת עיצוב חדשה
                <br />
                {room.kids.length === 1 ? `בהתאמה ל${room.kids[0].name} של היום.` : 'בהתאמה לחדר של היום.'}
              </p>
              <button className="fam-cta" type="button" onClick={() => go({ view: 'ready', room: roomParam })}>
                להתאמת העיצוב הבא <Arrow />
              </button>
            </div>
            <div className="fam-split-offer">
              <strong>{UPGRADE_DISCOUNT_PERCENT}%</strong>
              <span dir="ltr">Petite Club</span>
              <small>הנחה לחידוש<br />חדר קיים</small>
            </div>
          </div>
          {archive.length > 0 && (
            <button className="fam-row-link" type="button" onClick={() => go({ view: 'archive', room: roomParam })} data-family-archive-entry>
              <span>
                <strong>בחירה מחבילות שכבר רכשתם</strong>
                <small>מתוך Design Archive · ללא רכישה נוספת</small>
              </span>
              <Arrow />
            </button>
          )}
          {backToMain}
        </section>
      </Shell>
    )
  }
  if (view === 'ready' && room) {
    return (
      <Shell title="החדר הבא שלי" update star>
        <section className="fam-body" data-family-ready>
          <div className="fam-ready">
            <img src="/assets/family/open-door.webp" alt="" />
            <div>
              <h2>עולם חדש</h2>
              <p>לאהבות של היום.</p>
              <hr />
              <h3>החדר של {room.names}</h3>
              <p>{room.kids.map((k) => (room.kids.length > 1 ? `${k.name} ${kidAgeToday(k, room.entry.purchaseDate)}` : `היום ${ben(k)} ${kidAgeToday(k, room.entry.purchaseDate)}`)).join(' · ')}</p>
              <p>{room.kids.length > 1 ? `${room.kids.length} ילדים בחדר` : 'ילד אחד בחדר'}</p>
              {room.roomId && (
                <button className="fam-link" type="button" onClick={() => go({ view: 'compose', room: roomParam })}>
                  לעדכון פרטים
                </button>
              )}
            </div>
          </div>
          <p className="fam-note center">הפרטים שלכם כבר שמורים.</p>
          <p className="fam-note center dark">
            {room.kids.length === 1 ? `בואו נבחר עיצוב שמתאים ל${room.kids[0].name} היום.` : 'בואו נבחר עיצוב שמתאים לאהבות של היום.'}
          </p>
          <div className="fam-club">
            <strong>{UPGRADE_DISCOUNT_PERCENT}%</strong>
            <div>
              <span dir="ltr">Petite Club</span>
              <small>הנחה לחידוש חדר קיים</small>
            </div>
          </div>
          <button className="fam-cta" type="button" onClick={() => navigate(room.roomId ? redesignPath([room.roomId]) : '/questionnaire?new=1')}>
            להתאמת העיצוב הבא <Arrow />
          </button>
          <button className="fam-back" type="button" onClick={() => go({ view: 'update', room: roomParam })}>
            <Arrow /> חזרה לעדכון העיצוב
          </button>
        </section>
      </Shell>
    )
  }

  // ------------------------------------------------------------------ from the archive: pick → confirm → done
  if ((view === 'archive' || view === 'confirm') && room) {
    const archive = archiveFor(room)
    const picked = archive.find((e) => (e.child.orderItemId || e.child.purchaseDate) === params.get('pick'))
    if (view === 'confirm' && picked) {
      return (
        <Shell title="עדכון העיצוב" update star>
          <section className="fam-body" data-family-confirm>
            <h2 className="fam-h2">{activeRoom ? 'לאשר את החלפת העיצוב?' : 'להחזיר את העיצוב לחדר?'}</h2>
            <div className="fam-card">
              <h3 className="fam-card-title">החדר של {room.names}</h3>
              <p className="fam-note center">{room.kids.map((k) => `היום ${ben(k)} ${kidAgeToday(k, room.entry.purchaseDate)}`).join(' · ')}</p>
              <hr />
              <div className="fam-swap">
                {activeRoom && (
                  <>
                    <figure>
                      <img src={collectionImageOf(room.pkg, room.entry)} alt="" />
                      <figcaption>
                        <span dir="ltr">{english(room)}</span>
                        <small>העיצוב הנוכחי</small>
                      </figcaption>
                    </figure>
                    <span className="fam-swap-arrow" aria-hidden="true">
                      ←
                    </span>
                  </>
                )}
                <figure>
                  <img src={collectionImageOf(picked.pkg, picked.child)} alt="" />
                  <figcaption>
                    <span dir="ltr">{themeEnglishName(picked.child.theme || picked.pkg.name) || picked.pkg.englishName || picked.pkg.name}</span>
                    <small>העיצוב שנבחר</small>
                  </figcaption>
                </figure>
              </div>
            </div>
            <div className="fam-info">
              {activeRoom && <span>העיצוב הנוכחי יישמר בארכיון.</span>}
              <span>הבחירות והתיעוד שלכם יישמרו.</span>
              <span>ללא תשלום נוסף.</span>
            </div>
            {errorLine}
            <button
              className="fam-cta"
              type="button"
              disabled={busy || !picked.child.orderItemId}
              onClick={async () => {
                if (await call(`/api/rooms/${encodeURIComponent(room.roomId!)}/restore`, { orderItemId: picked.child.orderItemId })) {
                  go({ view: 'done', room: roomParam, ...(activeRoom ? { was: english(room) } : {}) })
                }
              }}
            >
              אישור ועדכון החדר <Arrow />
            </button>
            <button className="fam-back" type="button" onClick={() => go({ view: 'archive', room: roomParam })}>
              <Arrow /> חזרה לבחירה
            </button>
          </section>
        </Shell>
      )
    }
    return (
      <Shell title="בחירה מהארכיון" update star>
        <section className="fam-body" data-family-archive>
          <p className="fam-note center">החבילות שכבר רכשתם וזמינות לחדר זה.</p>
          {archive.length === 0 && <p className="fam-note center">אין עדיין חבילות קודמות לחדר הזה.</p>}
          {archive.map((e) => {
            const id = e.child.orderItemId || e.child.purchaseDate
            const kids = kidsAtPurchase(e.child)
            return (
              <div key={id} data-archive-pick={id}>
                <div className="fam-card">
                <h3 className="fam-card-title">החדר של {room.names}</h3>
                <p className="fam-note center">{room.kids.map((k) => `היום ${ben(k)} ${kidAgeToday(k, room.entry.purchaseDate)}`).join(' · ')}</p>
                <hr />
                <div className="fam-room-top">
                  <div className="fam-room-copy">
                    <p className="fam-collection" dir="ltr" lang="en">
                      {themeEnglishName(e.child.theme || e.pkg.name) || e.pkg.englishName || e.pkg.name}
                    </p>
                    <p className="fam-chosen">
                      {kids.length === 1 ? `נרכשה ${isGirl(kids[0]) ? 'כשהייתה בת' : 'כשהיה בן'} ${kids[0].age}` : `נרכשה עבור ${formatRoomNames(kids)}`}
                    </p>
                    <p className="fam-chosen">נרכשה בשנת {new Date(e.child.purchaseDate).getFullYear()}</p>
                    <button className="fam-link plain" type="button" onClick={() => navigate(`/package/${e.pkg.id}${e.child.orderItemId ? `?item=${encodeURIComponent(e.child.orderItemId)}` : ''}`)}>
                      לצפייה בחבילה <Arrow />
                    </button>
                  </div>
                  <img src={collectionImageOf(e.pkg, e.child)} alt="" />
                </div>
                </div>
                <button className="fam-cta" type="button" disabled={!e.child.orderItemId} onClick={() => go({ view: 'confirm', room: roomParam, pick: id })}>
                  בחירה בחבילה זו <Arrow />
                </button>
              </div>
            )
          })}
          <p className="fam-note center">הבחירה אינה כרוכה בתשלום נוסף.
            <br />
            אפשר לצפות בחבילה לפני שמחליפים.</p>
          <button className="fam-back" type="button" onClick={() => (activeRoom ? go({ view: 'update', room: roomParam }) : go({}))}>
            <Arrow /> {activeRoom ? 'חזרה לעדכון העיצוב' : 'חזרה לניהול חדרי הילדים'}
          </button>
        </section>
      </Shell>
    )
  }
  if (view === 'done' && room) {
    return (
      <Shell title="העיצוב עודכן בהצלחה" update star>
        <section className="fam-body" data-family-done>
          <div className="fam-card">
            <h3 className="fam-card-title">החדר של {room.names}</h3>
            <p className="fam-note center">{room.kids.map((k) => `היום ${ben(k)} ${kidAgeToday(k, room.entry.purchaseDate)}`).join(' · ')}</p>
            <hr />
            <img className="fam-hero" src={collectionImageOf(room.pkg, room.entry)} alt="" />
            <p className="fam-collection center" dir="ltr" lang="en">
              {english(room)}
            </p>
            <p className="fam-label center">חבילת העיצוב הפעילה בחדר</p>
          </div>
          {params.get('was') && (
            <p className="fam-note center">
              <span dir="ltr">{params.get('was')}</span> נשמרה ב־Design Archive.
              <br />
              הבחירות והתיעוד הקודמים נשמרו.
            </p>
          )}
          <button className="fam-cta" type="button" onClick={() => navigate(packagePath(room))}>
            לחבילת העיצוב <Arrow />
          </button>
          {backToMain}
        </section>
      </Shell>
    )
  }
  return <Navigate to="/account/family" replace />

}

interface Ctx {
  room?: AccountRoom
  rooms: AccountRoom[]
  unassigned: FamilyMember[]
  busy: boolean
  errorLine: ReactNode
  backToMain: ReactNode
  setError: (value: string) => void
  call: (path: string, body: unknown) => Promise<boolean>
  go: (next: Record<string, string>) => void
}

// ================================================================== sub-screens with their own drafts (top level, so their state survives re-renders)
function Compose({ ctx }: { ctx: Ctx }) {
  const { rooms, unassigned, busy, errorLine, backToMain, setError, call, go } = ctx
  const r = ctx.room!
  const [draft, setDraft] = useState<Kid[]>(() => r.kids.map((k) => ({ ...k })))
  const [adding, setAdding] = useState(false)
  const [vacatedChoice, setVacatedChoice] = useState<Record<string, 'remove' | 'design'>>({})
  const original = r.kids
  const removed = original.filter((k) => !draft.some((d) => sameKid(d, k)))
  const others = rooms.filter((o) => o !== r)
  const candidates: { kid: Kid; from?: AccountRoom }[] = [
    ...others.flatMap((o) => o.kids.map((kid) => ({ kid, from: o }))),
    ...unassigned.map((kid) => ({ kid })),
  ]
  const vacated = others.filter((o) => o.roomId && o.kids.every((k) => draft.some((d) => sameKid(d, k))))
  const changed = removed.length > 0 || draft.length !== original.length
  if (adding) {
    return (
      <Shell title="הוספת ילד חדש" sub={<p className="fam-room-name">לחדר של {r.names}</p>}>
        <NewChildForm
          onBack={() => setAdding(false)}
          onDone={(kid) => {
            if (draft.some((d) => sameKid(d, kid)) || candidates.some((c) => sameKid(c.kid, kid))) {
              setError(`${kid.name} כבר מופיע/ה במשפחה. אפשר לצרף מתוך הרשימה.`)
            } else setDraft((list) => [...list, kid])
            setAdding(false)
          }}
        />
      </Shell>
    )
  }
  const save = async () => {
    if (!(await call(`/api/rooms/${encodeURIComponent(r.roomId!)}/composition`, { children: draft }))) return
    const designFor = vacated.find((o) => vacatedChoice[o.roomId!] === 'design')
    if (designFor) go({ view: 'add' })
    else go({ view: 'after', room: r.roomId!, ...(removed.length ? { left: removed.map((k) => k.name).join(',') } : {}) })
  }
  return (
    <Shell title="עדכון הרכב החדר" sub={<p className="fam-room-name">החדר של {r.names}</p>}>
      <section className="fam-body" data-family-compose>
        <h2 className="fam-h3">ילדים בחדר כעת</h2>
        {original.map((k) => {
          const gone = !draft.some((d) => sameKid(d, k))
          return (
            <div className={`fam-kidrow ${gone ? 'gone' : ''}`} key={kidId(k)} data-kid-row={k.name}>
              <span>
                {todayLine(k, r.entry.purchaseDate)}
                {gone && <small>השיוך יוסר לאחר האישור</small>}
              </span>
              {gone ? (
                <button className="fam-small" type="button" onClick={() => setDraft((list) => [...list, k])}>
                  ביטול הסרה
                </button>
              ) : (
                original.length > 1 && (
                  <button className="fam-small" type="button" disabled={draft.length <= 1} onClick={() => setDraft((list) => list.filter((d) => !sameKid(d, k)))}>
                    הסרת שיוך
                  </button>
                )
              )}
            </div>
          )
        })}
        <h2 className="fam-h3">צירוף ילד לחדר</h2>
        {candidates.length > 0 && <p className="fam-note">בחרו רק אם תרצו לצרף ילד נוסף.</p>}
        {candidates.map(({ kid, from }) => {
          const on = draft.some((d) => sameKid(d, kid))
          return (
            <Choice
              key={kidId(kid) + (from?.key || '')}
              checked={on}
              onChange={() => setDraft((list) => (on ? list.filter((d) => !sameKid(d, kid)) : [...list, kid]))}
              title={todayLine(kid, from?.entry.purchaseDate)}
              note={from ? `כיום בחדר של ${from.names}` : 'ללא חדר פעיל כרגע'}
            />
          )
        })}
        {draft.filter((d) => !original.some((o) => sameKid(o, d)) && !candidates.some((c) => sameKid(c.kid, d))).map((k) => (
          <div className="fam-kidrow new" key={kidId(k)}>
            <span>
              {todayLine(k)}
              <small>ילד חדש במשפחה</small>
            </span>
            <button className="fam-small" type="button" onClick={() => setDraft((list) => list.filter((d) => !sameKid(d, k)))}>
              הסרה
            </button>
          </div>
        ))}
        <button className="fam-outline wide" type="button" onClick={() => setAdding(true)}>
          <Arrow /> <span>הוספת ילד חדש +</span>
        </button>
        {original.length > 1 && <p className="fam-note center">ילד שמוסר מהחדר יישאר ללא חדר פעיל עד שיוך לחדר אחר.</p>}
        {changed && (
          <>
            <hr />
            <h2 className="fam-h3 center">לאחר השינוי</h2>
            <div className="fam-info" data-family-summary>
              <strong>החדר של {formatRoomNames(draft)}</strong>
              {removed.map((k) => (
                <span key={kidId(k)}>{k.name} לא {isGirl(k) ? 'תשויך' : 'ישויך'} לחדר פעיל כרגע.</span>
              ))}
              {vacated.map((o) => (
                <span key={o.key}>החדר של {o.names} יתפנה.</span>
              ))}
            </div>
            {vacated.map((o) => (
              <div key={o.key} data-family-vacated>
                <h3 className="fam-h3 center">מה תרצו לעשות בחדר שהתפנה?</h3>
                <Choice
                  type="radio"
                  name={`vacated-${o.key}`}
                  checked={vacatedChoice[o.roomId!] === 'design'}
                  onChange={() => setVacatedChoice((c) => ({ ...c, [o.roomId!]: 'design' }))}
                  title={`לעצב לילד נוסף · ${RETURNING_ROOM_DISCOUNT_PERCENT}% הנחה`}
                />
                <Choice
                  type="radio"
                  name={`vacated-${o.key}`}
                  checked={vacatedChoice[o.roomId!] !== 'design'}
                  onChange={() => setVacatedChoice((c) => ({ ...c, [o.roomId!]: 'remove' }))}
                  title="להסיר מהחדרים הפעילים"
                />
                <p className="fam-note center">
                  החדר יוסר מהחדרים הפעילים. חבילות העיצוב והתיעוד שלו יישמרו בארכיון וב־My Room Story. תמיד תוכלו להוסיף חדר נוסף בעתיד.
                </p>
              </div>
            ))}
            {errorLine}
            <button className="fam-cta" type="button" disabled={busy || draft.length === 0} onClick={save} data-family-save>
              אישור השינוי <Arrow />
            </button>
            <button className="fam-back" type="button" onClick={() => setDraft(original.map((k) => ({ ...k })))}>
              <Arrow /> ביטול השינויים
            </button>
          </>
        )}
        {!changed && backToMain}
      </section>
    </Shell>
  )
}

function RemoveRoom({ ctx }: { ctx: Ctx }) {
  const { rooms, busy, errorLine, call, go } = ctx
  const r = ctx.room!
  const others = rooms.filter((o) => o !== r && o.roomId)
  const [moveTo, setMoveTo] = useState<string>('')
  const who = formatRoomNames(r.kids)
  const dest = others.find((o) => o.roomId === moveTo)
  return (
    <Shell title="הסרת חדר" sub={<p className="fam-room-name">החדר של {r.names}</p>}>
      <section className="fam-body" data-family-remove>
        <h2 className="fam-h2">לפני הסרת החדר</h2>
        <p className="fam-note center">מה תרצו לעשות לגבי {who}?</p>
        {others.map((o) => (
          <Choice
            key={o.key}
            type="radio"
            name="move-to"
            checked={moveTo === o.roomId}
            onChange={() => setMoveTo(o.roomId!)}
            title={`לצרף לחדר של ${o.names}`}
            note={`החדר יהפוך לחדר של ${formatRoomNames([...o.kids, ...r.kids])}`}
          />
        ))}
        <Choice type="radio" name="move-to" checked={moveTo === ''} onChange={() => setMoveTo('')} title="ללא חדר פעיל כרגע" note="אפשר לצרף אותם לחדר בעתיד" />
        <hr />
        <h2 className="fam-h3 center">לאחר השינוי</h2>
        <div className="fam-info" data-family-summary>
          {dest ? <span>החדר של {formatRoomNames([...dest.kids, ...r.kids])} יישאר פעיל.</span> : others.map((o) => <span key={o.key}>החדר של {o.names} יישאר פעיל.</span>)}
          {!dest && <span>{who} לא {r.kids.length > 1 ? 'ישויכו' : isGirl(r.kids[0]) ? 'תשויך' : 'ישויך'} כרגע לחדר פעיל.</span>}
          <span>החבילות והתיעוד של {who} יישמרו בארכיון וב־My Room Story.</span>
        </div>
        {errorLine}
        <button
          className="fam-cta"
          type="button"
          disabled={busy}
          data-family-remove-confirm
          onClick={async () => {
            if (await call(`/api/rooms/${encodeURIComponent(r.roomId!)}/remove`, moveTo ? { moveTo } : {})) go({})
          }}
        >
          אישור הסרת החדר <Arrow />
        </button>
        <button className="fam-back" type="button" onClick={() => go({})}>
          <Arrow /> ביטול
        </button>
      </section>
    </Shell>
  )
}

function AddRoom({ ctx }: { ctx: Ctx }) {
  const { rooms, unassigned, backToMain } = ctx
  const navigate = useNavigate()
  // Kids who can get a room of their own: from a shared room (at least one stays) or with no active room.
  const fromShared = rooms.filter((o) => o.kids.length > 1).flatMap((o) => o.kids.map((kid) => ({ kid, from: o })))
  const options = [...fromShared, ...unassigned.map((kid) => ({ kid, from: undefined as AccountRoom | undefined }))]
  const [picked, setPicked] = useState<string[]>([])
  const [newKid, setNewKid] = useState<Kid | null>(null)
  const [wantsNew, setWantsNew] = useState(false)
  const [form, setForm] = useState(false)
  if (form) {
    return (
      <Shell title="הוספת ילד חדש">
        <NewChildForm
          onBack={() => setForm(false)}
          onDone={(kid) => {
            setNewKid(kid)
            setWantsNew(true)
            setPicked([])
            setForm(false)
          }}
        />
      </Shell>
    )
  }
  const chosen = options.filter((o) => picked.includes(kidId(o.kid)))
  // A shared room must keep at least one child.
  const emptied = rooms.filter((o) => o.kids.length > 1 && o.kids.every((k) => chosen.some((c) => sameKid(c.kid, k))))
  const kids: Kid[] = wantsNew && newKid ? [newKid] : chosen.map((c) => c.kid)
  const ready = kids.length > 0 && emptied.length === 0
  const toggle = (id: string) => {
    setWantsNew(false)
    setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]))
  }
  const start = () => {
    const payload = kids.map((k) => ({ name: k.name, gender: k.gender, age: Math.min(18, kidAgeToday(k, chosen.find((c) => c.kid === k)?.from?.entry.purchaseDate ?? new Date().toISOString())) }))
    rememberBirthDates(kids)
    navigate(`/questionnaire?new=1&kids=${encodeURIComponent(JSON.stringify(payload))}`)
  }
  return (
    <Shell title="חדר נוסף, עולם חדש" sub={<p className="fam-intro small">עיצוב חדר נוסף לצד החדרים הקיימים</p>}>
      <section className="fam-body" data-family-add>
        {rooms.length > 0 && (
          <div className="fam-info">
            <strong className="big">{RETURNING_ROOM_DISCOUNT_PERCENT}% הנחה לחברי המועדון</strong>
            <span>ההנחה תחושב אוטומטית ברכישה.</span>
          </div>
        )}
        <h2 className="fam-h2">למי מעצבים את החדר הנוסף?</h2>
        <Choice
          checked={wantsNew}
          onChange={() => (wantsNew ? setWantsNew(false) : newKid ? (setWantsNew(true), setPicked([])) : setForm(true))}
          title={newKid ? `${newKid.name} · ${ben(newKid)} ${ageFromBirthDate(newKid.birthDate) ?? newKid.age}` : 'ילד חדש במשפחה'}
          note={newKid ? 'ילד חדש במשפחה' : 'הוספת פרטים והתאמת חדר חדש'}
        />
        {options.map(({ kid, from }) => (
          <Choice
            key={kidId(kid) + (from?.key || '')}
            checked={picked.includes(kidId(kid))}
            onChange={() => toggle(kidId(kid))}
            title={todayLine(kid, from?.entry.purchaseDate)}
            note={from ? `כיום בחדר של ${from.names}` : 'ללא חדר פעיל כרגע'}
          />
        ))}
        {emptied.length > 0 && (
          <p className="fam-error" role="alert">
            לפחות ילד אחד צריך להישאר בחדר של {emptied[0].names}.
          </p>
        )}
        {ready && chosen.length > 0 && (
          <div className="fam-info" data-family-summary>
            <small>לאחר השלמת הרכישה</small>
            {rooms
              .filter((o) => chosen.some((c) => c.from === o))
              .map((o) => (
                <span key={o.key}>
                  {formatRoomNames(o.kids.filter((k) => !chosen.some((c) => sameKid(c.kid, k))))} {o.kids.length - chosen.filter((c) => c.from === o).length > 1 ? 'יישארו' : 'יישאר/תישאר'} בחדר הקיים;
                </span>
              ))}
            <span>
              ל{formatRoomNames(kids)} {kids.length > 1 ? 'יתווסף חדר משותף' : 'יתווסף חדר משלו/ה'}.
            </span>
          </div>
        )}
        <button className="fam-cta" type="button" disabled={!ready} onClick={start} data-family-add-continue>
          להמשך <Arrow />
        </button>
        <p className="fam-note center muted">השיוך משתנה רק אחרי שהרכישה הושלמה.</p>
        {backToMain}
      </section>
    </Shell>
  )
}


function RoomCard({ room, image, english, note }: { room: AccountRoom; image: string; english: string; note?: string }) {
  const one = room.kids.length === 1 ? room.kids[0] : null
  return (
    <div className="fam-card" data-family-room-card>
      <div className="fam-room-top">
        <div className="fam-room-copy">
          <h2>החדר של {room.names}</h2>
          <p className="fam-today small">{one ? `היום ${ben(one)} ${kidAgeToday(one, room.entry.purchaseDate)}` : room.kids.map((k) => `${k.name} ${kidAgeToday(k, room.entry.purchaseDate)}`).join(' · ')}</p>
          <hr />
          <p className="fam-label">חבילת העיצוב הנוכחית</p>
          <p className="fam-collection" dir="ltr" lang="en">
            {english}
          </p>
          {one && <p className="fam-chosen">נבחרה {isGirl(one) ? 'כשהייתה בת' : 'כשהיה בן'} {chosenAge(one, room.entry)}</p>}
        </div>
        <img src={image} alt="" />
      </div>
      {note && <p className="fam-note center">{note}</p>}
    </div>
  )
}

export type { FamilyMember }
