import type { ReactNode } from 'react'
import { ArrowLeft, Facebook, Instagram } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Header } from '../components/Header'
import { BrandDivider } from '../components/brand'
import { useAuth } from '../contexts/AuthContext'
import { useSiteTexts } from '../data/siteTexts'
import { EditableText } from '../components/EditableText'
import { EditableImage } from '../components/EditableImage'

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
  beforeAfter: `${H}/08-before-after.jpg`,
  world1: `${H}/09-dream-garden-nursery.jpg`,
  world2: `${H}/10-ocean-bedroom.jpg`,
  world3: `${H}/02-nursery-neutral.jpg`,
  world4: `${H}/11-nordic-acoustic-teen.jpg`,
  packageA: `${H}/10-ocean-bedroom.jpg`,
  packageB: `${H}/07-rug-detail.jpg`,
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
const olive = '#6E7257'

/**
 * One smooth scroll to the start of a section, below the fixed header, so its heading shows whole.
 * The URL hash is not changed (no second jump), and a reduced-motion preference is respected.
 */
function scrollToSection(id: string) {
  const target = document.getElementById(id)
  if (!target) return
  const header = document.querySelector('header')
  const offset = header ? header.getBoundingClientRect().height : 0
  const top = target.getBoundingClientRect().top + window.scrollY - offset
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' })
}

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
    <div className="mx-auto mt-7 max-w-md rounded-[2px] bg-[#E3DBCF] px-5 py-2.5 sm:mt-9 sm:py-3">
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
        className={`border-r-[5px] border-[#A9AE96] pr-4 text-right ${
          big ? 'text-[2.3rem] leading-tight font-bold sm:text-[2.8rem]' : 'text-[1.1rem] leading-7 font-bold sm:text-xl sm:leading-8'
        }`}
        style={{ color: ink }}
      >
        {children}
      </p>
    </div>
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
      <EditableImage k={`home.${k}.img1`} src={a} alt="" className="aspect-[4/5] w-full rounded-sm object-cover" />
      <EditableImage k={`home.${k}.img2`} src={b} alt="" className="aspect-[4/5] w-full rounded-sm object-cover" />
    </div>
  )
}

function CtaButton({ to, k, children }: { to: string; k: string; children: string }) {
  return (
    <Link
      to={to}
      className="mx-auto mt-6 flex w-full max-w-sm items-center justify-between rounded-full px-7 py-4 text-[15px] text-white shadow-sm transition-opacity hover:opacity-90 sm:mt-8"
      style={{ backgroundColor: olive }}
    >
      <EditableText k={k}>{children}</EditableText>
      <ArrowLeft className="h-4 w-4" />
    </Link>
  )
}

/** The room before and after the styling (one designed image, both sides with their labels). */
function BeforeAfter() {
  return <EditableImage k="home.styling.beforeAfter" src={IMG.beforeAfter} alt="אותו החדר לפני ואחרי ההלבשה" className="mt-5 aspect-[2/1] w-full rounded-sm object-cover sm:mt-7" />
}

