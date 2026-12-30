import { PlacementDiagram } from '../components/PlacementDiagram'
import { sizedImage } from '../utils/sizedImage'
import type { PlacementPlan } from '../utils/placement'
import { trackedLink } from '../utils/affiliate'
import { isVideoUrl } from '../utils/media'
import { DEFAULT_APPLICATION_GUIDES, guideMatches, useApplicationGuides, useGuidesPayload, videoEmbed } from '../utils/guideVideos'
import { useRoomWorkspace } from '../utils/useRoomWorkspace'
import { MainWallScreen } from '../components/guides/MainWallScreen'
import { DesignChecklist, type ChecklistLink } from '../components/checklist/DesignChecklist'
import { BudgetDepth, ShoppingDepth, type DepthContext } from '../components/shopping/ShoppingDepth'
import { budgetTotals, buildRows, listedRows, priceOf, type Choice, type Choices } from '../components/shopping/model'
import { isWallLayout } from '../utils/paint'
import { catalogPathForPackageId, parseCatalogVariantId, parseVariantId } from '../utils/packageVariants'
import { bundledDesignImages } from '../data/designPackageImages'
import { renderKey } from '../data/themeMedia'
import '../styles/v11/s12.css'
import '../styles/v11/overrides.css'
import { currentThemeName, themeEnglishName } from '../data/packageCatalog'
import { normalizeWall, paintSwatchHex, regroupCategories } from '../data/themeProducts'
import { supabase } from '../lib/supabase'
import { PALETTE_DISPLAY, displayColorScaleName } from '../data/colorScales'
import { visibleShoppingCategories, type ThemePackage, type ThemeShoppingItem } from '../data/themePackages'
import { useEffect, useState } from 'react'
import { MeetElla } from '../components/MeetElla'
import { ROOM_NOTE_EVENT } from '../utils/roomNoteEvent'
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { themeConcept } from '../data/themeConcepts'
import { Header } from '../components/Header'
import { PageLoading } from '../components/PageLoading'
import { ProductGallery } from '../components/ProductGallery'
import { RoomStory } from '../components/RoomStory'
import { MixMatchScreen } from '../components/mix/MixMatchScreen'
import { mixGroups, MixStrip, WithMix, type Shade } from '../components/mix/mix'
import '../styles/mix.css'
import { useAuth } from '../contexts/AuthContext'
import { useData } from '../contexts/DataContext'
import { hasPurchased } from '../utils/auth'
import { CollectionName, Ils } from '../components/v11/V11'
import { formatRoomNames } from '../utils/questionnaire'
import { getAccountRooms, kidsAtPurchase, packagePreviewImage, roomKids, roomKey, roomStoryPath, storyEntry, type RoomKid } from '../utils/rooms'

