import type { ReactNode } from 'react'
import { ArrowDown, Check, Heart } from 'lucide-react'
import { Link } from 'react-router-dom'
import { BrushMark, Sparkle } from '../components/BrushTitle'
import { Footer } from '../components/Footer'
import { Header } from '../components/Header'
import { EditableText } from '../components/EditableText'

const heroPhoto = '/assets/hero-room.jpg?v=3'
const ink = '#4A403A'

const steps = [
  {
    n: '01',
    title: 'בוחרים את הסגנון',
    text: 'עונים על שאלון קצר ובוחרים את הנושא, הגוונים וההעדפות שלכם לחדר הילדים.',
  },
  {
    n: '02',
    title: 'מקבלים חבילת עיצוב',
    text: 'חבילה מוכנה בהתאם לבחירות שלכם, עם קונספט עיצובי מגובש, פריטים משלימים וקישורים לרכישה עצמאית.',
  },
  {
    n: '03',
    title: 'מעצבים בקצב שלכם',
    text: 'נעזרים בהדמיות, בטיפים מקצועיים ובכלים באזור האישי, ומיישמים את העיצוב בדרך שמתאימה לכם.',
  },
  {
    n: '04',
    title: 'ממשיכים לגדול יחד',
    text: 'ההעדפות נשמרות באזור האישי, וכשהילד גדל והטעם משתנה, תוכלו לבחור חבילה חדשה במחיר מופחת.',
  },
]

const reasons = [
  {
    title: 'עיצוב מקצועי במחיר נגיש',
    text: 'חבילות שנוצרו מתוך ידע וניסיון מקצועי, עם תשומת לב לצבעים, לפרופורציות ולפרטים הקטנים, בעלות נגישה בהשוואה לליווי עיצוב אישי.',
  },
  {
    title: 'הבחירות הקטנות כבר נעשו עבורכם',
    text: 'איזה גוון מתאים למדבקות הקיר? אילו תמונות ישתלבו עם השטיח? ואיך הכול ייראה יחד? במקום לחפש ולהתלבט, תקבלו קונספט שבו כל הבחירות נעשו מתוך מחשבה על החדר כולו.',
  },
  {
    title: 'עיצוב שמתאים גם לקצב שלכם',
    text: 'אפשר לרכוש את הפריטים וליישם את העיצוב בהדרגה, בהתאם לזמן ולתקציב שלכם.',
  },
]

function BagHeartIcon() {
  return (
    <svg viewBox="0 0 48 48" className="h-11 w-11 shrink-0" fill="none" stroke={ink} strokeWidth="1.6" strokeLinejoin="round">
      <path d="M10 17h28l-2.2 25H12.2z" />
      <path d="M18 17v-3.5a6 6 0 0 1 12 0V17" strokeLinecap="round" />
      <path
        d="M24 36c-4.6-3-7-5.4-7-8.2 0-2 1.5-3.4 3.3-3.4 1.6 0 2.8.9 3.7 2.2.9-1.3 2.1-2.2 3.7-2.2 1.8 0 3.3 1.4 3.3 3.4 0 2.8-2.4 5.2-7 8.2z"
        fill="#D9C7B5"
        stroke="none"
      />
    </svg>
  )
}

function SwatchesIcon() {
  return (
    <svg viewBox="0 0 48 48" className="h-11 w-11 shrink-0" fill="none" stroke={ink} strokeWidth="1.5" strokeLinejoin="round">
      <rect x="9" y="12" width="9" height="26" rx="2" transform="rotate(-38 13.5 38)" fill="#C9B6A1" />
      <rect x="15" y="10" width="9" height="28" rx="2" transform="rotate(-18 19.5 38)" fill="#E6DACB" />
      <rect x="21" y="9" width="9" height="29" rx="2" fill="#B39A84" />
      <circle cx="25.5" cy="34" r="1.6" fill="#fff" />
    </svg>
  )
}

function LaptopIcon() {
  return (
    <svg viewBox="0 0 48 48" className="h-11 w-11 shrink-0" fill="none" stroke={ink} strokeWidth="1.6" strokeLinejoin="round">
      <rect x="9" y="11" width="30" height="20" rx="1.8" />
      <path d="M5 35h38l-2.5 3.5h-33z" />
      <path d="M19 26v-5.5l5-4 5 4V26z" fill="#E6DACB" />
      <path d="M23 26v-3h2v3" />
      <path d="M37 9l4-4M38.5 12.5l2 2" strokeLinecap="round" />
    </svg>
  )
}

