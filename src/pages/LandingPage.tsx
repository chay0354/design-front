import { useState, type ReactNode } from 'react'
import { ArrowLeft, ChevronsLeftRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Header } from '../components/Header'
import { EditableText } from '../components/EditableText'
import { EditableImage } from '../components/EditableImage'

/*
 * Home page — long-form story, as in the design "Petite-Dreams-full-revised-4".
 * Every text and image can be changed by the admin (admin › טקסטים באתר › עמוד הבית).
 */

const P = '/assets/design-packages'
const IMG = {
  hero: `${P}/boy/3-5/nature-explore/shared/room-c4377b1e3e.png`,
  growA: '/assets/about-hero.jpg',
  growB: `${P}/boy/0-2/safari/warm-natural/room-e9c9520640.png`,
  curateA: `${P}/boy/0-2/safari/fresh-greens/other-5e3bcf8ddb.jpg`,
  curateB: `${P}/boy/0-2/safari/fresh-greens/closeup-4b8dd219ea.png`,
  saveA: `${P}/boy/0-2/safari/fresh-greens/closeup-20de1e961d.png`,
  saveB: `${P}/boy/0-2/safari/warm-natural/room-b286258654.png`,
  before: '/assets/room-visualization.png',
  after: `${P}/boy/3-5/dinosaurs/shared/room-3f4b7842f9.png`,
  world1: `${P}/boy/0-2/safari/warm-natural/room-c41aaebc8a.png`,
  world2: `${P}/unisex/0-2/beaches-shells/shared/room-ab1d36c888.png`,
  world3: `${P}/unisex/0-2/clouds-dreams/shared/room-e99acf20af.png`,
  world4: `${P}/boy/3-5/space/shared/room-bc23883d46.jpg`,
  packageA: `${P}/boy/0-2/adventures/warm-natural/teaser-1a0533d466.png`,
  packageB: `${P}/boy/0-2/safari/shared/teaser-c500e570fb.png`,
  cardMix: `${P}/boy/0-2/safari/fresh-greens/room-abfdf707fb.png`,
  cardVisual: '/assets/room-visualization.png',
  cardList: `${P}/boy/0-2/safari/fresh-greens/closeup-e6d87a7ad1.png`,
  cardTools: `${P}/boy/3-5/junior-superheroes/shared/teaser-05fbd063c8.jpg`,
  familyA: `${P}/unisex/0-2/clouds-dreams/shared/room-f909ef65f6.png`,
  familyB: `${P}/boy/3-5/space/shared/room-4a513a2a2b.jpg`,
  finale: `${P}/boy/3-5/dinosaurs/shared/room-3f4b7842f9.png`,
}

const ink = '#3C3834'
const body = '#5F5852'
const olive = '#6E7257'

function Divider() {
  return (
    <div className="mx-auto my-5 flex w-32 items-center gap-3" aria-hidden="true">
      <span className="h-px flex-1 bg-[#D8CFC4]" />
      <span className="text-[11px] text-[#8B7F73]">✦</span>
      <span className="h-px flex-1 bg-[#D8CFC4]" />
    </div>
  )
}

function Section({ id, tone = 'light', label, title, children }: { id: string; tone?: 'light' | 'muted'; label: string; title: string; children: ReactNode }) {
  return (
    <section className={`${tone === 'muted' ? 'bg-[#EFECE7]' : 'bg-[#F8F6F2]'} px-5 py-14 sm:py-20`} aria-labelledby={`${id}-title`}>
      <div className="mx-auto max-w-2xl text-center">
        <EditableText k={`home.${id}.label`} as="p" className="text-[10.5px] tracking-[0.28em] text-[#A39A8F] uppercase [direction:ltr]">
          {label}
        </EditableText>
        <h2 id={`${id}-title`} className="mt-4 text-[1.9rem] leading-[1.25] font-normal text-[#3C3834] sm:text-[2.5rem]" style={{ color: ink }}>
          <EditableText k={`home.${id}.title`}>{title}</EditableText>
        </h2>
        <Divider />
        {children}
      </div>
    </section>
  )
}

