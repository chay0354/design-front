import { ClubMagazine } from '../components/ClubMagazine'
import { currentThemeName } from '../data/packageCatalog'
import { useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import {
  Archive,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Play,
} from 'lucide-react'
import { Sparkle } from '../components/BrushTitle'
import { Header } from '../components/Header'
import { PageLoading } from '../components/PageLoading'
import { useAuth } from '../contexts/AuthContext'
import { useData } from '../contexts/DataContext'
import { displayColorScaleName } from '../data/colorScales'
import type { ThemePackage } from '../data/themePackages'
import { DEFAULT_APPLICATION_GUIDES, guideMatches, useApplicationGuides, useGuideVideos, videoEmbed } from '../utils/guideVideos'
import { getChildPackageEntries, getPackageStatusForChild, hasPurchased, type ChildInfo } from '../utils/auth'
import {
  getAccountRooms,
  packagePath,
  packagePreviewImage,
  packageThemeName,
  roomKids,
  kidAgeToday,
  type AccountRoom,
} from '../utils/rooms'
import { formatRoomNames } from '../utils/questionnaire'

const CARD = 'border-t border-[#ded5cb] bg-[#fffdf9]'
const BROWN = '#9C8068'

function RoomCard({
  title,
  theme,
  imageUrl,
  colors,
  note,
  onOpen,
  onNote,
}: {
  title: string
  theme: string
  imageUrl: string
  colors: string[]
  note?: string
  onOpen: () => void
  /** Makes the note a link (e.g. "הגיע הזמן לשלב הבא" → המקום שלי כשאגדל). */
  onNote?: () => void
}) {
  return (
    <article className="flex min-w-0 flex-col text-center">
      <button type="button" onClick={onOpen} className="block overflow-hidden" aria-label={title}>
        <img src={imageUrl} alt="" className="aspect-[4/3] w-full object-cover transition-transform hover:scale-[1.02]" />
      </button>
      <h3 className="mt-3 text-[22px] font-light leading-snug text-[#3B302A] [text-wrap:balance]">{title}</h3>
      <p className="mt-1 text-[14px] font-light leading-relaxed text-[#5F554C] [text-wrap:balance]">{theme}</p>
      <div className="my-3 flex justify-center gap-1.5">
        {colors.slice(0, 4).map((color) => (
          <span
            key={color}
            className="h-4 w-4 rounded-full border border-[#EDE6DE]"
            style={{ backgroundColor: color }}
          />
        ))}
      </div>
      {note &&
        (onNote ? (
          <button
            type="button"
            onClick={onNote}
            className="mx-auto mb-2 text-xs text-[#A0806A] underline underline-offset-4 hover:text-[#7A5C46]"
          >
            {note}
          </button>
        ) : (
          <p className="mb-2 text-xs text-[#A0806A]">{note}</p>
        ))}
      <button
        type="button"
        onClick={onOpen}
        className="mx-auto mt-auto inline-flex min-h-11 w-full max-w-[280px] items-center justify-center gap-2 border border-[#9c8068] px-2 py-2.5 text-[14px] font-normal text-[#49362b] transition-colors hover:bg-[#eee5dc] sm:text-base"
      >
        לחבילת העיצוב
        <ArrowLeft className="h-4 w-4" />
      </button>
    </article>
  )
}

function EditorialRow({title,text,image,onClick}:{title:string;text:string;image:string;onClick:()=>void}) {
  return <button type="button" onClick={onClick} className="group flex w-full items-center gap-4 border-b border-[#ded5cb] py-4 text-right sm:gap-7 sm:py-5">
    <div className="min-w-0 flex-1"><h3 className="text-[18px] font-normal leading-snug sm:text-2xl">{title}</h3><p className="mt-2 text-[13px] font-light leading-relaxed sm:text-base">{text}</p><span className="mt-3 inline-flex items-center gap-2 text-xs text-[#745a46] group-hover:underline">לקריאה <ArrowLeft className="h-3.5 w-3.5"/></span></div>
    <img src={image} alt="" loading="lazy" className="aspect-[4/3] w-[44%] shrink-0 object-cover sm:w-[40%]"/>
  </button>
}
function EditorialHeading({english,title,subtitle}:{english:string;title:string;subtitle?:string}) {
  return <div className="text-center"><p dir="ltr" className="font-[Heebo] text-[11px] font-light uppercase tracking-[.26em] sm:text-xs">{english}</p><h2 className="mt-2 text-[28px] font-light leading-[1.35] [text-wrap:balance] sm:text-3xl">{title}</h2>{subtitle && <p className="mx-auto mt-2 max-w-xl text-sm font-light leading-relaxed [text-wrap:balance] sm:text-base">{subtitle}</p>}</div>
}
function BrandDivider(){return <div className="mx-auto my-3 flex max-w-32 items-center gap-3 text-[#9c8068]"><span className="h-px flex-1 bg-current"/><Sparkle className="h-3 w-3"/><span className="h-px flex-1 bg-current"/></div>}
const GUIDE_ICONS = ['/assets/wall-panel-v5.jpg', '/assets/masterclass-corner.png', '/assets/masterclass-storage.png']

const DEFAULT_LESSONS = [
  {
    id: 'corner',
    image: '/assets/masterclass-corner.png',
    title: 'הפינה המושלמת',
    description: 'איך לבחור מיטה ושידה שלא תופסות את כל החדר.',
  },
  {
    id: 'cabinet',
    image: '/assets/masterclass-storage.png',
    title: 'אחסון חכם',
    description: 'איך לתכנן ארונות ומדפים שנשארים מסודרים גם כשהילד גדל.',
  },
  {
    id: 'play',
    image: '/assets/masterclass-play.png',
    title: 'משחקים או למידה?',
    description: 'פינה אחת שאפשר לשחק בה וגם להכין בה שיעורים.',
  },
]

function mergeGuideVideos(
  edited: { id: string; title: string; description: string; image: string; videoUrl: string }[] | null,
) {
  if (!edited) return DEFAULT_LESSONS.map((lesson) => ({ ...lesson, videoUrl: '' }))
  return edited.map((lesson, index) => {
    const base = DEFAULT_LESSONS.find((d) => d.id === lesson.id) || DEFAULT_LESSONS[index % DEFAULT_LESSONS.length]
    return {
      id: lesson.id,
      title: lesson.title || base.title,
      description: lesson.description || base.description,
      image: lesson.image || base.image,
      videoUrl: lesson.videoUrl,
    }
  })
}

function GuideVideoPlayer({ title, url }: { title: string; url: string }) {
  const embed = videoEmbed(url)
  if (!embed) {
    return (
      <div className="flex aspect-video w-full items-center justify-center rounded-none bg-[#3F3A36]/80">
        <div className="p-4 text-center text-white">
          <p className="mb-1 text-sm">וידאו: {title}</p>
          <p className="text-xs opacity-75">השיעור יעלה בקרוב</p>
        </div>
      </div>
    )
  }
  return embed.kind === 'iframe' ? (
    <iframe
      src={`${embed.src}?autoplay=1`}
      title={title}
      className="aspect-video w-full rounded-none"
      allow="autoplay; encrypted-media; picture-in-picture"
      allowFullScreen
    />
  ) : (
    <video src={embed.src} controls autoPlay className="aspect-video w-full rounded-none bg-black" />
  )
}

function RoomBasics() {
  const guideVideos = useGuideVideos()
  const [playing, setPlaying] = useState<string | null>(null)
  const [page, setPage] = useState(0)
  const track = useRef<HTMLDivElement>(null)
  const lessons = mergeGuideVideos(guideVideos ?? null)

  const scrollBy = (direction: 1 | -1) => {
    const el = track.current
    if (!el) return
    el.scrollBy({ left: -direction * el.clientWidth * 0.8, behavior: 'smooth' })
  }

  return (
    <section className={`${CARD} px-4 py-7 sm:px-7`}>
      <div className="mb-5 text-center">
        <h2 className="mb-1 text-2xl font-medium text-[#3B302A]">יסודות החדר</h2>
        <p className="text-sm text-[#6F655C]">סדרת וידאו קצרה עם כל מה שצריך לדעת לעיצוב חדר ילדים מוצלח.</p>
      </div>
      <div className="relative">
        <button
          type="button"
          onClick={() => scrollBy(-1)}
          aria-label="השיעור הקודם"
          className="absolute top-[38%] -right-2 z-10 hidden h-9 w-9 items-center justify-center bg-white text-[#6F655C] sm:flex"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
        <div
          ref={track}
          onScroll={(event) => {
            const el = event.currentTarget
            setPage(Math.round(Math.abs(el.scrollLeft) / Math.max(1, el.clientWidth * 0.8)))
          }}
          className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 [scrollbar-width:none]"
        >
          {lessons.map(({ id, image, title, description, videoUrl }) => (
            <article key={id} className="w-[78%] shrink-0 snap-start sm:w-[calc((100%-2rem)/3)]">
              {playing === id ? (
                <GuideVideoPlayer title={title} url={videoUrl} />
              ) : (
                <button
                  type="button"
                  onClick={() => setPlaying(id)}
                  className="relative block w-full overflow-hidden rounded-none"
                  aria-label={`צפייה בשיעור ${title}`}
                >
                  <img src={image} alt="" className="aspect-video w-full object-cover" />
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/95">
                      <Play className="h-5 w-5 fill-[#3C3834] text-[#3C3834]" />
                    </span>
                  </span>
                </button>
              )}
              <h3 className="mt-2 text-center text-[15px] text-[#3B302A]">{title}</h3>
              <p className="text-center text-xs leading-5 text-[#8A7F75]">{description}</p>
            </article>
          ))}
        </div>
        <button
          type="button"
          onClick={() => scrollBy(1)}
          aria-label="השיעור הבא"
          className="absolute top-[38%] -left-2 z-10 hidden h-9 w-9 items-center justify-center bg-white text-[#6F655C] sm:flex"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
      </div>
      <div className={`mt-3 flex justify-center gap-1.5 ${lessons.length > 3 ? '' : 'sm:hidden'}`} aria-hidden="true">
        {lessons.map((lesson, index) => (
          <span
            key={lesson.id}
            className={`h-1.5 w-1.5 rounded-full ${index === Math.min(page, lessons.length - 1) ? 'bg-[#A08670]' : 'bg-[#E3D8CC]'}`}
          />
        ))}
      </div>
    </section>
  )
}

const formatDate = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('he-IL') : '')

