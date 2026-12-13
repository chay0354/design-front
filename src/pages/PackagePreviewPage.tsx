import { useEffect, useLayoutEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Header } from '../components/Header'
import { useAuth } from '../contexts/AuthContext'
import { useData } from '../contexts/DataContext'
import { getAgeGroup, getAgeGroupIdForAge, type CatalogGender } from '../data/packageCatalog'
import type { ThemePackage } from '../data/themePackages'
import { apiFetch } from '../utils/backend'
import { BrandHebrew, CollectionName, Ils, TextSignature, Swatches } from '../components/v11/V11'
import { useRoomTeaser } from '../components/v11/teaser'
import '../styles/v11/s06.css'
import '../styles/v11/overrides.css'
import {
  INSTALLMENT_COUNT,
  ROOM_PACKAGE_PRICE,
  formatRoomNames,
  isCrossAgeRoom,
  parseRoomsParam,
  roomDesignProfile,
  roomPackagePrice,
  type QuestionnaireChild,
} from '../utils/questionnaire'

interface RoomCard {
  name: string
  gender: CatalogGender
  age: number
  ageLabel: string
  theme: string
  colorPreference: string
  /** "paint" / "covering": picks the visualization of that wall type. */
  wall?: string
  package: ThemePackage
  index: number
}