/** The purchased package of a room, or (storyPage) the room's own My Room Story page. */
export function PackageDetailPage({ storyPage = false }: { storyPage?: boolean }) {
  const { packageId: packageParam, roomKey: storyRoomKey = '' } = useParams()
  const { hash } = useLocation()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { user, loading } = useAuth()
  const { packages, getPackageById, getPackageContent, getColorScaleForPreference, getThemeMediaFor, loading: dataLoading } = useData()
  const [zoom, setZoom] = useState<string | null>(null)
  const applicationGuides = useApplicationGuides()
  const hasCorners = Boolean(useGuidesPayload()?.structured?.corners)

  const ownStory = storyPage && user ? storyEntry(user.children, storyRoomKey) : undefined
  const packageId = storyPage ? ownStory?.packageId : packageParam
  const orderItemId = storyPage ? null : searchParams.get('item')
  const currentPkg = packageId ? getPackageById(packageId) : undefined
  // Which room this page is for: ?room=<key> from the personal area, otherwise the first room with this package.
  const roomParam = storyPage ? storyRoomKey : searchParams.get('room')
  const accountRooms = user ? getAccountRooms(user, packages, getPackageById) : []
  const archivedEntry = orderItemId ? user?.children.find((child) => child.orderItemId === orderItemId && child.packageId === packageId) : undefined
  const roomsWithPackage = accountRooms.filter((candidate) => candidate.pkg.id === packageId)
  const room = roomParam ? roomsWithPackage.find((candidate) => candidate.key === roomParam) : roomsWithPackage[0]
  const entry = storyPage ? ownStory : orderItemId ? archivedEntry : room?.entry ?? user?.children.find(c=>c.packageId===packageId&&!c.archivedAt&&(!roomParam||roomKey(c)===roomParam))

  // The exact order line: the wall that was bought and, for archived packages, the content exactly as bought.
  const exactOrderId = entry?.orderItemId || ''
  const [orderData, setOrderData] = useState<{ id: string; wall: string; snapshot: ThemePackage | null; packageId: string } | null>(null)
  useEffect(() => {
    if (!exactOrderId || !user?.id) return
    let cancelled = false
    supabase
      .from('order_items')
      .select('package_snapshot,wall_design_option,package_id')
      .eq('id', exactOrderId)
      .eq('user_id', user.id)
      .maybeSingle()
      .then(
        ({ data }) => {
          if (!cancelled)
            setOrderData({
              id: exactOrderId,
              wall: String(data?.wall_design_option ?? ''),
              snapshot: (data?.package_snapshot as ThemePackage | null) ?? null,
              packageId: String(data?.package_id ?? ''),
            })
        },
        () => {
          if (!cancelled) setOrderData({ id: exactOrderId, wall: '', snapshot: null, packageId: '' })
        },
      )
    return () => {
      cancelled = true
    }
  }, [exactOrderId, user?.id])
  const snapshotLoading = Boolean(exactOrderId && orderData?.id !== exactOrderId)
  const validOrder = orderData?.id === exactOrderId && orderData?.packageId === packageId
  const snapshot = validOrder ? (orderData?.snapshot ?? null) : null
  const orderWall = validOrder ? orderData?.wall || '' : ''
  const pkg = snapshot ? { ...currentPkg, ...snapshot, id: snapshot.id || packageId || currentPkg?.id || '' } : currentPkg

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
  if ((!hasPurchased(user, pkg.id) || (roomParam && !entry) || (exactOrderId && !validOrder)) && !adminPreview && !ownStory) {
    return <Navigate to="/account" replace />
  }
  // Earlier links opened the story inside the package page: they lead to the room's own story page.
  if (!storyPage && entry && (searchParams.get('view') === 'story' || hash === '#my-room-story'))
    return <Navigate to={roomStoryPath(roomKey(entry))} replace />
  if (orderItemId && !adminPreview && (!archivedEntry || archivedEntry.packageId !== pkg.id)) return <Navigate to="/account" replace />

  // The products follow the wall the family chose (paint or decorative covering).
  const wall = (adminPreview && searchParams.get('wall')) || entry?.wallDesignOption || orderWall
  const liveContent = getPackageContent(pkg.id, { wall })
  const content =
    snapshot
      ? { placementGuide: [], ...liveContent, heroImage: snapshot.heroImage || liveContent?.heroImage || '', galleryImages: snapshot.galleryImages || liveContent?.galleryImages || [], shoppingCategories: visibleShoppingCategories(regroupCategories(snapshot.shoppingCategories || [])) }
      : liveContent
  if (!content) {
    return <PageLoading />
  }

  // Media and details of the exact version bought (color scale × wall); never a teaser as a room image.
  const path = catalogPathForPackageId(pkg.id)
  const scaleId = parseCatalogVariantId(pkg.id)?.colorScaleId ?? parseVariantId(pkg.id)?.colorScaleId ?? colorScale.id
  const media = path ? getThemeMediaFor(path.gender, path.ageId, path.themeId) : undefined
  const version = renderKey(scaleId, normalizeWall(wall))
  const details = snapshot?.frozenAt ? snapshot.frozenRoomDetails : media?.roomDetails?.[version]
  const exact = snapshot?.frozenAt ? undefined : media?.renders[version]
  const bundled = !snapshot?.frozenAt && path && normalizeWall(wall) === 'paint' ? bundledDesignImages(path.gender, path.ageId, path.themeId, scaleId) : undefined
  const teaserUrls = new Set(snapshot?.frozenAt ? [snapshot.frozenTeaser].filter(Boolean) : [...Object.values(media?.teasers || {}), bundled?.teaser])
  const isRoomImage = (url: string) => Boolean(url) && !teaserUrls.has(url) && !/\/teaser-|\/other-/.test(url) && !isVideoUrl(url)
  const roomHero = path
    ? [snapshot?.heroImage, exact?.hero, bundled?.hero].find((url): url is string => !!url && isRoomImage(url)) || ''
    : isRoomImage(content.heroImage)
      ? content.heroImage
      : ''
  const video = details?.video || (path ? undefined : pkg.roomVideo) || (exact?.hero && isVideoUrl(exact.hero) ? exact.hero : undefined)
  const rawStills = snapshot?.frozenAt || snapshot?.galleryImages?.length ? (snapshot.galleryImages || []) : details?.stills ?? (path ? exact?.gallery || bundled?.gallery || [] : content.galleryImages)
  const gallery = rawStills.filter((url) => isRoomImage(url) && url !== roomHero).slice(0, 3)
  const closeups = (details?.closeups ?? (path ? [] : pkg.closeUpImages || [])).filter(isRoomImage)

  const title = kids.length > 0 ? `החדר של ${formatRoomNames(kids)}` : pkg.name
  const themeName = entry?.theme ? currentThemeName(entry.theme) : pkg.theme || pkg.name
  const themeNameEn = themeEnglishName(themeName) || details?.englishName || pkg.englishName || ''
  const scaleName = displayColorScaleName(colorPreference)
  const paletteColors = details?.palette?.length
    ? details.palette.map((hex, index) => ({ key: hex, hex, label: details.paletteNames?.[index] || '', code: '' }))
    : snapshot?.frozenAt && pkg.colorPalette?.length ? pkg.colorPalette.map(hex=>({key:hex,hex,label:'',code:''}))
    : PALETTE_DISPLAY[colorScale.id]?.swatches?.length
      ? PALETTE_DISPLAY[colorScale.id].swatches!.map((swatch) => ({ key: swatch.hex, hex: swatch.hex, label: swatch.he, code: '' }))
    : colorScale.colors.length > 0
      ? colorScale.colors.map((color) => ({ key: `${color.roleLabel}-${color.name}`, hex: color.hex, label: color.name, code: color.code }))
      : pkg.colorPalette.map((hex) => ({ key: hex, hex, label: '', code: '' }))
  const wallColor = details?.wallName || details?.wallCode ? { name: details.wallName || '', code: details.wallCode || '' } : undefined
  const conciergeUrl = details?.conciergeUrl ?? pkg.conciergeUrl
  const conciergeImage = details?.conciergeImage ?? pkg.conciergeImage
  const midragUrl = details?.midragUrl ?? pkg.midragUrl ?? 'https://www.midrag.co.il/'

  // Saved per room on the account (shared with every device); the same scope as before the redesign.
  const roomScope = entry?.orderItemId || room?.key || pkg.id
  const oldRoomScope = !orderItemId ? room?.key : undefined
  const roomNames = kids.length ? formatRoomNames(kids) : ''
  // The story belongs to the room, not to one package: it carries over when the room gets its next design.
  const storyKey = `room:${entry ? roomKey(entry) : pkg.id}`
  const allItems = content.shoppingCategories.flatMap((category) => category.items)
  // A paint item without a photo shows its real color from this package's scale (QA 22.12: "ורוד אבקתי" was a neutral square).
  const shoppingWithSwatches = content.shoppingCategories.map((category) => ({
    ...category,
    items: category.items.map((item) => {
      if (item.image) return item
      const hex = paintSwatchHex(item, colorScale)
      return hex ? { ...item, swatchHex: hex } : item
    }),
  }))
  // Which professionals the room actually needs, derived from what is in the package (no invented supplier links).
  const workText = [wall || '', ...content.shoppingCategories.map((c) => c.category), ...allItems.map((i) => i.name)].join(' ')
  const workTypes = [
    { key: 'paint', label: 'צבעי', test: /צבע|צביעה|paint/i },
    { key: 'wallpaper', label: 'מתקין טפטים', test: /טפט|wallpaper/i },
    { key: 'hang', label: 'הנדימן לתלייה והרכבה', test: /מדף|תמונ|מראה|מנורת קיר|תלי|shel|frame|mirror/i },
    { key: 'curtain', label: 'מתקין וילונות', test: /וילון|curtain|blind/i },
    { key: 'electric', label: 'חשמלאי מוסמך', test: /מנורה|נברשת|גוף תאורה|תאורה|lamp|pendant|chandelier/i },
  ].filter((w) => w.test.test(workText))
  const guides = (applicationGuides ?? DEFAULT_APPLICATION_GUIDES).filter(
    (guide) => guide.title && guideMatches(guide, { packageId: pkg.id, wall, ages: kids.map((kid) => kid.age) }),
  )
  const embed = videoEmbed(video || '')

  // The full shopping list and the budget calculator are depth screens of this page (Shopping / Budget V5).
  const viewParam = searchParams.get('view')
  const view = viewParam === 'shopping' || viewParam === 'budget' || viewParam === 'checklist' || viewParam === 'story' || viewParam === 'main-wall' || viewParam === 'mix' ? viewParam : ''
  const openStory = () => (entry ? navigate(roomStoryPath(roomKey(entry))) : setView('story'))
  const setView = (next: '' | 'shopping' | 'budget' | 'checklist' | 'story' | 'main-wall' | 'mix', anchor = 'shopping-area', step = '') => {
    const params = new URLSearchParams(searchParams)
    params.delete('step')
    if (step) params.set('step', step)
    if (next) params.set('view', next)
    else params.delete('view')
    params.delete('notes')
    navigate({ search: params.toString(), hash: next ? '' : anchor })
    if (!next) window.setTimeout(() => document.getElementById(anchor)?.scrollIntoView({ block: 'start' }), 60)
  }
  // The checklist sends to the existing screens (My Notes with the right tab, the list, the guides, the story).
  const guideWithBody = (id: string) => guides.find((g) => g.id === id && g.body?.trim() && !g.locked)
  const checklistLinks = new Set<ChecklistLink>(['measures', 'self', 'tasks', 'shopping', 'story'])
  checklistLinks.add('main-wall')
  if (hasCorners || guideWithBody('corners')) checklistLinks.add('corners')
  const followChecklist = (link: ChecklistLink) => {
    if (link === 'shopping') return setView('shopping')
    if (link === 'main-wall') return setView('main-wall')
    if (link === 'corners') return navigate('/guides/corners')
    const params = new URLSearchParams(searchParams)
    params.delete('view')
    if (link === 'story') return openStory()
    params.set('notes', link)
    navigate({ search: params.toString(), hash: 'my-notes' })
    window.setTimeout(() => document.getElementById('my-notes')?.scrollIntoView({ block: 'start' }), 60)
  }
  const notesTab = searchParams.get('notes')
  const wallLayout = details?.wallLayout
  // Mix & Match V7: the studio original first, then only the alternative shades the studio entered (verified HEX).
  const originalShadeHex = details?.wallHex || (wallColor?.code ? paletteColors.find((c) => c.code && c.code === wallColor.code)?.hex : undefined)
  const mixShades: Shade[] = originalShadeHex && wallColor ? [{ name: wallColor.name || wallColor.code, code: wallColor.code || undefined, hex: originalShadeHex }, ...(details?.wallShadeOptions || []).slice(0, 3).filter((s) => s?.name && /^#[0-9a-f]{6}$/i.test(s.hex || ''))] : []
  const basket = (
    <WithMix userId={user.id} roomKey={roomScope} packageId={pkg.id} categories={shoppingWithSwatches} shades={mixShades}>{(mixedCategories, shade) => (
    <RoomBasket
      key={`basket:${user.id}:${roomScope}`}
      userId={user.id}
      roomKey={roomScope}
      legacyKey={`petite-purchased-items:${user.id}:${pkg.id}:${entry?.name ?? childName}`}
      packageId={pkg.id}
      categories={mixedCategories}
      hero={roomHero}
      placement={details?.placement}
      palette={[...(shade ? [`הקיר המרכזי: ${[shade.name, shade.code, shade.hex].filter(Boolean).join(' · ')}`] : []), ...paletteColors.map(c=>[c.label,c.code,c.hex].filter(Boolean).join(' · '))]}
      view={view === 'shopping' || view === 'budget' ? view : ''}
      onView={setView}
      depth={{
        packageId: pkg.id,
        roomKey: roomScope,
        roomTitle: title,
        collectionEn: themeNameEn,
        collectionHe: themeName,
        hero: roomHero || undefined,
        paint: { layout: isWallLayout(wallLayout) ? wallLayout : undefined, shadeName: shade?.name || wallColor?.name, code: shade ? shade.code : wallColor?.code },
        customerName: user.name,
      }}
    />
    )}</WithMix>
  )
  // QA-09: My Room Story is its own depth screen (per child/room, with the timeline of earlier packages); every entry opens it.
  const designs = entry
    ? user.children
        .filter((child) => roomKey(child) === roomKey(entry))
        .sort((a, b) => a.purchaseDate.localeCompare(b.purchaseDate))
        // A shared room's purchase can be stored once per child: one design, once.
        .filter((child, i, list) => list.findIndex((o) => (child.orderItemId ? o.orderItemId === child.orderItemId : o.purchaseDate === child.purchaseDate)) === i)
        .map((child) => {
          const ages = kidsAtPurchase(child)
          const active = child === entry
          const image = active && roomHero ? roomHero : packagePreviewImage(getPackageContent(child.packageId, { wall: child.wallDesignOption }))
          const name = child.theme ? currentThemeName(child.theme) : ''
          return {
            id: child.orderItemId || child.purchaseDate,
            at: child.purchaseDate,
            collection: themeEnglishName(name) || name || getPackageById(child.packageId)?.name || '',
            ages: ages.length > 1 ? ages.map((k) => `${k.name} ${k.age}`).join(' · ') : `גיל ${ages[0].age}`,
            image: image && !isVideoUrl(image) ? sizedImage(image, 900, 72) : '',
            archived: Boolean(child.archivedAt),
            onOpen: () => navigate(`/package/${encodeURIComponent(child.packageId)}${child.archivedAt && child.orderItemId ? `?item=${encodeURIComponent(child.orderItemId)}` : `?room=${encodeURIComponent(roomKey(child))}`}`),
          }
        })
    : []
  const story = (
    <RoomStory
      key={`story:${user.id}:${storyKey}`}
      open
      userId={user.id}
      storyKey={storyKey}
      childName={kids.length ? formatRoomNames(kids) : ''}
      roomTitle={title}
      chapter={{ orderItemId: entry?.orderItemId || pkg.id, label: themeName, purchaseDate: entry?.purchaseDate || '' }}
      designs={designs}
      source={{ userId: user.id, roomKey: roomScope, packageId: pkg.id, categories: shoppingWithSwatches, shades: mixShades, onOpen: (next, step = '') => (storyPage && entry ? navigate(`/package/${encodeURIComponent(pkg.id)}?${entry.archivedAt && entry.orderItemId ? `item=${entry.orderItemId}` : `room=${encodeURIComponent(roomKey(entry))}`}&view=${next}${step ? `&step=${step}` : ''}`) : setView(next, '', step)) }}
    />
  )
  if (storyPage || view === 'story')
    return (
      <div className="min-h-screen bg-[#F8F6F2]">
        <Header />
        <div className="v11-s12" data-screen="story-depth">
          <main>
            <button type="button" className="pd-depth-back" data-story-back onClick={() => (storyPage ? navigate('/account') : setView('', 'top'))}>
              {storyPage ? 'חזרה לאזור האישי →' : 'חזרה לחבילת העיצוב →'}
            </button>
            {story}
          </main>
        </div>
      </div>
    )
  if (view === 'mix')
    return (
      <div className="min-h-screen bg-[#F8F4EC]">
        <Header />
        <div className="v11-s12">
        <MixMatchScreen
          key={`${user.id}:${roomScope}:${pkg.id}`}
          userId={user.id}
          roomKey={roomScope}
          packageId={pkg.id}
          collection={themeNameEn || themeName}
          hero={roomHero || undefined}
          kids={kids}
          categories={shoppingWithSwatches}
          shades={mixShades}
          onBack={() => setView('', 'mix')}
          onShopping={() => setView('shopping')}
          onStory={openStory}
        />
        </div>
      </div>
    )
  if (view === 'main-wall') {
    const d = details
    return (
      <div className="min-h-screen bg-[#F8F4EC]">
        <Header />
        <WithMix userId={user.id} roomKey={roomScope} packageId={pkg.id} categories={[]} shades={mixShades}>{(_c, shade) => {
          return (
        <MainWallScreen
          layout={d?.wallLayout}
          composition={d?.composition}
          size={d?.compositionSize}
          shadeHex={shade?.hex || originalShadeHex}
          shadeName={shade ? [shade.name, shade.code].filter(Boolean).join(' · ') : [wallColor?.name, wallColor?.code].filter(Boolean).join(' · ')}
          onGuide={() => navigate('/guides/main-wall')}
          onBack={() => setView('', 'implementation')}
        />
          )
        }}</WithMix>
      </div>
    )
  }
  if (view === 'checklist')
    return (
      <div className="min-h-screen bg-[#F8F4EC]">
        <Header />
        <DesignChecklist
          userId={user.id}
          roomKey={roomScope}
          packageId={pkg.id}
          roomTitle={title}
          collection={themeName}
          facts={{ items: shoppingWithSwatches.flatMap((c) => c.items.filter((i) => !i.hidden).map((i) => i.name)), wall: wall || '' }}
          available={checklistLinks}
          onLink={followChecklist}
          onBack={() => setView('', 'implementation')}
        />
      </div>
    )
  if (view)
    return (
      <div className="min-h-screen bg-[#F8F6F2]">
        <Header />
        {basket}
      </div>
    )

  return (
    <div className="min-h-screen bg-[#F8F6F2]">
      <Header />
      <div className="v11-s12" data-screen="v11-s12">
        <main>
          {adminPreview && (
            <p className="admin-preview">
              תצוגה מקדימה למנהלת — כך הלקוח יראה את החבילה באזור האישי ({searchParams.get('wall') === 'covering' ? 'חיפוי קיר' : 'קיר בצביעה'})
            </p>
          )}
          <section className="top center">
            <a
              className="back"
              href="/account"
              style={{ textAlign: 'right' }}
              onClick={(event) => {
                event.preventDefault()
                navigate('/account')
              }}
            >
              חזרה לאזור האישי →
            </a>
            <div className="ey">YOUR DESIGN PACKAGE</div>
            <h1>{title}</h1>
            {archivedEntry?.archivedAt && (
              <small className="archived">
                חבילה מהארכיון · נרכשה ב־
                {new Date(archivedEntry.purchaseDate).toLocaleDateString('he-IL')}
              </small>
            )}
            {/* Gallery Inline (26.12): one wide hero + up to 4 tiles (the room in motion, plays on click only, and 3 real stills). */}
            {roomHero ? (
              <div className="pd-hero-wrap">
                <img alt="הדמיית החדר" className="hero" fetchPriority="high" src={sizedImage(roomHero, 1400, 78)} onClick={() => setZoom(roomHero)} />
                <button type="button" className="pd-zoom-btn" data-zoom-hero onClick={() => setZoom(roomHero)}>
                  הגדלה +
                </button>
              </div>
            ) : (
              <div className="hero empty-hero">תמונות עיצוב החבילה יתווספו בקרוב</div>
            )}
            {(gallery.length > 0 || embed) && (
              <>
                <div className={`gallery pd-gallery-inline${embed ? ' has-video' : ''}`} data-gallery-inline>
                  {embed && (
                    <button type="button" className="pd-video-tile" data-video-tile aria-label="צפייה בווידאו של החדר" onClick={() => setZoom(VIDEO_ZOOM)}>
                      {(gallery[0] || roomHero) && <img alt="" src={sizedImage(gallery[0] || roomHero, 600, 70)} />}
                      <span aria-hidden>▶</span>
                    </button>
                  )}
                  {gallery.map((src, index) => (
                    <img key={`${src}-${index}`} alt="מבט מתוך החדר" src={sizedImage(src, 800, 75)} onClick={() => setZoom(src)} />
                  ))}
                </div>
                <small className="pd-gallery-hint">לחצו על התמונות להגדלה{embed ? ' או לצפייה בווידאו' : ''}</small>
              </>
            )}
            <CollectionName en={themeNameEn} he={themeName} />
            <div className="pd-quick">
              <button type="button" onClick={() => document.getElementById('shopping-area')?.scrollIntoView({ behavior: 'smooth' })}>
                לרשימת הקניות
              </button>
              <span aria-hidden="true">·</span>
              <button type="button" onClick={() => document.getElementById('implementation')?.scrollIntoView({ behavior: 'smooth' })}>
                למדריכי היישום
              </button>
            </div>
          </section>

          <section className="stone center">
            <div className="ey">THE DESIGN CONCEPT</div>
            <h2>קונספט העיצוב</h2>
            <p className="concept">{details?.concept || themeConcept({ themeName: entry?.theme || '', packageId: pkg.id }, pkg.description)}</p>
            <div className="swatches" aria-label="פלטת גוונים">
              {paletteColors.slice(0, 6).map((color) => (
                <i key={color.key} title={[color.label, color.code].filter(Boolean).join(' · ')} style={{ background: color.hex }} />
              ))}
            </div>
            {scaleName && <small>{scaleName}</small>}
          </section>

          <section className="mix" id="mix">
            <div className="mix-card">
              <div className="ey">MIX &amp; MATCH</div>
              <h2>העיצוב שלנו. הבחירה שלכם.</h2>
              <p>בחרנו עבורכם כל פריט בקפידה, כדי ליצור עיצוב שלם והרמוני.</p>
              <p>רוצים להוסיף את הטאץ׳ האישי שלכם? בחרו מתוך החלופות שאצרנו במיוחד עבור החבילה שלכם, וגלו איך העיצוב ייראה בחדר שלכם.</p>
              <small>
                <bdi>Designer’s Choice</bdi> · בחירת הסטודיו
              </small>
            </div>
            <WithMix userId={user.id} roomKey={roomScope} packageId={pkg.id} categories={shoppingWithSwatches} shades={mixShades}>{(_c, _shade, mix) => (
              <>
                <MixStrip groups={mixGroups(shoppingWithSwatches, mixShades)} choices={mix.saved || {}} />
                <button type="button" className="cta primary" data-open-mix onClick={() => setView('mix')}>
                  להתאמה אישית ולהדמיה בחדר שלי
                </button>
                {mix.approved && (
                  <div className="mix-saved" data-mix-saved>
                    <h3>ההדמיה שלי</h3>
                    <button type="button" className="cta" onClick={() => setView('mix', '', 'saved')}>
                      לצפייה בהדמיית העיצוב שנשמרה
                    </button>
                  </div>
                )}
              </>
            )}</WithMix>
          </section>

          {(closeups.length > 0 || wallColor) && (
            <section className="editorial" data-closeups>
              <div className="ey">THE STYLED CORNERS</div>
              <h2>כל פינה מספרת סיפור.</h2>
              <p className="intro">הפרטים הקטנים שעושים את ההבדל.</p>
              {closeups.length > 0 && (
                <div className="corners">
                  {closeups.slice(0, 3).map((url, index) => (
                    <figure key={`${url}-${index}`}>
                      <img alt="פרט מהחדר" loading="lazy" src={sizedImage(url, 700, 75)} onClick={() => setZoom(url)} />
                    </figure>
                  ))}
                </div>
              )}
              {wallColor && (
                <p className="wall-color" data-wall-color>
                  <strong>{normalizeWall(wall) === 'covering' ? 'חיפוי הקיר המרכזי' : 'גוון הקיר המרכזי'}</strong>
                  {wallColor.name && <span>{wallColor.name}</span>}
                  {wallColor.code && <span dir="ltr">{wallColor.code}</span>}
                  {details?.wallSupplier && <span>{details.wallSupplier}</span>}
                  {details?.wallLink && (
                    <a href={details.wallLink} target="_blank" rel="noreferrer">
                      לפרטים ←
                    </a>
                  )}
                </p>
              )}
            </section>
          )}

          <section className="pd-story-package" data-story-entry>
            <img src="/assets/qa3/story-paint-test.webp" alt="בדיקת גוונים וחומרים" loading="lazy" />
            <div>
              <h2 dir="ltr">My Room Story</h2>
              <p>כל הבחירות והפרטים של החדר, במקום אחד.</p>
              <button type="button" data-open-story onClick={openStory}>
                לסיפור של החדר ←
              </button>
            </div>
          </section>

          {basket}

          {/* Petite Concierge is hidden at launch (Shopping / Budget V5): kept as a future direction only. */}
          {false && conciergeUrl && (
            <section className="implementation concierge" data-concierge>
              {conciergeImage && <img alt="" src={conciergeImage} loading="lazy" />}
              <div className="ey">THE DESIGN CONCIERGE</div>
              <h2>כל החבילה, בלי להתרוצץ</h2>
              <p>מעדיפים לקבל את פריטי העיצוב במרוכז, במקום להזמין כל פריט בנפרד?</p>
              <a className="cta" href={conciergeUrl} target="_blank" rel="noreferrer">
                לבירור אפשרות לרכישה מרוכזת ←
              </a>
            </section>
          )}

          {/* Room Package V5: Ella between the budget and the guides, once she is open for this room. */}
          {entry?.orderItemId && !entry.archivedAt && <MeetElla variant="full" orderItemId={entry.orderItemId} screen="package" hideClosed />}

          <section className="implementation" id="implementation">
            <div className="ey">THE IMPLEMENTATION GUIDE</div>
            <h2>מהעיצוב למציאות</h2>
            <p>
              המדריכים המקצועיים ליישום העיצוב
              {roomNames ? ` של ${roomNames}` : ''}.
            </p>
            <details className="guide-index">
              <summary className="cta guide-entry">למדריכי היישום של החדר ←</summary>
              {guides.map((guide) => guide.id === 'corners' && !hasCorners && !guide.body?.trim() ? (
                <span key={guide.id} className="guide" data-guide={guide.id}>
                  <span>{guide.title}</span>
                  <small>בקרוב</small>
                </span>
              ) : (
                <a
                  key={guide.id}
                  className="guide"
                  href={guide.id === 'checklist' ? '?view=checklist' : guide.id === 'center-wall' ? '?view=main-wall' : guide.body?.trim() || (guide.id === 'corners' && hasCorners) ? `/guides/${guide.id}` : '/tips'}
                  data-guide={guide.id}
                  onClick={(event) => {
                    event.preventDefault()
                    if (guide.id === 'checklist') return setView('checklist')
                    if (guide.id === 'center-wall') return setView('main-wall')
                    navigate(guide.body?.trim() || (guide.id === 'corners' && hasCorners) ? `/guides/${guide.id}` : '/tips')
                  }}
                >
                  <span>{guide.title}</span>
                  <span aria-hidden="true">←</span>
                </a>
              ))}
            </details>
          </section>

          {midragUrl && (
            <section className="implementation" data-midrag>
              <h2>צריכים עזרה בביצוע?</h2>
              <p>מצאו בעלי מקצוע לצביעה, התקנות ותלייה באמצעות מידרג לפי תחום ועיר. ההתקשרות עצמאית; עבודות חשמל בידי בעל רישיון בלבד.</p>
              {workTypes.length > 0 && (
                <p data-work-types>
                  לפי מה שיש בחבילה כדאי לחפש: {workTypes.map((w) => w.label).join(' · ')}
                </p>
              )}
              <a className="cta" href={midragUrl} target="_blank" rel="noreferrer">
                למציאת בעלי מקצוע ←
              </a>
            </section>
          )}

          <RoomNotes key={`notes:${user.id}:${roomScope}:${notesTab || ''}`} userId={user.id} roomKey={roomScope} previousRoomKey={oldRoomScope} childName={roomNames} initialTab={notesTab} onBackToChecklist={notesTab ? () => setView('checklist') : undefined} />


          <section className="end center">
            <a
              className="back"
              href="/account"
              onClick={(event) => {
                event.preventDefault()
                navigate('/account')
              }}
            >
              חזרה לאזור האישי →
            </a>
          </section>
        </main>
        {zoom && (() => {
          // Paging through the hero, the stills and the video, in their original ratio.
          const items = [roomHero, ...gallery, ...closeups, ...(embed ? [VIDEO_ZOOM] : [])].filter(Boolean) as string[]
          const at = Math.max(0, items.indexOf(zoom))
          const go = (d: number) => setZoom(items[(at + d + items.length) % items.length])
          return (
            <div
              className="zoom pd-lightbox"
              role="dialog"
              aria-modal="true"
              aria-label="גלריית החדר"
              tabIndex={-1}
              ref={(el) => el?.focus()}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setZoom(null)
                if (e.key === 'ArrowLeft') go(1)
                if (e.key === 'ArrowRight') go(-1)
              }}
              onClick={(e) => { if (e.target === e.currentTarget) setZoom(null) }}
            >
              {zoom === VIDEO_ZOOM && embed ? (
                embed.kind === 'video' ? (
                  <video src={embed.src} controls autoPlay playsInline data-gallery-video />
                ) : (
                  <iframe title="סרטון החדר" src={`${embed.src}${embed.src.includes('?') ? '&' : '?'}autoplay=1`} allow="autoplay; fullscreen" allowFullScreen />
                )
              ) : (
                <img alt="" src={sizedImage(zoom, 2000, 85)} />
              )}
              {items.length > 1 && (
                <div className="pd-lightbox-nav">
                  <button type="button" aria-label="הקודם" onClick={() => go(-1)}>→</button>
                  <span>{at + 1} / {items.length}</span>
                  <button type="button" aria-label="הבא" onClick={() => go(1)}>←</button>
                </div>
              )}
              <button type="button" onClick={() => setZoom(null)}>
                סגירה
              </button>
            </div>
          )
        })()}
      </div>
    </div>
  )
}

