import { trackedLink } from '../utils/affiliate'
import { isVideoUrl, MediaView } from '../utils/media'
import { DEFAULT_APPLICATION_GUIDES, useApplicationGuides } from '../utils/guideVideos'
import '../styles/v11/s12.css'
import '../styles/v11/overrides.css'
import { currentThemeName, themeEnglishName } from '../data/packageCatalog'
import { regroupCategories } from '../data/themeProducts'
import { supabase } from '../lib/supabase'
import { displayColorScaleName } from '../data/colorScales'
import { visibleShoppingCategories, type ThemePackage, type ThemeShoppingItem } from '../data/themePackages'
import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { themeConcept } from '../data/themeConcepts'
import { Header } from '../components/Header'
import { PageLoading } from '../components/PageLoading'
import { ProductGallery } from '../components/ProductGallery'
import { MixAndMatch } from '../components/MixAndMatch'
import { RoomVisualizer } from '../components/RoomVisualizer'
import { useAuth } from '../contexts/AuthContext'
import { useData } from '../contexts/DataContext'
import { hasPurchased } from '../utils/auth'
import { CollectionName, Ils } from '../components/v11/V11'
import { formatRoomNames } from '../utils/questionnaire'
import { getAccountRooms, packagePreviewImage, roomKids, type RoomKid } from '../utils/rooms'

function usePurchasedItems(storageKey: string) {
  const [checked, setChecked] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || '[]') as string[]
    } catch {
      return []
    }
  })

  useEffect(() => {
    try {
      setChecked(JSON.parse(localStorage.getItem(storageKey) || '[]') as string[])
    } catch {
      setChecked([])
    }
  }, [storageKey])

  const toggle = (name: string) =>
    setChecked((current) => {
      const next = current.includes(name) ? current.filter((item) => item !== name) : [...current, name]
      localStorage.setItem(storageKey, JSON.stringify(next))
      return next
    })

  return { checked, toggle }
}

