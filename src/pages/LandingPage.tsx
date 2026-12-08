import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useConsultConfig } from '../utils/consultConfig'
import { ArrowLeft, ArrowDown, ChevronsLeftRight, Volume2, VolumeX } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Header } from '../components/Header'
import { Footer } from '../components/Footer'
import { BrandDivider } from '../components/brand'
import { EditableText } from '../components/EditableText'
import { EditableImage } from '../components/EditableImage'
import { useSiteTexts } from '../data/siteTexts'

/*
 * Home page — long-form story, as in the design "Petite-Dreams-full-revised-4".
 * Every text and image can be changed by the admin (admin › טקסטים באתר › עמוד הבית).
 */

const H = '/assets/home'
const IMG = {
  hero: `${H}/01-hero-adventure.jpg`,
  growA: `${H}/02-nursery-neutral.jpg`,
  growB: `${H}/03-girls-bedroom.jpg`,
  curateA: `${H}/04-coastal-detail.jpg`,
  curateB: `${H}/05-nursery-detail.jpg`,
  saveA: `${H}/06-wall-art-detail.jpg`,
  saveB: `${H}/07-rug-detail.jpg`,
  before: `${H}/ba-before.jpg`,
  after: `${H}/ba-after.jpg`,
  world1: `${H}/09-dream-garden-nursery.jpg`,
  world2: `${H}/10-ocean-bedroom.jpg`,
  world3: `${H}/02-nursery-neutral.jpg`,
  world4: `${H}/11-nordic-acoustic-teen.jpg`,
  cardMix: `${H}/04-coastal-detail.jpg`,
  cardVisual: `${H}/08-before-after.jpg`,
  cardList: `${H}/05-nursery-detail.jpg`,
  cardTools: `${H}/06-wall-art-detail.jpg`,
  familyA: `${H}/02-nursery-neutral.jpg`,
  familyB: `${H}/12-dinosaur-bedroom.jpg`,
  finale: `${H}/12-dinosaur-bedroom.jpg`,
}

const ink = '#3C3834'
const body = '#544D47'
const olive = '#777C63'

function Divider() {
  return <BrandDivider />
}

function Section({ id, tone = 'light', label, title, children, tightBottom = false }: { id: string; tone?: 'light' | 'muted'; label: string; title: string; children: ReactNode; tightBottom?: boolean }) {
  return (
    <section id={`section-${id}`} className={`${tone === 'muted' ? 'bg-[#EFECE7]' : 'bg-[#F8F6F2]'} px-5 pt-10 ${tightBottom ? 'pb-4 sm:pb-12' : 'pb-10 sm:pb-20'} sm:pt-20`} aria-labelledby={`${id}-title`}>
      <div className="mx-auto max-w-2xl text-center">
        <EditableText k={`home.${id}.label`} as="p" className="text-[10.5px] tracking-[0.28em] text-[#7E7469] uppercase [direction:ltr]">
          {label}
        </EditableText>
        <h2 id={`${id}-title`} className="mt-3 text-[1.9rem] leading-[1.25] font-normal text-[#3C3834] sm:text-[2.5rem]" style={{ color: ink }}>
          <EditableText k={`home.${id}.title`}>{title}</EditableText>
        </h2>
        <Divider />
        {children}
      </div>
    </section>
  )
}

/** A sub-heading inside a section: a soft rectangle behind it sets it apart from the text around it. */
function SubHeading({ k, children }: { k: string; children: string }) {
  return (
    <div className="mx-auto mt-7 max-w-md bg-[#E3DBCF] px-5 py-2.5 sm:mt-9 sm:py-3">
      <EditableText k={k} as="p" className="text-[14px] tracking-[0.04em] text-[#4F4842] sm:text-[15px]">
        {children}
      </EditableText>
    </div>
  )
}