const VIDEO_ZOOM = '#room-video'

/* ---------- Shopping list and budget (one basket per room, saved on the account) ---------- */

/**
 * The package page keeps a peek at the list and the budget; the full list and the budget calculator are
 * their own depth screens (?view=shopping / ?view=budget) with a way back — Shopping / Budget / Paint V5.
 */
function RoomBasket({
  userId,
  roomKey,
  legacyKey,
  packageId,
  categories,
  hero, palette, placement,
  view, onView, depth,
}: {
  userId: string
  roomKey: string
  legacyKey: string
  packageId: string
  categories: ThemePackage['shoppingCategories']
  hero?:string
  palette?:string[]
  placement?:PlacementPlan
  view: '' | 'shopping' | 'budget'
  onView: (view: '' | 'shopping' | 'budget') => void
  depth: Omit<DepthContext, 'rows' | 'onBack' | 'syncNote'>
}) {
  const cacheKey = `petite-room-basket:${userId}:${roomKey}`
  const [choices, setChoices, syncStatus] = useRoomWorkspace<Choices>(userId, roomKey, 'basket', cacheKey, () => {
    try {
      const saved = localStorage.getItem(cacheKey)
      if (saved) return JSON.parse(saved) as Choices
      const bought = JSON.parse(localStorage.getItem(legacyKey) || '[]') as string[]
      return Object.fromEntries(buildRows(categories, {}).filter((row) => bought.includes(row.item.name)).map((row) => [row.id, { status: 'bought' as const }]))
    } catch {
      return {}
    }
  })
  const [printWork,setPrintWork]=useState(false)
  const change = (id: string, patch: Choice) => {
    if (syncStatus === 'loading') return
    setChoices((previous) => ({ ...previous, [id]: { ...previous[id], ...patch } }))
  }
  const rows = buildRows(categories, choices)
  const listed = listedRows(rows)
  const totals = budgetTotals(listed)
  const statusNote = syncStatus === 'saved' ? 'נשמר באזור האישי' : syncStatus === 'local' ? 'נשמר במכשיר; יסונכרן כשהחיבור יחזור' : ''
  const ctx: DepthContext = { ...depth, rows: listed, onBack: () => onView(''), syncNote: statusNote }

  if (view === 'shopping')
    return <ShoppingDepth ctx={ctx} onToggle={(id, bought) => change(id, { status: bought ? 'bought' : undefined })} onBudget={() => onView('budget')} />
  if (view === 'budget')
    return (
      <BudgetDepth
        ctx={ctx}
        onSave={(draft) => {
          if (syncStatus === 'loading') return
          setChoices((previous) => {
            const next = { ...previous }
            for (const [id, value] of Object.entries(draft)) next[id] = { ...next[id], budget: value }
            return next
          })
        }}
      />
    )

  return (
    <>
      <section className="shopping" id="shopping-area">
        <div className="ey">THE SHOPPING LIST</div>
        <h2>רשימת הקניות שלי</h2>
        <p>כל הפריטים מהחדר, עם קישורים ישירים לרכישה.</p>
        {rows.length === 0 ? (
          <p className="fine">רשימת הקנייה לנושא זה תתווסף בקרוב.</p>
        ) : (
          <fieldset disabled={syncStatus === 'loading'} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
            <div id="shopping">
              {listed
                .slice(0, 3)
                .map((row) => (
                  <ProductTile
                    key={row.id}
                    item={row.selected}
                    qty={row.qty}
                    pkgId={packageId}
                    checked={row.choice.status === 'bought'}
                    onToggle={() => change(row.id, { status: row.choice.status === 'bought' ? undefined : 'bought' })}
                  />
                ))}
            </div>
            <button type="button" className="cta" data-open-shopping onClick={() => onView('shopping')}>
              לרשימת הקניות המלאה ←
            </button>
          </fieldset>
        )}
        <small className="fine" data-affiliate-note>
          חלק מקישורי הרכישה עשויים לכלול שיתופי פעולה, ללא עלות נוספת עבורכם.
          {statusNote && ` · ${statusNote}`}
        </small>
      </section>

      <section className="implementation"><div className="ey">WORK PLAN</div><h2>מסמך לבעל מקצוע</h2><p>רשימת המשימות מתעדכנת בהתאם לבחירות שלכם. ההתקשרות מול בעל המקצוע עצמאית.</p><button className="cta" type="button" onClick={()=>setPrintWork(!printWork)}>{printWork?'סגירה':'פתיחת מסמך ביצוע ←'}</button>
      {printWork&&<div className="pd-work-document"><h3>תכנית ביצוע לחדר · Petite Dreams</h3>{hero&&<img src={hero} alt="הדמיה מאושרת"/>}<p>{palette?.join(' | ')}</p>{placement&&<PlacementDiagram plan={placement} activeNames={listed.filter(row=>row.selected===row.item && row.qty===Number(row.item.quantity||1)).map(row=>row.selected.name)}/>}<ul>{listed.map(row=><li key={row.id}><strong>{row.qty} × {row.selected.name}</strong><p>{[row.selected.dimensions,row.selected.notes,row.selected.supplier].filter(Boolean).join(' · ')||'יש לאמת את המידות והוראות היצרן מול הספק.'}</p>{row.selected.link&&<a href={row.selected.link} target="_blank" rel="noreferrer">קישור למוצר</a>}</li>)}</ul><p>מבקשים הצעת מחיר לביצוע העבודות לפי התכנית המצורפת. נא לכלול פירוט חומרים וזמן עבודה; לאמת מידות בשטח לפני ביצוע. עבודות חשמל יבוצעו בידי בעל רישיון בלבד.</p><button className="cta" type="button" onClick={()=>{document.body.classList.add('pd-print-work');try{window.print()}finally{document.body.classList.remove('pd-print-work')}}}>הדפסה / שמירה כ־PDF</button></div>}
      </section>
      <section className="budget" data-budget>
        <div>
          <div className="ey">YOUR DESIGN BUDGET</div>
          <h2>התקציב שלי</h2>
          <small>לפי בחירת הפריטים</small>
        </div>
        <div className="center">
          <div className="amount" id="total">
            {totals.total > 0 ? <Ils value={totals.total} /> : totals.missing > 0 ? 'טרם נקבע מחיר' : <Ils value={0} />}
          </div>
        </div>
        <button type="button" className="cta" style={{ gridColumn: '1/-1' }} data-open-budget onClick={() => onView('budget')}>
          למחשבון התקציב ←
        </button>
        {totals.missing > 0 && totals.total > 0 && <small style={{ gridColumn: '1/-1' }} data-budget-partial>סיכום חלקי: {totals.missing} פריטים עדיין ללא מחיר.</small>}
        <small style={{ gridColumn: '1/-1' }}>המחירים משוערים. משלוח ועבודות בעלי מקצוע אינם כלולים.</small>
      </section>
    </>
  )
}

