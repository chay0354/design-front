import { CollectionTeaser } from '../components/v11/CollectionTeaser'
import { useEffect, useLayoutEffect, useState } from 'react'
import { MeetElla } from '../components/MeetElla'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Header } from '../components/Header'
import { useAuth } from '../contexts/AuthContext'
import { useData } from '../contexts/DataContext'
import { type CatalogGender } from '../data/packageCatalog'
import type { ThemePackage } from '../data/themePackages'
import { apiFetch } from '../utils/backend'
import { BigIls, BrandHebrew, CollectionName, Ils, TextSignature, Swatches } from '../components/v11/V11'
import { previewRoomImage, resolveDesignPackageImagesForSelection } from '../data/designPackageImages'
import { sizedImage } from '../utils/sizedImage'
import { useRoomTeaser, resolveRoomTeaser, type RoomTeaser } from '../components/v11/teaser'
import { savePreviewLock, type PreviewLock } from '../utils/previewLock'
import '../styles/v11/s06.css'
import '../styles/v11/overrides.css'
import '../styles/renewal.css'
import { isRenewalOrder } from '../utils/rooms'
import {
  INSTALLMENTS_NOTE,
  installmentAmount,
  ROOM_PACKAGE_PRICE,
  RETURNING_ROOM_DISCOUNT_PERCENT,
  UPGRADE_DISCOUNT_PERCENT,
  formatRoomNames,
  parseRoomsParam,
  roomDesignProfile,
  type QuestionnaireChild,
} from '../utils/questionnaire'

interface RoomCard {
  name: string
  gender: CatalogGender
  age: number
  ageLabel: string
  /** The children's own gender when they are all the same (a neutral design does not change it). */
  childGender?: string
  theme: string
  colorPreference: string
  /** "paint" / "covering": picks the visualization of that wall type. */
  wall?: string
  package: ThemePackage
  index: number
  frozenTeaser?: RoomTeaser
}

function RoomMatch({ card, first }: { card: RoomCard; first: boolean }) {
  const liveTeaser = useRoomTeaser({ ...card, wall: card.wall })
  const teaser = card.frozenTeaser ?? liveTeaser
  const who = card.childGender ?? card.gender
  const waiting = who === 'girl' ? 'לה' : who === 'boy' ? 'לו' : 'לכם'
  return (
    <div className="room-match" data-room-preview={card.index}>
      {first && <div className="eyebrow">YOUR DESIGN MATCH</div>}
      <h1>העיצוב שבחרנו ל{card.name || 'חדר'}</h1>
      <p style={{ fontSize: 18 }}>הצצה קטנה לקסם שמחכה {waiting}.</p>
      <TextSignature />
      <CollectionTeaser teaser={teaser} alt={teaser.themeName} className="hero" fetchPriority={first ? 'high' : 'auto'} width={900} quality={75} />
      <CollectionName en={teaser.themeNameEn} he={teaser.themeName} enClassName="preview-collection" />
      <Swatches colors={teaser.colors} />
      <div className="palette-copy">
        <h3>{teaser.scaleName}</h3>
        {teaser.description && <p>{teaser.description}</p>}
        <p className="room-theme">חבילת {teaser.themeName} {card.ageLabel}</p>
        {card.index > 0 && <p className="room-discount">הנחה על חדר נוסף בהזמנה</p>}
      </div>
    </div>
  )
}

function LockedReveal({ card }: { card: RoomCard }) {
  // The room render itself, heavily blurred and loaded as a tiny copy, so it shows fast and reveals nothing.
  const { getColorScaleForPreference } = useData()
  const liveTeaser = useRoomTeaser({ ...card, wall: card.wall })
  const teaser = card.frozenTeaser ?? liveTeaser
  const scaleId = getColorScaleForPreference(card.colorPreference).id
  const render = previewRoomImage(resolveDesignPackageImagesForSelection(card.gender, card.age, card.theme || teaser.themeName, scaleId, card.wall))
  const image = render || teaser.image
  return (
    <div className="reveal" data-locked-reveal data-reveal-source={render ? 'render' : 'teaser'}>
      {image && <img alt="" decoding="async" src={sizedImage(image, 96, 40)} />}
      <div className="overlay">
        <svg fill="none" height="42" stroke="white" strokeWidth="1.5" viewBox="0 0 38 42" width="38" aria-hidden="true">
          <rect height="23" rx="2" width="28" x="5" y="17" />
          <path d="M11 17V10a8 8 0 0 1 16 0v7" />
        </svg>
        <div className="eyebrow">THE FULL ROOM REVEAL</div>
        <h2>הקסם השלם מחכה לכם</h2>
      </div>
    </div>
  )
}