export function PackageDetailPage() {
  const { packageId } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { user, loading } = useAuth()
  const { packages, getPackageById, getPackageContent, getColorScaleForPreference, loading: dataLoading } = useData()
  const [zoom, setZoom] = useState<string | null>(null)
  const applicationGuides = useApplicationGuides()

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
  const colorPreference = entry?.colorPreference || searchParams.get('colorPreference') || ''
  const colorScale = getColorScaleForPreference(colorPreference)

  const { checked, toggle } = usePurchasedItems(`petite-purchased-items:${user?.id ?? ''}:${packageId ?? ''}:${entry?.name ?? childName}`)

  if (loading || dataLoading || snapshotLoading) {
    return <PageLoading />
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  if (!pkg) {
    return <Navigate to="/account" replace />
  }

  const justPurchased = searchParams.get('purchased') === 'true'
  // The admin can preview any package as customers see it (?preview=1&wall=paint|covering), without an order.
  const adminPreview = user.isAdmin && searchParams.get('preview') === '1'
  if (!hasPurchased(user, pkg.id) && !justPurchased && !adminPreview) {
    return <Navigate to="/account" replace />
  }

  // The products follow the wall the family chose (paint or decorative covering).
  const liveContent = getPackageContent(pkg.id, {
    wall: (adminPreview && searchParams.get('wall')) || entry?.wallDesignOption || orderWall,
  })
  const content =
    liveContent && snapshot
      ? {
          ...liveContent,
          heroImage: liveContent.heroImage || snapshot.heroImage || '',
          galleryImages: liveContent.galleryImages.length ? liveContent.galleryImages : snapshot.galleryImages?.length ? snapshot.galleryImages : [],
          shoppingCategories: visibleShoppingCategories(regroupCategories(snapshot.shoppingCategories || [])),
        }
      : liveContent

  if (!content) {
    return <PageLoading />
  }

  const title = kids.length > 0 ? `החדר של ${formatRoomNames(kids)}` : pkg.name
  const themeName = entry?.theme ? currentThemeName(entry.theme) : pkg.name
  const scaleName = displayColorScaleName(colorPreference)
  const paletteColors =
    colorScale.colors.length > 0
      ? colorScale.colors.map((color) => ({
          key: `${color.roleLabel}-${color.name}`,
          hex: color.hex,
          label: color.name,
          code: color.code,
        }))
      : pkg.colorPalette.map((hex) => ({ key: hex, hex, label: '', code: '' }))
  const totalItems = content.shoppingCategories.reduce((sum, category) => sum + category.items.length, 0)
  const checkedCount = content.shoppingCategories.reduce((sum, category) => sum + category.items.filter((item) => checked.includes(item.name)).length, 0)

  const roomKey = room?.key ?? orderItemId ?? pkg.id
  const firstName = kids[0]?.name?.trim() || ''
  const gallery = content.galleryImages.filter(Boolean).slice(0, 3)
  const allItems = content.shoppingCategories.flatMap((category) => category.items)
  const mixProducts = Array.from(
    new Map(
      allItems
        .map((item) => ({ name: item.name, image: (item.image || '').trim() }))
        .filter((item) => /^https?:\/\//.test(item.image))
        .map((item) => [item.image, item] as const),
    ).values(),
  )
  const knownPrices = allItems.reduce((sum, item) => sum + priceOf((item as { price?: string }).price), 0)
  const guides = applicationGuides ?? DEFAULT_APPLICATION_GUIDES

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
            {content.heroImage ? (
              <MediaView src={content.heroImage} alt="הדמיית החדר" className="hero" />
            ) : (
              <div className="hero empty-hero">תמונות עיצוב החבילה יתווספו בקרוב</div>
            )}
            {gallery.length > 0 && (
              <div className="gallery">
                {gallery.map((src, index) =>
                  isVideoUrl(src) ? (
                    <MediaView key={`${src}-${index}`} src={src} alt="מבט מתוך החדר" />
                  ) : (
                    <img key={`${src}-${index}`} alt="מבט מתוך החדר" src={src} onClick={() => setZoom(src)} />
                  ),
                )}
              </div>
            )}
            <CollectionName en={themeEnglishName(themeName)} he={themeName} />
          </section>

          <section className="stone center">
            <div className="ey">THE DESIGN CONCEPT</div>
            <h2>קונספט העיצוב</h2>
            <p className="concept">{themeConcept({ themeName: entry?.theme || '', packageId: pkg.id }, pkg.description)}</p>
            <div className="swatches" aria-label="פלטת גוונים">
              {paletteColors.slice(0, 5).map((color) => (
                <i key={color.key} title={[color.label, color.code].filter(Boolean).join(' · ')} style={{ background: color.hex }} />
              ))}
            </div>
            {scaleName && <small>{scaleName}</small>}
          </section>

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

          <section className="shopping" id="shopping-area">
            <div className="ey">THE SHOPPING LIST</div>
            <h2>רשימת הקניות שלי</h2>
            <p>כל הפריטים שבחרתם, עם קישורים ישירים לרכישה.</p>
            {totalItems > 0 && (
              <small className="progress-note">
                {checkedCount} מתוך {totalItems} פריטים נרכשו
              </small>
            )}
            {allItems.length === 0 ? (
              <p className="fine">רשימת הקנייה לנושא זה תתווסף בקרוב.</p>
            ) : (
              <>
                <div id="shopping">
                  {allItems.slice(0, 3).map((item) => (
                    <ProductTile key={item.name} item={item} pkgId={pkg.id} checked={checked.includes(item.name)} onToggle={() => toggle(item.name)} />
                  ))}
                </div>
                {allItems.length > 3 && (
                  <details className="full-list">
                    <summary className="cta">לרשימת הקניות המלאה ←</summary>
                    {content.shoppingCategories.map((category) => (
                      <div className="category" key={category.category}>
                        <h3>{category.category}</h3>
                        <ul>
                          {category.items.map((item) => {
                            const isChecked = checked.includes(item.name)
                            const price = priceOf((item as { price?: string }).price)
                            return (
                              <li key={item.name} className={`product-row ${isChecked ? 'done' : ''}`}>
                                <input type="checkbox" aria-label={`סימון ${item.name} כנרכש`} checked={isChecked} onChange={() => toggle(item.name)} />
                                <ProductGallery images={[item.image, ...(item.images ?? [])]} alt={item.name} className="thumb" />
                                <div className="row-copy">
                                  <span className="row-name">{item.name}</span>
                                  {item.notes && <small>{item.notes}</small>}
                                  <span className="row-links">
                                    {item.link && (
                                      <a href={trackedLink(item, pkg.id)} target="_blank" rel="noopener noreferrer" aria-label={`לצפייה באתר: ${item.name}`}>
                                        לצפייה באתר ←
                                      </a>
                                    )}
                                    {item.backupLink && (
                                      <a href={item.backupLink} target="_blank" rel="noopener noreferrer" className="backup">
                                        קישור חלופי
                                      </a>
                                    )}
                                  </span>
                                </div>
                                {price > 0 && (
                                  <span className="price">
                                    <Ils value={price} />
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
              </>
            )}
            <small className="fine" data-affiliate-note>
              חלק מקישורי הרכישה עשויים לכלול שיתופי פעולה, ללא עלות נוספת עבורכם.
            </small>
          </section>

          <Budget storageKey={`petite-budget:${user.id}:${roomKey}`} knownPrices={knownPrices} />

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

          <RoomNotes storageKey={`petite-room-notes:${user.id}:${roomKey}`} childName={firstName} />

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
            <img alt="" src={zoom} />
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

function priceOf(raw?: string) {
  const value = Number(String(raw ?? '').replace(/[^\d.]/g, ''))
  return Number.isFinite(value) ? value : 0
}

function ProductTile({ item, pkgId, checked, onToggle }: { item: ThemeShoppingItem; pkgId: string; checked: boolean; onToggle: () => void }) {
  const price = priceOf((item as { price?: string }).price)
  return (
    <div className={`product ${checked ? 'done' : ''}`}>
      <input aria-label={`סימון ${item.name} כנרכש`} type="checkbox" checked={checked} onChange={onToggle} />
      {item.image && item.images?.length ? (
        <ProductGallery images={[item.image, ...item.images]} alt={item.name} />
      ) : item.image ? (
        <img alt={item.name} src={item.image} referrerPolicy="no-referrer" />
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
      {price > 0 && (
                                  <span className="price">
                                    <Ils value={price} />
                                  </span>
                                )}
    </div>
  )
}

/** The family's own budget for the room: known item prices plus the costs they add (kept on this device). */
function Budget({ storageKey, knownPrices }: { storageKey: string; knownPrices: number }) {
  const [extra, setExtra] = useState(() => {
    try {
      return Number(localStorage.getItem(storageKey) || 0) || 0
    } catch {
      return 0
    }
  })
  const update = (value: number) => {
    setExtra(value)
    try {
      localStorage.setItem(storageKey, String(value))
    } catch {
      /* private mode: keep it for this visit */
    }
  }
  const total = knownPrices + extra
  return (
    <section className="budget" data-budget>
      <div>
        <div className="ey">YOUR DESIGN BUDGET</div>
        <h2>התקציב שלי</h2>
        <small>{knownPrices > 0 ? 'סה״כ משוער לפריטים' : 'העלויות שהוספתם לחדר'}</small>
      </div>
      <div className="center">
        <div className="amount" id="total">
          <Ils value={total} />
        </div>
      </div>
      <details style={{ gridColumn: '1/-1' }}>
        <summary className="cta">למחשבון התקציב ←</summary>
        <label>
          עלויות נוספות{' '}
          <input
            id="cost"
            min={0}
            type="number"
            inputMode="numeric"
            style={{ width: 90 }}
            value={extra || ''}
            onChange={(event) => update(Math.max(0, Number(event.target.value) || 0))}
          />{' '}
          ₪
        </label>
      </details>
      <small style={{ gridColumn: '1/-1' }}>המחירים משוערים. משלוח, מיסים והתקנה אינם כלולים אלא אם הוספתם אותם.</small>
    </section>
  )
}

const NOTE_TABS = [
  {
    label: 'מדדתי ושמרתי',
    desc: 'כל המידות של החדר במקום אחד.',
    hints: ['רוחב הקיר…', 'גובה התקרה…', 'מידות המיטה…'],
    tasks: false,
  },
  {
    label: 'עוד רגע קורה',
    desc: 'משימות ודברים שנותרו לביצוע.',
    hints: ['לתלות את המדפים…', 'לצבוע את הקיר…', 'להזמין תאורה…'],
    tasks: true,
  },
  {
    label: 'פתק לעצמי',
    desc: 'רעיונות ודברים שחשוב לזכור.',
    hints: ['רעיון או תזכורת…', 'משהו שחשוב לבדוק…', ''],
    tasks: false,
  },
]

type NoteLine = { text: string; done: boolean }

/** Three notebooks for the room, kept on this device (saved per room). */
function RoomNotes({ storageKey, childName }: { storageKey: string; childName: string }) {
  const [tab, setTab] = useState(0)
  const [lists, setLists] = useState<NoteLine[][]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || 'null')
      if (Array.isArray(saved) && saved.length === 3) return saved as NoteLine[][]
    } catch {
      /* start empty */
    }
    return [[], [], []]
  })
  const save = (next: NoteLine[][]) => {
    setLists(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {
      /* private mode */
    }
  }
  const rows = [...lists[tab]]
  while (rows.length < 3) rows.push({ text: '', done: false })
  const setRow = (index: number, line: NoteLine) => {
    const next = lists.map((list) => [...list])
    const current = [...rows]
    current[index] = line
    next[tab] = current
    save(next)
  }
  const removeRow = (index: number) => {
    const next = lists.map((list) => [...list])
    next[tab] = rows.filter((_, i) => i !== index)
    save(next)
  }
  const meta = NOTE_TABS[tab]
  return (
    <section className="notes">
      <div className="ey">MY ROOM NOTES</div>
      <h2>הפתקים שלי</h2>
      <p>כל הפרטים הקטנים, במקום אחד.</p>
      <div className="notebook">
        <div className="note-tabs" role="tablist">
          {NOTE_TABS.map((item, index) => (
            <button key={item.label} aria-selected={tab === index} role="tab" type="button" onClick={() => setTab(index)}>
              {item.label}
            </button>
          ))}
        </div>
        <div className="note-paper">
          <p id="note-desc">{meta.desc}</p>
          <div id="note-rows">
            {rows.map((line, index) => (
              <div className={`note-row ${line.done ? 'completed' : ''}`} key={`${tab}-${index}`}>
                {meta.tasks && (
                  <input
                    type="checkbox"
                    aria-label="סימון משימה שהושלמה"
                    checked={line.done}
                    onChange={(event) => setRow(index, { ...line, done: event.target.checked })}
                  />
                )}
                <input
                  aria-label={`שורת פתק ${index + 1}`}
                  placeholder={meta.hints[index] || 'כתבו כאן…'}
                  type="text"
                  value={line.text}
                  onChange={(event) => setRow(index, { ...line, text: event.target.value })}
                />
                <button aria-label="מחיקת שורה" className="remove-note" type="button" onClick={() => removeRow(index)}>
                  ×
                </button>
              </div>
            ))}
          </div>
          <button
            className="add-note"
            id="add-note"
            type="button"
            onClick={() => save(lists.map((list, i) => (i === tab ? [...rows, { text: '', done: false }] : list)))}
          >
            הוספת שורה +
          </button>
        </div>
        <small className="note-save">{childName ? `הפתקים של ${childName} · ` : ''}נשמרים במכשיר הזה</small>
      </div>
    </section>
  )
}