function ProductTile({ item, qty, pkgId, checked, onToggle }: { item: ThemeShoppingItem; qty: number; pkgId: string; checked: boolean; onToggle: () => void }) {
  const price = priceOf(item)
  return (
    <div className={`product ${checked ? 'done' : ''}`}>
      <input aria-label={`סימון ${item.name} כנרכש`} type="checkbox" checked={checked} onChange={onToggle} />
      {item.image && item.images?.length ? (
        <ProductGallery images={[item.image, ...item.images]} alt={item.name} />
      ) : item.image ? (
        <img alt={item.name} src={item.image} referrerPolicy="no-referrer" />
      ) : item.swatchHex ? (
        <span className="no-image paint-swatch" role="img" aria-label={`דוגמית צבע: ${item.name}`} data-paint-swatch={item.swatchHex} style={{ background: item.swatchHex }} />
      ) : (
        <span className="no-image" />
      )}
      {item.link ? (
        <a href={trackedLink(item, pkgId)} target="_blank" rel="noopener noreferrer">
          {item.name}
        </a>
      ) : (
        <div>{item.name}</div>
      )}
      {price !== null && price > 0 && (
        <span className="price">
          <Ils value={price * qty} />
        </span>
      )}
    </div>
  )
}

/* ---------- Room notes (saved per room on the account, same data as before the redesign) ---------- */