function Para({ k, children, strong = false }: { k: string; children: string; strong?: boolean }) {
  return (
    <EditableText
      k={k}
      as="p"
      className={strong ? 'mt-6 text-[1.05rem] leading-8 font-bold text-[#3C3834] sm:text-lg' : 'mt-4 text-[15px] leading-8 sm:text-base'}
    >
      {children}
    </EditableText>
  )
}

function Pair({ a, b, k }: { a: string; b: string; k: string }) {
  return (
    <div className="mt-7 grid grid-cols-2 gap-3">
      <EditableImage k={`home.${k}.img1`} src={a} alt="" className="aspect-[4/5] w-full rounded-sm object-cover" />
      <EditableImage k={`home.${k}.img2`} src={b} alt="" className="aspect-[4/5] w-full rounded-sm object-cover" />
    </div>
  )
}

function CtaButton({ to, k, children }: { to: string; k: string; children: string }) {
  return (
    <Link
      to={to}
      className="mx-auto mt-8 flex w-full max-w-sm items-center justify-between rounded-full px-7 py-4 text-[15px] text-white shadow-sm transition-opacity hover:opacity-90"
      style={{ backgroundColor: olive }}
    >
      <EditableText k={k}>{children}</EditableText>
      <ArrowLeft className="h-4 w-4" />
    </Link>
  )
}

