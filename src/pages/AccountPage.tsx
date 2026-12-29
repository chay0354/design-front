import { currentThemeName, themeEnglishName } from '../data/packageCatalog'
import { sizedImage } from '../utils/sizedImage'
import { useEffect, useRef, useState } from 'react'
import { GiftBalance } from '../components/GiftBanner'
import { supabase } from '../lib/supabase'
import { ClubMagazine } from '../components/ClubMagazine'
import { Navigate, useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Lock, MoreHorizontal, Play, X } from 'lucide-react'
import { apiFetch } from '../utils/backend'
import { MeetElla } from '../components/MeetElla'
import { useSiteTexts } from '../data/siteTexts'
import { Header } from '../components/Header'
import { PageLoading } from '../components/PageLoading'
import { useAuth } from '../contexts/AuthContext'
import { useData } from '../contexts/DataContext'
import { displayColorScaleName, displayPaletteHexes } from '../data/colorScales'
import type { ThemePackage } from '../data/themePackages'
import { DEFAULT_APPLICATION_GUIDES, guideMatches, useApplicationGuides, useGuideVideos, useGuidesPayload, videoEmbed } from '../utils/guideVideos'
import { getChildPackageEntries, getPackageStatusForChild, getYearsSincePurchase, hasPurchased, type ChildInfo } from '../utils/auth'
import {
  getAccountRooms,
  packagePath,
  roomStoryPath,
  roomKey,
  packagePreviewImage,
  packageThemeName,
  roomKids,
  kidAgeToday,
  kidsAtPurchase,
  latestEntry,
  waitingKids,
  type AccountRoom,
  redesignPath,
} from '../utils/rooms'
import { RETURNING_ROOM_DISCOUNT_PERCENT, UPGRADE_DISCOUNT_PERCENT, formatRoomNames, offerPriceText } from '../utils/questionnaire'
import { isVideoUrl } from '../utils/media'
import { BrandHebrew, CollectionName, Swatches, TextSignature } from '../components/v11/V11'
import { RoomCollectionImage } from '../components/v11/RoomCollectionImage'
import '../styles/v11/s11.css'
import '../styles/room-story.css'
import '../styles/v11/overrides.css'

const CARD = 'rounded-[26px] border border-[#EFE6DC] bg-white shadow-[0_6px_24px_rgba(120,95,70,0.07)]'

const TOOLKIT_IMAGES = ['/assets/qa3/toolkit-checklist.webp', '/assets/qa3/toolkit-styled-corners.webp', '/assets/qa3/toolkit-focal-wall.webp']
// The approved image for each built-in guide (PD_04 Visual Asset Map V3).
const TOOLKIT_BY_GUIDE: Record<string, string> = {
  checklist: '/assets/qa3/toolkit-checklist.webp',
  corners: '/assets/qa3/toolkit-styled-corners.webp',
  'center-wall': '/assets/qa3/toolkit-focal-wall.webp',
}

const DEFAULT_LESSONS = [
  {
    id: 'corner',
    image: '/assets/qa3/lesson-bed.webp',
    title: 'הפינה המושלמת',
    description: 'איך לבחור מיטה ושידה שלא תופסות את כל החדר.',
  },
  {
    id: 'cabinet',
    image: '/assets/qa3/club-storage.webp',
    title: 'אחסון חכם',
    description: 'איך לתכנן ארונות ומדפים שנשארים מסודרים גם כשהילד גדל.',
  },
  {
    id: 'play',
    image: '/assets/qa3/lesson-play-study.webp',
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
      <div className="flex aspect-video w-full items-center justify-center rounded-2xl bg-[#3F3A36]/80">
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
      className="aspect-video w-full rounded-2xl"
      allow="autoplay; encrypted-media; picture-in-picture"
      allowFullScreen
    />
  ) : (
    <video src={embed.src} controls autoPlay className="aspect-video w-full rounded-2xl bg-black" />
  )
}

