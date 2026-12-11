import { currentThemeName } from '../data/packageCatalog'
import { useEffect, useLayoutEffect, useState } from 'react'
import { ArrowRight, Lock, BookOpen, Sofa, Gift } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Sparkle } from '../components/BrushTitle'
import { Header } from '../components/Header'
import { useAuth } from '../contexts/AuthContext'
import { useData } from '../contexts/DataContext'
import { colorScaleDescription, displayColorScaleName } from '../data/colorScales'
import { resolveDesignPackageImagesForSelection } from '../data/designPackageImages'
import { getAgeGroup, getAgeGroupIdForAge, type CatalogGender } from '../data/packageCatalog'
import type { ThemePackage } from '../data/themePackages'
import { apiFetch } from '../utils/backend'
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

function CollectionTeaser({ src, theme }: { src: string; theme: string }) {
  return (
    <div className="relative isolate mx-auto aspect-[3/2] w-full overflow-hidden bg-[#f2ebe4]">
      {src && <img src={src} alt={theme} className="absolute inset-0 h-full w-full object-cover" />}
      <div className="absolute inset-0 flex items-center justify-center p-4">
        <div className="max-w-[75%] border border-[#e3d7cb] bg-[#fffdf9] px-5 py-5 text-center shadow-sm sm:px-9 sm:py-7">
          <p className="text-[10px] tracking-[.24em]" dir="ltr">THE COLLECTION</p>
          <p className="mt-2 font-[Heebo] text-[24px] font-light leading-[1.35] tracking-[-0.5px] text-center text-[#49362b] [text-wrap:balance]">{theme}</p>
          <div className="mx-auto my-3 h-px w-14 bg-[#a98b73]" />
          <p className="text-sm">קולקציית העיצוב שלכם</p>
        </div>
      </div>
    </div>
  )
}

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