function ArchiveView({
  entries,
  imageFor,
  onOpen,
  onBack,
}: {
  entries: { child: ChildInfo; pkg: ThemePackage }[]
  imageFor: (pkg: ThemePackage) => string
  onOpen: (pkg: ThemePackage, child: ChildInfo) => void
  onBack: () => void
}) {
  const rooms = new Map<string, { child: ChildInfo; pkg: ThemePackage }[]>()
  for (const entry of [...entries].sort((a, b) => b.child.purchaseDate.localeCompare(a.child.purchaseDate))) {
    const key = entry.child.roomId || entry.child.name
    if (!rooms.has(key)) rooms.set(key, [])
    rooms.get(key)!.push(entry)
  }

  return (
    <section className={`${CARD} px-4 py-7 sm:px-7`}>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-2xl font-medium text-[#3B302A]">
          <Archive className="h-5 w-5 text-[#A08670]" strokeWidth={1.5} />
          ארכיון החבילות
        </h2>
        <button type="button" onClick={onBack} className="flex items-center gap-1 text-sm text-[#8A7A6B] hover:underline">
          חזרה לחדרים שלי
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>
      <p className="mb-6 text-sm text-[#7A7068]">
        כאן נשמרות חבילות קודמות שהוחלפו בעיצוב חדש לאותו חדר. כל התוכן המקורי נשאר זמין לצפייה.
      </p>
      <div className="space-y-8">
        {[...rooms.entries()].map(([roomKey, roomEntries]) => (
          <div key={roomKey}>
            <h3 className="mb-3 text-lg text-[#4A4540]">החדר של {formatRoomNames(roomKids(roomEntries[0].child))}</h3>
            <div className="space-y-3">
              {roomEntries.map(({ child, pkg }) => (
                <article
                  key={`${child.packageId}-${child.purchaseDate}`}
                  className="flex items-center gap-4 rounded-none border border-[#EFE6DC] bg-[#FDFAF7] p-3"
                >
                  <img src={imageFor(pkg)} alt="" className="h-20 w-24 shrink-0 rounded-none object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[#3B302A]">{child.theme ? `חבילת ${currentThemeName(child.theme)}` : pkg.name}</p>
                    <p className="text-xs text-[#A39A8F]">
                      נרכשה ב־{formatDate(child.purchaseDate)} · הועברה לארכיון ב־{formatDate(child.archivedAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpen(pkg, child)}
                    className="shrink-0 border border-[#E2D8CC] bg-white px-4 py-2 text-sm text-[#5A544E] hover:bg-[#F8F4EF]"
                  >
                    לצפייה
                  </button>
                </article>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

export function AccountPage() {
  const navigate = useNavigate()
  const { user, loading } = useAuth()
  const { packages, getPackageById, getPackageContent, getColorScaleForPreference } = useData()
  const [showArchive, setShowArchive] = useState(false)
  const [showBasics, setShowBasics] = useState(false)
  const [magazine, setMagazine] = useState<'current'|'archive'|null>(()=>new URLSearchParams(window.location.search).has('article')?'archive':null)
  const applicationGuides = useApplicationGuides()

  if (loading) {
    return <PageLoading />
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  const allEntries = getChildPackageEntries(user, packages, getPackageById)
  const archivedEntries = allEntries.filter((entry) => entry.child.archivedAt)
  const rooms = getAccountRooms(user, packages, getPackageById)
  // Packages bought before children were recorded.
  const orphanPackages = packages.filter(
    (pkg) => hasPurchased(user, pkg.id) && !allEntries.some((entry) => entry.pkg.id === pkg.id),
  )
  const hasAnything = rooms.length > 0 || orphanPackages.length > 0

  const colorsFor = (pkg: ThemePackage, child?: ChildInfo) => {
    const fromScale = getColorScaleForPreference(child?.colorPreference || '').colors.map((c) => c.hex)
    return fromScale.length > 0 ? fromScale : pkg.colorPalette
  }
  const imageFor = (pkg: ThemePackage) => packagePreviewImage(getPackageContent(pkg.id))
  const roomNote = (room: AccountRoom) => {
    const ready = room.kids.filter(kid => getPackageStatusForChild(room.pkg, {...room.entry, name:kid.name, age:kid.age}).status !== 'active')
    return ready.length ? 'הגיע הזמן לשלב הבא — הטבה לעיצוב מחדש' : undefined
  }

  const guides = (applicationGuides ?? DEFAULT_APPLICATION_GUIDES).filter(g=>rooms.some(r=>guideMatches(g,{packageId:r.pkg.id,wall:r.entry.wallDesignOption,ages:r.kids.map(k=>kidAgeToday(k,r.entry.purchaseDate))}))||orphanPackages.some(p=>guideMatches(g,{packageId:p.id,ages:[]}))).map((entry, index) => ({
    ...entry,
    icon: entry.image || GUIDE_ICONS[index % GUIDE_ICONS.length],
    hasBody: Boolean(entry.body?.trim()),
  }))

  return (
    <div className="min-h-screen bg-[#faf7f3] font-[Heebo] font-light text-[#49362b]">
      <Header />

      <main className="py-6">
        {showArchive ? (
          <div className="mx-auto max-w-5xl px-4 sm:px-8"><ArchiveView
            entries={archivedEntries}
            imageFor={imageFor}
            onOpen={(pkg, child) =>
              navigate(`/package/${pkg.id}${child.orderItemId ? `?item=${encodeURIComponent(child.orderItemId)}` : ''}`)
            }
            onBack={() => setShowArchive(false)}
          /></div>
        ) : (
          <>
            <div className="mx-auto max-w-5xl space-y-8 px-4 sm:space-y-12 sm:px-8">
            <section className="text-center">
              <EditorialHeading english="MY DESIGN SPACE" title="האזור האישי שלי"/>
              <BrandDivider/>
              <p className="text-sm">כל מה שצריך כדי להפוך את העיצוב שלכם למציאות.</p>
              <div className="mx-auto mt-7 flex max-w-lg items-center gap-4"><span className="h-px flex-1 bg-[#cfc3b7]"/><h2 className="text-2xl font-light">החדרים שלי</h2><span className="h-px flex-1 bg-[#cfc3b7]"/></div>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
                {rooms.length > 0 && (
                  <button
                    type="button"
                    onClick={() => navigate('/account/rooms')}
                    className="inline-flex items-center gap-1.5 border-b border-[#3B302A] pb-0.5 text-[13px] text-[#3B302A] hover:text-[#8A7360]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    עדכון חלוקת החדרים
                  </button>
                )}
                {archivedEntries.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowArchive(true)}
                    className="inline-flex items-center gap-1.5 text-[13px] text-[#8A7360] hover:underline"
                  >
                    <Archive className="h-3.5 w-3.5" strokeWidth={1.5} />
                    ארכיון חבילות ({archivedEntries.length})
                  </button>
                )}
              </div>
            </section>

            {!hasAnything ? (
              <section className={`${CARD} px-6 py-14 text-center`}>
                <h2 className="mb-2 text-2xl font-light text-[#4A4A4A]">עדיין אין חבילות</h2>
                <p className="mb-8 text-sm text-[#8B8B8B]">התחילו ליצור את חדר החלומות של הילדים.</p>
                <button
                  type="button"
                  onClick={() => navigate('/questionnaire')}
                  className="px-7 py-2.5 text-sm text-white"
                  style={{ backgroundColor: BROWN }}
                >
                  יצירת החבילה הראשונה
                </button>
              </section>
            ) : (
              <section className={rooms.length + orphanPackages.length === 1 ? "mx-auto grid w-full max-w-[680px] grid-cols-1" : "grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-6 sm:gap-y-10"}>
                {rooms.map((room) => (
                  <RoomCard
                    key={room.key}
                    title={`החדר של ${room.names}`}
                    theme={[packageThemeName(room), displayColorScaleName(room.entry.colorPreference || '')].filter(Boolean).join(' · ')}
                    imageUrl={imageFor(room.pkg)}
                    colors={colorsFor(room.pkg, room.entry)}
                    note={roomNote(room)}
                    onNote={() => navigate('/account/grow')}
                    onOpen={() => navigate(packagePath(room))}
                  />
                ))}
                {orphanPackages.map((pkg) => (
                  <RoomCard
                    key={pkg.id}
                    title={pkg.name}
                    theme="חבילה פעילה"
                    imageUrl={imageFor(pkg)}
                    colors={colorsFor(pkg)}
                    onOpen={() => navigate(`/package/${pkg.id}`)}
                  />
                ))}
              </section>
            )}

            <section id="toolbox" className="border-t border-[#ded5cb] pt-7 sm:pt-10">
              <EditorialHeading english="THE DESIGN TOOLKIT" title="ארגז כלים לביצוע מושלם" subtitle="כל הידע והכלים ליישום חבילות העיצוב שלכם, עד לפרט האחרון."/>
              <div className="mt-4">{guides.slice(0,3).map(guide=><EditorialRow key={guide.id} title={guide.title} text={guide.subtitle} image={guide.icon} onClick={()=>navigate(guide.hasBody ? `/guides/${guide.id}` : '/tips')}/>)}</div>
              <button type="button" onClick={()=>navigate('/tips')} className="mx-auto mt-5 block border-b border-[#9c8068] py-2 text-sm font-normal">לכל מדריכי היישום ←</button>
            </section>
            </div>
            <section className="mt-9 w-full bg-[#eee8e0] py-8 sm:mt-12 sm:py-12">
              <div className="mx-auto max-w-5xl px-4 sm:px-8">
              <p className="text-center font-[Heebo] text-xs font-light tracking-[.28em]" dir="ltr">THE MEMBERS CLUB</p>
              <h2 className="mt-2 text-center font-serif text-4xl" dir="ltr">Petite Dreams <i>Club</i></h2>
              <p className="mt-3 text-center text-xl font-light">עולם של עיצוב, מעבר לחדר</p>
              <p className="mx-auto mt-2 max-w-xl text-center text-sm font-light leading-relaxed">ידע מקצועי, השראות מתחדשות והטבות בלעדיות, שילוו אתכם גם בהמשך הדרך.</p>
              <div className="mx-auto my-6 h-px w-24 bg-[#c6b7aa]" aria-hidden="true"/>
              <div className="grid gap-5 sm:grid-cols-3 sm:gap-6">
                {[
                  {en:'FURNITURE MASTERCLASS',title:'יסודות החדר',text:'ידע מקצועי לבחירת ריהוט, אחסון וסביבת למידה.',image:'/assets/masterclass-storage.png',action:()=>{setMagazine(null);setShowBasics(v=>!v)}},
                  {en:'THE PETITE EDIT',title:'מגזין העיצוב שלנו',text:'השראות, קולקציות ורעיונות.',image:'/assets/masterclass-corner.png',action:()=>{setShowBasics(false);setMagazine('current')}},
                  {en:'ARCHIVE',title:'ארכיון',text:'כל התכנים והעדכונים במקום אחד.',image:'/assets/masterclass-play.png',action:()=>{setShowBasics(false);setMagazine('archive')}}
                ].map(item=><button key={item.en} type="button" onClick={item.action} className="group grid min-w-0 grid-cols-[42%_1fr] items-center gap-4 border-b border-[#d8cec2] pb-5 text-right sm:flex sm:flex-col sm:items-stretch sm:gap-0 sm:border-0 sm:pb-0 sm:text-center">
                  <img src={item.image} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover"/>
                  <span className="flex min-w-0 flex-1 flex-col sm:pt-4">
                    <span dir="ltr" className="text-[10px] font-light tracking-[.17em] [overflow-wrap:anywhere] sm:text-[11px]">{item.en}</span>
                    <span className="mt-2 text-xl font-normal leading-snug [text-wrap:balance]">{item.title}</span>
                    <span className="mt-2 flex-1 text-[13px] font-light leading-relaxed">{item.text}</span>
                    <span className="mt-3 inline-flex items-center gap-2 text-xs group-hover:underline sm:justify-center">לכל התכנים <ArrowLeft className="h-3.5 w-3.5"/></span>
                  </span>
                </button>)}
              </div>
              {showBasics && <div className="mt-5"><RoomBasics/></div>}
              {magazine && <ClubMagazine key={magazine} archive={magazine==='archive'} onClose={()=>setMagazine(null)}/>}
              <div className="mt-9 border-t border-[#d8cec2] pt-7 text-center sm:mt-12 sm:pt-10">
                <EditorialHeading english="MY FAMILY" title="המשפחה שלי"/>
                <p className="mx-auto mt-3 max-w-xl text-sm font-light leading-relaxed">המשפחה גדלה? עברתם לבית חדש? הילדים החליפו חדרים? עדכנו את פרטי המשפחה והחדרים שלכם, כדי שנוכל להמשיך ולהתאים לכם עיצובים שמתאימים לחיים שלכם.</p>
                <button type="button" onClick={()=>navigate('/account/rooms')} className="mt-5 border border-[#9c8068] px-5 py-3 text-sm font-normal text-[#49362b]">עדכון המשפחה והחדרים שלי ←</button>
                {hasAnything && <button type="button" onClick={()=>navigate('/questionnaire')} className="mx-auto mt-3 block text-sm font-normal underline underline-offset-4">לעיצוב חדר נוסף</button>}
              </div>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  )
}