function CalendarStarIcon() {
  return (
    <svg viewBox="0 0 48 48" className="h-11 w-11 shrink-0" fill="none" stroke={ink} strokeWidth="1.6" strokeLinejoin="round">
      <rect x="8" y="11" width="32" height="29" rx="3" />
      <path d="M8 19h32" />
      <path d="M16 8v6M32 8v6" strokeLinecap="round" />
      <path
        d="M24 23.5l1.9 3.9 4.3.6-3.1 3 .7 4.2-3.8-2-3.8 2 .7-4.2-3.1-3 4.3-.6z"
        fill="#D9C7B5"
      />
    </svg>
  )
}

function BedIllustration() {
  return (
    <svg viewBox="0 0 132 72" className="h-auto w-24 shrink-0 sm:w-32" fill="none" stroke={ink} strokeWidth="1.5" strokeLinejoin="round">
      <path d="M14 22V10M10 10h8l-1.5-5h-5z" />
      <circle cx="14" cy="24" r="2" fill="#E6DACB" />
      <rect x="24" y="14" width="96" height="22" rx="4" fill="#F7F3EE" />
      <rect x="34" y="22" width="26" height="12" rx="5" fill="#fff" />
      <rect x="66" y="22" width="26" height="12" rx="5" fill="#fff" />
      <rect x="20" y="34" width="104" height="18" rx="3" fill="#fff" />
      <path d="M20 44h104" />
      <path d="M26 52v6M118 52v6" strokeLinecap="round" />
    </svg>
  )
}

const included: { icon: ReactNode; title: string; text: string }[] = [
  {
    icon: <BagHeartIcon />,
    title: 'פריטים שנבחרו עבורכם',
    text: 'מבחר מדבקות קיר, תמונות ומסגרות, מדפים, תאורה, שטיחים, טקסטיל ואקססוריז, עם קישורים ישירים לרכישה מאתרי קניות אונליין במחירים נגישים. את הפריטים תוכלו לרכוש בנפרד, בהתאם לתקציב שלכם.',
  },
  {
    icon: <SwatchesIcon />,
    title: 'קונספט עיצובי ופלטת גוונים',
    text: 'קונספט מגובש בהתאם לנושא ולהעדפות שבחרתם, עם שילוב מוקפד של צבעים, חומרים ופריטים דקורטיביים. בחבילות הכוללות צביעת קירות תקבלו גם מספר גוון מומלץ וקישור לרכישת הצבע.',
  },
  {
    icon: <LaptopIcon />,
    title: 'הדמיות להמחשת העיצוב',
    text: 'הדמיות הממחישות את הקונספט ואת שילובי הצבעים והפריטים, כדי שתוכלו לראות כיצד הכול מתחבר למראה שלם והרמוני.',
  },
  {
    icon: <CalendarStarIcon />,
    title: 'טיפים וכלים ליישום',
    text: 'טיפים מקצועיים למיקום פריטים, מידות וגבהי תלייה, רעיונות ליצירת פינות מעוצבות ולהתאמת הקונספט לחדר שלכם. לצידם, כלים באזור האישי לשמירת רעיונות, תיעוד מידות ומעקב אחר משימות.',
  },
]

function StartLink({ children }: { children: string }) {
  return (
    <Link
      to="/questionnaire"
      className="inline-flex items-center justify-center rounded-lg bg-[#7E7355] px-7 py-2.5 text-[15px] font-medium text-white shadow-[0_2px_6px_rgba(60,50,30,0.18)] transition-colors hover:bg-[#6C6248] sm:px-9 sm:py-3 sm:text-base"
    >
      {children}
    </Link>
  )
}

function SectionTitle({ children, brush = false }: { children: string; brush?: boolean }) {
  return (
    <h2 className="flex items-center justify-center gap-4 text-center text-[1.3rem] leading-tight font-semibold whitespace-nowrap text-[#2F2A26] sm:gap-8 sm:text-[1.9rem]">
      <Sparkle className="h-3 w-3 text-[#A67C52]" />
      {brush ? <BrushMark className="px-6">{children}</BrushMark> : <span>{children}</span>}
      <Sparkle className="h-3 w-3 text-[#A67C52]" />
    </h2>
  )
}

