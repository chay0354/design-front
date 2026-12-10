import { RoomNotes } from '../components/RoomNotes'
import { isVideoUrl } from '../utils/media'
import { catalogPathForPackageId, parseCatalogVariantId, parseVariantId } from '../utils/packageVariants'
import { bundledDesignImages } from '../data/designPackageImages'
import { renderKey } from '../data/themeMedia'
import { normalizeWall } from '../data/themeProducts'
import { currentThemeName } from '../data/packageCatalog'
import { regroupCategories } from '../data/themeProducts'
import { supabase } from '../lib/supabase'
import { visibleShoppingCategories, type ThemePackage } from '../data/themePackages'
import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Play, X } from 'lucide-react'
import { themeConcept } from '../data/themeConcepts'
import { Header } from '../components/Header'
import { PageLoading } from '../components/PageLoading'
import { useAuth } from '../contexts/AuthContext'
import { useData } from '../contexts/DataContext'
import { hasPurchased } from '../utils/auth'
import { formatRoomNames } from '../utils/questionnaire'
import { getAccountRooms, roomKids, type RoomKid } from '../utils/rooms'
import { DEFAULT_APPLICATION_GUIDES, guideMatches, useApplicationGuides, videoEmbed } from '../utils/guideVideos'
import { RoomShopping } from '../components/RoomShopping'