export function PackagePreviewPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const data = useData()
  const { packages, findMatchingPackages, loading, getPackageContent } = data
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [searchParams])

  const rooms = parseRoomsParam(searchParams.get('rooms'))
  const childName = searchParams.get('childName') || ''
  const gender = (searchParams.get('gender') as CatalogGender) || 'unisex'
  const age = parseInt(searchParams.get('age') || '5', 10)
  const theme = searchParams.get('theme') || ''
  const colorPreference = searchParams.get('colorPreference') || ''
  const wallDesignOption = searchParams.get('wallDesignOption') || ''
  const additionalChildrenParam = searchParams.get('additionalChildren')
  const additionalChildren: QuestionnaireChild[] = (() => {
    try {
      return additionalChildrenParam ? (JSON.parse(additionalChildrenParam) as QuestionnaireChild[]) : []
    } catch {
      return []
    }
  })()

  const ageLabelFor = (ages: number[]) => {
    const unique = [...new Set(ages)].sort((a, b) => a - b)
    if (unique.length <= 1) return `לגיל ${unique[0] ?? ''}`
    return `לגילאי ${unique.slice(0, -1).join(', ')} ו־${unique[unique.length - 1]}`
  }

  const baseCards = rooms
    ? rooms.map((room) => {
        const profile = roomDesignProfile(room)
        return {
          name: formatRoomNames(room.children),
          childGender: room.children.length === 1 ? room.children[0].gender || profile.gender : '',
          gender: profile.gender,
          age: profile.age,
          ageLabel: ageLabelFor(room.children.map((child) => child.age)),
          theme: room.theme,
          colorPreference: room.colorPreference,
          wall: room.wallDesignOption,
        }
      })
    : [
        { name: childName, gender, age, ageLabel: `לגיל ${age}`, theme, colorPreference, wall: wallDesignOption },
        ...additionalChildren.map((child) => ({
          name: child.name,
          gender: child.gender,
          age: child.age,
          ageLabel: `לגיל ${child.age}`,
          theme: child.theme,
          colorPreference: child.colorPreference,
          wall: child.wallDesignOption,
        })),
      ]

  const candidates: RoomCard[] = baseCards
    .map((card, index) => ({
      ...card,
      index,
      package: findMatchingPackages(card.gender, card.age, card.theme, card.colorPreference)[0] || packages[0],
    }))
    .filter((card) => Boolean(card.package))

  // Keep the displayed selection and its sealed server snapshot together.
  const selectionKey = searchParams.toString()
  const [frozen, setFrozen] = useState<{ key: string; cards: RoomCard[]; lock: PreviewLock } | null>(null)
  const [freezeError, setFreezeError] = useState('')
  const [retryFreeze, setRetryFreeze] = useState(0)
  const activeLock = frozen?.key === selectionKey ? frozen : null
  const candidateKey = candidates.map(c => c.package.id + ':' + (c.wall || '')).join('|')
  useEffect(() => {
    if (loading || activeLock || !candidates.length || candidates.length !== baseCards.length) return
    let cancelled = false
    setFreezeError('')
    const cards = candidates.map(card => ({ ...card, frozenTeaser: resolveRoomTeaser(card, data) }))
    const selections = cards.map(card => {
      const content = getPackageContent(card.package.id, { wall: card.wall })
      return { packageId: card.package.id, wallDesignOption: card.wall || '', packageSnapshot: {
        ...card.package, ...(content ? { heroImage: content.heroImage, galleryImages: content.galleryImages, shoppingCategories: content.shoppingCategories } : {}),
        previewImage: card.frozenTeaser.image || '', colorPalette: card.frozenTeaser.colors, ageSharedMerged: true,
      } }
    })
    apiFetch<{ token: string; previews?: {id:string;teaser:string;colors:string[]}[] }>('/api/checkout/freeze', { body: { rooms: selections }, auth: false })
      .then(({ token, previews }) => {
        if (cancelled) return
        if (!token) throw new Error('Preview lock unavailable')
        const lockedCards=cards.map((card,i)=> {
          const server=previews?.[i]
          if(!server||server.id!==card.package.id)return card
          return {...card,frozenTeaser:{...card.frozenTeaser,image:server.teaser,colors:server.colors.length?server.colors.slice(0,6):card.frozenTeaser.colors}}
        })
        const lock: PreviewLock = { id: crypto.randomUUID(), token, expiresAt: Date.now() + 7 * 86400000,
          selections: lockedCards.map(card => ({ pkg: { ...card.package, heroImage: '', galleryImages: [], shoppingCategories: [] }, teaser: card.frozenTeaser })) }
        savePreviewLock(lock)
        setFrozen({ key: selectionKey, cards:lockedCards, lock })
      })
      .catch(() => { if (!cancelled) setFreezeError('לא ניתן לשמור כרגע את העיצוב שנבחר. נסו שוב לפני הרכישה.') })
    return () => { cancelled = true }
    // Freeze the first complete selection, not subsequent catalog refreshes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, selectionKey, candidateKey, retryFreeze, Boolean(activeLock)])
  const roomCards = activeLock?.cards ?? candidates

  // Prices come from the server (admin settings); the constants are only a fallback.
  // Signed-in members get their real price here already (10% new design, 5% another room), exactly as in the checkout.
  const renewal = isRenewalOrder(rooms, user)
  const [quote, setQuote] = useState<{ total: number; lines?: { discountType: string }[] } | null>(null)
  const [quoteFailed, setQuoteFailed] = useState(false)
  const [quoteRound, setQuoteRound] = useState(0)
  const roomCount = roomCards.length
  const roomIdsKey = (rooms ?? []).map((room) => room.roomId ?? '').join(',')
  const userId = user?.id
  useEffect(() => {
    if (roomCount === 0) return
    let cancelled = false
    setQuote(null)
    setQuoteFailed(false)
    apiFetch<{ total: number; lines?: { discountType: string }[] }>('/api/checkout/quote', {
      body: { roomCount, roomIds: roomIdsKey ? roomIdsKey.split(',') : undefined },
      auth: Boolean(userId),
    })
      .then((result) => !cancelled && setQuote(result))
      .catch(() => {
        if (!cancelled) setQuoteFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [roomCount, roomIdsKey, userId, quoteRound])

  const mainPackage = roomCards[0]?.package

  if (loading || !mainPackage) {
    return (
      <div className="min-h-screen bg-[#F8F6F2]">
        <Header />
        <div className="mx-auto max-w-xl px-4 py-24 text-center text-[#8B8B8B]">טוען...</div>
      </div>
    )
  }

  /** Another room for a family that already bought (5%), as the server priced it. */
  const returning = !renewal && Boolean(quote?.lines?.length && quote.lines.every((line) => line.discountType === 'returning'))
  const member = renewal || returning
  const listTotal = roomCards.length * ROOM_PACKAGE_PRICE
  const total = quote?.total ?? 0
  const monthly = installmentAmount(total)
  const priceReady = Boolean(quote)

  const handlePurchase = () => {
    if (!activeLock || user?.isAdmin) return
    const queryParams = rooms
      ? new URLSearchParams({ rooms: JSON.stringify(rooms) })
      : new URLSearchParams({
          childName,
          childAge: age.toString(),
          gender,
          theme,
          colorPreference,
          wallDesignOption,
          additionalChildren: JSON.stringify(additionalChildren),
        })

    queryParams.set('previewLock', activeLock.lock.id)
    if (!user) {
      sessionStorage.setItem('intended_package', mainPackage.id)
      sessionStorage.setItem('intended_checkout_query', queryParams.toString())
      navigate('/login')
    } else {
      navigate(`/checkout/${mainPackage.id}?${queryParams.toString()}`)
    }
  }

  return (
    <div className="min-h-screen bg-[#F8F6F2]">
      <Header />
      <div className="v11-s06" data-screen="v11-s06">
        <main className={member ? 'member' : undefined}>
          <section>
            {roomCards.map((card, index) => (
              <RoomMatch key={`${card.name}-${card.index}`} card={card} first={index === 0} />
            ))}
            <h2>זו רק ההתחלה.</h2>
            <p>העיצוב המלא וכל הכלים להפוך אותו למציאות מחכים לכם באזור האישי, ליישום מיידי ובקצב שלכם.</p>
            <LockedReveal card={roomCards[0]} />
            <div className="eyebrow">MIX &amp; MATCH</div>
            <h2>העיצוב שלנו. הבחירה שלכם.</h2>
            {priceReady && member ? (
              <p className="mix-copy">בחרו מתוך החלופות שנבחרו במיוחד לחבילה והעניקו לחדר את הנגיעה שלכם.</p>
            ) : (
              <p>בחרו את הפריטים שמתאימים לכם מתוך המבחר שאצרנו עבורכם, והעניקו לעיצוב את הטאץ׳ האישי שלכם.</p>
            )}
          </section>
          {!priceReady && (
            <section className="price" data-price>
              <div className="amount" data-monthly>מחשבים את המחיר…</div>
              <p className="one-time" data-one-time>{INSTALLMENTS_NOTE}</p>
              {quoteFailed && <p role="alert">לא הצלחנו לחשב את המחיר. <button type="button" onClick={() => setQuoteRound((n) => n + 1)}>ניסיון נוסף</button></p>}
            </section>
          )}
          {priceReady && member && (
            <>
              <section className="member-club" data-member-club>
                <div className="serif">Petite Club</div>
                <p>החברות במועדון כבר כלולה אצלכם.</p>
                <hr />
                <MeetElla variant="mini" />
                <p className="ella-note">מלווה אתכם במהלך יישום העיצוב.</p>
              </section>
              <section className="member-price" data-price data-member-price>
                <h2>{renewal ? 'החדר הבא שלי' : 'חדר נוסף, עולם חדש'}</h2>
                <p className="off">{renewal ? `${UPGRADE_DISCOUNT_PERCENT}% הנחה לחידוש חדר קיים` : `${RETURNING_ROOM_DISCOUNT_PERCENT}% הנחה לחדר נוסף`}</p>
                <div className="serif">Petite Club</div>
                <div className="amount" data-monthly>
                  {priceReady ? <BigIls value={monthly} /> : 'מחשבים את המחיר…'}
                </div>
                <p className="terms">
                  לחודש לשישה חודשים בלבד
                  <br />
                  {priceReady ? <>או <Ils value={total} /> בתשלום אחד</> : 'המחיר יחושב לפי ההזמנה'}
                </p>
                <p className="one-time" data-one-time>{INSTALLMENTS_NOTE}</p>
                {quoteFailed && <p role="alert">לא הצלחנו לחשב את המחיר. <button type="button" onClick={() => setQuoteRound((n) => n + 1)}>ניסיון נוסף</button></p>}
                {priceReady && total < listTotal && (
                  <>
                    <p className="was">
                      <s>במקום <Ils value={listTotal} /></s>
                    </p>
                    <p className="included">ההנחה כבר מחושבת במחיר המוצג.</p>
                  </>
                )}
                {freezeError && <p role="alert">{freezeError} <button type="button" onClick={() => setRetryFreeze(n => n + 1)}>ניסיון נוסף</button></p>}
                <button className="cta" type="button" disabled={!activeLock || user?.isAdmin || !priceReady} onClick={handlePurchase}>
                  {user?.isAdmin ? 'תצוגת מנהל — ללא רכישה' : roomCards.length > 1 ? 'לרכישת חבילות העיצוב' : 'לרכישת חבילת העיצוב'}
                  <span aria-hidden="true">←</span>
                </button>
                <p className="purchase-scope-note" data-purchase-scope>
                  הרכישה מתייחסת לחבילת העיצוב המוצגת בהצצה. מעבר לקונספט אחר לאחר קבלתה כרוך ברכישת חבילה נוספת.
                </p>
                <button className="back-link" type="button" onClick={() => navigate(-1)}>
                  חזרה לשאלון <span aria-hidden="true">←</span>
                </button>
              </section>
            </>
          )}
          {priceReady && !member && (<>
          <section className="club">
            <div className="eyebrow">LIFETIME MEMBERSHIP</div>
            <h2 className="serif">Petite Club</h2>
            <BrandHebrew>מועדון החברים שלנו</BrandHebrew>
            <p className="club-tagline">ההשראה ממשיכה גם אחרי שהחדר מוכן.</p>
            <p className="club-included">חברות לכל החיים, הכלולה ברכישת חבילת העיצוב, ללא דמי מנוי.</p>
            <MeetElla variant="card" />
            <div className="clubrow" style={{ flexDirection: 'row' }}>
              <div className="copy">
                <h3>עיצוב שמתחדש איתכם</h3>
                <p>כשהילדים גדלים, גם הצרכים שלהם משתנים. השראה ואפשרויות לשדרוג העיצוב בהתאם לגיל ולשלבי ההתפתחות של הילדים.</p>
              </div>
              <img alt="" src="/assets/qa3/grow-next-room.webp" />
            </div>
            <div className="clubrow" style={{ flexDirection: 'row-reverse' }}>
              <div className="copy">
                <h3>עוד חדר, עוד הטבה</h3>
                <p>רוצים לעצב חדר נוסף בבית? חברי המועדון נהנים מהטבות מיוחדות ברכישת חבילות נוספות.</p>
              </div>
              <img alt="" src="/assets/qa3/grow-open-door.webp" />
            </div>
            <div className="clubrow" style={{ flexDirection: 'row' }}>
              <div className="copy">
                <h3>השראה שמתחדשת כל הזמן</h3>
                <p>תכנים מתחדשים, טיפים מקצועיים ורעיונות נוספים לעיצוב חדרי הילדים, גם מעבר לחבילה שרכשתם.</p>
              </div>
              <img alt="" src="/assets/v7/club-magazine.webp" />
            </div>
          </section>
          <section className="friends">
            <h2 className="serif">Petite Friends</h2>
            <BrandHebrew>תוכנית ההמלצות</BrandHebrew>
            <h3>דברים יפים נועדו לשיתוף</h3>
            <p>כחברי Petite Club, תיהנו גם מתוכנית ההמלצות שלנו, עם הטבות מיוחדות לכם ולחברים שלכם.</p>
          </section>
          <section className="value">
            <h2>
              עיצוב בסטנדרט בינלאומי.
              <br />
              בהישג יד.
            </h2>
            <div className="value-rule" />
            <p className="credentials">מאחורי כל חבילה עומדת מעצבת פנים בעלת תואר שני בעיצוב מאיטליה ולמעלה מ־15 שנות ניסיון בארץ ובעולם.</p>
            <div className="value-lines">
              <div>עיצוב מוקפד, מדריכים והנחיות ליישום החבילה</div>
              <div>קישורים ישירים לפריטים במחירים נגישים</div>
              <div>הטבות בלעדיות אצל ספקים נבחרים</div>
            </div>
            <p className="disclosure">היישום עשוי לכלול צביעה, מדבקות, חיפויים או טפטים. הפריטים והחומרים נרכשים בנפרד.</p>
          </section>
          <section className="price" data-price>
            <div className="eyebrow">YOUR LIFETIME MEMBERSHIP</div>
            <h2>עולם של עיצוב. שלכם לתמיד.</h2>
            <p className="price-value-comparison">הידע, הניסיון והעין המקצועית של סטודיו לעיצוב פנים, בשבריר מהעלות וללא תהליך עיצוב אישי וממושך.</p>
            <div className="amount" data-monthly>
              {priceReady ? <Ils value={monthly} /> : 'מחשבים את המחיר…'}
            </div>
            <p>
              לחודש לשישה חודשים <strong><u>בלבד</u></strong>
              <br />
              {priceReady ? <>או <Ils value={total} /> בתשלום אחד</> : 'המחיר יחושב לפי ההזמנה'}
            </p>
            <p className="one-time" data-one-time>{INSTALLMENTS_NOTE}</p>
            <p className="price-included">
              {roomCards.length > 1 ? `${roomCards.length} חבילות עיצוב מלאות` : 'חבילת עיצוב מלאה'} וחברות לכל החיים ב־Petite Club, ללא דמי מנוי.
            </p>
            {quoteFailed && <p role="alert">לא הצלחנו לחשב את המחיר. <button type="button" onClick={() => setQuoteRound((n) => n + 1)}>ניסיון נוסף</button></p>}
            {freezeError && <p role="alert">{freezeError} <button type="button" onClick={() => setRetryFreeze(n => n + 1)}>ניסיון נוסף</button></p>}
            <button className="cta" type="button" disabled={!activeLock || user?.isAdmin || !priceReady} onClick={handlePurchase}>
              {user?.isAdmin ? 'תצוגת מנהל — ללא רכישה' : roomCards.length > 1 ? 'לרכישת חבילות העיצוב והצטרפות למועדון' : 'לרכישת חבילת העיצוב והצטרפות למועדון'}
            </button>
            {/* Prepurchase_Checkboxes_Review_v1 (QA 22.12): next to the purchase button in the preview. Pending legal review. */}
            <p className="purchase-scope-note" data-purchase-scope>
              הרכישה מתייחסת לחבילת העיצוב המוצגת בהצצה. לאחר קבלתה, מעבר לקונספט עיצובי אחר כרוך ברכישת חבילה נוספת.
            </p>
          </section>
          </>)}
        </main>
      </div>
    </div>
  )
}