function RoomPreview({ card }: { card: RoomCard }) {
  const { getColorScaleForPreference } = useData()
  const colorScale = getColorScaleForPreference(card.colorPreference)
  const design = resolveDesignPackageImagesForSelection(card.gender, card.age, card.theme, colorScale.id, card.wall)
  const themeName = card.theme ? currentThemeName(card.theme) : card.package.theme || card.package.name
  const description = colorScaleDescription(colorScale)
  const scaleName = displayColorScaleName(card.colorPreference) || colorScale.name

  return (
    <section className="text-center">
      <h1 className="mx-auto flex max-w-full items-center justify-center gap-2.5 font-[Heebo] text-[30px] font-light leading-[1.35] tracking-[-0.5px] text-center text-[#49362b] sm:gap-4">
        <Sparkle className="h-3 w-3 text-[#8B6A3E]" />
        <span className="min-w-0 [text-wrap:balance]">העיצוב שבחרנו ל{card.name || 'כם'}</span>
        <Sparkle className="h-3 w-3 text-[#8B6A3E]" />
      </h1>
      <p className="mt-2 text-lg [text-wrap:balance]">הצצה קטנה לעולם שלם של עיצוב</p>
      <div className="mx-auto mb-5 mt-4 h-px w-24 bg-[#c7b5a6]" aria-hidden="true" />
      <CollectionTeaser src={design.teaser} theme={themeName} />
      <div className="mt-4 flex justify-center gap-2" dir="ltr">
        {colorScale.colors.slice(0, 6).map((color) => <span key={`${color.roleLabel}-${color.hex}`} title={color.name} className="h-7 w-7 rounded-full border border-black/5 sm:h-9 sm:w-9" style={{ backgroundColor: color.hex }} />)}
      </div>
      <p className="mt-2 text-sm text-[#78665a]">{scaleName} · {card.ageLabel}</p>
      {description && <p className="mt-1 text-xs text-[#78665a]">{description}</p>}
      {card.index > 0 && <p className="mt-2 text-sm">20% הנחה על חדר נוסף</p>}
    </section>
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
      <div className="min-h-screen bg-[#FBF8F5]">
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
    <div className="min-h-screen bg-white text-[#49362b]" dir="rtl">
      <Header />
      <main className="mx-auto max-w-3xl text-center">
        <div className="px-5 pb-8 pt-8 sm:px-12">
          <p className="mb-3 text-center text-[10px] tracking-[.28em] text-[#78665a]" dir="ltr">YOUR PERSONAL DESIGN</p>
          <div className="space-y-12">{roomCards.map((card) => <RoomPreview key={`${card.name}-${card.index}`} card={card} />)}</div>
          <h2 className="mt-6 font-[Heebo] text-[30px] font-light leading-[1.35] tracking-[-0.5px] text-center text-[#49362b] [text-wrap:balance]">זו רק ההתחלה.</h2>
          <p className="mx-auto mt-3 max-w-xl leading-relaxed">גלו את העיצוב המלא שבחרנו עבורכם – את הפינות המעוצבות, כל הפריטים, הקישורים לרכישה וכל הכלים להפוך את ההשראה למציאות, בחדר שלכם.</p>
          <button type="button" onClick={handlePurchase} className="relative mt-6 w-full overflow-hidden rounded-none bg-[#a38a74] px-5 py-8 text-white hover:bg-[#91765e]">
            <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-br from-[#d3c4b3] via-[#a38a74] to-[#806b59] opacity-70" />
            <span className="relative block"><Lock className="mx-auto mb-3 h-10 w-10" strokeWidth={1.2} /><span className="block text-xs tracking-[.25em]" dir="ltr">THE FULL ROOM REVEAL</span><span className="mt-2 block font-[Heebo] text-[20px] font-light leading-[1.35] tracking-[-0.5px] text-center text-white [text-wrap:balance]">הקסם השלם מחכה לכם</span></span>
          </button>
          <p className="mt-6 text-xs tracking-[.24em]" dir="ltr">MIX &amp; MATCH</p>
          <h2 className="mt-2 font-[Heebo] text-[30px] font-light leading-[1.35] tracking-[-0.5px] text-center text-[#49362b] [text-wrap:balance]">העיצוב שלנו. הבחירה שלכם.</h2>
          <p className="mt-3 leading-relaxed">בחרו את הפריטים שנותנים את הטון בחדר מתוך מבחר שאצרנו עבורכם, והעניקו לעיצוב את הטאץ׳ האישי שלכם.</p>
        </div>
        <section className="bg-[#f8f4ef] px-5 py-9 sm:px-12">
          <Sparkle className="mx-auto h-6 w-6 text-[#a98b73]" />
          <p className="mt-3 text-xs tracking-[.24em]" dir="ltr">LIFETIME MEMBERSHIP</p>
          <h2 className="mt-2 font-serif text-4xl sm:text-5xl" dir="ltr">Petite Dreams Club</h2>
          <h3 className="mt-3 font-[Heebo] text-[24px] font-light leading-[1.35] tracking-[-0.5px] text-center text-[#49362b] [text-wrap:balance]">עיצוב שגדל יחד עם הילדים שלכם.</h3>
          <p className="mx-auto mt-3 max-w-xl leading-relaxed">הרבה מעבר לחבילת עיצוב – עולם של השראה, ידע מקצועי וכלים חכמים, שילוו אתכם בעיצוב המרחב האישי של ילדיכם.</p>
          <div className="mt-8 space-y-6">
            {[
              {Icon: BookOpen, title:'הידע של הסטודיו, אצלכם בבית', copy:'ספריית מדריכים מקצועיים וכלים חכמים לתכנון וליישום העיצוב באופן עצמאי.'},
              {Icon: Sofa, title:'עיצוב שמתחדש איתכם', copy:'כשהילדים גדלים, גם החדר שלהם משתנה. תיהנו מחבילות עיצוב מותאמות לגילם ולאהבותיהם.'},
              {Icon: Gift, title:'עוד חדר, עוד הטבה', copy:'תוכלו ליהנות מהטבה ברכישת חבילות עיצוב נוספות.'}
            ].map(({Icon,title,copy}, index) => <div key={title} className={`flex items-center gap-5 text-right ${index % 2 ? 'flex-row-reverse' : ''}`}><div className="flex aspect-[2/1] w-[44%] shrink-0 items-center justify-center bg-[#e8ddd0] text-[#a38a74]"><Icon className="h-12 w-12" strokeWidth={1} /></div><div className="flex-1 border-s-4 border-[#a98b73] ps-4"><h3 className="font-[Heebo] text-[24px] font-light leading-[1.35] tracking-[-0.5px] text-center text-[#49362b] [text-wrap:balance]">{title}</h3><p className="mt-2 text-sm leading-relaxed">{copy}</p></div></div>)}
          </div>
        </section>
        <section className="bg-[#f2eee8] px-5 py-8 text-center text-[#6d5e51] sm:px-12 sm:py-10">
          <p className="font-[Heebo] text-[15px] font-light tracking-[.08em] text-[#9b9084]" dir="ltr">PETITE CLUB</p>
          <h2 className="mt-5 font-[Heebo] text-[30px] font-medium leading-[1.4] tracking-[-0.5px] [text-wrap:balance]">עולם שלם של עיצוב.<span className="block">שלכם לתמיד.</span></h2>
          <div dir="rtl" className="mt-7 flex flex-wrap items-baseline justify-center gap-x-2 font-[Heebo]">
            <strong dir="ltr" className="text-[40px] font-medium leading-tight">{monthly} ₪</strong>
            <span className="text-xl font-light">לחודש</span>
          </div>
          <p className="mt-2 font-[Heebo] text-xl font-light">ל{INSTALLMENT_COUNT === 6 ? 'שישה' : INSTALLMENT_COUNT} חודשים <strong className="font-bold underline underline-offset-4">בלבד</strong></p>
          <p className="mt-2 font-[Heebo] text-[16px] font-light">או {total} ₪ בתשלום אחד</p>
          <div className="mx-auto mb-6 mt-10 h-px w-[70%] bg-[#c4b9a9]" aria-hidden="true" />
          <h3 className="font-[Heebo] text-[25px] font-medium leading-[1.35] [text-wrap:balance]">גישה ללא הגבלת זמן</h3>
          <p className="mx-auto mt-3 max-w-md font-[Heebo] text-[16px] font-light leading-relaxed [text-wrap:balance]">החברות במועדון Petite Club כלולה ברכישה, ללא תשלום נוסף.</p>
          <button type="button" onClick={handlePurchase} className="mx-auto mt-4 block w-full max-w-md bg-[#654b39] px-4 py-4 font-[Heebo] text-[19px] font-light leading-relaxed text-white transition-colors hover:bg-[#533e30] [text-wrap:balance]">לרכישת {roomCards.length > 1 ? 'חבילות העיצוב' : 'חבילת העיצוב'} והצטרפות למועדון Petite Club</button>
          <p className="mt-3 text-sm font-light">פריטי ההלבשה והריהוט נרכשים בנפרד.</p>
          <button type="button" onClick={() => navigate('/questionnaire')} className="mx-auto mt-6 flex items-center gap-2 text-sm"><ArrowRight className="h-4 w-4" />חזור לשאלון</button>
        </section>
      </main>
    </div>
  )
}
