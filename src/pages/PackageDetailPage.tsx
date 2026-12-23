import { PlacementDiagram } from '../components/PlacementDiagram'
import { sizedImage } from '../utils/sizedImage'
import type { PlacementPlan } from '../utils/placement'
import { trackedLink } from '../utils/affiliate'
import { isVideoUrl } from '../utils/media'
import { DEFAULT_APPLICATION_GUIDES, guideMatches, useApplicationGuides, videoEmbed } from '../utils/guideVideos'
import { useRoomWorkspace } from '../utils/useRoomWorkspace'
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
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { themeConcept } from '../data/themeConcepts'
import { Header } from '../components/Header'
import { PageLoading } from '../components/PageLoading'
import { ProductGallery } from '../components/ProductGallery'
import { RoomStory } from '../components/RoomStory'
import { MixAndMatch } from '../components/MixAndMatch'
import { RoomVisualizer } from '../components/RoomVisualizer'
import { useAuth } from '../contexts/AuthContext'
import { useData } from '../contexts/DataContext'
import { hasPurchased } from '../utils/auth'
import { CollectionName, Ils } from '../components/v11/V11'
import { formatRoomNames } from '../utils/questionnaire'
import { getAccountRooms, packagePreviewImage, roomKids, roomKey, type RoomKid } from '../utils/rooms'