/** The key line under a sub-heading, marked with a slim olive bar. */
function Statement({ children, big = false }: { children: ReactNode; big?: boolean }) {
  return (
    <div className="mt-4 flex justify-center sm:mt-6">
      <p
        className={`${big ? 'border-r-[3px]' : 'border-r-[5px]'} border-[#A9AE96] pr-4 text-right ${
          big ? 'text-[1.8rem] leading-tight font-normal sm:text-[2.2rem]' : 'text-[1.1rem] leading-7 font-bold sm:text-xl sm:leading-8'
        }`}
        style={{ color: ink }}
      >
        {children}
      </p>
    </div>
  )
}

/**
 * The full-width green band after section 07. Its wording follows the consult switch in the admin
 * (ייעוץ אישי): with the service on it offers it, with it off it speaks only about the package.
 * The text stays hidden until the switch is known, so the other version never shows for a moment.
 */
function ConsultBand() {
  const consult = useConsultConfig()
  const on = consult?.enabled === true
  return (
    <section data-consult-band={consult ? (on ? 'on' : 'off') : 'loading'} className="bg-[#CFD0BF] px-5 py-10 text-center sm:py-14" style={{ color: ink }}>
      <div className={`mx-auto max-w-xl ${consult ? '' : 'invisible'}`}>
        {on ? (
          <>
            <h3 className="text-[1.7rem] leading-[1.3] font-normal sm:text-[2.2rem]">
              <EditableText k="home.package.selfTitle">{'מיישמים בעצמכם,\nאבל לא לבד.'}</EditableText>
            </h3>
            <span className="mx-auto my-5 block h-px w-28 bg-[#3C3834]/70 sm:my-6" aria-hidden="true" />
            <EditableText k="home.package.selfText" as="p" className="text-[15px] leading-7 sm:text-base sm:leading-8">
              {'החבילה כוללת את כל הכלים ליישום עצמאי. ואם תרצו הכוונה נוספת, תוכלו להוסיף ייעוץ אישי עם מעצבת מצוות הסטודיו.'}
            </EditableText>
            <EditableText k="home.package.selfNote" as="p" className="mt-3 text-[13px] text-[#4F4B40]">
              {'שירות אופציונלי בתוספת תשלום.'}
            </EditableText>
          </>
        ) : (
          <>
            <h3 className="text-[1.7rem] leading-[1.3] font-normal sm:text-[2.2rem]">
              <EditableText k="home.package.offTitle">{'כל הכלים בידיים שלכם.\nהקסם מתחיל אצלכם.'}</EditableText>
            </h3>
            <span className="mx-auto my-5 block h-px w-28 bg-[#3C3834]/70 sm:my-6" aria-hidden="true" />
            <EditableText k="home.package.offText" as="p" className="text-[15px] leading-7 sm:text-base sm:leading-8">
              {'כל חבילת עיצוב כוללת את כל הכלים, ההנחיות והידע המקצועי שתצטרכו כדי להפוך את העיצוב למציאות, בקלות, בביטחון ובקצב שלכם.'}
            </EditableText>
          </>
        )}
      </div>
    </section>
  )
}

function Para({ k, children, strong = false }: { k: string; children: string; strong?: boolean }) {
  return (
    <EditableText
      k={k}
      as="p"
      className={strong ? 'mt-4 text-[1.05rem] leading-7 font-bold text-[#3C3834] sm:mt-6 sm:text-lg sm:leading-8' : 'mt-3 text-[15px] leading-7 sm:mt-4 sm:text-base sm:leading-8'}
    >
      {children}
    </EditableText>
  )
}

function Pair({ a, b, k }: { a: string; b: string; k: string }) {
  return (
    <div className="mt-5 grid grid-cols-2 gap-3 sm:mt-7">
      <EditableImage k={`home.${k}.img1`} src={a} alt="" className="aspect-[4/5] w-full object-cover" />
      <EditableImage k={`home.${k}.img2`} src={b} alt="" className="aspect-[4/5] w-full object-cover" />
    </div>
  )
}

function CtaButton({ to, k, children }: { to: string; k: string; children: string }) {
  return (
    <Link
      to={to}
      className="mx-auto mt-6 flex w-full max-w-sm items-center justify-between px-7 py-4 text-[15px] text-white transition-opacity hover:opacity-90 sm:mt-8"
      style={{ backgroundColor: olive }}
    >
      <EditableText k={k}>{children}</EditableText>
      <ArrowLeft className="h-4 w-4" />
    </Link>
  )
}