function Heading({english,title,subtitle}:{english:string;title?:string;subtitle?:string}) {
 return <div className="mb-3 text-center"><p dir="ltr" className="text-[10px] tracking-[.27em]">{english}</p>{title && <h2 className="mt-1 text-[27px] font-light leading-tight [text-wrap:balance]">{title}</h2>}{subtitle && <p className="mt-2 text-sm leading-relaxed">{subtitle}</p>}</div>
}
function RoomMedia({hero,images,video}:{hero:string;images:string[];video?:string}) {
 const [playing,setPlaying]=useState(false)
 const [open,setOpen]=useState<number|null>(null)
 const embed=videoEmbed(video||'')
 const photos=[...new Set([hero,...images].filter(Boolean))]
 useEffect(()=>{if(open===null)return;const handle=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(null);if(e.key==='ArrowLeft')setOpen(i=>i===null?null:(i+1)%photos.length);if(e.key==='ArrowRight')setOpen(i=>i===null?null:(i+photos.length-1)%photos.length)};window.addEventListener('keydown',handle);return()=>window.removeEventListener('keydown',handle)},[open,photos.length])
 if(!photos.length&&!embed)return null
 return <section className="space-y-2">
 {playing&&embed?(embed.kind==='iframe'?<iframe title="סרטון החדר" src={embed.src} allow="autoplay; fullscreen" allowFullScreen className="aspect-video w-full"/>:<video src={embed.src} poster={hero||undefined} controls autoPlay playsInline className="w-full"/>):hero?<button type="button" onClick={()=>embed?setPlaying(true):setOpen(0)} className="relative block w-full"><img src={hero} alt="הדמיית החדר" className="w-full"/>{embed&&<span className="absolute inset-0 flex items-center justify-center"><span className="flex h-12 w-12 items-center justify-center rounded-full border border-white bg-black/30 text-white"><Play className="h-6 w-6 fill-white"/></span></span>}</button>:embed?<button type="button" onClick={()=>setPlaying(true)} className="w-full border py-3">לצפייה בסרטון החדר</button>:null}
 {images.length>0&&<div className="grid grid-cols-3 gap-2">{images.slice(0,3).map((url,index)=><button key={url+index} type="button" onClick={()=>setOpen(photos.indexOf(url))}><img src={url} alt="מבט נוסף בחדר" loading="lazy" className="aspect-[4/3] w-full object-cover"/></button>)}</div>}
 {open!==null&&<div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 p-4 text-white"><button type="button" onClick={()=>setOpen(null)} className="absolute left-5 top-5" aria-label="סגירה"><X/></button><img src={photos[open]} alt="הדמיית החדר" className="max-h-[75vh] max-w-full object-contain"/><div className="mt-4 flex items-center gap-8"><button type="button" onClick={()=>setOpen((open+photos.length-1)%photos.length)}>הקודמת</button><span>{open+1}/{photos.length}</span><button type="button" onClick={()=>setOpen((open+1)%photos.length)}>הבאה</button></div></div>}
 </section>
}
export function PackageDetailPage() {
  const { packageId } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { user, loading } = useAuth()
  const {
    packages,
    getPackageById,
    getPackageContent,
    getColorScaleForPreference,
    getThemeMediaFor,
    loading: dataLoading,
  } = useData()
  const guides = useApplicationGuides()
  // Archived packages open with ?item=<order item>: show the package exactly as it was bought.
  const orderItemId = searchParams.get('item')
  const [snapshot, setSnapshot] = useState<ThemePackage | null>(null)
  const [snapshotLoading, setSnapshotLoading] = useState(Boolean(orderItemId))
  useEffect(() => {
    if (!orderItemId) return
    let cancelled = false
    supabase
      .from('order_items')
      .select('package_snapshot')
      .eq('id', orderItemId)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setSnapshot((data?.package_snapshot as ThemePackage | null) ?? null)
      })
      .then(
        () => !cancelled && setSnapshotLoading(false),
        () => !cancelled && setSnapshotLoading(false),
      )
    return () => {
      cancelled = true
    }
  }, [orderItemId])

  // Purchases from before the wall type was saved on the profile: read it from the order line.
  const [orderWall, setOrderWall] = useState('')
  const wallItemId = (() => {
    if (orderItemId) return orderItemId
    const child = user?.children.find((c) => c.packageId === packageId && !c.archivedAt && !c.wallDesignOption && c.orderItemId)
    return child?.orderItemId ?? ''
  })()
  useEffect(() => {
    if (!wallItemId) return
    let cancelled = false
    supabase
      .from('order_items')
      .select('wall_design_option')
      .eq('id', wallItemId)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setOrderWall(String(data?.wall_design_option ?? ''))
      })
    return () => {
      cancelled = true
    }
  }, [wallItemId])

  const currentPkg = packageId ? getPackageById(packageId) : undefined
  const pkg = snapshot && currentPkg ? { ...currentPkg, ...snapshot, id: currentPkg.id } : currentPkg

  // Which room this package page is for: ?room=<key> from the personal area, otherwise the first room with it.
  const roomParam = searchParams.get('room')
  const accountRooms = user ? getAccountRooms(user, packages, getPackageById) : []
  const archivedEntry = orderItemId ? user?.children.find((child) => child.orderItemId === orderItemId) : undefined
  const roomsWithPackage = accountRooms.filter((room) => room.pkg.id === pkg?.id)
  const room = roomsWithPackage.find((candidate) => candidate.key === roomParam) ?? roomsWithPackage[0]
  const entry = archivedEntry ?? room?.entry
  const childName = searchParams.get('childName') || ''
  const kids: RoomKid[] = entry ? roomKids(entry) : childName ? [{ name: childName, age: 0, gender: '' }] : []
  const colorPreference = entry?.colorPreference || (user?.isAdmin ? searchParams.get('colorPreference') || '' : '')
  const colorScale = getColorScaleForPreference(colorPreference)

  if (loading || dataLoading || snapshotLoading) {
    return <PageLoading />
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  if (!pkg) {
    return <Navigate to="/account" replace />
  }

  // The admin can preview any package as customers see it (?preview=1&wall=paint|covering), without an order.
  const adminPreview = user.isAdmin && searchParams.get('preview') === '1'
  if (!hasPurchased(user, pkg.id) && !adminPreview) {
    return <Navigate to="/account" replace />
  }

  // The products follow the wall the family chose (paint or decorative covering).
  const liveContent = getPackageContent(pkg.id, { wall: (adminPreview && searchParams.get('wall')) || entry?.wallDesignOption || orderWall })
  const content =
    liveContent && snapshot
      ? {
          ...liveContent,
          shoppingCategories: visibleShoppingCategories(regroupCategories(snapshot.shoppingCategories || [])),
        }
      : liveContent

  if (orderItemId && !adminPreview && (!archivedEntry || archivedEntry.packageId !== pkg.id)) return <Navigate to="/account" replace />

  if (!content) {
    return <PageLoading />
  }

  const title = kids.length ? `החדר של ${formatRoomNames(kids)}` : pkg.name
  const wall = (adminPreview && searchParams.get('wall')) || entry?.wallDesignOption || orderWall
  const path = catalogPathForPackageId(pkg.id)
  const scaleId = parseCatalogVariantId(pkg.id)?.colorScaleId ?? parseVariantId(pkg.id)?.colorScaleId ?? colorScale.id
  const media = path ? getThemeMediaFor(path.gender,path.ageId,path.themeId) : undefined
  const version = renderKey(scaleId,normalizeWall(wall))
  const details = media?.roomDetails?.[version]
  const exact = media?.renders[version]
  const bundled = path && normalizeWall(wall)==='paint' ? bundledDesignImages(path.gender,path.ageId,path.themeId,scaleId) : undefined
  const teaserUrls = new Set([...(Object.values(media?.teasers||{})),bundled?.teaser])
  const isRoomImage = (url:string) => Boolean(url) && !teaserUrls.has(url) && !/\/teaser-|\/other-/.test(url) && !isVideoUrl(url)
  const roomHero = path ? [exact?.hero,bundled?.hero].find((url):url is string=>!!url&&isRoomImage(url))||'' : isRoomImage(content.heroImage)?content.heroImage:''
  const video = details?.video || (path?undefined:pkg.roomVideo) || (exact?.hero&&isVideoUrl(exact.hero)?exact.hero:undefined)
  const rawStills = details?.stills ?? (path?(exact?.gallery||bundled?.gallery||[]):content.galleryImages)
  const images = rawStills.filter(url=>isRoomImage(url)&&url!==roomHero)
  const themeName = details?.englishName || pkg.englishName || (entry?.theme ? currentThemeName(entry.theme) : pkg.theme || pkg.name)
  const palette = details?.palette?.length ? details.palette.map(hex=>({hex,name:'',code:''})) : colorScale.colors.length ? colorScale.colors : pkg.colorPalette.map(hex=>({hex,name:'',code:''}))
  const closeups = (details?.closeups??(path?[]:pkg.closeUpImages||[])).filter(isRoomImage)
  const wallColor = details?.wallName||details?.wallCode ? {name:details.wallName||'',code:details.wallCode||''} : undefined
  const conciergeUrl=details?.conciergeUrl??pkg.conciergeUrl
  const conciergeImage=details?.conciergeImage??pkg.conciergeImage
  const midragUrl=details?.midragUrl??pkg.midragUrl
  const toolkit = (guides??DEFAULT_APPLICATION_GUIDES).filter(g=>g.title && guideMatches(g,{packageId:pkg.id,wall,ages:kids.map(k=>k.age)})).slice(0,4)
  const roomScope = entry?.orderItemId || orderItemId || room?.key || pkg.id
  return <div className="min-h-screen bg-[#faf8f5] text-[#49362b]" dir="rtl">
    <Header/>
    <main className="mx-auto max-w-[760px] px-4 pb-8 pt-3 sm:px-6">
      <button type="button" onClick={()=>navigate('/account')} className="mb-3 flex items-center gap-2 py-2 text-sm underline underline-offset-4"><ArrowLeft className="h-4 w-4"/>החדרים שלי</button>
      {adminPreview&&<p className="text-center text-xs">תצוגה מקדימה למנהלת</p>}
      <header className="mb-4 text-center"><h1 className="text-[30px] font-light leading-[1.35] [text-wrap:balance]">{title}</h1><p className="mt-1 text-xs tracking-[.25em] uppercase" dir="auto">{themeName}</p></header>
      <RoomMedia key={roomScope} hero={roomHero} images={images} video={video}/>
      <section className="my-5 bg-[#f3efea] px-4 py-5"><Heading english="THE DESIGN CONCEPT" title="קונספט העיצוב"/><p className="text-center text-sm leading-relaxed">{details?.concept || themeConcept({themeName:entry?.theme||'',packageId:pkg.id},pkg.description)}</p><div className="mt-4 flex flex-wrap justify-center gap-2">{palette.map((color,index)=><span key={index} title={[color.name,color.code].filter(Boolean).join(' · ')} className="h-8 w-11" style={{backgroundColor:color.hex}}/>)}</div></section>
      {(closeups.length>0||wallColor)&&<section className="my-5"><Heading english="A CLOSER LOOK"/><div className="grid grid-cols-4 gap-2">{closeups.slice(0,3).map((url,index)=><a key={url+index} href={url} target="_blank" rel="noreferrer"><img src={url} loading="lazy" alt="פרט מהחדר" className="aspect-square w-full object-cover"/></a>)}{wallColor&&<div className="flex flex-col items-center justify-center bg-[#eee8e1] p-2 text-center text-xs"><p>{wall==='covering'?'חיפוי הקיר המרכזי':'גוון הקיר המרכזי'}</p><p>{wallColor.name}</p><p dir="ltr">{wallColor.code}</p>{details?.wallSupplier&&<p>{details.wallSupplier}</p>}{details?.wallLink&&<a href={details.wallLink} target="_blank" rel="noreferrer" className="underline">פרטים</a>}</div>}</div></section>}
      <RoomShopping key={roomScope} userId={user.id} roomKey={roomScope} legacyKey={`petite-purchased-items:${user.id}:${pkg.id}:${entry?.name??childName}`} packageId={pkg.id} categories={content.shoppingCategories} shoppingImage={details?.shoppingImage??pkg.shoppingImage}/>
      {conciergeUrl&&<section className="my-6 flex items-center gap-4 border-y border-[#ded5cb] py-5">{conciergeImage&&<img src={conciergeImage} className="w-[35%] object-cover" alt="" loading="lazy"/>}<div className="flex-1 text-center"><Heading english="THE DESIGN CONCIERGE" title="כל החבילה, בלי להתרוצץ" subtitle="מעדיפים לקבל את פריטי העיצוב במרוכז, במקום להזמין כל פריט בנפרד?"/><a href={conciergeUrl} target="_blank" rel="noreferrer" className="inline-block bg-[#795f4c] px-4 py-3 text-sm text-white">לבירור אפשרות לרכישה מרוכזת ←</a></div></section>}
      <section className="my-6 border-t border-[#ded5cb] py-5"><Heading english="THE DESIGN TOOLKIT" title="ארגז כלים לביצוע מושלם" subtitle="כל מה שצריך כדי ליישם את העיצוב בקלות, בצורה מקצועית ומדויקת."/><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{toolkit.map(guide=><button key={guide.id} type="button" onClick={()=>navigate(guide.body?'/guides/'+guide.id:'/tips')} className="border-b border-[#ded5cb] py-3 text-sm">{guide.image&&<img src={guide.image} alt="" className="mb-2 aspect-[4/3] w-full object-cover"/>}{guide.title} ←</button>)}</div><button type="button" onClick={()=>navigate('/tips')} className="mx-auto mt-4 block border border-[#9c8068] px-8 py-2 text-sm">לכל המדריכים והטיפים ←</button></section>
      {midragUrl&&<section className="my-4 text-center text-sm"><h3 className="font-medium">צריכים עזרה בביצוע?</h3><p>מצאו בעלי מקצוע לצביעה, התקנות ותלייה באמצעות מידרג.</p><a href={midragUrl} target="_blank" rel="noreferrer" className="underline">למציאת בעלי מקצוע ←</a></section>}
      <RoomNotes key={roomScope} userId={user.id} roomKey={roomScope}/>
    </main>
  </div>
}