export function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#FAF8F6] text-[#3C3631]">
      <Header />

      <main>
        <section className="relative isolate bg-[#EFECE7] lg:flex lg:items-center lg:justify-center lg:gap-14 lg:px-10 lg:py-12 xl:gap-24">
          <img
            src={heroPhoto}
            alt="חדר ילדים מעוצב עם ג'ירפה, נורות דגלים ופינת משחק"
            width={1152}
            height={1315}
            className="hero-photo mx-auto block h-auto w-full sm:h-[680px] sm:w-auto lg:mx-0 lg:h-[440px] lg:w-[620px] lg:rounded-[28px] lg:object-cover lg:object-[center_92%] lg:shadow-[0_18px_50px_rgba(90,70,50,0.14)] xl:h-[500px] xl:w-[720px]"
          />
          <div className="absolute inset-x-0 top-0 mx-auto max-w-3xl px-4 pt-4 text-center sm:pt-12 lg:static lg:order-first lg:mx-0 lg:max-w-xl lg:px-0 lg:pt-0 lg:text-right">
            <h1 className="text-[2.3rem] leading-[0.95] font-semibold text-[#524436] sm:text-[3.6rem] sm:leading-[1.05] lg:text-[3.4rem] xl:text-[4.2rem]">
              חדר ילדים מעוצב
              <br />
              וחלומי בקלות
            </h1>
            <div className="relative -mx-4 mt-2.5 px-4 py-[7px] sm:mx-auto sm:mt-5 sm:max-w-2xl sm:py-3 lg:mx-0 lg:mt-7 lg:px-0 lg:py-0">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-[1%] inset-y-0 -z-10 bg-[#D9CFC2] sm:inset-x-[-4%] lg:hidden"
                style={{
                  maskImage: 'url(/assets/title-brush.png)',
                  WebkitMaskImage: 'url(/assets/title-brush.png)',
                  maskSize: '100% 100%',
                  WebkitMaskSize: '100% 100%',
                  maskRepeat: 'no-repeat',
                  WebkitMaskRepeat: 'no-repeat',
                }}
              />
              <p className="mx-auto max-w-[340px] text-[13.5px] leading-[19px] font-medium text-[#524436] sm:max-w-xl sm:text-[17px] sm:leading-[27px] lg:mx-0 lg:max-w-lg lg:text-[19px] lg:leading-[32px]">
                כל מה שצריך כדי להפוך את חדר הילדים למקום נעים,
                <br className="sm:hidden" /> מעוצב ומלא קסם, עם חבילת עיצוב מקצועית שחוסכת לכם
                <br className="sm:hidden" /> שעות של חיפושים והתלבטויות, במחיר נגיש.
              </p>
            </div>
            <Link
              to="/questionnaire"
              className="mt-[15px] inline-flex h-[34px] w-[257px] items-center justify-center rounded-lg bg-[#79715F] text-[15px] font-normal text-[#F3E7D9] transition-colors hover:bg-[#6A6352] sm:mt-6 sm:h-11 sm:w-[330px] sm:text-lg lg:mt-9 lg:h-14 lg:w-[360px] lg:rounded-xl lg:text-xl"
            >
              אני רוצה חדר מעוצב עכשיו!
            </Link>
          </div>
        </section>

        <section className="mx-auto max-w-xl px-4 pt-8 pb-8 text-center sm:pt-14 sm:pb-12 lg:max-w-3xl lg:pt-20 lg:pb-16 lg:[&_p]:text-[17px] lg:[&_p]:leading-8">
          <SectionTitle>ברוכים הבאים ל־Petite Dreams</SectionTitle>
          <EditableText k="home.1" as="p" className="mt-3 text-[13.5px] leading-6 font-medium text-[#3C3631] sm:text-[15px] sm:leading-7">{"בואו נהפוך את חדר הילדים למקום מלא צבע, חמימות ואופי. חדר נעים ומעוצב, שכיף לשחק, לחלום ולגדול בו."}</EditableText>
          <EditableText k="home.2" as="p" className="mt-2 text-[13.5px] leading-6 font-medium text-[#3C3631] sm:text-[15px] sm:leading-7">{"ב־Petite Dreams יצרנו חבילות עיצוב מקצועיות שבהן הצבעים, הפריטים והשילובים כבר נבחרו בקפידה. אתם בוחרים את הסגנון שאתם אוהבים, ומקבלים את כל מה שצריך כדי להעניק לחדר מראה חדש ומלא קסם."}</EditableText>
          <div className="mt-4">
            <StartLink>בואו נתחיל!</StartLink>
          </div>
        </section>

        <section className="mx-auto max-w-xl px-4 pb-8 sm:pb-12 lg:max-w-6xl lg:pb-20">
          <SectionTitle brush>איך זה עובד?</SectionTitle>
          <ol className="mx-auto mt-5 max-w-md lg:mt-10 lg:grid lg:max-w-none lg:grid-cols-4 lg:gap-6">
            {steps.map((step, index) => (
              <li
                key={step.n}
                className="flex items-stretch gap-4 lg:flex-col lg:items-center lg:gap-3 lg:rounded-2xl lg:border lg:border-[#ECE5DE] lg:bg-white/70 lg:px-6 lg:py-7 lg:text-center lg:shadow-[0_1px_6px_rgba(120,100,80,0.05)]"
              >
                <div className="flex w-12 shrink-0 flex-col items-center pt-2 sm:w-14 lg:pt-0">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EEE8E2] text-[15px] font-bold text-[#4A403A] sm:h-14 sm:w-14 sm:text-base">
                    {step.n}
                  </span>
                  {index < steps.length - 1 && (
                    <ArrowDown className="mt-1.5 h-3.5 w-3.5 text-[#6B6158] lg:hidden" strokeWidth={1.6} />
                  )}
                </div>
                <div
                  className={`flex-1 py-2.5 text-right lg:py-0 lg:text-center ${index < steps.length - 1 ? 'border-b border-[#E6DFD8] lg:border-0' : ''}`}
                >
                  <h3 className="text-[16px] leading-6 font-bold text-[#2F2A26] sm:text-[17px] lg:mb-1.5 lg:text-[19px]">{step.title}</h3>
                  <p className="text-[13px] leading-5 font-medium text-[#3C3631] sm:text-[14px] sm:leading-6">
                    {step.text}
                  </p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mx-auto mt-5 flex max-w-md items-center gap-2.5 rounded-full bg-[#EFEAE5] px-4 py-3 sm:gap-4 sm:px-6 lg:mt-8 lg:max-w-xl lg:px-8 lg:py-4">
            <p className="min-w-0 flex-1 text-[11.5px] leading-5 text-[#2F2A26] sm:text-[15px] sm:leading-6">
              <EditableText k="home.3" as="span" className="block whitespace-nowrap font-bold">{"מעצבים גם את החדר של האח או האחות?"}</EditableText>
              <EditableText k="home.4" as="span" className="block whitespace-nowrap font-medium">{"תקבלו 20% הנחה על החבילה הנוספת."}</EditableText>
            </p>
            <Heart className="h-6 w-6 shrink-0 text-[#4A403A] sm:h-8 sm:w-8" strokeWidth={1.2} />
          </div>
        </section>

        <section className="mx-auto max-w-xl px-4 pb-8 sm:pb-12 lg:max-w-6xl lg:pb-20">
          <SectionTitle brush>למה Petite Dreams?</SectionTitle>
          <div className="mx-auto mt-3 max-w-lg divide-y divide-[#E6DFD8] text-center lg:mt-10 lg:grid lg:max-w-none lg:grid-cols-3 lg:gap-10 lg:divide-y-0">
            {reasons.map((reason) => (
              <div key={reason.title} className="py-3 lg:border-t-2 lg:border-[#D9C7B5] lg:px-2 lg:pt-6">
                <h3 className="text-[16px] leading-6 font-bold text-[#2F2A26] sm:text-[17px]">{reason.title}</h3>
                <p className="mt-0.5 text-[13px] leading-6 font-medium text-[#3C3631] sm:text-[14px]">{reason.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-3xl px-3 pb-6 sm:px-6 sm:pb-10 lg:max-w-6xl lg:pb-16">
          <SectionTitle brush>מה כלול בחבילה שלכם?</SectionTitle>
          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:gap-5 lg:mt-10 lg:grid-cols-4 lg:gap-6">
            {included.map((item) => (
              <article
                key={item.title}
                className="rounded-xl border border-[#ECE5DE] bg-white/70 px-2.5 py-3 text-center shadow-[0_1px_6px_rgba(120,100,80,0.05)] sm:px-5 sm:py-5"
              >
                <div className="mb-2 flex items-center justify-center gap-2 lg:mb-3 lg:flex-col-reverse lg:gap-3">
                  <h3 className="max-w-[7.5rem] text-[14px] leading-5 font-bold text-[#2F2A26] sm:max-w-none sm:text-[16px]">
                    {item.title}
                  </h3>
                  {item.icon}
                </div>
                <p className="text-[11.5px] leading-[1.15rem] font-medium text-[#3C3631] sm:text-[13.5px] sm:leading-6">
                  {item.text}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-3xl px-3 pb-6 sm:px-6 sm:pb-10 lg:max-w-5xl lg:pb-16">
          <div className="flex items-center gap-3 rounded-2xl bg-[#EFEBE7] px-4 py-3.5 sm:gap-6 sm:px-8 sm:py-5">
            <div className="flex-1 text-center">
              <h2 className="flex items-center justify-center gap-1.5 text-[14.5px] font-bold whitespace-nowrap text-[#2F2A26] sm:text-[18px]">
                לא צריך להחליף את הרהיטים!
                <Check className="h-4 w-4 text-[#4A403A]" strokeWidth={2.2} />
              </h2>
              <EditableText k="home.5" as="p" className="mt-1 text-[12.5px] leading-5 font-medium text-[#3C3631] sm:text-[14px] sm:leading-6">{"החבילה מתמקדת בסטיילינג ובהלבשת הקירות, הרצפה והתקרה, כך שתוכלו לשדרג את החדר גם עם הרהיטים הקיימים שלכם."}</EditableText>
            </div>
            <BedIllustration />
          </div>
          <div className="mt-3 text-center">
            <EditableText k="home.6" as="h3" className="text-[16px] font-bold text-[#2F2A26] sm:text-[18px]">{"ובכל זאת רוצים להתחדש ברהיטים?"}</EditableText>
            <EditableText k="home.7" as="p" className="mx-auto mt-0.5 max-w-xl text-[12.5px] leading-5 font-medium text-[#3C3631] sm:text-[14px] sm:leading-6">{"באזור האישי תמצאו גם טיפים מקצועיים ממעצבת פנים לבחירת מיטות, ארונות ורהיטים גדולים, תוך שמירה על השפה העיצובית של החדר."}</EditableText>
          </div>
        </section>

        <section className="mx-auto w-full max-w-3xl px-4 pt-6 pb-4 lg:max-w-5xl lg:pb-10">
          <div className="flex flex-col items-center gap-3 rounded-3xl border border-[#EDE4D8] bg-[#FBF8F3] px-5 py-5 text-center sm:flex-row sm:gap-4 sm:px-6 sm:py-5 sm:text-right">
            <img
              src="/assets/gift-icon.png"
              alt=""
              aria-hidden="true"
              width={1010}
              height={1053}
              loading="lazy"
              className="h-12 w-12 shrink-0 object-contain sm:h-14 sm:w-14"
            />
            <div className="flex-1">
              <EditableText k="home.8" as="h2" className="text-[1.35rem] leading-tight font-bold text-[#2F2A26] sm:text-[1.7rem]">{"שובר מתנה"}</EditableText>
              <EditableText k="home.9" as="p" className="mt-0.5 text-[13px] font-medium text-[#A88A72] sm:text-[14px]">{"מתנה קטנה, חלומות גדולים"}</EditableText>
              <EditableText k="home.10" as="p" className="mt-1.5 text-[13px] leading-5 text-[#3C3631] sm:text-[14.5px] sm:leading-6">{"יש מתנות שנשארות הרבה מעבר לרגע שבו מקבלים אותן. העניקו מתנה עיצוב לחדר הילדים, מקום לגדול בו, לחלום בו וליצור זיכרונות יפים."}</EditableText>
            </div>
            <Link
              to="/gift"
              className="shrink-0 rounded-full bg-[#C4B49A] px-6 py-2.5 text-sm text-white hover:bg-[#B3A288]"
            >
              לרכישת שובר מתנה
            </Link>
          </div>
        </section>

        <section className="relative mx-auto w-full max-w-5xl px-4 pt-4 pb-5 text-center sm:pt-8">
          <EditableText k="home.11" as="h2" className="text-[1.75rem] leading-tight font-bold text-[#2F2A26] sm:text-[2.3rem]">{"אז איך ייראה החדר שלכם?"}</EditableText>
          <EditableText k="home.12" as="p" className="mx-auto mt-2 max-w-md text-[13.5px] leading-6 font-medium text-[#3C3631] sm:text-[15px]">{"בחרו את הסגנון שאתם אוהבים וגלו את חבילת העיצוב שמחכה לכם."}</EditableText>
          <div className="mt-4">
            <StartLink>בואו נמצא את העיצוב שלכם!</StartLink>
          </div>
          <img
            src="/assets/logo-full.png?v=6"
            alt="Petite dreams, Great design for little ones"
            className="relative z-10 mx-auto mt-6 h-12 w-auto sm:h-16"
          />
          <img
            src="/assets/home-toys-left.png"
            alt=""
            aria-hidden="true"
            width={520}
            height={313}
            loading="lazy"
            className="pointer-events-none absolute bottom-4 left-1 w-[24%] max-w-[220px]"
          />
          <img
            src="/assets/home-toys-right.png"
            alt=""
            aria-hidden="true"
            width={520}
            height={512}
            loading="lazy"
            className="pointer-events-none absolute right-1 bottom-4 w-[21%] max-w-[190px]"
          />
        </section>
      </main>

      <Footer />
    </div>
  )
}
