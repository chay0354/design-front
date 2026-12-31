import { useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { HomeGiftBanner } from '../components/GiftBanner'
import { Header } from '../components/Header'
import { Footer } from '../components/Footer'
import { EditableText } from '../components/EditableText'
import '../styles/homepage-v9.css'

/*
 * Home page — Homepage V9, approved 19.12.2026 (PD_HOMEPAGE_V9_FINAL). It replaces every earlier
 * home page version. The site's own header, footer, help chat, opening video and explainer player
 * stay as they are; only the page body follows V9 (texts, images, order, spacing, colours).
 * V9 was approved on a phone: the column keeps its approved width (up to 560px) on desktop too.
 */

const A = '/assets/home-v9'
const HERO_VIDEO = 'https://yblrhjwqxpbrtxjigbdy.supabase.co/storage/v1/object/public/package-images/site-media/b0a18498-6a24-4217-b991-bbbb106e5612.mp4'

function Ornament() {
  return (
    <div className="ornament" aria-hidden="true">
      <i />
      <span>✦</span>
      <i />
    </div>
  )
}

function T({ k, as = 'span', className, children }: { k: string; as?: 'span' | 'p' | 'h2' | 'h3' | 'div' | 'small'; className?: string; children: string }) {
  return (
    <EditableText k={`home.v9.${k}`} as={as} className={className}>
      {children}
    </EditableText>
  )
}

function Img({ src, alt, className }: { src: string; alt: string; className?: string }) {
  return <img className={className} src={src} alt={alt} loading="lazy" decoding="async" />
}

/**
 * Section 03's explainer video. On the page it is a wide, low 16:9 cover (the frame at 00:29, phone in
 * the middle) from edge to edge with a white play triangle. A tap opens the video full screen in its
 * own upright proportions, from the start and with sound; when it ends or is closed, the page is back
 * exactly where it was.
 */
function HowItWorksVideo() {
  const [open, setOpen] = useState(false)
  const scrollY = useRef(0)
  const close = () => setOpen(false)
  useEffect(() => {
    if (!open) return
    const y = scrollY.current
    const html = document.documentElement
    const prev = html.style.overflow
    html.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      html.style.overflow = prev
      window.scrollTo({ top: y, behavior: 'instant' as ScrollBehavior })
    }
  }, [open])
  return (
    <>
      <button
        type="button"
        onClick={() => {
          scrollY.current = window.scrollY
          setOpen(true)
        }}
        aria-label="ניגון הסרטון: כך חלומות הופכים למציאות"
        data-how-it-works-cover
        className="pd-video-trigger relative block w-full overflow-hidden rounded-none"
      >
        <img src="/assets/home/how-it-works-cover.jpg" alt="יד מחזיקה טלפון עם האתר של Petite Dreams" className="block aspect-[706/398] w-full rounded-none object-cover object-center" />
        <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
          <svg width="34" height="40" viewBox="0 0 34 40" className="drop-shadow-[0_1px_6px_rgba(0,0,0,0.25)]">
            <path d="M2 2 L32 20 L2 38 Z" fill="white" fillOpacity="0.92" />
          </svg>
        </span>
      </button>
      {open && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black" role="dialog" aria-modal="true" aria-label="סרטון: כך חלומות הופכים למציאות" data-how-it-works-player>
          <video
            src="/assets/home/how-it-works.mp4"
            className="h-full w-full object-contain"
            autoPlay
            controls
            playsInline
            onLoadedMetadata={(e) => {
              e.currentTarget.currentTime = 0
            }}
            onEnded={close}
          />
          <button type="button" onClick={close} aria-label="סגירת הסרטון" className="absolute top-4 right-4 flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white">
            <X className="h-6 w-6" strokeWidth={1.5} />
          </button>
        </div>
      )}
    </>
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


function toConcept() {
  const next = document.getElementById('concept')
  if (!next) return
  const header = document.querySelector('header') as HTMLElement | null
  const y = window.scrollY + next.getBoundingClientRect().top - (header ? header.getBoundingClientRect().height : 0)
  window.scrollTo({ top: y, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}

export function LandingPage() {
  return (
    <div className="min-h-screen bg-white">
      <Header />
      <HomeGiftBanner />
      <main className="pd-homepage" dir="rtl" lang="he">
        <h1 className="sr-only">Petite Dreams — חבילות עיצוב לחדרי ילדים</h1>

        <div className="hero">
          <div className="pd-hero-site">
            <HeroVideo src={HERO_VIDEO} />
            <div className="hero-bottom">
              <Link className="hero-cta" to="/questionnaire" data-home-cta="hero">
                <T k="hero.cta">בואו נמצא את העיצוב שלכם</T>
              </Link>
              <button type="button" className="down" aria-label="גלו את העולם של Petite Dreams" onClick={toConcept}>
                ↓
              </button>
            </div>
          </div>
        </div>

        <section className="concept stone" id="concept">
          <div className="eyebrow">THE CONCEPT</div>
          <T k="concept.title" as="h2">{'עיצוב מקצועי לחדר הילדים.\nבדרך אחרת.'}</T>
          <Ornament />
          <T k="concept.p1" as="p">עולם שלם של עיצוב חדרי ילדים, שנוצר מתוך למעלה מ־15 שנות ניסיון בעיצוב בתים בארץ ובעולם.</T>
          <T k="concept.p2" as="p">בחרו מתוך מגוון קולקציות עיצוב ייחודיות, המותאמות לעולמם של ילדיכם, וקבלו מיד את כל מה שצריך ליישומן – מקישורים לרכישת הפריטים ועד להנחיות מקצועיות לביצוע עצמאי.</T>
          <T k="concept.p3" as="p">הכל באזור אישי משלכם, עם ליווי מקצועי, השראות והטבות לאורך השנים.</T>
          <p className="emphasis">
            <T k="concept.lead" className="concept-lead">מקסימום עיצוב, מינימום מאמץ.</T>
            <br />
            <T k="concept.emphasis">{'בלי פגישות. בלי תהליך ממושך.\nבמחיר נגיש ובקצב שלכם.'}</T>
          </p>
        </section>

        <section className="process">
          <T k="process.title" as="h2">כך חלומות הופכים למציאות.</T>
          <Ornament />
          <HowItWorksVideo />
          <div className="process-copy" data-how-it-works-text>
            <T k="process.lead" as="h3">מהבחירה הראשונה ועד לחדר המעוצב.</T>
            <T k="process.text" as="p">הכירו את תהליך ההתאמה שלנו וגלו איך הופכים קונספט עיצובי מקצועי לחדר חלומות, בקלות ובקצב שלכם.</T>
          </div>
        </section>

        <section className="worlds">
          <div className="eyebrow">EVERY CHILD IS UNIQUE</div>
          <T k="worlds.title" as="h2">לכל ילד עולם משלו.</T>
          <Ornament />
          <T k="worlds.p1" as="p">לכל ילד יש עולם שלם של אהבות, תחומי עניין וחלומות. באמצעות תהליך התאמה קצר וממוקד, תוכלו למצוא את העיצוב המתאים לגיל הילדים, לתחומי העניין שלהם ולגוונים שאתם אוהבים.</T>
          <div className="quad">
            <Img className="worlds-new" src={`${A}/worlds-four-approved.webp`} alt="ארבעה עולמות: חדר תינוקות, נוער מוזיקלי, רכיבה על סוסים ואגדות נורדיות" />
          </div>
          <T k="worlds.emphasis" as="p" className="emphasis">עולמות שונים. אותה הקפדה על כל פרט.</T>
        </section>

        <section className="mix" id="mix">
          <div className="brand-title">Mix &amp; Match</div>
          <T k="mix.title" as="h2">{'הטאץ׳ האישי שלכם.\nהחתימה העיצובית שלנו.'}</T>
          <Ornament />
          <T k="mix.p1" as="p">בחרו מתוך אפשרויות שמשתלבות באופן טבעי בקולקציה שלכם, תוך שמירה על ההרמוניה העיצובית.</T>
          <Img className="mix-photo" src={`${A}/mix-match-sailing.webp`} alt="חדר בהשראת שיט לצד אפשרויות בחירה של אהילים, בדים, גוונים ואמנות" />
          <T k="mix.p2" as="p">לא צריך להחליף את כל הריהוט כדי ליצור חדר שנראה ומרגיש אחרת. תוכלו להמחיש את העיצוב בחדר שלכם בעזרת AI ולבחור פריטים וגוונים מתוך חלופות שמתאימות לקונספט.</T>
        </section>

        <section className="club stone" id="club">
          <div className="club-intro-frame" data-club-frame>
            <div className="brand-title">Petite Club</div>
            <T k="club.subtitle" as="p" className="subtitle">מועדון החברים שלנו</T>
            <T k="club.lead" as="h2" className="lead">ההשראה ממשיכה גם אחרי שהחדר מוכן.</T>
            <T k="club.intro" as="p" className="intro">ידע מקצועי, השראות מתחדשות והטבות בלעדיות, בהתאם לעיצוב שבחרתם ולצרכים המשתנים של ילדיכם.</T>
            <T k="club.membership" as="p" className="membership">{'החברות כלולה ברכישת חבילת העיצוב,\nללא דמי מנוי וללא צורך בחידוש.'}</T>
          </div>
          <div className="growing">
            <div className="serif">Growing Together</div>
            <T k="growing.title" as="h3">הם גדלים. העולם שלהם משתנה.</T>
            <div className="growth-strip" data-growth-strip>
              <Img className="oak-bg" src={`${A}/growing-aged-oak-coffee.webp`} alt="משטח שולחן עץ אלון" />
              <div className="polaroid card-1">
                <Img className="polaroid-source" src={`${A}/original/birthday-01-original.jpg`} alt="יום הולדת שנה" />
              </div>
              <div className="polaroid card-2">
                <Img className="polaroid-source" src={`${A}/birthday-03-approved.webp`} alt="יום הולדת שלוש" />
              </div>
              <div className="polaroid card-3">
                <Img className="polaroid-source" src={`${A}/birthday-10-approved.webp`} alt="יום הולדת עשר" />
              </div>
            </div>
            <T k="growing.caption" as="p" className="caption">המשפחה שלכם. ההטבות שלכם.</T>
            <T k="growing.p1" as="p">תיהנו מהנחה מיוחדת על כל חדר נוסף באותה רכישה, וגם ברכישת חבילת עיצוב חדשה כשהילדים גדלים.</T>
            <p style={{ marginTop: 12 }}>
              <T k="growing.p2">כל העיצובים שרכשתם נשמרים באזור האישי שלכם, ללא הגבלת זמן.</T>
            </p>
          </div>
          <div className="ella">
            <div className="ella-logo">
              <div className="ella-label">
                מעצבת הפנים
                <br />
                הדיגיטלית שלכם
              </div>
              <div className="ella-divider" />
              <div className="ella-wordmark">
                <div className="meet">MEET</div>
                <div className="ella-name">Ella</div>
              </div>
            </div>
            <T k="ella.text" as="p">מכירה את חבילת העיצוב שלכם ומלווה אתכם לאורך תהליך יישום העיצוב, עונה על שאלות ומייעצת מתוך הידע והניסיון המקצועי של הסטודיו.</T>
          </div>
          <div className="editorial-pair">
            <article>
              <Img className="editorial-img" src={`${A}/furniture-masterclass.webp`} alt="אחסון חכם בחדר הילדים" />
              <div className="small-en">Furniture Masterclass</div>
              <T k="masterclass.title" as="h3">יסודות החדר</T>
              <T k="masterclass.text" as="p">ידע מקצועי לבחירת ריהוט, אחסון וסביבת למידה.</T>
            </article>
            <article>
              <Img className="editorial-img" src={`${A}/original/petite-edit.jpg`} alt="מגזין העיצוב שלנו" />
              <div className="small-en">The Petite Edit</div>
              <T k="edit.title" as="h3">מגזין העיצוב שלנו</T>
              <T k="edit.text" as="p">השראות, קולקציות ורעיונות שמתחדשים לאורך השנים.</T>
            </article>
          </div>
          <div className="supplier">
            <T k="supplier.title" as="h3">הטבות אצל ספקים נבחרים</T>
            <T k="supplier.text" as="p">הטבות לחברי המועדון ברכישת פריטים וחומרים.</T>
          </div>
        </section>

        <section className="gift" id="gift">
          <div className="brand-title">Gift Card</div>
          <T k="gift.title" as="h2">מתנה קטנה, חלומות גדולים.</T>
          <Ornament />
          <Img className="gift-photo" src={`${A}/gift-botanical.webp`} alt="שובר המתנה של Petite Dreams" />
          <T k="gift.text" as="p">העניקו לילדים מרחב משלהם לגדול, לחלום וליצור זיכרונות יפים.</T>
          <Link className="btn" to="/gift" data-home-cta="gift">
            <T k="gift.cta">להענקת שובר מתנה</T>
            <span className="arrow" aria-hidden="true">←</span>
          </Link>
        </section>

        <section className="next" id="next">
          <Img className="end-photo" src={`${A}/closing-room-approved.webp`} alt="חדר ילדים עם ספר פתוח ואור יום טבעי" />
          <div className="next-copy">
            <div className="eyebrow">THE NEXT STEP</div>
            <T k="next.title" as="h2">חדר החלומות שלהם מתחיל כאן.</T>
            <T k="next.text" as="p">גלו איזו חבילת עיצוב מתאימה לילד שלכם באמצעות מערכת ההתאמה האישית שלנו.</T>
            <Link className="btn" to="/questionnaire" data-home-cta="next">
              <T k="next.cta">בואו נמצא את העיצוב שלכם</T>
              <span className="arrow" aria-hidden="true">←</span>
            </Link>
            <T k="next.note" as="small">ללא התחייבות לרכישה.</T>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  )
}