type NoteTask = { id: string; text: string; done: boolean }
type RoomNotesState = { self: string[]; tasks: NoteTask[]; measures: string[] }
const EMPTY_NOTES: RoomNotesState = {
  self: ['', '', ''],
  tasks: [
    { id: 'shelves', text: '', done: false },
    { id: 'paint', text: '', done: false },
    { id: 'frames', text: '', done: false },
  ],
  measures: ['', '', ''],
}

const NOTE_TABS = [
  { key: 'measures' as const, label: 'מדדתי ושמרתי', desc: 'כל המידות של החדר במקום אחד.', hints: ['רוחב הקיר…', 'גובה התקרה…', 'מידות המיטה…'] },
  { key: 'tasks' as const, label: 'עוד רגע קורה', desc: 'משימות ודברים שנותרו לביצוע.', hints: ['לתלות את המדפים…', 'לצבוע את הקיר…', 'להכין את התאורה…'] },
  { key: 'self' as const, label: 'פתק לעצמי', desc: 'רעיונות ודברים שחשוב לזכור.', hints: ['לבדוק מידות הקיר…', 'להשוות גוונים…', 'לתאם הזמנות…'] },
]

function RoomNotes({ userId, roomKey, previousRoomKey, childName, initialTab, onBackToChecklist }: { userId: string; roomKey: string; previousRoomKey?: string; childName: string; initialTab?: string | null; onBackToChecklist?: () => void }) {
  const legacyKey = `petite-room-notes:${userId}`
  const storageKey = `${legacyKey}:${roomKey}`
  const [tab, setTab] = useState(() => Math.max(0, NOTE_TABS.findIndex((t) => t.key === initialTab)))
  const [notes, setNotes, syncStatus] = useRoomWorkspace<RoomNotesState>(userId, roomKey, 'notes', storageKey, () => {
    try {
      const raw = localStorage.getItem(storageKey) || (previousRoomKey ? localStorage.getItem(`${legacyKey}:${previousRoomKey}`) : null)
      if (!raw) return EMPTY_NOTES
      const parsed = JSON.parse(raw) as RoomNotesState
      return parsed.self && parsed.tasks && parsed.measures ? parsed : EMPTY_NOTES
    } catch {
      return EMPTY_NOTES
    }
  })
  useEffect(() => {
    const add = (e: Event) => {
      const { roomKey: key, line } = (e as CustomEvent<{ roomKey: string; line: string }>).detail
      if (key !== roomKey) return
      setNotes((current) => {
        if (current.self.includes(line)) return current
        const free = current.self.findIndex((x) => !x.trim())
        return { ...current, self: free < 0 ? [...current.self, line] : current.self.map((x, i) => (i === free ? line : x)) }
      })
    }
    window.addEventListener(ROOM_NOTE_EVENT, add)
    return () => window.removeEventListener(ROOM_NOTE_EVENT, add)
  })
  const meta = NOTE_TABS[tab]
  const lines: NoteTask[] =
    meta.key === 'tasks' ? notes.tasks : notes[meta.key].map((text, index) => ({ id: String(index), text, done: false }))
  const write = (next: NoteTask[]) =>
    setNotes((current) =>
      meta.key === 'tasks' ? { ...current, tasks: next } : { ...current, [meta.key]: next.map((line) => line.text) },
    )
  const setLine = (index: number, patch: Partial<NoteTask>) => write(lines.map((line, i) => (i === index ? { ...line, ...patch } : line)))
  const savedNote = syncStatus === 'saved' ? 'נשמרים באזור האישי' : syncStatus === 'local' ? 'נשמרים במכשיר; יסונכרנו כשהחיבור יחזור' : 'טוענים…'
  return (
    <section className="notes" id="my-notes">
      {onBackToChecklist && (
        <button type="button" className="link" data-back-checklist onClick={onBackToChecklist}>
          חזרה לצ׳קליסט →
        </button>
      )}
      <div className="ey">MY ROOM NOTES</div>
      <h2>הפתקים שלי</h2>
      <p>כל הפרטים הקטנים, במקום אחד.</p>
      <div className="notebook">
        <div className="note-tabs" role="tablist">
          {NOTE_TABS.map((item, index) => (
            <button key={item.key} aria-selected={tab === index} role="tab" type="button" onClick={() => setTab(index)}>
              {item.label}
            </button>
          ))}
        </div>
        <fieldset className="note-paper" disabled={syncStatus === 'loading'} style={{ border: 0, minWidth: 0 }}>
          <p id="note-desc">{meta.desc}</p>
          <div id="note-rows">
            {lines.map((line, index) => (
              <div className={`note-row ${line.done ? 'completed' : ''}`} key={`${meta.key}-${line.id}-${index}`}>
                {meta.key === 'tasks' && (
                  <input type="checkbox" aria-label="סימון משימה שהושלמה" checked={line.done} onChange={(event) => setLine(index, { done: event.target.checked })} />
                )}
                <input
                  aria-label={`שורת פתק ${index + 1}`}
                  placeholder={meta.hints[index] || 'כתבו כאן…'}
                  type="text"
                  value={line.text}
                  onChange={(event) => setLine(index, { text: event.target.value })}
                />
                <button aria-label="מחיקת שורה" className="remove-note" type="button" onClick={() => write(lines.filter((_, i) => i !== index))}>
                  ×
                </button>
              </div>
            ))}
          </div>
          <button className="add-note" id="add-note" type="button" onClick={() => write([...lines, { id: `n${Date.now()}`, text: '', done: false }])}>
            הוספת שורה +
          </button>
        </fieldset>
        <small className="note-save">
          {childName ? `הפתקים של ${childName} · ` : ''}
          {savedNote}
        </small>
      </div>
    </section>
  )
}