function RoomBasics() {
  const guideVideos = useGuideVideos()
  const payload = useGuidesPayload()
  const [playing, setPlaying] = useState<string | null>(null)
  const [page, setPage] = useState(0)
  const track = useRef<HTMLDivElement>(null)
  // Access rules 26.12: only real lessons the studio published (no "coming soon" placeholders), and only for the
  // age groups of packages the family bought (cumulative), never by the child's current age.
  const owned = payload?.ageGroups ?? []
  const lessons = guideVideos
    ? mergeGuideVideos(guideVideos).filter((lesson, i) => {
        const groups = (guideVideos[i] as { ageGroups?: string[] }).ageGroups
        return Boolean(lesson.videoUrl) && (!groups?.length || groups.some((g) => owned.includes(g)))
      })
    : []
  if (guideVideos !== undefined && lessons.length === 0)
    return (
      <section className={`${CARD} px-4 py-7 text-center sm:px-7`} data-masterclass-empty>
        <h2 className="mb-1 text-2xl font-medium text-[#3B302A]">יסודות החדר</h2>
        <p className="text-sm text-[#6F655C]">תכני ה-Furniture Masterclass בהכנה. הם ייפתחו כאן לפי קבוצת הגיל של חבילות העיצוב שרכשתם.</p>
      </section>
    )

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
          className="absolute top-[38%] -right-2 z-10 hidden h-9 w-9 items-center justify-center rounded-full bg-white text-[#6F655C] shadow sm:flex"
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
                  className="relative block w-full overflow-hidden rounded-2xl"
                  aria-label={`צפייה בשיעור ${title}`}
                >
                  <img src={image} alt="" className="aspect-video w-full object-cover" />
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/95 shadow">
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
          className="absolute top-[38%] -left-2 z-10 hidden h-9 w-9 items-center justify-center rounded-full bg-white text-[#6F655C] shadow sm:flex"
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


function ArchiveView({
  entries,
  imageFor,
  frozenFor,
  colorsFor,
  restorable,
  currentOf,
  onOpen,
  onRestore,
  onBack,
}: {
  entries: { child: ChildInfo; pkg: ThemePackage }[]
  imageFor: (pkg: ThemePackage, child?: ChildInfo) => string
  frozenFor: (child?: ChildInfo) => string | undefined
  /** The colours of the design as it was purchased. */
  colorsFor: (pkg: ThemePackage, child: ChildInfo) => string[]
  /** The design can become the room's current one again (also when the room has no current design). */
  restorable: (child: ChildInfo) => boolean
  currentOf: (child: ChildInfo) => ChildInfo
  onOpen: (pkg: ThemePackage, child: ChildInfo) => void
  onRestore: (roomId: string, pick: string) => void
  onBack: () => void
}) {
  const [menu, setMenu] = useState('')
  // Design Archive V3: by room (a shared room is one group, never repeated), newest purchase first.
  const rooms = new Map<string, { child: ChildInfo; pkg: ThemePackage }[]>()
  for (const entry of [...entries].sort((a, b) => b.child.purchaseDate.localeCompare(a.child.purchaseDate))) {
    const key = entry.child.roomId || entry.child.name
    if (!rooms.has(key)) rooms.set(key, [])
    const list = rooms.get(key)!
    // A shared room's purchase is stored once per child: show it once (QA 22.12, 04).
    const same = (other: ChildInfo) =>
      entry.child.orderItemId ? other.orderItemId === entry.child.orderItemId : other.packageId === entry.child.packageId && other.purchaseDate === entry.child.purchaseDate
    if (!list.some((e) => same(e.child))) list.push(entry)
  }
  // The ages recorded with the purchase itself, never today's age.
  const agesAtPurchase = (child: ChildInfo) => {
    const kids = kidsAtPurchase(child)
    return kids.length > 1 ? kids.map((k) => `${k.name} ${k.age}`).join(' · ') : String(kids[0].age)
  }
  const count = (n: number) => (n === 1 ? 'חבילה אחת' : `${n} חבילות`)

  return (
    <section className="design-archive" data-design-archive>
      <button type="button" onClick={onBack} className="da-back">
        חזרה לאזור האישי <span aria-hidden="true">→</span>
      </button>
      <h1 className="da-title" dir="ltr" lang="en">
        Design Archive
      </h1>
      <h2 className="da-sub">ארכיון חבילות העיצוב שלי</h2>
      <p className="da-intro">העיצובים הקודמים שלכם, זמינים לצפייה בכל עת.</p>
      {[...rooms.entries()].map(([roomKey, roomEntries]) => {
        // The room is called by who lives in it now, the same name as in the personal area.
        const kids = roomKids(currentOf(roomEntries[0].child))
        return (
          <div key={roomKey} className="da-group" data-archive-room={roomKey}>
            <div className="da-group-head">
              <h3>{kids.length > 1 ? 'החדר של' : 'החדרים של'} {formatRoomNames(kids)}</h3>
              <span>{count(roomEntries.length)}</span>
            </div>
            {roomEntries.map(({ child, pkg }) => {
              const id = child.orderItemId || `${child.packageId}-${child.purchaseDate}`
              const canRestore = Boolean(child.roomId && child.orderItemId && restorable(child))
              const image = imageFor(pkg, child)
              return (
                <article key={id} className="da-card" data-archive-card>
                  <RoomCollectionImage className="da-img" pkg={pkg} entry={child} frozen={frozenFor(child)} fallback={image} />
                  <div className="da-copy">
                    <p className="da-name" dir="ltr" lang="en">
                      {themeEnglishName(child.theme || pkg.name) || pkg.englishName || (child.theme ? currentThemeName(child.theme) : pkg.name)}
                    </p>
                    <p data-archive-age>גיל בעת הרכישה: {agesAtPurchase(child)}</p>
                    <p>נרכשה בשנת {new Date(child.purchaseDate).getFullYear()}</p>
                    <Swatches colors={colorsFor(pkg, child).slice(0, 6)} className="da-colors" />
                    <button type="button" className="da-link" onClick={() => onOpen(pkg, child)}>
                      לחבילת העיצוב ←
                    </button>
                  </div>
                  <div className="da-menu">
                    <button type="button" aria-label={`אפשרויות: ${pkg.name}`} aria-expanded={menu === id} onClick={() => setMenu(menu === id ? '' : id)}>
                      <MoreHorizontal className="h-5 w-5" />
                    </button>
                    {menu === id && (
                      <div role="menu" className="da-menu-list">
                        <button role="menuitem" type="button" onClick={() => onOpen(pkg, child)}>
                          צפייה בחבילה
                        </button>
                        {canRestore && (
                          <button role="menuitem" type="button" onClick={() => onRestore(child.roomId!, child.orderItemId!)}>
                            בחירה בחבילה זו לחדר
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )
      })}
      <p className="da-foot">החבילות הפעילות נשארות באזור האישי.</p>
    </section>
  )
}

export function AccountPage() {
  const navigate = useNavigate()
  const { user, loading, refreshProfile } = useAuth()
  const { saved: siteTexts } = useSiteTexts()
  const [menuFor, setMenuFor] = useState<string | null>(null)
  const [confirmArchive, setConfirmArchive] = useState<{ names: string; roomId: string; orderItemId: string } | null>(null)
  const [archiving, setArchiving] = useState(false)
  const [archiveError, setArchiveError] = useState('')
  const [hiddenTeasers, setHiddenTeasers] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('pd-hidden-next-chapter') || '[]') as string[]
    } catch {
      return []
    }
  })
  const { packages, getPackageById, getPackageContent, getColorScaleForPreference, loading: dataLoading } = useData()
  const [showArchive, setShowArchive] = useState(false)
  const [showLessons, setShowLessons] = useState(false)
  const [magazine, setMagazine] = useState<'current' | 'archive' | null>(() =>
    new URLSearchParams(window.location.search).has('article') ? 'archive' : null,
  )
  const applicationGuides = useApplicationGuides()
  const guidesPayload = useGuidesPayload()
  const [orderSnapshots,setOrderSnapshots]=useState<{userId:string;byId:Record<string,ThemePackage>}>({userId:'',byId:{}})
  const orderIds=(user?.children||[]).flatMap(c=>c.orderItemId?[c.orderItemId]:[]).join(',')
  useEffect(()=>{
    if(!user?.id||!orderIds)return
    let alive=true
    supabase.from('order_items').select('id,package_id,package_snapshot').eq('user_id',user.id).in('id',orderIds.split(',')).then(({data})=>{
      if(!alive)return
      // Mark as loaded even on an error, so cards fall back to the catalog image instead of waiting forever.
      setOrderSnapshots({userId:user.id,byId:Array.isArray(data)?Object.fromEntries(data.filter(r=>r.package_snapshot?.id===r.package_id).map(r=>[r.id,r.package_snapshot as ThemePackage])):{}})
    },()=>{if(alive)setOrderSnapshots({userId:user.id,byId:{}})})
    return()=>{alive=false}
  },[user?.id,orderIds])

  if (loading) {
    return <PageLoading />
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  const byId=orderSnapshots.userId===user.id?orderSnapshots.byId:{}
  const resolveBought=(id:string)=>getPackageById(id)||Object.values(byId).find(p=>p.id===id)
  const allEntries = getChildPackageEntries(user, packages, resolveBought)
  const archivedEntries = allEntries.filter((entry) => entry.child.archivedAt)
  const rooms = getAccountRooms(user, packages, resolveBought)
  // Packages bought before children were recorded.
  const orphanPackages = packages.filter(
    (pkg) => hasPurchased(user, pkg.id) && !allEntries.some((entry) => entry.pkg.id === pkg.id),
  )
  // A room whose designs are all in the archive keeps its story.
  const storyRooms = [
    ...rooms.map((room) => ({ key: room.key, names: room.names })),
    ...archivedEntries
      .map(({ child }) => ({ key: roomKey(child), names: formatRoomNames(roomKids(child)) }))
      .filter((room, i, list) => !rooms.some((r) => r.key === room.key) && list.findIndex((o) => o.key === room.key) === i),
  ]
  const hasAnything = rooms.length > 0 || orphanPackages.length > 0

  const colorsFor = (pkg: ThemePackage, child?: ChildInfo) => {
    const snapshot=child?.orderItemId?byId[child.orderItemId]:undefined
    if(snapshot?.frozenAt&&snapshot.colorPalette?.length)return snapshot.colorPalette
    const scale = getColorScaleForPreference(child?.colorPreference || '')
    const fromScale = displayPaletteHexes(scale.id, scale.colors.map((c) => c.hex))
    return fromScale.length > 0 ? fromScale : pkg.colorPalette
  }
  const frozenFor = (child?: ChildInfo) => (child?.orderItemId ? byId[child.orderItemId]?.frozenTeaser : undefined)
  // QA 22.12 (03): a purchased room shows its own purchase image. Until the purchase snapshots arrive, show a quiet placeholder,
  // never the catalog image first and then a swap (that was the flicker between an old image / teaser and the real one).
  const snapshotsReady=orderSnapshots.userId===user.id
  const imageFor = (pkg: ThemePackage, child?: ChildInfo) => {
    if(child?.orderItemId&&!snapshotsReady)return ''
    // Until the admin media arrive, the bundled (older) picture would show first and then be replaced.
    if(dataLoading)return ''
    const snapshot=child?.orderItemId?byId[child.orderItemId]:undefined
    const url=snapshot?.heroImage&&!isVideoUrl(snapshot.heroImage)?snapshot.heroImage:packagePreviewImage(getPackageContent(pkg.id,{wall:child?.wallDesignOption}))
    // Uploaded renders are 2MB PNGs: show a resized copy (the original stays in the purchase record).
    return isVideoUrl(url)?url:sizedImage(url,900,72)
  }

  // Only the guides that fit the rooms the family bought (package, wall, children's ages).
  const guides = (applicationGuides ?? DEFAULT_APPLICATION_GUIDES)
    .filter(
      (guide) =>
        rooms.some((room) =>
          guideMatches(guide, {
            packageId: room.pkg.id,
            wall: room.entry.wallDesignOption,
            ages: room.kids.map((kid) => kidAgeToday(kid, room.entry.purchaseDate)),
          }),
        ) || orphanPackages.some((pkg) => guideMatches(guide, { packageId: pkg.id, ages: [] })),
    )
    .map((entry, index) => ({
    ...entry,
    image: TOOLKIT_BY_GUIDE[entry.id] || entry.image || TOOLKIT_IMAGES[index % TOOLKIT_IMAGES.length],
    hasBody: Boolean(entry.body?.trim()),
  }))
  const checklistRooms = rooms.filter((room) => room.roomId)
  // A child who outgrew the design: invite to the next stage.
  const roomNote = (room: AccountRoom) =>
    room.kids.some((kid) => getPackageStatusForChild(room.pkg, { ...room.entry, name: kid.name, age: kid.age }, kidAgeToday(kid, room.entry.purchaseDate)).status !== 'active')
      ? 'הגיע הזמן לשלב הבא — הטבה לחידוש החדר'
      : ''
  const cards = [
    ...rooms.map((room) => ({
      note: roomNote(room),
      collectionEn: themeEnglishName(packageThemeName(room)) || room.pkg.englishName,
      key: room.key,
      title: `החדר של ${room.names}`,
      collection: currentThemeName(packageThemeName(room)),
      pkg: room.pkg,
      entry: room.entry as ChildInfo | undefined,
      names: room.names,
      scale: displayColorScaleName(room.entry.colorPreference || '') || getColorScaleForPreference('').name,
      image: imageFor(room.pkg,room.entry),
      colors: colorsFor(room.pkg, room.entry).slice(0, 6),
      open: () => navigate(packagePath(room)),
      archiveTarget: room.roomId && room.entry.orderItemId ? { roomId: room.roomId, orderItemId: room.entry.orderItemId } : null,
    })),
    ...orphanPackages.map((pkg) => ({
      note: '',
      collectionEn: themeEnglishName(pkg.theme || pkg.name) || pkg.englishName,
      key: pkg.id,
      title: pkg.name,
      collection: currentThemeName(pkg.theme || pkg.name),
      pkg,
      entry: undefined,
      names: '',
      scale: '',
      image: imageFor(pkg),
      colors: colorsFor(pkg).slice(0, 6),
      open: () => navigate(`/package/${pkg.id}`),
      archiveTarget: null as { roomId: string; orderItemId: string } | null,
    })),
  ]
  // 03_Family: "החדר הבא שלי" is offered 12 months after the room's active package (earlier only in the context of a
  // composition change, inside My Family). Updating the design stays available from My Family at any time.
  const renewalDue = rooms.some((room) => getYearsSincePurchase(room.entry.purchaseDate) >= 1)
  // A room whose design moved to the archive and has no current design: invite to its next chapter.
  const activeRoomKeys = new Set(rooms.map((room) => room.key))
  const teasers: { key: string; names: string; image: string; path: string }[] = []
  for (const { child, pkg } of [...archivedEntries].sort((a, b) => (b.child.archivedAt || '').localeCompare(a.child.archivedAt || ''))) {
    const key = child.roomId || child.name
    // A room the family removed (or emptied) in My Family is not invited back: no "return the room" offer.
    if (child.archivedReason) continue
    if (activeRoomKeys.has(key) || hiddenTeasers.includes(key) || teasers.some((t) => t.key === key)) continue
    const waiting = waitingKids(user, child)
    if (!waiting.length) continue
    teasers.push({ key, names: formatRoomNames(waiting), image: imageFor(pkg, child), path: child.roomId ? redesignPath([child.roomId]) : '/account/family?view=add' })
  }
  const hideTeaser = (key: string) => {
    const next = [...hiddenTeasers, key]
    setHiddenTeasers(next)
    try {
      localStorage.setItem('pd-hidden-next-chapter', JSON.stringify(next))
    } catch {
      // stays hidden until reload
    }
  }
  const archiveNow = async () => {
    if (!confirmArchive) return
    setArchiving(true)
    setArchiveError('')
    try {
      await apiFetch(`/api/rooms/${encodeURIComponent(confirmArchive.roomId)}/archive`, {
        body: { orderItemId: confirmArchive.orderItemId },
      })
      await refreshProfile()
      setConfirmArchive(null)
    } catch {
      setArchiveError('לא הצלחנו להעביר לארכיון כרגע. נסו שוב בעוד רגע.')
    } finally {
      setArchiving(false)
    }
  }
  const suppliersUrl = (siteTexts['club.suppliersUrl'] || '').trim()
  const roomCount = cards.length + teasers.length

  return (
    <div className="min-h-screen bg-[#F8F6F2]">
      <Header />
      <div className="v11-s11" data-screen="v11-s11">
        <main>
          {showArchive ? (
            <section>
              <ArchiveView
                entries={archivedEntries}
                imageFor={imageFor}
                colorsFor={colorsFor}
          frozenFor={frozenFor}
                currentOf={(child) => (child.roomId && latestEntry(user.children, child.roomId)) || child}
                restorable={(child) => rooms.some((r) => r.roomId === child.roomId) || waitingKids(user, latestEntry(user.children, child.roomId!) ?? child).length > 0}
                onRestore={(roomId, pick) => navigate(`/account/family?view=confirm&room=${encodeURIComponent(roomId)}&pick=${encodeURIComponent(pick)}`)}
                onOpen={(pkg, child) =>
                  navigate(`/package/${pkg.id}${child.orderItemId ? `?item=${encodeURIComponent(child.orderItemId)}` : ''}`)
                }
                onBack={() => setShowArchive(false)}
              />
            </section>
          ) : (
            <>
              <section className="intro">
                <div className="eyebrow">MY DESIGN SPACE</div>
                <h1>האזור האישי שלי</h1>
                <p>כל מה שצריך כדי להפוך את העיצוב למציאות.</p>
                <TextSignature />
              </section>
              <GiftBalance />

              <section className="stone room-section">
                <div className="rooms-head">
                  <div className="eyebrow">MY ROOMS</div>
                </div>
                {hasAnything || teasers.length > 0 ? (
                  <div className={`rooms ${roomCount > 1 ? 'multi' : ''}`} id="rooms">
                    {cards.map((card) => (
                      <article className="room" key={card.key} data-room-card>
                        <h2>{card.title}</h2>
                        <RoomCollectionImage className="room-collection" pkg={card.pkg} entry={card.entry} frozen={frozenFor(card.entry)} fallback={isVideoUrl(card.image) ? '' : card.image} />
                        <CollectionName enClassName="serif collection" en={card.collectionEn} he={card.collection} />
                        <div className="palette-line">
                          <Swatches colors={card.colors} />
                          {card.scale && <div className="muted">{card.scale}</div>}
                        </div>
                        <button className="cta" type="button" onClick={card.open}>
                          לחבילת העיצוב ←
                        </button>
                        {/* The ⋯ row is kept on every card so the buttons of a pair stay on one line (QA-02). */}
                        {!card.archiveTarget && roomCount > 1 && <div className="room-more" aria-hidden />}
                        {card.archiveTarget && (
                          <div className="room-more">
                            <button
                              type="button"
                              className="more-dots"
                              aria-label={`אפשרויות נוספות: ${card.title}`}
                              aria-expanded={menuFor === card.key}
                              onClick={() => setMenuFor((open) => (open === card.key ? null : card.key))}
                            >
                              <MoreHorizontal className="h-5 w-5" />
                            </button>
                            {menuFor === card.key && (
                              <div className="more-menu" role="menu">
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setMenuFor(null)
                                    setArchiveError('')
                                    setConfirmArchive({ names: card.names, ...card.archiveTarget! })
                                  }}
                                >
                                  העברת העיצוב לארכיון
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </article>
                    ))}
                    {teasers.map((teaser) => (
                      <article className="room next-chapter" key={`next-${teaser.key}`} data-next-chapter>
                        <h2>החדר של {teaser.names}</h2>
                        <div className="next-media">
                          {teaser.image && !isVideoUrl(teaser.image) && <img alt="" src={teaser.image} />}
                          <button type="button" className="next-close" aria-label="הסתרת ההצעה" onClick={() => hideTeaser(teaser.key)}>
                            <X className="h-5 w-5" />
                          </button>
                          <Lock className="next-lock" strokeWidth={1.4} />
                        </div>
                        <div className="eyebrow next-eyebrow">THE NEXT CHAPTER</div>
                        <h3>החדר הבא של {teaser.names}</h3>
                        <p>סקרנים לגלות איך הוא יכול להיראות?</p>
                        <p className="next-offer">{UPGRADE_DISCOUNT_PERCENT}% הנחה לחידוש חדר קיים, לחברי Petite Club</p>
                        <button className="cta" type="button" onClick={() => navigate(teaser.path)}>
                          לגלות את העיצוב הבא ←
                        </button>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="empty-rooms">
                    <h2>עדיין אין חבילות</h2>
                    <p>התחילו ליצור את חדר החלומות של הילדים.</p>
                    <button className="cta" type="button" onClick={() => navigate('/questionnaire')}>
                      ליצירת החבילה הראשונה ←
                    </button>
                  </div>
                )}
                <div className="archive rooms-links">
                  {rooms.length > 0 && (
                    <button className="link" type="button" onClick={() => navigate('/account/family')}>
                      ניהול חדרי הילדים ←
                    </button>
                  )}
                  <button className="link" type="button" id="archive" disabled={archivedEntries.length === 0} style={{ textDecoration: archivedEntries.length ? undefined : 'none' }} onClick={() => setShowArchive(true)}>
                    ארכיון החדרים שלי{archivedEntries.length ? ` (${archivedEntries.length})` : ''} ←
                  </button>
                </div>
                {archivedEntries.length === 0 && <p className="archive-empty">אין עדיין חבילות עיצוב קודמות.</p>}
                {confirmArchive && (
                  <div className="archive-confirm-backdrop" role="presentation" onClick={() => !archiving && setConfirmArchive(null)}>
                    <div
                      className="archive-confirm"
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby="archive-confirm-title"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <button type="button" className="confirm-close" aria-label="ביטול" disabled={archiving} onClick={() => setConfirmArchive(null)}>
                        <X className="h-5 w-5" />
                      </button>
                      <h3 id="archive-confirm-title">מעבירים את העיצוב של {confirmArchive.names} לארכיון?</h3>
                      <p>חבילת העיצוב שרכשתם תישמר בארכיון, ותוכלו לגשת אליה או להשתמש בה מחדש בכל עת.</p>
                      {archiveError && <p className="confirm-error" role="alert">{archiveError}</p>}
                      <button className="cta" type="button" disabled={archiving} onClick={archiveNow}>
                        {archiving ? 'מעבירים לארכיון…' : 'העברה לארכיון'}
                      </button>
                      <hr />
                      <img src="/assets/qa3/grow-next-room.webp" alt="" />
                      <div className="eyebrow">GROWING TOGETHER</div>
                      <h4>החדר הבא שלי</h4>
                      <p>
                        הגיע הזמן לעיצוב חדש? גלו את העיצובים שמתאימים ל{confirmArchive.names} היום, ותיהנו מ־{UPGRADE_DISCOUNT_PERCENT}% הנחה לחידוש חדר קיים.
                      </p>
                      <button className="outline" type="button" disabled={archiving} onClick={() => navigate(redesignPath([confirmArchive.roomId]))}>
                        לשדרוג החדר של {confirmArchive.names} ←
                      </button>
                      <button className="link" type="button" disabled={archiving} onClick={() => setConfirmArchive(null)}>
                        ביטול
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {storyRooms.length > 0 && (
                <section className="pd-story" data-story-dashboard>
                  <div className="story-title" dir="ltr">My Room Story</div>
                  <h2>כל הפרטים שעושים את החדר</h2>
                  <img src="/assets/qa3/story-notebook.webp" alt="מחברת עיצוב ובדי טקסטיל" loading="lazy" />
                  <p>הגוונים, הפריטים, התוספות והתמונות שלכם, נשמרים במקום אחד, גם כשהחדר משתנה.</p>
                  <p className="story-question">לאיזה חדר תרצו להיכנס?</p>
                  <div className="story-room-buttons">
                    {storyRooms.map((room) => (
                      <button key={room.key} type="button" className="outline" onClick={() => navigate(roomStoryPath(room.key))}>
                        <span>החדר של {room.names}</span>
                        <span aria-hidden="true">←</span>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              <section className="toolkit" id="toolbox">
                <div className="eyebrow">THE DESIGN TOOLKIT</div>
                <h2>ארגז כלים לביצוע מושלם</h2>
                <p>כל הידע והכלים ליישום חבילות העיצוב שלכם, עד לפרט האחרון.</p>
                {guides.map((guide) => (
                  <article className="article" style={{ flexDirection: 'row-reverse' }} key={guide.id}>
                    <img alt="" src={guide.image} />
                    <div className="copy">
                      <h3>{guide.title}</h3>
                      <p>{guide.subtitle}</p>
                      {guide.id === 'checklist' && !guide.hasBody && checklistRooms.length ? (
                        // The checklist belongs to one room and its package: with several rooms the family picks which one.
                        checklistRooms.map((room) => (
                          <button key={room.key} className="link" type="button" aria-label={`למדריך: ${guide.title}, החדר של ${room.names}`} onClick={() => navigate(`${packagePath(room)}&view=checklist`)}>
                            {checklistRooms.length > 1 ? `לחדר של ${room.names} ←` : 'למדריך ←'}
                          </button>
                        ))
                      ) : guide.id === 'center-wall' || guide.hasBody || (guide.id === 'corners' && guidesPayload?.structured?.corners) ? (
                        <button className="link" type="button" aria-label={`למדריך: ${guide.title}`} onClick={() => navigate(guide.id === 'center-wall' ? '/guides/main-wall' : `/guides/${guide.id}`)}>
                          למדריך ←
                        </button>
                      ) : (
                        <p className="soon" data-guide-soon={guide.id}>המדריך ייפתח כאן בקרוב.</p>
                      )}
                    </div>
                  </article>
                ))}
                <button className="link" type="button" style={{ marginTop: 16 }} onClick={() => navigate('/tips')}>
                  לכל מדריכי היישום ←
                </button>
              </section>

              <section className="stone club">
                <div className="eyebrow">THE MEMBERS CLUB</div>
                <div className="serif clubtitle">Petite Club</div>
                <BrandHebrew>מועדון החברים שלנו</BrandHebrew>
                <h2>ההשראה ממשיכה גם אחרי שהחדר מוכן.</h2>
                <p>ידע מקצועי, השראות מתחדשות, המלצות והטבות בלעדיות, בהתאמה לחבילות העיצוב שרכשתם, לגיל העדכני של ילדיכם ולצורכיהם המשתנים לאורך השנים.</p>
                <MeetElla variant="full" screen="club" />
                <div className="club-editorial">
                  <article className="article master-row">
                    <img alt="" src="/assets/qa3/club-storage.webp" />
                    <div className="copy">
                      <div className="eyebrow">FURNITURE MASTERCLASS</div>
                      <h3>יסודות החדר</h3>
                      <p>ידע מקצועי לבחירת ריהוט, אחסון וסביבת למידה.</p>
                      <button
                        className="link"
                        type="button"
                        aria-expanded={showLessons}
                        onClick={() => {
                          setMagazine(null)
                          setShowLessons((open) => !open)
                        }}
                      >
                        {showLessons ? 'סגירת התכנים' : 'לכל התכנים ←'}
                      </button>
                    </div>
                  </article>
                  <article className="article" style={{ flexDirection: 'row' }} data-club-edit>
                    <img alt="" src="/assets/qa3/club-petite-edit.webp" />
                    <div className="copy">
                      <div className="eyebrow">THE PETITE EDIT</div>
                      <h3>מגזין העיצוב שלנו</h3>
                      <p>השראות, קולקציות ורעיונות.</p>
                      <button
                        className="link"
                        type="button"
                        aria-expanded={magazine === 'current'}
                        onClick={() => {
                          setShowLessons(false)
                          setMagazine((open) => (open === 'current' ? null : 'current'))
                        }}
                      >
                        {magazine === 'current' ? 'סגירת המגזין' : 'לכל התכנים ←'}
                      </button>
                    </div>
                  </article>
                </div>
                {showLessons && <RoomBasics />}
                {magazine && <ClubMagazine key={magazine} archive={magazine === 'archive'} onClose={() => setMagazine(null)} />}
              </section>

              <section className="supplier-benefits" data-supplier-benefits>
                <h2>הטבות אצל ספקים נבחרים</h2>
                <p>הטבות לחברי המועדון ברכישת פריטים וחומרים.</p>
                {suppliersUrl ? (
                  <a className="outline-btn" href={suppliersUrl} target="_blank" rel="noopener noreferrer">
                    להטבות הספקים ←
                  </a>
                ) : (
                  <p className="soon">ההטבות יפורסמו כאן בקרוב.</p>
                )}
              </section>

              <section className="family">
                <div className="serif family-title">My Family</div>
                <h2 className="family-hebrew">ניהול חדרי הילדים</h2>
                <p>המשפחה גדלה או שסידור החדרים השתנה?</p>
                <button className="outline" type="button" onClick={() => navigate(rooms.length ? '/account/family' : '/questionnaire')}>
                  לניהול החדרים ועדכון החלוקה ←
                </button>

                <div className="growing">
                  <div className="serif growing-title">Growing Together</div>
                  <h2 className="growing-hebrew">גדלים יחד</h2>
                  {(renewalDue || teasers.length > 0) && (
                    <article className="grow-card" data-grow-next>
                      <img alt="השראה לחדר הבא" src="/assets/qa3/grow-next-room.webp" />
                      <div className="copy">
                        <h3>החדר הבא שלי</h3>
                        <p>לאהבות החדשות של היום. מרענון הסטיילינג ועד עיצוב מחדש.</p>
                        <p className="offer" data-offer-price>{UPGRADE_DISCOUNT_PERCENT}% הנחה לחידוש חדר קיים - <span className="nowrap">{offerPriceText(UPGRADE_DISCOUNT_PERCENT)}.</span></p>
                        <button className="link" type="button" onClick={() => navigate('/account/family')}>
                          לגלות את העיצוב הבא ←
                        </button>
                      </div>
                    </article>
                  )}
                  <article className="grow-card door" data-grow-another>
                    <img alt="השראה לחדר נוסף" src="/assets/qa3/grow-open-door.webp" />
                    <div className="copy">
                      <h3>חדר נוסף, עולם חדש</h3>
                      <p>לעיצוב חדר נוסף לצד החדרים הקיימים.</p>
                      {hasAnything && <p className="offer" data-offer-price>{RETURNING_ROOM_DISCOUNT_PERCENT}% הנחה ברכישת חבילת עיצוב נוספת - <span className="nowrap">{offerPriceText(RETURNING_ROOM_DISCOUNT_PERCENT)}.</span></p>}
                      <button className="link" type="button" onClick={() => navigate(hasAnything ? '/account/family?view=add' : '/questionnaire?new=1')}>
                        לעיצוב חדר ילדים נוסף ←
                      </button>
                    </div>
                  </article>
                </div>
              </section>

              <section className="stone friends">
                <div className="serif">Petite Friends</div>
                <BrandHebrew>תוכנית ההמלצות</BrandHebrew>
                <h3>דברים יפים נועדו לשיתוף</h3>
                <p>כחברי Petite Club, תיהנו גם מתוכנית ההמלצות שלנו, עם הטבות מיוחדות לכם ולחברים שלכם.</p>
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  )
}