export function PackageDetailPage() {
  const { packageId } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { user, loading } = useAuth()
  const { packages, getPackageById, getPackageContent, getColorScaleForPreference, getThemeMediaFor, loading: dataLoading } = useData()
  const [zoom, setZoom] = useState<string | null>(null)
  // My Room Story opens from the entry card, or straight from the personal area (#my-room-story).
  const [storyOpen, setStoryOpen] = useState(() => typeof window !== 'undefined' && window.location.hash === '#my-room-story')
  // The page may still be loading its data when it opens from a link, so wait for the section before scrolling to it.
  useEffect(() => {
    if (!storyOpen) return
    let tries = 0
    let timer = 0
    const go = () => {
      const el = document.getElementById('my-room-story')
      if (el) {
        el.scrollIntoView({ behavior: 'auto', block: 'start' })
        // Pictures above it may still be loading and push it down: settle once more unless the visitor scrolled.
        const y = window.scrollY
        timer = window.setTimeout(() => {
          if (Math.abs(window.scrollY - y) < 4) document.getElementById('my-room-story')?.scrollIntoView({ behavior: 'auto', block: 'start' })
        }, 900)
        return
      }
      if (tries++ < 60) timer = window.setTimeout(go, 100)
    }
    timer = window.setTimeout(go, 50)
    return () => window.clearTimeout(timer)
  }, [storyOpen])
  // Coming back to an open story (#my-room-story on the address) also works after a client-side navigation.
  useEffect(() => {
    const onHash = () => { if (window.location.hash === '#my-room-story') setStoryOpen(true) }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const applicationGuides = useApplicationGuides()

  const orderItemId = searchParams.get('item')
  const currentPkg = packageId ? getPackageById(packageId) : undefined
  // Which room this page is for: ?room=<key> from the personal area, otherwise the first room with this package.
  const roomParam = searchParams.get('room')
  const accountRooms = user ? getAccountRooms(user, packages, getPackageById) : []
  const archivedEntry = orderItemId ? user?.children.find((child) => child.orderItemId === orderItemId && child.packageId === packageId) : undefined
  const roomsWithPackage = accountRooms.filter((candidate) => candidate.pkg.id === packageId)
  const room = roomParam ? roomsWithPackage.find((candidate) => candidate.key === roomParam) : roomsWithPackage[0]
  const entry = orderItemId ? archivedEntry : room?.entry ?? user?.children.find(c=>c.packageId===packageId&&!c.archivedAt&&(!roomParam||roomKey(c)===roomParam))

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
  if ((!hasPurchased(user, pkg.id) || (roomParam && !entry) || (exactOrderId && !validOrder)) && !adminPreview) {
    return <Navigate to="/account" replace />
  }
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
  const themeNameEn = details?.englishName || pkg.englishName || themeEnglishName(themeName)
  const scaleName = displayColorScaleName(colorPreference)
  const paletteColors = details?.palette?.length
    ? details.palette.map((hex) => ({ key: hex, hex, label: '', code: '' }))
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
  const firstName = kids[0]?.name?.trim() || ''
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
  const mixProducts = Array.from(
    new Map(
      allItems
        .map((item) => ({ name: item.name, image: (item.image || '').trim() }))
        .filter((item) => /^https?:\/\//.test(item.image))
        .map((item) => [item.image, item] as const),
    ).values(),
  )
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
            {/* V12: the room video plays by itself, muted; otherwise the room picture. */}
            {embed?.kind === 'video' ? (
              <video className="hero" src={embed.src} poster={roomHero || undefined} autoPlay muted loop playsInline controls />
            ) : embed?.kind === 'iframe' ? (
              <iframe className="hero" title="סרטון החדר" src={`${embed.src}${embed.src.includes('?') ? '&' : '?'}autoplay=1&mute=1`} allow="autoplay; fullscreen" allowFullScreen />
            ) : roomHero ? (
              <img alt="הדמיית החדר" className="hero" fetchPriority="high" src={sizedImage(roomHero, 1400, 78)} onClick={() => setZoom(roomHero)} />
            ) : (
              <div className="hero empty-hero">תמונות עיצוב החבילה יתווספו בקרוב</div>
            )}
            {gallery.length > 0 && (
              <div className="gallery">
                {gallery.map((src, index) => (
                  <img key={`${src}-${index}`} alt="מבט מתוך החדר" src={sizedImage(src, 800, 75)} onClick={() => setZoom(src)} />
                ))}
              </div>
            )}
            <CollectionName en={themeNameEn} he={themeName} />
          </section>

          <section className="pd-story-package" data-story-entry>
            <img src="/assets/qa3/story-paint-test.webp" alt="בדיקת גוונים וחומרים" loading="lazy" />
            <div>
              <h2 dir="ltr">My Room Story</h2>
              <p>כל הבחירות והפרטים של החדר, במקום אחד.</p>
              <button type="button" onClick={() => { if (storyOpen) document.getElementById('my-room-story')?.scrollIntoView({ behavior: 'smooth' }); else setStoryOpen(true) }}>
                לסיפור של החדר ←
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

          <section className="mix" id="mix">
            <div className="mixlead textlead">
              <div>
                <div className="ey">MIX &amp; MATCH</div>
                <h2>העיצוב שלנו. הבחירה שלכם.</h2>
                <p>בחרו חלופות לפריטים וקבלו הצצה לחדר המעוצב שלכם.</p>
              </div>
              {mixProducts.length > 0 && (
                <div className="mixstrip">
                  {mixProducts.slice(0, 3).map((product) => (
                    <figure key={product.image}>
                      <img alt={product.name} src={product.image} referrerPolicy="no-referrer" />
                      <figcaption>{product.name}</figcaption>
                    </figure>
                  ))}
                </div>
              )}
            </div>
            <details>
              <summary className="cta primary">לבחירת הפריטים והמחשת העיצוב ←</summary>
              <div className="site-tools">
                <RoomVisualizer
                  packageId={pkg.id}
                  packageImage={packagePreviewImage(content)}
                  roomKey={room?.key ?? orderItemId ?? ''}
                  cardClassName={TOOL_CARD}
                />
                {mixProducts.length > 0 && <MixAndMatch packageId={pkg.id} cardClassName={TOOL_CARD} products={mixProducts} />}
              </div>
              <small className="fine">המחשת AI להשראה בלבד.</small>
            </details>
          </section>

          <RoomBasket
            key={`basket:${user.id}:${roomScope}`}
            userId={user.id}
            roomKey={roomScope}
            legacyKey={`petite-purchased-items:${user.id}:${pkg.id}:${entry?.name ?? childName}`}
            packageId={pkg.id}
            categories={shoppingWithSwatches}
            hero={roomHero}
            placement={details?.placement}
            palette={paletteColors.map(c=>[c.label,c.code,c.hex].filter(Boolean).join(' · '))}
          />

          {conciergeUrl && (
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

          <section className="implementation" id="implementation">
            <div className="ey">THE IMPLEMENTATION GUIDE</div>
            <h2>מהעיצוב למציאות</h2>
            <p>
              המדריכים המקצועיים ליישום העיצוב
              {firstName ? ` של ${firstName}` : ''}.
            </p>
            <details className="guide-index">
              <summary className="cta guide-entry">למדריכי היישום של החדר ←</summary>
              {guides.map((guide) => (
                <a
                  key={guide.id}
                  className="guide"
                  href={guide.body?.trim() ? `/guides/${guide.id}` : '/tips'}
                  onClick={(event) => {
                    event.preventDefault()
                    navigate(guide.body?.trim() ? `/guides/${guide.id}` : '/tips')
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

          <RoomNotes key={`notes:${user.id}:${roomScope}`} userId={user.id} roomKey={roomScope} previousRoomKey={oldRoomScope} childName={firstName} />

          <RoomStory
            key={`story:${user.id}:${storyKey}`}
            open={storyOpen}
            userId={user.id}
            storyKey={storyKey}
            childName={kids.length ? formatRoomNames(kids) : ''}
            roomTitle={title}
            chapter={{ orderItemId: entry?.orderItemId || pkg.id, label: themeName, purchaseDate: entry?.purchaseDate || '' }}
          />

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
        {zoom && (
          <div className="zoom" role="dialog" aria-modal="true" aria-label="תמונה מוגדלת" onClick={() => setZoom(null)}>
            <img alt="" src={sizedImage(zoom, 2000, 85)} />
            <button type="button" onClick={() => setZoom(null)}>
              סגירה
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

const TOOL_CARD = 'rounded-none border border-[#DAD4CB] bg-[#FDFDFD]'

/* ---------- Shopping list and budget (one basket per room, saved on the account) ---------- */

type Choice = { qty?: number; status?: 'owned' | 'bought' | 'removed'; alternative?: number; added?: boolean }
type Choices = Record<string, Choice>

/** A known price, or null when the item has none (never guessed). */
function priceOf(item: ThemeShoppingItem): number | null {
  const value = item.price
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : null
  if (typeof value !== 'string' || !/^\s*(?:₪|ILS|NIS)?\s*\d[\d,]*(?:\.\d+)?\s*(?:₪|ILS|NIS|ש״ח|ש"ח)?\s*$/i.test(value)) return null
  const n = Number(value.replace(/[^\d.]/g, ''))
  return Number.isFinite(n) ? n : null
}

function RoomBasket({
  userId,
  roomKey,
  legacyKey,
  packageId,
  categories,
  hero, palette, placement,
}: {
  userId: string
  roomKey: string
  legacyKey: string
  packageId: string
  categories: ThemePackage['shoppingCategories']
  hero?:string
  palette?:string[]
  placement?:PlacementPlan
}) {
  const cacheKey = `petite-room-basket:${userId}:${roomKey}`
  // Same row ids as the basket saved before the redesign, so saved choices carry over.
  const rows = categories.flatMap((category) =>
    category.items.map((item, index) => ({ id: JSON.stringify([category.category, item.name, index]), category: category.category, item })),
  )
  const [choices, setChoices, syncStatus] = useRoomWorkspace<Choices>(userId, roomKey, 'basket', cacheKey, () => {
    try {
      const saved = localStorage.getItem(cacheKey)
      if (saved) return JSON.parse(saved) as Choices
      const bought = JSON.parse(localStorage.getItem(legacyKey) || '[]') as string[]
      return Object.fromEntries(rows.filter((row) => bought.includes(row.item.name)).map((row) => [row.id, { status: 'bought' as const }]))
    } catch {
      return {}
    }
  })
  const [printWork,setPrintWork]=useState(false)
  const [extra, setExtra] = useState(() => {
    try {
      return Number(localStorage.getItem(`petite-budget:${userId}:${roomKey}`) || 0) || 0
    } catch {
      return 0
    }
  })
  const change = (id: string, patch: Choice) => {
    if (syncStatus === 'loading') return
    setChoices((previous) => ({ ...previous, [id]: { ...previous[id], ...patch } }))
  }
  const originalQty = (item: ThemeShoppingItem) => Math.max(1, Number(item.quantity) || 1)
  const selected = rows.map((row) => {
    const choice = choices[row.id] || {}
    const item = choice.alternative === undefined ? row.item : row.item.alternatives?.[choice.alternative] || row.item
    return { ...row, selected: item, choice, qty: choice.qty ?? originalQty(item) }
  })
  const active = selected.filter((row) => row.choice.status !== 'removed' && (!row.item.complementary || row.choice.added))
  const listed = selected.filter((row) => !row.item.complementary || row.choice.added)
  const bought = active.filter((row) => row.choice.status === 'bought' || row.choice.status === 'owned').length
  // Marking an item as bought does not lower the budget (V12).
  const priced = active.reduce((sum, row) => sum + (priceOf(row.selected) ?? 0) * row.qty, 0)
  const missing = active.filter((row) => priceOf(row.selected) === null).length
  const total = priced + extra
  const saveExtra = (value: number) => {
    setExtra(value)
    try {
      localStorage.setItem(`petite-budget:${userId}:${roomKey}`, String(value))
    } catch {
      /* private mode: keep it for this visit */
    }
  }
  const byCategory = categories
    .map((category) => ({ category: category.category, rows: selected.filter((row) => row.category === category.category) }))
    .filter((group) => group.rows.length > 0)
  const statusNote = syncStatus === 'saved' ? 'נשמר באזור האישי' : syncStatus === 'local' ? 'נשמר במכשיר; יסונכרן כשהחיבור יחזור' : ''

  return (
    <>
      <section className="shopping" id="shopping-area">
        <div className="ey">THE SHOPPING LIST</div>
        <h2>רשימת הקניות שלי</h2>
        <p>כל הפריטים שבחרתם, עם קישורים ישירים לרכישה.</p>
        {active.length > 0 && (
          <small className="progress-note">
            {bought} מתוך {active.length} פריטים נרכשו
          </small>
        )}
        {rows.length === 0 ? (
          <p className="fine">רשימת הקנייה לנושא זה תתווסף בקרוב.</p>
        ) : (
          <fieldset disabled={syncStatus === 'loading'} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
            <div id="shopping">
              {listed
                .filter((row) => row.choice.status !== 'removed')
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
            {(rows.length > 3 || rows.some(r=>r.item.alternatives?.length || r.item.complementary)) && (
              <details className="full-list">
                <summary className="cta">לרשימת הקניות המלאה ←</summary>
                {byCategory.map((group) => (
                  <div className="category" key={group.category}>
                    <h3>{group.category}</h3>
                    <ul>
                      {group.rows.map((row) => {
                        const item = row.selected
                        const price = priceOf(item)
                        const removed = row.choice.status === 'removed'
                        const optional = row.item.complementary && !row.choice.added
                        return (
                          <li key={row.id} className={`product-row ${row.choice.status === 'bought' ? 'done' : ''} ${removed || optional ? 'removed' : ''}`}>
                            <input
                              type="checkbox"
                              aria-label={`סימון ${item.name} כנרכש`}
                              checked={row.choice.status === 'bought'}
                              disabled={removed || optional}
                              onChange={(event) => change(row.id, { status: event.target.checked ? 'bought' : undefined })}
                            />
                            {!item.image && item.swatchHex ? (
                              <span className="thumb paint-swatch" role="img" aria-label={`דוגמית צבע: ${item.name}`} data-paint-swatch={item.swatchHex} style={{ background: item.swatchHex }} />
                            ) : (
                              <ProductGallery images={[item.image, ...(item.images ?? [])]} alt={item.name} className="thumb" />
                            )}
                            <div className="row-copy">
                              <span className="row-name">
                                {item.name}
                                {row.qty > 1 ? ` × ${row.qty}` : ''}
                              </span>
                              {item.notes && <small>{item.notes}</small>}
                              {(item.supplier || item.dimensions) && <small>{[item.supplier, item.dimensions].filter(Boolean).join(' · ')}</small>}
                              {row.item.alternatives && row.item.alternatives.length > 0 && (
                                <label className="alt-choice">
                                  <span>חלופה:</span>
                                  <select
                                    value={row.choice.alternative ?? -1}
                                    onChange={(event) => {
                                      const value = Number(event.target.value)
                                      change(row.id, { alternative: value < 0 ? undefined : value, qty: undefined,status:undefined })
                                    }}
                                  >
                                    <option value={-1}>{row.item.name}</option>
                                    {row.item.alternatives.slice(0, 3).map((alternative, index) => (
                                      <option key={`${alternative.name}-${index}`} value={index}>
                                        {alternative.name}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                              )}
                              <label className="alt-choice"><span>כמות:</span><input type="number" min={1} max={100} aria-label={'כמות '+item.name} value={row.qty} onChange={event=>change(row.id,{qty:Math.max(1,Math.min(100,+event.target.value||1))})}/></label>
                              <span className="row-links">
                                {item.link && (
                                  <a href={trackedLink(item, packageId)} target="_blank" rel="noopener noreferrer" aria-label={`לצפייה באתר: ${item.name}`}>
                                    לצפייה באתר ←
                                  </a>
                                )}
                                {item.backupLink && (
                                  <a href={item.backupLink} target="_blank" rel="noopener noreferrer" className="backup">
                                    קישור חלופי
                                  </a>
                                )}
                                {optional ? (
                                  <button type="button" className="row-action" onClick={() => change(row.id, { added: true })}>
                                    הוספה לרשימה
                                  </button>
                                ) : (
                                  <button type="button" className="row-action" onClick={() => change(row.id, { status: removed ? undefined : 'removed' })}>
                                    {removed ? 'החזרה לרשימה' : 'הסרה מהרשימה'}
                                  </button>
                                )}
                              </span>
                            </div>
                            {price !== null && price > 0 && (
                              <span className="price">
                                <Ils value={price * row.qty} />
                              </span>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                ))}
              </details>
            )}
          </fieldset>
        )}
        <small className="fine" data-affiliate-note>
          חלק מקישורי הרכישה עשויים לכלול שיתופי פעולה, ללא עלות נוספת עבורכם.
          {statusNote && ` · ${statusNote}`}
        </small>
      </section>

      <section className="implementation"><div className="ey">WORK PLAN</div><h2>מסמך לבעל מקצוע</h2><p>רשימת המשימות מתעדכנת בהתאם לבחירות שלכם. ההתקשרות מול בעל המקצוע עצמאית.</p><button className="cta" type="button" onClick={()=>setPrintWork(!printWork)}>{printWork?'סגירה':'פתיחת מסמך ביצוע ←'}</button>
      {printWork&&<div className="pd-work-document"><h3>תכנית ביצוע לחדר · Petite Dreams</h3>{hero&&<img src={hero} alt="הדמיה מאושרת"/>}<p>{palette?.join(' | ')}</p>{placement&&<PlacementDiagram plan={placement} activeNames={active.filter(row=>row.selected===row.item && row.qty===Number(row.item.quantity||1)).map(row=>row.selected.name)}/>}<ul>{active.map(row=><li key={row.id}><strong>{row.qty} × {row.selected.name}</strong><p>{[row.selected.dimensions,row.selected.notes,row.selected.supplier].filter(Boolean).join(' · ')||'יש לאמת את המידות והוראות היצרן מול הספק.'}</p>{row.selected.link&&<a href={row.selected.link} target="_blank" rel="noreferrer">קישור למוצר</a>}</li>)}</ul><p>מבקשים הצעת מחיר לביצוע העבודות לפי התכנית המצורפת. נא לכלול פירוט חומרים וזמן עבודה; לאמת מידות בשטח לפני ביצוע. עבודות חשמל יבוצעו בידי בעל רישיון בלבד.</p><button className="cta" type="button" onClick={()=>{document.body.classList.add('pd-print-work');try{window.print()}finally{document.body.classList.remove('pd-print-work')}}}>הדפסה / שמירה כ־PDF</button></div>}
      </section>
      <section className="budget" data-budget>
        <div>
          <div className="ey">YOUR DESIGN BUDGET</div>
          <h2>התקציב שלי</h2>
          <small>{priced > 0 ? 'סה״כ משוער לפריטים שבחרתם' : 'העלויות שהוספתם לחדר'}</small>
        </div>
        <div className="center">
          <div className="amount" id="total">
            <Ils value={total} />
          </div>
        </div>
        <details style={{ gridColumn: '1/-1' }}>
          <summary className="cta">למחשבון התקציב ←</summary>
          <p>
            פריטים: <Ils value={priced} />
            {missing > 0 ? ` + ${missing} פריטים ללא מחיר` : ''}
          </p>
          <label>
            עלויות נוספות{' '}
            <input
              id="cost"
              min={0}
              type="number"
              inputMode="numeric"
              style={{ width: 90 }}
              value={extra || ''}
              onChange={(event) => saveExtra(Math.max(0, Number(event.target.value) || 0))}
            />{' '}
            ₪
          </label>
        </details>
        <small style={{ gridColumn: '1/-1' }}>המחירים משוערים. משלוח, מיסים והתקנה אינם כלולים אלא אם הוספתם אותם.</small>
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

function RoomNotes({ userId, roomKey, previousRoomKey, childName }: { userId: string; roomKey: string; previousRoomKey?: string; childName: string }) {
  const legacyKey = `petite-room-notes:${userId}`
  const storageKey = `${legacyKey}:${roomKey}`
  const [tab, setTab] = useState(0)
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
    <section className="notes">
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