/** Card art: a few lines of the shopping list — product, size and color. */
function ShoppingListArt() {
  const rows = [
    { img: `${H}/list-lamp.jpg`, name: 'אהיל תליה', meta: '40 ס״מ · טבעי' },
    { img: `${H}/list-pillow.jpg`, name: 'כרית נוי', meta: '45×45 ס״מ · שמנת' },
    { img: `${H}/list-rug.jpg`, name: 'שטיח עגול', meta: '120 ס״מ · חול' },
  ]
  return (
    <div className="flex aspect-[4/3] w-full flex-col justify-center gap-1.5 rounded-sm bg-[#F7F4EF] px-2" aria-hidden="true">
      {rows.map((r) => (
        <div key={r.name} className="flex items-center gap-2 border-b border-[#E8E1D6] pb-1.5 last:border-0 last:pb-0">
          <img src={r.img} alt="" loading="lazy" className="h-7 w-7 shrink-0 rounded-sm bg-white object-contain" />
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
    <div className="relative flex aspect-[4/3] w-full flex-col items-center justify-center rounded-sm bg-[#F7F4EF] px-3" aria-hidden="true" dir="ltr">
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

/**
 * Instagram / Facebook icons. Until the admin enters the studio's addresses (admin › טקסטים באתר),
 * they show without a link.
 */
function SocialLinks() {
  const { saved } = useSiteTexts()
  const links = [
    { href: saved['social.instagram'], label: 'אינסטגרם', Icon: Instagram },
    { href: saved['social.facebook'], label: 'פייסבוק', Icon: Facebook },
  ]
  return (
    <div className="mt-8 flex items-center justify-center gap-6" data-social-icons>
      {links.map(({ href, label, Icon }, i) => (
        <span key={label} className="flex items-center gap-6">
          {i > 0 && <span className="h-7 w-px bg-[#CFC6BA]" aria-hidden="true" />}
          {href && /^https?:\/\//.test(href) ? (
            <a href={href} target="_blank" rel="noreferrer" aria-label={label} className="text-[#8B6A3E] hover:opacity-80">
              <Icon className="h-7 w-7" strokeWidth={1.6} />
            </a>
          ) : (
            <span role="img" aria-label={label} className="text-[#8B6A3E]">
              <Icon className="h-7 w-7" strokeWidth={1.6} />
            </span>
          )}
        </span>
      ))}
    </div>
  )
}

function Logo({ className = '' }: { className?: string }) {
  return <img src="/assets/logo-full.png" alt="Petite dreams — Great design for little ones" className={`mx-auto h-auto ${className}`} />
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

const FOOTER_LINKS: { to: string; label: string }[] = [
  { to: '/about', label: 'אודות הסטודיו' },
  { to: '/faq', label: 'לפני שרוכשים' },
  { to: '/gift', label: 'שובר מתנה' },
]

export function LandingPage() {
  const { user } = useAuth()
  return (
    <div className="min-h-screen bg-[#F8F6F2]" style={{ color: body }}>
      <Header />

      <main>
        {/* 01 — hero */}
        <section className="bg-[#F8F6F2]" aria-labelledby="hero-title">
          <EditableImage k="home.hero.img" src={IMG.hero} alt="חדר ילדים מעוצב בגוונים טבעיים" className="aspect-[1/1.05] w-full object-cover sm:aspect-[21/9]" />
          <div className="mx-auto max-w-2xl px-5 pt-7 pb-10 text-center sm:pt-10 sm:pb-20">
            <EditableText k="home.hero.label" as="p" className="text-[10.5px] tracking-[0.28em] text-[#7E7469] uppercase [direction:ltr]">
              {'01 | BIG DESIGN FOR LITTLE WORLDS'}
            </EditableText>
            <h1 id="hero-title" className="mt-3 text-[2.2rem] leading-[1.2] font-normal sm:text-[3rem]" style={{ color: ink }}>
              <EditableText k="home.hero.title">{'עיצוב גדול\nלעולמות קטנים.'}</EditableText>
            </h1>
            <Divider />
            <Para k="home.hero.p1">{'חבילות עיצוב מקצועיות לחדרי ילדים, המשלבות פריטי הלבשה שנבחרו בקפידה מאתרי אונליין בחו״ל.'}</Para>
            <Para k="home.hero.p2">{'בלי להחליף את הריהוט הקיים, בלי חיפושים אינסופיים ובלי הוצאות גדולות.'}</Para>
            <a
              href="#section-curation"
              onClick={(e) => {
                e.preventDefault()
                scrollToSection('section-curation')
              }}
              className="mx-auto mt-8 flex w-full max-w-sm items-center justify-between rounded-full px-7 py-4 text-[15px] text-white shadow-sm transition-opacity hover:opacity-90"
              style={{ backgroundColor: olive }}
            >
              <EditableText k="home.hero.cta">{'גלו איך זה עובד'}</EditableText>
              <ArrowLeft className="h-4 w-4" />
            </a>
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
                <EditableImage k={`home.unique.${w.k}.img`} src={w.img} alt={w.name} className="aspect-square w-full rounded-sm object-cover" />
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
          <Para k="home.package.p1">{'כל מה שצריך כדי להפוך עיצוב לתוצאה, במקום אחד.'}</Para>
          <Pair k="package" a={IMG.packageA} b={IMG.packageB} />
          <Para k="home.package.p2" strong>
            {'עיצוב מקצועי שלם, מותאם עבורכם'}
          </Para>
          <Para k="home.package.p3">{'קונספט עיצובי מגובש, פלטת גוונים ושילוב מדויק של פריטי הלבשה בהתאם לבחירות שלכם בשאלון.'}</Para>
          <div className="mt-5 grid grid-cols-2 gap-3 text-right sm:mt-7">
            {CARDS.map((c) => (
              <div key={c.k} className="overflow-hidden rounded-sm bg-[#EFECE7] shadow-[0_1px_4px_rgba(60,56,52,0.06)]">
                <div className="bg-white p-3">
                  {c.k === 'list' ? (
                    <ShoppingListArt />
                  ) : c.k === 'tools' ? (
                    <ToolboxArt />
                  ) : (
                    <EditableImage
                      k={`home.package.${c.k}.img`}
                      src={c.img}
                      alt=""
                      className={`aspect-[4/3] w-full rounded-sm ${c.k === 'visual' ? 'bg-[#F4F1EC] object-contain' : 'object-cover'}`}
                    />
                  )}
                </div>
                <div className="p-3 sm:p-4">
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
          <div className="mt-6 rounded-sm bg-[#CFD0BF] px-5 pt-5 pb-6 sm:mt-8 sm:py-8">
            <span className="mx-auto mb-4 block h-px w-24 bg-[#6E7257]/50" aria-hidden="true" />
            <EditableText k="home.package.selfTitle" as="h3" className="text-[1.3rem] font-bold text-[#3C3834]" >
              {'מיישמים בעצמכם, אבל לא לבד.'}
            </EditableText>
            <Para k="home.package.selfText">{'החבילה כוללת את כל הכלים ליישום עצמאי. ואם תרצו ליווי צמוד, תוכלו להוסיף ייעוץ אישי עם מעצבת מצוות הסטודיו.'}</Para>
            <EditableText k="home.package.selfNote" as="p" className="mt-2 text-[12px] text-[#5F5A4C]">
              {'שירות אופציונלי בתוספת תשלום.'}
            </EditableText>
          </div>
        </Section>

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
            <h2 id="finale-title" className="text-[2rem] leading-[1.25] font-bold sm:text-[2.6rem]" style={{ color: ink }}>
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

      <footer className="bg-[#ECE8E2] px-5 pt-6 pb-10 text-center">
        <Logo className="w-56" />
        <nav aria-label="קישורים" className="mt-8 flex flex-col items-center gap-4 text-[15px]" style={{ color: ink }}>
          {FOOTER_LINKS.map((l) => (
            <Link key={l.to + l.label} to={l.to} className="hover:underline">
              {l.label}
            </Link>
          ))}
          {user ? (
            <Link to="/account" className="hover:underline">
              האזור האישי
            </Link>
          ) : (
            <Link to="/login" className="hover:underline">
              התחברות לאזור האישי
            </Link>
          )}
          <a href="mailto:studio@petite-dreams.com" className="hover:underline">
            יצירת קשר
          </a>
          <span className="flex gap-2">
            <Link to="/terms" className="hover:underline">
              תקנון
            </Link>
            ·
            <Link to="/privacy" className="hover:underline">
              פרטיות
            </Link>
          </span>
        </nav>
        <SocialLinks />
        <p className="mt-8 text-[11px] tracking-[0.2em] text-[#7E7469]">© Petite Dreams</p>
      </footer>
    </div>
  )
}