/** Drag to compare the room before and after the styling. */
function BeforeAfter() {
  const [split, setSplit] = useState(50)
  return (
    <div className="relative mt-7 aspect-[4/3] w-full overflow-hidden rounded-sm select-none" dir="ltr">
      <EditableImage k="home.styling.after" src={IMG.after} alt="אחרי ההלבשה" className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 overflow-hidden" style={{ width: `${split}%` }}>
        <EditableImage k="home.styling.before" src={IMG.before} alt="לפני ההלבשה" className="absolute inset-0 h-full w-full max-w-none object-cover" />
      </div>
      <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white" style={{ left: `${split}%` }}>
        <span className="absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#6B6B6B] shadow">
          <ChevronsLeftRight className="h-4 w-4" />
        </span>
      </div>
      <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-white/90 px-3 py-1 text-xs text-[#4A4A4A]">לפני</span>
      <span className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-white/90 px-3 py-1 text-xs text-[#4A4A4A]">אחרי</span>
      <input
        type="range"
        min={0}
        max={100}
        value={split}
        onChange={(e) => setSplit(Number(e.target.value))}
        aria-label="השוואה לפני ואחרי"
        className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
      />
    </div>
  )
}

function Logo({ className = '' }: { className?: string }) {
  return <img src="/assets/logo-full.png" alt="Petite dreams — Great design for little ones" className={`mx-auto h-auto ${className}`} />
}

const WORLDS = [
  { k: 'world1', img: IMG.world1, name: 'ספארי' },
  { k: 'world2', img: IMG.world2, name: 'חופים וצדפים' },
  { k: 'world3', img: IMG.world3, name: 'עננים וחלומות' },
  { k: 'world4', img: IMG.world4, name: 'חלל' },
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
  { to: '/login', label: 'התחברות לאזור האישי' },
]

export function LandingPage() {
  return (
    <div className="min-h-screen bg-[#F8F6F2]" style={{ color: body }}>
      <Header />

      <main>
        {/* 01 — hero */}
        <section className="bg-[#F8F6F2]" aria-labelledby="hero-title">
          <EditableImage k="home.hero.img" src={IMG.hero} alt="חדר ילדים מעוצב בגוונים טבעיים" className="aspect-[4/3] w-full object-cover sm:aspect-[21/9]" />
          <div className="mx-auto max-w-2xl px-5 pt-10 pb-14 text-center sm:pb-20">
            <EditableText k="home.hero.label" as="p" className="text-[10.5px] tracking-[0.28em] text-[#A39A8F] uppercase [direction:ltr]">
              {'01 | BIG DESIGN FOR LITTLE WORLDS'}
            </EditableText>
            <h1 id="hero-title" className="mt-4 text-[2.2rem] leading-[1.2] font-normal sm:text-[3rem]" style={{ color: ink }}>
              <EditableText k="home.hero.title">{'עיצוב גדול\nלעולמות קטנים.'}</EditableText>
            </h1>
            <Divider />
            <Para k="home.hero.p1">{'חבילות עיצוב מקצועיות לחדרי ילדים, המשלבות פריטי הלבשה שנבחרו בקפידה מאתרי אונליין בחו״ל.'}</Para>
            <Para k="home.hero.p2">{'בלי להחליף את הריהוט הקיים, בלי חיפושים אינסופיים ובלי הוצאות גדולות.'}</Para>
            <a
              href="#grow-title"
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
          <EditableText k="home.smart.label1" as="p" className="mt-8 text-[11px] tracking-[0.2em] text-[#A39A8F]">
            {'01 | מומחיות בעלות נגישה'}
          </EditableText>
          <Para k="home.smart.p2" strong>
            {'מומחיות של סטודיו לעיצוב.\nבמחיר נגיש הרבה יותר.'}
          </Para>
          <Para k="home.smart.p3">{'הסטודיו הוקם ומובל על ידי מעצבת פנים בעלת תואר שני בעיצוב מאיטליה ולמעלה מ־15 שנות ניסיון בתכנון ועיצוב בתים ודירות בארץ ובעולם.'}</Para>
          <Para k="home.smart.p4">{'עיצוב מקצועי ומוקפד בשבריר מעלות שירות הלבשת חדר פרטני, שעשויה להגיע ל־2,500–3,000 ₪ ואף יותר.'}</Para>
          <Divider />
          <EditableText k="home.smart.label2" as="p" className="text-[11px] tracking-[0.2em] text-[#A39A8F]">
            {'02 | חיסכון בעלות הפריטים'}
          </EditableText>
          <p className="mt-3 text-[2.4rem] leading-tight font-normal sm:text-[3rem]" style={{ color: ink }}>
            <EditableText k="home.smart.big">{'עד 70% חיסכון'}</EditableText>
          </p>
          <Pair k="smart" a={IMG.saveA} b={IMG.saveB} />
          <Para k="home.smart.p5">{'פריטי הלבשה שנבחרו בקפידה מאתרים כמו AliExpress, ברכישה ישירה ובחיסכון של מאות שקלים לעומת פריטים מקבילים בארץ.'}</Para>
          <Para k="home.smart.p6" strong>
            {'בלי להתפשר על העיצוב.\nבלי להוציא יותר ממה שצריך.'}
          </Para>
        </Section>

        {/* 05 */}
        <Section id="styling" label="05 | THE POWER OF STYLING" title="אותו החדר. עולם אחר.">
          <Para k="home.styling.p1">{'זה כמה אפשר לשנות באמצעות הלבשה נכונה, בלי להחליף את הריהוט הקיים.'}</Para>
          <BeforeAfter />
          <Para k="home.styling.p2">{'השילוב המדויק בין גוונים, טקסטיל, תאורה ופריטי דקורציה הופך גם את החדר הפשוט ביותר לחלל מעוצב, הרמוני ומלא אופי.'}</Para>
          <Para k="home.styling.p3" strong>
            {'אותו ריהוט, תחושה חדשה לגמרי.'}
          </Para>
        </Section>

        {/* 06 */}
        <Section id="unique" tone="muted" label="06 | EVERY CHILD IS UNIQUE" title="לכל ילד עולם משלו.">
          <Para k="home.unique.p1">{'באמצעות שאלון קצר, נעזור לכם למצוא את חבילת העיצוב המתאימה לגיל הילדים, לתחומי העניין שלהם ולגוונים שאתם אוהבים.'}</Para>
          <div className="mt-7 grid grid-cols-2 gap-x-3 gap-y-5">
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
        <Section id="package" label="07 | THE COMPLETE DESIGN PACKAGE" title="מהרעיון ועד הפרט האחרון.">
          <Para k="home.package.p1">{'כל מה שצריך כדי להפוך עיצוב לתוצאה, במקום אחד.'}</Para>
          <Pair k="package" a={IMG.packageA} b={IMG.packageB} />
          <Para k="home.package.p2" strong>
            {'עיצוב מקצועי שלם, מותאם עבורכם'}
          </Para>
          <Para k="home.package.p3">{'קונספט עיצובי מגובש, פלטת גוונים ושילוב מדויק של פריטי הלבשה בהתאם לבחירות שלכם בשאלון.'}</Para>
          <div className="mt-7 grid grid-cols-2 gap-3 text-right">
            {CARDS.map((c) => (
              <div key={c.k} className="overflow-hidden rounded-sm bg-[#EFECE7] shadow-[0_1px_4px_rgba(60,56,52,0.06)]">
                <div className="bg-white p-3">
                  <EditableImage k={`home.package.${c.k}.img`} src={c.img} alt="" className="aspect-[4/3] w-full rounded-sm object-cover" />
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
          <Para k="home.package.p4">{'הכל מחכה לכם באזור האישי. בזמן שלכם, בקצב שלכם. ללא הגבלת זמן.'}</Para>
          <EditableText k="home.package.note" as="p" className="mt-3 text-[12px] leading-6 text-[#A39A8F]">
            {'פריטי ההלבשה אינם כלולים במחיר החבילה ונרכשים בנפרד, ישירות מהאתרים המומלצים.'}
          </EditableText>
          <div className="mt-8 rounded-sm bg-[#EFECE7] px-5 py-7">
            <EditableText k="home.package.selfTitle" as="h3" className="text-[1.25rem] font-bold" >
              {'מיישמים בעצמכם, אבל לא לבד.'}
            </EditableText>
            <Para k="home.package.selfText">{'החבילה כוללת את כל הכלים ליישום עצמאי. ואם תרצו ליווי צמוד, תוכלו להוסיף ייעוץ אישי עם מעצבת מצוות הסטודיו.'}</Para>
            <EditableText k="home.package.selfNote" as="p" className="mt-3 text-[12px] text-[#A39A8F]">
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
        <section className="bg-[#FBFAF8] pt-12 text-center" aria-labelledby="finale-title">
          <Logo className="w-44" />
          <EditableImage k="home.finale.img" src={IMG.finale} alt="חדר ילדים מעוצב" className="mt-8 aspect-[4/3] w-full object-cover sm:aspect-[21/9]" />
          <div className="mx-auto max-w-xl px-5 pt-10 pb-16">
            <h2 id="finale-title" className="text-[2rem] leading-[1.25] font-bold sm:text-[2.6rem]" style={{ color: ink }}>
              <EditableText k="home.finale.title">{'חדר החלומות שלהם\nמתחיל כאן.'}</EditableText>
            </h2>
            <Para k="home.finale.p1">{'השילוב בין מה שהם אוהבים, לגוונים ולסגנון שמתאימים לכם, עם העיצוב המקצועי שלנו.'}</Para>
            <CtaButton to="/questionnaire" k="home.finale.cta">
              {'בואו נמצא את העיצוב שלכם'}
            </CtaButton>
            <EditableText k="home.finale.note" as="p" className="mt-3 text-xs text-[#8B8B8B]">
              {'שאלון קצר, ללא התחייבות לרכישה.'}
            </EditableText>
          </div>
          <svg viewBox="0 0 1440 80" preserveAspectRatio="none" className="block h-10 w-full sm:h-16" aria-hidden="true">
            <path d="M0,40 C360,90 1080,-10 1440,40 L1440,80 L0,80 Z" fill="#ECE8E2" />
          </svg>
        </section>
      </main>

      <footer className="bg-[#ECE8E2] px-5 pt-6 pb-10 text-center">
        <Logo className="w-56 rounded-sm bg-[#E6E1DA] px-6 py-3" />
        <nav aria-label="קישורים" className="mt-8 flex flex-col items-center gap-4 text-[15px]" style={{ color: ink }}>
          {FOOTER_LINKS.map((l) => (
            <Link key={l.to + l.label} to={l.to} className="hover:underline">
              {l.label}
            </Link>
          ))}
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
        <p className="mt-8 text-[11px] tracking-[0.2em] text-[#A39A8F]">© Petite Dreams</p>
      </footer>
    </div>
  )
}