/** The room before and after the styling (one designed image, both sides with their labels). */
function BeforeAfter() {
  const [split, setSplit] = useState(50)
  // While the admin edits the page, the drag layer steps aside so both pictures can be replaced.
  const { editing } = useSiteTexts()
  const box = useRef<HTMLDivElement>(null)
  const stopIntro = useRef<() => void>(() => undefined)

  // A gentle hint the first time the slider scrolls into view: center → one side → the other → center,
  // about 2.5s, once per page load. Any touch stops it at once; reduced-motion visitors don't get it.
  useEffect(() => {
    const el = box.current
    if (!el || editing) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    let frame = 0
    let done = false
    const stop = () => {
      done = true
      cancelAnimationFrame(frame)
    }
    stopIntro.current = stop
    const observer = new IntersectionObserver(
      (entries) => {
        if (done || !entries.some((e) => e.isIntersecting)) return
        observer.disconnect()
        const start = performance.now()
        const DURATION = 2500
        const tick = (now: number) => {
          if (done) return
          const t = Math.min(1, (now - start) / DURATION)
          // One smooth swing: sin over a full turn, eased at both ends.
          const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
          setSplit(50 + 22 * Math.sin(eased * Math.PI * 2))
          if (t < 1) frame = requestAnimationFrame(tick)
          else {
            setSplit(50)
            done = true
          }
        }
        frame = requestAnimationFrame(tick)
      },
      { threshold: 0.6 },
    )
    observer.observe(el)
    return () => {
      observer.disconnect()
      stop()
    }
  }, [editing])

  return (
    <div
      ref={box}
      onPointerDown={() => stopIntro.current()}
      onTouchStart={() => stopIntro.current()}
      className="relative mt-5 aspect-[2/1] w-full touch-pan-y overflow-hidden select-none sm:mt-7"
      dir="ltr"
      data-before-after
    >
      <EditableImage k="home.styling.after" src={IMG.after} alt="אחרי ההלבשה" className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
        <EditableImage k="home.styling.before" src={IMG.before} alt="לפני ההלבשה" className="absolute inset-0 h-full w-full object-cover" />
      </div>
      <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white/90" style={{ left: `${split}%` }}>
        <span className="absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#6B6B6B] shadow">
          <ChevronsLeftRight className="h-4 w-4" />
        </span>
      </div>
      <span className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-full bg-white/90 px-3 py-0.5 text-xs text-[#3C3834]">לפני</span>
      <span className="pointer-events-none absolute right-2.5 bottom-2.5 rounded-full bg-white/90 px-3 py-0.5 text-xs text-[#3C3834]">אחרי</span>
      {!editing && <input
        type="range"
        min={0}
        max={100}
        value={split}
        onChange={(e) => {
          stopIntro.current()
          setSplit(Number(e.target.value))
        }}
        aria-label="השוואה לפני ואחרי — גוררים לצדדים"
        className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
      />}
    </div>
  )
}

/**
 * A card picture that starts as drawn art; once the admin uploads an image for it
 * (admin › טקסטים באתר › עמוד הבית › "החלפת תמונה"), the image shows instead.
 */
function ArtOrImage({ k, alt, children }: { k: string; alt: string; children: ReactNode }) {
  const { saved, editing, pending } = useSiteTexts()
  const uploaded = pending[k] || saved[k]
  if (uploaded) return <EditableImage k={k} src={uploaded} alt={alt} className="block aspect-[4/3] w-full object-cover" />
  if (!editing) return <>{children}</>
  return (
    <span className="relative block">
      {children}
      <span className="absolute inset-0">
        <EditableImage k={k} src="" alt={alt} className="h-full w-full opacity-0" />
      </span>
    </span>
  )
}

/** Card art: a few lines of the shopping list — product, size and color. */
function ShoppingListArt() {
  const rows = [
    { img: `${H}/list-lamp.jpg`, name: 'אהיל תליה', meta: '40 ס״מ · טבעי' },
    { img: `${H}/list-pillow.jpg`, name: 'כרית נוי', meta: '45×45 ס״מ · שמנת' },
    { img: `${H}/list-rug.jpg`, name: 'שטיח עגול', meta: '120 ס״מ · חול' },
  ]
  return (
    <div className="flex aspect-[4/3] w-full flex-col justify-center gap-1.5 bg-[#F7F4EF] px-2" aria-hidden="true">
      {rows.map((r) => (
        <div key={r.name} className="flex items-center gap-2 border-b border-[#E8E1D6] pb-1.5 last:border-0 last:pb-0">
          <img src={r.img} alt="" loading="lazy" className="h-7 w-7 shrink-0 bg-white object-contain" />
          <div className="min-w-0 text-right leading-tight">
            <p className="truncate text-[10.5px] font-bold text-[#3C3834]">{r.name}</p>
            <p className="truncate text-[9.5px] text-[#7E7469]">{r.meta}</p>
          </div>
        </div>
      ))}
    </div>
  )
}

/** Card art: three frames on a wall with their measurements, as in the application guides. */
function ToolboxArt() {
  return (
    <div className="relative flex aspect-[4/3] w-full flex-col items-center justify-center bg-[#F7F4EF] px-3" aria-hidden="true" dir="ltr">
      <div className="mb-1 flex w-full items-center gap-1 text-[9px] text-[#7E7469]">
        <span className="h-px flex-1 bg-[#9A8F82]" />
        <span>120 ס״מ</span>
        <span className="h-px flex-1 bg-[#9A8F82]" />
      </div>
      <div className="flex w-full justify-between gap-1.5">
        {[0, 1, 2].map((i) => (
          <span key={i} className="block aspect-[4/5] flex-1 border-[3px] border-[#B08A5E] bg-white p-[3px]">
            <span className="block h-full w-full bg-gradient-to-b from-[#EDE7DB] via-[#E3D7BF] to-[#C9B48C]" />
          </span>
        ))}
      </div>
      <div className="mt-1 flex items-center gap-1 text-[9px] text-[#7E7469]">
        <span className="h-px w-3 bg-[#9A8F82]" />
        <span>10 ס״מ</span>
      </div>
    </div>
  )
}


const WORLDS = [
  { k: 'world1', img: IMG.world1, name: 'גן חלומי' },
  { k: 'world2', img: IMG.world2, name: 'עולם הים' },
  { k: 'world3', img: IMG.world3, name: 'חלומות ראשונים' },
  { k: 'world4', img: IMG.world4, name: 'אקוסטי מודרני' },
]

const CARDS = [
  { k: 'mix', img: IMG.cardMix, title: 'Mix & Match', text: 'העיצוב המושלם שלכם, עם התאמה אישית לגוונים ולפריטים שנבחרו להשתלב יחד בהרמוניה.' },
  { k: 'visual', img: IMG.cardVisual, title: 'לראות את הקסם בחדר שלכם', text: 'הדמיה של העיצוב בחדר הקיים שלכם, עוד לפני רכישת הפריטים.' },
  { k: 'list', img: IMG.cardList, title: 'רשימת קניות מדויקת', text: 'קישורים ישירים, מידות וגוונים לרכישה מאתרי אונליין בחו״ל, בחיסכון משמעותי בעלויות.' },
  { k: 'tools', img: IMG.cardTools, title: 'ארגז כלים ליישום', text: 'מדריכי הלבשה, צ׳ק ליסט וטיפים מקצועיים לכל הפרטים הקטנים שעושים את ההבדל.' },
]


function ExperienceVideo() {
  const [playing, setPlaying] = useState(false)
  const poster = 'https://yblrhjwqxpbrtxjigbdy.supabase.co/storage/v1/object/public/package-images/package-gallery/6b1ef99d-d1d9-43a6-a36f-09394f0a840d.jpg'
  const src = 'https://drive.google.com/uc?export=download&id=1L7yOjwTjoJAf26cfvIAAFeRCaMeBCamk'
  return (
    <div className="relative mx-auto w-full max-w-2xl">
      {playing ? (
        <video
          className="block h-auto w-full"
          src={src}
          poster={poster}
          controls
          playsInline
        />
      ) : (
        <button
          type="button"
          className="group relative block w-full"
          onClick={() => setPlaying(true)}
          aria-label="ניגון הסרטון THE PETITE DREAMS EXPERIENCE"
        >
          <img src={poster} alt="תמונת קאבר לסרטון — יד מחזיקה טלפון" className="block w-full object-cover" />
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="grid h-16 w-16 place-items-center bg-black/0">
              <svg width="42" height="42" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path d="M9 7l8 5-8 5V7z" fill="white" />
              </svg>
            </span>
          </span>
        </button>
      )}
    </div>
  )
}

/**
 * The opening video with its sound. Browsers only let a video start by itself without sound, so it
 * tries with sound first and, if the browser refuses, plays silently with a sound button on top.
 */
function HeroVideo({ src }: { src: string }) {
  const video = useRef<HTMLVideoElement>(null)
  const [muted, setMuted] = useState(true)
  useEffect(() => {
    const v = video.current
    if (!v) return
    v.muted = false
    v.play()
      .then(() => setMuted(false))
      .catch(() => {
        v.muted = true
        setMuted(true)
        void v.play().catch(() => undefined)
      })
  }, [src])
  const toggle = () => {
    const v = video.current
    if (!v) return
    v.muted = !muted
    setMuted(!muted)
    if (v.paused) void v.play().catch(() => undefined)
  }
  return (
    <>
      <video ref={video} className="block h-full w-full object-cover" src={src} aria-label="סרטון פתיחה של Petite Dreams" playsInline muted autoPlay loop data-hero-video />
      <button
        type="button"
        onClick={toggle}
        aria-label={muted ? 'הפעלת הסאונד' : 'השתקת הסאונד'}
        data-hero-sound
        className="absolute top-4 left-4 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-sm"
      >
        {muted ? <VolumeX className="h-5 w-5" strokeWidth={1.5} /> : <Volume2 className="h-5 w-5" strokeWidth={1.5} />}
      </button>
    </>
  )
}

export function LandingPage() {
  return (
    <div className="min-h-screen bg-[#F8F6F2]" style={{ color: body }}>
      <Header />

      <main>
        {/* The page's main heading for search engines and screen readers (the design starts with the video). */}
        <h1 className="sr-only">Petite Dreams — חבילות עיצוב לחדרי ילדים</h1>
        {/* 01 — hero (video) */}
        <section className="relative bg-[#F8F6F2]" aria-labelledby="hero-title">
          <div className="relative left-1/2 w-screen -translate-x-1/2 h-[calc(100svh-64px)] sm:h-[calc(100svh-68px)]">
            <HeroVideo src="https://yblrhjwqxpbrtxjigbdy.supabase.co/storage/v1/object/public/package-images/site-media/b0a18498-6a24-4217-b991-bbbb106e5612.mp4" />
            <div className="pointer-events-none absolute inset-x-0 bottom-8 flex flex-col items-center justify-end">
              <button
                type="button"
                onClick={() => {
                  const next = document.getElementById('section-grow')
                  if (next) {
                    const header = document.querySelector('header') as HTMLElement | null
                    const headerH = header ? header.getBoundingClientRect().height : 0
                    const y = window.scrollY + next.getBoundingClientRect().top - headerH
                    window.scrollTo({ top: y, behavior: 'smooth' })
                  }
                }}
                className="pointer-events-auto inline-flex items-center justify-center border border-white/100 bg-white/25 px-5 py-3 text-sm font-light text-white"
              >
                <EditableText k="home.hero.cta">גלו את העולם של Petite Dreams</EditableText>
              </button>
              <button
                type="button"
                aria-label="גלילה למקטע הבא"
                onClick={() => {
                  const next = document.getElementById('section-grow')
                  if (next) {
                    const header = document.querySelector('header') as HTMLElement | null
                    const headerH = header ? header.getBoundingClientRect().height : 0
                    const y = window.scrollY + next.getBoundingClientRect().top - headerH
                    window.scrollTo({ top: y, behavior: 'smooth' })
                  }
                }}
                className="pointer-events-auto mt-3 text-white"
              >
                <ArrowDown className="h-6 w-6" strokeWidth={1.3} />
              </button>
            </div>
          </div>
        </section>

        {/* 02 */}
        <Section id="grow" tone="muted" label="02 | THEY GROW. THEIR WORLD CHANGES" title={'הם גדלים.\nהעולם שלהם משתנה.'}>
          <Para k="home.grow.p1">{'חדר הילדים הוא אולי החלל שמשתנה יותר מכל חלל אחר בבית.'}</Para>
          <Pair k="grow" a={IMG.growA} b={IMG.growB} />
          <Para k="home.grow.p2">{'אנחנו מאמינים שעיצוב מקצועי ואיכותי צריך להיות נגיש מספיק כדי להשתנות יחד איתם.'}</Para>
          <Para k="home.grow.p3" strong>
            {'כי עיצוב טוב לא חייב להיות יקר.'}
          </Para>
        </Section>

        {/* 03 */}
        <Section id="curation" label="03 | THE ART OF CURATION" title={'אינסוף אפשרויות.\nעיצוב אחד שמרגיש נכון.'}>
          <Para k="home.curation.p1">{'בעולם של אינסוף השראות, מוצרים והדמיות, קל ללכת לאיבוד. ככל שיש יותר אפשרויות, לפעמים קשה יותר לבחור.'}</Para>
          <Pair k="curation" a={IMG.curateA} b={IMG.curateB} />
          <Para k="home.curation.p2" strong>
            {'כאן נכנסת העין המקצועית.'}
          </Para>
          <Para k="home.curation.p3">{'לדעת במה להתמקד, מה לבחור, איך לשלב ועל מה לוותר.'}</Para>
          <Para k="home.curation.p4">{'את כל הידע, הניסיון והחשיבה העיצובית כבר גיבשנו עבורכם לכדי עיצוב הרמוני, עם אפשרויות ממוקדות להתאמה אישית.'}</Para>
          <Para k="home.curation.p5" strong>
            {'פחות חיפושים. פחות התלבטויות.\nיותר ביטחון בתוצאה.'}
          </Para>
        </Section>

        {/* 04 */}
        <Section id="smart" tone="muted" label="04 | SMART DESIGN. SMART CHOICES." title={'עיצוב חכם.\nבחירות חכמות.'}>
          {/* THE PETITE DREAMS EXPERIENCE — embedded video */}
          <div className="mx-auto mt-8 max-w-2xl text-center">
            <EditableText k="home.experience.title" as="h3" className="text-[1.5rem] leading-snug font-normal text-[#3C3834] sm:text-[1.8rem]">
              THE PETITE DREAMS EXPERIENCE
            </EditableText>
            <div className="mt-4">
              <ExperienceVideo />
            </div>
          </div>
          <Para k="home.smart.p1">{'עיצוב איכותי אינו נמדד במחיר הפריטים, אלא בבחירה שלהם ובחיבור ביניהם.'}</Para>
          <SubHeading k="home.smart.label1">{'01 | מומחיות בעלות נגישה'}</SubHeading>
          <Statement>
            <EditableText k="home.smart.p2">{'מומחיות של סטודיו לעיצוב.\nבמחיר נגיש הרבה יותר.'}</EditableText>
          </Statement>
          <Para k="home.smart.p3">{'הסטודיו הוקם ומובל על ידי מעצבת פנים בעלת תואר שני בעיצוב מאיטליה ולמעלה מ־15 שנות ניסיון בתכנון ועיצוב בתים ודירות בארץ ובעולם.'}</Para>
          <Para k="home.smart.p4">{'עיצוב מקצועי ומוקפד בשבריר מעלות שירות הלבשת חדר פרטני, שעשויה להגיע ל־2,500–3,000 ₪ ואף יותר.'}</Para>
          <Divider />
          <SubHeading k="home.smart.label2">{'02 | חיסכון בעלות הפריטים'}</SubHeading>
          <Statement big>
            <EditableText k="home.smart.big">{'עד 70% חיסכון'}</EditableText>
          </Statement>
          <Pair k="smart" a={IMG.saveA} b={IMG.saveB} />
          <Para k="home.smart.p5">{'פריטי הלבשה שנבחרו בקפידה מאתרים כמו AliExpress, ברכישה ישירה ובחיסכון של מאות שקלים לעומת פריטים מקבילים בארץ.'}</Para>
          <Para k="home.smart.p6" strong>
            {'בלי להתפשר על העיצוב.\nבלי להוציא יותר ממה שצריך.'}
          </Para>
        </Section>

        {/* 05 */}
        <Section id="styling" label="05 | THE POWER OF STYLING" title="אותו החדר. עולם אחר.">
          <Para k="home.styling.p1">{'זה כמה אפשר לשנות באמצעות הלבשה נכונה, בלי להחליף את הריהוט הקיים.'}</Para>
          <EditableText k="home.styling.aiTitle" as="h3" className="mt-6 text-[1.25rem] leading-snug font-bold sm:mt-8 sm:text-[1.4rem]">
            {'עין של מעצבת. קסם של טכנולוגיה.'}
          </EditableText>
          <BeforeAfter />
          <Para k="home.styling.aiText">
            {'כל חבילות העיצוב שלנו נוצרו על ידי אנשי מקצוע, מתוך ידע, ניסיון וחשיבה עיצובית מוקפדת. בטכנולוגיית AI אנחנו נעזרים כדי להמחיש לכם כיצד העיצוב שבחרתם יכול להיראות בחדר שלכם.'}
          </Para>
          <Para k="home.styling.p2">{'השילוב המדויק בין גוונים, טקסטיל, תאורה ופריטי דקורציה הופך גם את החדר הפשוט ביותר לחלל מעוצב, הרמוני ומלא אופי.'}</Para>
          <Para k="home.styling.p3" strong>
            {'אותו ריהוט, תחושה חדשה לגמרי.'}
          </Para>
        </Section>

        {/* 06 */}
        <Section id="unique" tone="muted" label="06 | EVERY CHILD IS UNIQUE" title="לכל ילד עולם משלו.">
          <Para k="home.unique.p1">{'באמצעות שאלון קצר, נעזור לכם למצוא את חבילת העיצוב המתאימה לגיל הילדים, לתחומי העניין שלהם ולגוונים שאתם אוהבים.'}</Para>
          <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-4 sm:mt-7 sm:gap-y-5">
            {WORLDS.map((w) => (
              <figure key={w.k}>
                <EditableImage k={`home.unique.${w.k}.img`} src={w.img} alt={w.name} className="aspect-square w-full object-cover" />
                <figcaption className="mt-2 text-right text-sm font-bold" style={{ color: ink }}>
                  <EditableText k={`home.unique.${w.k}.name`}>{w.name}</EditableText>
                </figcaption>
              </figure>
            ))}
          </div>
          <Para k="home.unique.p2" strong>
            {'עולמות שונים. אותה הקפדה על כל פרט.'}
          </Para>
        </Section>

        {/* 07 */}
        <Section id="package" tightBottom label="07 | THE COMPLETE DESIGN PACKAGE" title="מהרעיון ועד הפרט האחרון.">
          <EditableText k="home.package.p2" as="p" className="mt-1 text-[1.05rem] leading-7 font-bold text-[#3C3834] sm:mt-2 sm:text-lg sm:leading-8">
            {'עיצוב מקצועי שלם, מותאם עבורכם'}
          </EditableText>
          <Para k="home.package.p3">{'קונספט עיצובי מגובש, פלטת גוונים ושילוב מדויק של פריטי הלבשה בהתאם לבחירות שלכם בשאלון.'}</Para>
          <div className="mt-5 grid grid-cols-2 gap-3 text-right sm:mt-6">
            {CARDS.map((c) => (
              <div key={c.k} className="overflow-hidden bg-[#EFECE7]">
                <div>
                  {c.k === 'list' || c.k === 'tools' ? (
                    <ArtOrImage k={`home.package.${c.k}.img`} alt={c.title}>
                      {c.k === 'list' ? <ShoppingListArt /> : <ToolboxArt />}
                    </ArtOrImage>
                  ) : (
                    <EditableImage
                      k={`home.package.${c.k}.img`}
                      src={c.img}
                      alt=""
                      className={`block aspect-[4/3] w-full ${c.k === 'visual' ? 'bg-[#EFECE7] object-contain' : 'object-cover'}`}
                    />
                  )}
                </div>
                <div className="px-3 pt-3.5 pb-3.5 sm:px-4 sm:pt-4">
                  <EditableText k={`home.package.${c.k}.title`} as="h3" className="text-[15px] leading-6 font-bold" >
                    {c.title}
                  </EditableText>
                  <EditableText k={`home.package.${c.k}.text`} as="p" className="mt-1.5 text-[13px] leading-6">
                    {c.text}
                  </EditableText>
                </div>
              </div>
            ))}
          </div>
          <Statement>
            <EditableText k="home.package.p4">{'הכל מחכה לכם באזור האישי. בזמן שלכם, בקצב שלכם. ללא הגבלת זמן.'}</EditableText>
          </Statement>
          <EditableText k="home.package.note" as="p" className="mt-2 text-[12px] leading-6 text-[#7E7469]">
            {'פריטי ההלבשה אינם כלולים במחיר החבילה ונרכשים בנפרד, ישירות מהאתרים המומלצים.'}
          </EditableText>
        </Section>

        <ConsultBand />

        {/* 08 */}
        <Section id="family" tone="muted" label="08 | THE FAMILY GROWS. THE DESIGN EVOLVES" title={'המשפחה משתנה.\nהעיצוב מתחדש.\nהכל נשאר שלכם.'}>
          <Para k="home.family.p1">{'ילדים גדלים, עוברים חדרים, עוברים דירות. האזור האישי מותאם לחיים המשתנים שלכם.'}</Para>
          <Pair k="family" a={IMG.familyA} b={IMG.familyB} />
          <Para k="home.family.p2">{'תוכלו לעדכן את החדרים בהתאם לילדים ולצרכים המשתנים שלהם, ולרכוש חבילות חדשות בהתאמה לשלב החדש ובהנחה מיוחדת.'}</Para>
          <Para k="home.family.p3">{'העיצובים הקודמים נשמרים בארכיון, לשימוש מחודש אם תרצו.'}</Para>
        </Section>

        {/* Finale */}
        <section className="bg-[#FBFAF8] text-center" aria-labelledby="finale-title">
          <EditableImage k="home.finale.img" src={IMG.finale} alt="חדר ילדים מעוצב" className="block aspect-[4/3] w-full object-cover sm:aspect-[21/9]" />
          <div className="mx-auto max-w-xl px-5 pt-7 pb-12 sm:pt-10 sm:pb-16">
            <h2 id="finale-title" className="text-[2rem] leading-[1.25] font-normal sm:text-[2.6rem]" style={{ color: ink }}>
              <EditableText k="home.finale.title">{'חדר החלומות שלהם\nמתחיל כאן.'}</EditableText>
            </h2>
            <Para k="home.finale.p1">{'השילוב בין מה שהם אוהבים, לגוונים ולסגנון שמתאימים לכם, עם העיצוב המקצועי שלנו.'}</Para>
            <CtaButton to="/questionnaire" k="home.finale.cta">
              {'בואו נמצא את העיצוב שלכם'}
            </CtaButton>
            <EditableText k="home.finale.note" as="p" className="mt-3 text-xs text-[#6F675F]">
              {'שאלון קצר, ללא התחייבות לרכישה.'}
            </EditableText>
          </div>
          <svg viewBox="0 0 1440 80" preserveAspectRatio="none" className="block h-10 w-full sm:h-16" aria-hidden="true">
            <path d="M0,40 C360,90 1080,-10 1440,40 L1440,80 L0,80 Z" fill="#ECE8E2" />
          </svg>
        </section>
      </main>

      <Footer />
    </div>
  )
}