function RoomMatch({ card, first }: { card: RoomCard; first: boolean }) {
  const teaser = useRoomTeaser({ ...card, wall: card.wall })
  const waiting = card.gender === 'girl' ? 'לה' : card.gender === 'boy' ? 'לו' : 'לכם'
  return (
    <div className="room-match" data-room-preview={card.index}>
      {first && <div className="eyebrow">YOUR DESIGN MATCH</div>}
      <h1>העיצוב שבחרנו ל{card.name || 'חדר'}</h1>
      <p style={{ fontSize: 18 }}>הצצה קטנה לקסם שמחכה {waiting}.</p>
      <TextSignature />
      {teaser.image ? (
        <img alt={teaser.themeName} className="hero" src={teaser.image} />
      ) : (
        <div className="hero theme-card">
          <span>{teaser.themeName}</span>
        </div>
      )}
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
  // The blurred picture is the teaser the family already sees, so nothing from the package leaks.
  const teaser = useRoomTeaser({ ...card, wall: card.wall })
  return (
    <div className="reveal" data-locked-reveal>
      {teaser.image && <img alt="" src={teaser.image} />}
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
  const { packages, findMatchingPackages, loading } = useData()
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

  const ageLabelFor = (designAge: number, single: boolean, crossAge: boolean) => {
    if (single && !crossAge) return `לגיל ${designAge}`
    const group = getAgeGroup(getAgeGroupIdForAge(designAge))
    return `לגילאי ${group.range[0]}–${group.range[1]}`
  }

  const baseCards = rooms
    ? rooms.map((room) => {
        const profile = roomDesignProfile(room)
        return {
          name: formatRoomNames(room.children),
          gender: profile.gender,
          age: profile.age,
          ageLabel: ageLabelFor(profile.age, room.children.length === 1, isCrossAgeRoom(room)),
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
        })),
      ]

  const roomCards: RoomCard[] = baseCards
    .map((card, index) => ({
      ...card,
      index,
      package: findMatchingPackages(card.gender, card.age, card.theme, card.colorPreference)[0] || packages[0],
    }))
    .filter((card) => Boolean(card.package))

  // Prices come from the server (admin settings); the constants are only a fallback.
  const [serverTotal, setServerTotal] = useState<number | null>(null)
  const roomCount = roomCards.length
  useEffect(() => {
    if (roomCount === 0) return
    let cancelled = false
    apiFetch<{ total: number }>('/api/checkout/quote', { body: { roomCount }, auth: false })
      .then((quote) => !cancelled && setServerTotal(quote.total))
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [roomCount])

  const mainPackage = roomCards[0]?.package

  if (loading || !mainPackage) {
    return (
      <div className="min-h-screen bg-[#F8F6F2]">
        <Header />
        <div className="mx-auto max-w-xl px-4 py-24 text-center text-[#8B8B8B]">טוען...</div>
      </div>
    )
  }

  const total =
    serverTotal ?? roomCards.reduce((sum, _card, index) => sum + roomPackagePrice(ROOM_PACKAGE_PRICE, index), 0)
  const monthly = Math.round(total / INSTALLMENT_COUNT)

  const handlePurchase = () => {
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
        <main>
          <section>
            {roomCards.map((card, index) => (
              <RoomMatch key={`${card.name}-${card.index}`} card={card} first={index === 0} />
            ))}
            <h2>זו רק ההתחלה.</h2>
            <p>העיצוב המלא וכל הכלים להפוך אותו למציאות מחכים לכם באזור האישי, ליישום מיידי ובקצב שלכם.</p>
            <LockedReveal card={roomCards[0]} />
            <div className="eyebrow">MIX &amp; MATCH</div>
            <h2>העיצוב שלנו. הבחירה שלכם.</h2>
            <p>בחרו את הפריטים שמתאימים לכם מתוך המבחר שאצרנו עבורכם, והעניקו לעיצוב את הטאץ׳ האישי שלכם.</p>
          </section>
          <section className="club">
            <div className="eyebrow">LIFETIME MEMBERSHIP</div>
            <h2 className="serif">Petite Club</h2>
            <BrandHebrew>מועדון החברים שלנו</BrandHebrew>
            <p className="club-tagline">ההשראה ממשיכה גם אחרי שהחדר מוכן.</p>
            <p className="club-included">חברות לכל החיים, הכלולה ברכישת חבילת העיצוב, ללא דמי מנוי.</p>
            <div className="clubrow" style={{ flexDirection: 'row' }}>
              <div className="copy">
                <h3>עיצוב שמתחדש איתכם</h3>
                <p>כשהילדים גדלים, גם הצרכים שלהם משתנים. השראה ואפשרויות לשדרוג העיצוב בהתאם לגיל ולשלבי ההתפתחות של הילדים.</p>
              </div>
              <img alt="" src="/assets/v11/club-grow.jpg" />
            </div>
            <div className="clubrow" style={{ flexDirection: 'row-reverse' }}>
              <div className="copy">
                <h3>עוד חדר, עוד הטבה</h3>
                <p>רוצים לעצב חדר נוסף בבית? חברי המועדון נהנים מהטבות מיוחדות ברכישת חבילות נוספות.</p>
              </div>
              <img alt="" src="/assets/v11/club-room.jpg" />
            </div>
            <div className="clubrow" style={{ flexDirection: 'row' }}>
              <div className="copy">
                <h3>השראה שמתחדשת כל הזמן</h3>
                <p>תכנים מתחדשים, טיפים מקצועיים ורעיונות נוספים לעיצוב חדרי הילדים, גם מעבר לחבילה שרכשתם.</p>
              </div>
              <img alt="" src="/assets/v11/club-inspire.jpg" />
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
              <Ils value={monthly} />
            </div>
            <p>
              לחודש לשישה חודשים <u>בלבד</u>
              <br />
              או <Ils value={total} /> בתשלום אחד
            </p>
            <p className="price-included">
              {roomCards.length > 1 ? `${roomCards.length} חבילות עיצוב מלאות` : 'חבילת עיצוב מלאה'} וחברות לכל החיים ב־Petite Club, ללא דמי מנוי.
            </p>
            <button className="cta" type="button" onClick={handlePurchase}>
              {roomCards.length > 1 ? 'לרכישת חבילות העיצוב והצטרפות למועדון' : 'לרכישת חבילת העיצוב והצטרפות למועדון'}
            </button>
          </section>
        </main>
      </div>
    </div>
  )
}
