import type { ThemePackage } from '../data/themePackages'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { OrderRoomRequest } from '../contexts/AuthContext'
import { apiFetch, ApiError } from '../utils/backend'
import { keepGift } from '../components/GiftBanner'
import { getActiveReferral, getPendingVoucher, getPendingFriendCode, setPendingFriendCode, peekQuestionnaireSessionId, setPendingVoucher, trackQuestionnaire } from '../utils/tracking'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { TERMS_CONSENT, designModelConsent, useConsultConfig } from '../utils/consultConfig'
import { MeetElla } from '../components/MeetElla'
import { BigIls, CollectionName, Ils, TextSignature } from '../components/v11/V11'
import { useRoomTeaser, type RoomTeaser } from '../components/v11/teaser'
import { CollectionTeaser } from '../components/v11/CollectionTeaser'
import { readPreviewLock } from '../utils/previewLock'
import { currentThemeName, themeEnglishName, type CatalogGender } from '../data/packageCatalog'
import '../styles/v11/s07.css'
import '../styles/v11/s08.css'
import '../styles/v11/s09.css'
import '../styles/v11/s10.css'
import '../styles/v11/overrides.css'
import { orderRef } from '../utils/orderRef'
import '../styles/renewal.css'
import { isRenewalOrder, rememberedBirthDate } from '../utils/rooms'
import { Header } from '../components/Header'
import { PageLoading } from '../components/PageLoading'
import { useAuth } from '../contexts/AuthContext'
import { useData } from '../contexts/DataContext'
import {
  formatRoomNames,
  parseRoomsParam,
  INSTALLMENT_COUNT,
  INSTALLMENTS_NOTE,
  ROOM_PACKAGE_PRICE,
  EXTRA_ROOM_DISCOUNT_PERCENT,
  RETURNING_ROOM_DISCOUNT_PERCENT,
  UPGRADE_DISCOUNT_PERCENT,
  amountText,
  installmentAmount,
  roomDesignProfile,
  roomOrderMeta,
  roomPackagePrice,
  getAgeGroupIdForAge,
  type QuestionnaireChild,
} from '../utils/questionnaire'


function formatCardNumber(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 16)
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ').trim()
}

function formatExpiry(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 4)
  if (digits.length <= 2) return digits
  return `${digits.slice(0, 2)}/${digits.slice(2)}`
}

/** Shekel amount with a thousands separator, as in the design (₪1,716). */
const ils = (value: number | string) => `₪${amountText(Number(value))}`

/** A discount as plain text, shown left to right: "−54 ₪". */
const minusIls = (value: number) => `−${Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 })} ₪`

/** An Israeli mobile number (05X-XXXXXXX, also written with +972); the server checks it again. */
function validPhone(value: string) {
  const compact = value.replace(/[\s\-().]/g, '')
  if (!/^\+?\d+$/.test(compact)) return false
  let digits = compact.replace(/^\+/, '')
  if (digits.startsWith('972')) digits = `0${digits.slice(3).replace(/^0/, '')}`
  return /^05\d{8}$/.test(digits)
}

interface CheckoutQuote {
  roomPrice: number
  lines: { index: number; listPrice: number; discountType: string; discountAmount: number; price: number; paidByVoucher: boolean }[]
  subtotal: number
  discountTotal: number
  total: number
  couponApplied: boolean
  couponSavings: number
  voucherPackagesUsed: number
  coupon: { code: string; discountPercent: number; friend?: boolean } | null
  couponError: { code: string; message: string } | null
  voucher: { code: string; studio?: boolean; packagesRemaining: number; packagesCount: number } | null
  voucherError: { code: string; message: string } | null
}

type Step = 1 | 2 | 3

const STEPS: { id: Step; label: string }[] = [
  { id: 1, label: 'פרטי קשר' },
  { id: 2, label: 'פרטי תשלום' },
  { id: 3, label: 'סיכום ואישור' },
]






/** "m•••@example.com" / "05•-••••123": enough to recognise the details, not to read them. */
const maskEmail = (email: string) => email.replace(/^(.)[^@]*/, '$1•••')
const maskPhone = (phone: string) => {
  const digits = phone.replace(/\D/g, '').replace(/^972/, '0')
  return digits.length < 9 ? '' : `${digits.slice(0, 2)}•-••••${digits.slice(-3)}`
}

/** Price of one package on the summary: strike-through list price and a discount pill when discounted. */
function LinePrice({
  line,
  studio,
}: {
  studio?: boolean
  line?: { listPrice: number; discountType: string; discountAmount: number; price: number; paidByVoucher: boolean }
}) {
  if (!line) return <span className="shrink-0 text-[16px] font-semibold text-[#2F2A26]">מחשבים…</span>
  const discounted = line.discountAmount > 0
  const percent = line.listPrice ? Math.round((line.discountAmount / line.listPrice) * 100) : 0
  return (
    <span className="flex shrink-0 flex-col items-end gap-0.5">
      {discounted && <span className="text-[12px] text-[#9A9088] line-through">{ils(line.listPrice)}</span>}
      <span className="text-[16px] font-semibold text-[#2F2A26]">{ils(line.price)}</span>
      {discounted && (
        <span className="bg-[#EEF1E6] px-2 py-0.5 text-[11px] font-medium text-[#5C6B4A]">
          {line.paidByVoucher ? (studio ? 'מתנה מטעם הסטודיו' : 'שובר מתנה') : `${percent}% הנחה`}
        </span>
      )}
    </span>
  )
}


/** The same press of the button keeps the same id also after a refresh, so an order that went through is not made twice. */
const REQUEST_KEY = 'pd_order_request'
function orderRequestId(order: string) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(REQUEST_KEY) || 'null')
    if (saved?.order === order) return saved.id as string
    const id = crypto.randomUUID()
    sessionStorage.setItem(REQUEST_KEY, JSON.stringify({ order, id }))
    return id
  } catch {
    return crypto.randomUUID()
  }
}
function clearOrderRequestId() {
  try {
    sessionStorage.removeItem(REQUEST_KEY)
  } catch {
    // private mode
  }
}

const giftCoversText = (used: number) => (used === 1 ? 'המתנה מכסה חבילת עיצוב אחת בהזמנה הזו.' : `המתנה מכסה ${used} חבילות עיצוב בהזמנה הזו.`)
const giftExtraText = (used: number, extra: number) =>
  `${giftCoversText(used)} ${extra === 1 ? 'בחרתם חדר אחד נוסף, מעבר למתנה.' : `בחרתם ${extra} חדרים נוספים, מעבר למתנה.`}`

/** What the voucher pays for in this order, and what is left on it afterwards (only when something is left). */
function voucherCoverText(used: number, remainingBefore: number) {
  const covers = giftCoversText(used)
  const left = remainingBefore - used
  if (left <= 0) return covers
  return `${covers} ${left === 1 ? 'תישאר בו חבילה אחת' : `יישארו בו ${left} חבילות`} למימוש בהמשך.`
}

export function CheckoutPage() {
  const { packageId } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { user, loading, submitOrder } = useAuth()
  const { getPackageById, getPackageContent, findMatchingPackages, loading: dataLoading } = useData()
  /** The package as bought: its products for the chosen wall type (the server uses its own copy when it has one). */
  const snapshotFor = (pkg: ThemePackage, wall: string) => ({
    ...pkg,
    shoppingCategories: getPackageContent(pkg.id, { wall })?.shoppingCategories ?? pkg.shoppingCategories,
    // The list above already includes the age-wide products.
    ageSharedMerged: true,
  })

  const rooms = parseRoomsParam(searchParams.get('rooms'))
  const lockId = searchParams.get('previewLock')
  const previewLock = useMemo(() => readPreviewLock(lockId), [lockId])

  const legacyChildren: QuestionnaireChild[] = (() => {
    const raw = searchParams.get('additionalChildren')
    if (!raw) return []
    try {
      return JSON.parse(raw) as QuestionnaireChild[]
    } catch {
      return []
    }
  })()

  const roomProfiles = rooms
    ? rooms.map((room) => {
        const profile = roomDesignProfile(room)
        return {
          name: formatRoomNames(room.children),
          age: profile.age,
          gender: profile.gender,
          theme: room.theme,
          colorPreference: room.colorPreference,
          wallDesignOption: room.wallDesignOption,
        }
      })
    : null

  const primary = roomProfiles?.[0]
  const childName = primary?.name || searchParams.get('childName') || ''
  const childAge = primary?.age ?? parseInt(searchParams.get('childAge') || '0', 10)
  const childGender = primary?.gender || searchParams.get('gender') || ''
  const childTheme = primary?.theme || searchParams.get('theme') || ''
  const childColorPreference = primary?.colorPreference || searchParams.get('colorPreference') || ''

  const additionalChildren: QuestionnaireChild[] = roomProfiles
    ? roomProfiles.slice(1).map((room) => ({
        name: room.name,
        age: room.age,
        gender: room.gender,
        theme: room.theme,
        colorPreference: room.colorPreference,
        wallDesignOption: room.wallDesignOption,
      }))
    : legacyChildren

  const mainPkg = useMemo(() => {
    if (previewLock) return previewLock.selections[0]?.pkg
    if (packageId && rooms) { const fromId = getPackageById(packageId); if (fromId) return fromId }
    if (packageId && !rooms) {
      const fromId = getPackageById(packageId)
      if (fromId) return fromId
    }
    if (childGender && childAge && childTheme) {
      return findMatchingPackages(childGender as 'boy' | 'girl' | 'unisex', childAge, childTheme, childColorPreference)[0]
    }
    if (packageId) return getPackageById(packageId)
    return undefined
  }, [previewLock, packageId, rooms, getPackageById, findMatchingPackages, childGender, childAge, childTheme, childColorPreference])

  const siblingOrders = useMemo(
    () =>
      additionalChildren.map((child, index) => {
        const matched = previewLock?.selections[index + 1]?.pkg ?? (findMatchingPackages(child.gender, child.age, child.theme, child.colorPreference)[0] || mainPkg)
        return {
          child,
          pkg: matched!,
          price: roomPackagePrice(ROOM_PACKAGE_PRICE, index + 1),
        }
      }),
    [additionalChildren, findMatchingPackages, mainPkg, previewLock],
  )

  const [step, setStep] = useState<Step>(1)
  const [completed, setCompleted] = useState<{ orderNumber: number; packages: number; gift: boolean } | null>(null)
  const [phone, setPhone] = useState('')
  const marketingOptIn = false
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const fullName = `${firstName.trim()} ${lastName.trim()}`.trim()
  // Pre-fill a real name from the profile (the default profile name is just the email prefix).
  useEffect(() => {
    if (!user?.name || user.name === user.email.split('@')[0]) return
    const [first, ...rest] = user.name.trim().split(/\s+/)
    setFirstName((current) => current || first || '')
    setLastName((current) => current || rest.join(' '))
  }, [user])
  const [contactError, setContactError] = useState('')
  // A family that already bought: the details of its last order come from the server (only its own), so there is no separate contact step.
  // Decided once, when the account loads: a first purchase completed here must not turn into the returning flow.
  const [memberId, setMemberId] = useState<string | null>(null)
  if (user && memberId === null) setMemberId(user.children.length > 0 ? user.id : '')
  const [savedContact, setSavedContact] = useState<{ name: string; phone: string } | null>(null)
  const [contactChecked, setContactChecked] = useState(false)
  useEffect(() => {
    if (!memberId) return
    let cancelled = false
    apiFetch<{ name?: string; phone?: string }>('/api/checkout/contact')
      .then((saved) => {
        if (cancelled || !saved?.phone || !validPhone(saved.phone)) return
        setSavedContact({ name: saved.name || '', phone: saved.phone })
        setPhone((current) => current || saved.phone || '')
        const [first, ...rest] = (saved.name || '').trim().split(/\s+/)
        if (first && rest.length) {
          setFirstName(first)
          setLastName(rest.join(' '))
        }
      })
      .catch(() => undefined)
      .finally(() => !cancelled && setContactChecked(true))
    return () => {
      cancelled = true
    }
  }, [memberId])
  const [previousDesigns, setPreviousDesigns] = useState<string[]>([])
  const [cardNumber, setCardNumber] = useState('')
  const [expiry, setExpiry] = useState('')
  const [cvv, setCvv] = useState('')
  const [acceptDesignModel, setAcceptDesignModel] = useState(false)
  const [acceptTerms, setAcceptTerms] = useState(false)
  // The first confirmation follows the consult switch in the admin; the approved wording is saved with the order.
  const consult = useConsultConfig()
  const designModelText = designModelConsent(consult?.enabled === true)
  const [termsError, setTermsError] = useState('')
  const [acceptExtraRooms, setAcceptExtraRooms] = useState(false)
  const [processing, setProcessing] = useState(false)
  const sending = useRef(false)
  const [paymentOption, setPaymentOption] = useState<'full' | 'installments'>('installments')
  const [couponInput, setCouponInput] = useState(() => getPendingFriendCode() || '')
  const [couponCode, setCouponCode] = useState(() => getPendingFriendCode() || '')
  const [voucherInput, setVoucherInput] = useState(() => getPendingVoucher() || '')
  const [voucherCode, setVoucherCode] = useState(() => getPendingVoucher() || '')
  const [quote, setQuote] = useState<CheckoutQuote | null>(null)
  const [quoteLoading, setQuoteLoading] = useState(false)
  const [quoteFailed, setQuoteFailed] = useState(false)
  const [quoteRound, setQuoteRound] = useState(0)
  const roomCount = 1 + additionalChildren.length
  const renewal = isRenewalOrder(rooms, user)
  /** A family that already has a room with us: no "welcome to the club" wording. */
  const member = Boolean(memberId)
  /** Saved details: payment and summary only (approved update screens 10–12). */
  const shortFlow = renewal || Boolean(savedContact)
  const roomIdsKey = (rooms ?? []).map((room) => room.roomId ?? '').join(',')

  useEffect(() => {
    trackQuestionnaire('cart')
  }, [])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [step, completed])

  useEffect(() => {
    let cancelled = false
    setQuoteLoading(true)
    setQuoteFailed(false)
    setQuote(null)
    apiFetch<CheckoutQuote>('/api/checkout/quote', {
      body: {
        roomCount,
        roomIds: roomIdsKey ? roomIdsKey.split(',') : undefined,
        couponCode: couponCode || undefined,
        voucherCode: voucherCode || undefined,
      },
    })
      .then((result) => {
        if (cancelled) return
        setQuote(result)
        // A gift that can no longer be redeemed is not offered again on the next visit.
        // A shared friend code that does not fit this buyer (not a first purchase, or the member's own) steps aside quietly.
        if (result.couponError && couponCode === getPendingFriendCode()) {
          setPendingFriendCode(null)
          setCouponCode('')
          setCouponInput('')
        }
        if (result.voucherError && result.voucherError.code !== 'personal' && voucherCode === getPendingVoucher()) setPendingVoucher(null)
      })
      .catch(() => {
        if (!cancelled) {
          setQuote(null)
          setQuoteFailed(true)
        }
      })
      .finally(() => {
        if (!cancelled) setQuoteLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [roomCount, roomIdsKey, couponCode, voucherCode, quoteRound])

  useEffect(() => {
    if (!loading && !user) {
      sessionStorage.setItem('intended_package', packageId || '')
      sessionStorage.setItem('intended_checkout_query', searchParams.toString())
    }
  }, [user, loading, packageId, searchParams])

  if (loading || dataLoading || (memberId && !contactChecked)) return <PageLoading />
  if (!user) return <Navigate to="/login" replace />

  if (!mainPkg || (lockId && (!previewLock || previewLock.selections.length !== roomCount || previewLock.selections[0]?.pkg.id !== packageId))) {
    const previewParams = new URLSearchParams()
    if (childName) previewParams.set('childName', childName)
    if (childGender) previewParams.set('gender', childGender)
    if (childAge) previewParams.set('age', childAge.toString())
    if (childTheme) previewParams.set('theme', childTheme)
    if (childColorPreference) previewParams.set('colorPreference', childColorPreference)
    const roomsParam = searchParams.get('rooms')
    if (roomsParam) previewParams.set('rooms', roomsParam)
    const extraChildren = searchParams.get('additionalChildren')
    if (extraChildren) previewParams.set('additionalChildren', extraChildren)
    return <Navigate to={`/preview/recommended?${previewParams.toString()}`} replace />
  }

  /** Rooms the gift does not cover: bought only after the customer says so. */
  const giftUsed = quote?.voucherPackagesUsed ?? 0
  const roomsToPay = giftUsed > 0 && quote && quote.total > 0 ? quote.lines.filter((line) => !line.paidByVoucher).length : 0
  const priceReady = Boolean(quote)
  const total = quote?.total ?? 0
  const paidInFull = Boolean(quote && quote.total === 0)
  const monthlyPayment = installmentAmount(total)
  const priceText = (value: number) => (priceReady ? ilsAfter(value) : 'מחשבים את המחיר…')
  const installmentsText =
    !paidInFull && paymentOption === 'installments' ? `${INSTALLMENT_COUNT} תשלומים של ${ils(monthlyPayment)}` : ''

  const couponError = couponCode ? quote?.couponError?.message : undefined
  const voucherError = voucherCode ? quote?.voucherError?.message : undefined

  const discountRows: { label: string; value: string }[] = []
  if (quote) {
    const discountOf = (type: string) =>
      quote.lines.filter((line) => line.discountType === type).reduce((sum, line) => sum + line.discountAmount, 0)
    const siblingDiscount = discountOf('sibling')
    if (siblingDiscount > 0) discountRows.push({ label: `הנחת חדר נוסף (${EXTRA_ROOM_DISCOUNT_PERCENT}%)`, value: minusIls(siblingDiscount) })
    const upgradeDiscount = discountOf('upgrade')
    if (upgradeDiscount > 0) discountRows.push({ label: `הנחה לחידוש חדר קיים (${UPGRADE_DISCOUNT_PERCENT}%)`, value: minusIls(upgradeDiscount) })
    const returningDiscount = discountOf('returning')
    if (returningDiscount > 0) discountRows.push({ label: `הטבת חדר נוסף (${RETURNING_ROOM_DISCOUNT_PERCENT}%)`, value: minusIls(returningDiscount) })
    if (quote.couponApplied && quote.coupon) {
      discountRows.push({ label: `${quote.coupon.friend ? 'הטבת Petite Friends' : 'הנחת קופון'} (${quote.coupon.discountPercent}%)`, value: minusIls(quote.couponSavings) })
    }
    const friendReward = discountOf('friend_reward')
    if (friendReward > 0) discountRows.push({ label: `הטבת Petite Friends (${FRIEND_REWARD_PERCENT}%)`, value: minusIls(friendReward) })
    const voucherDiscount = quote.lines
      .filter((line) => line.paidByVoucher)
      .reduce((sum, line) => sum + line.discountAmount, 0)
    if (voucherDiscount > 0) discountRows.push({ label: quote.voucher?.studio ? 'מתנה מטעם הסטודיו' : 'שובר מתנה', value: minusIls(voucherDiscount) })
  }

  const orderLines = [
    { name: childName, gender: childGender as CatalogGender, age: childAge, theme: childTheme, colorPreference: childColorPreference, wall: primary?.wallDesignOption ?? searchParams.get('wallDesignOption') ?? '', pkg: mainPkg, frozenTeaser: previewLock?.selections[0]?.teaser },
    ...siblingOrders.map((order, index) => ({
      frozenTeaser: previewLock?.selections[index + 1]?.teaser,
      name: order.child.name,
      gender: order.child.gender as CatalogGender,
      age: order.child.age,
      theme: order.child.theme,
      colorPreference: order.child.colorPreference,
      wall: order.child.wallDesignOption ?? '',
      pkg: order.pkg,
    })),
  ]

  const contactProblem = !firstName.trim() || !lastName.trim() ? 'יש להזין שם מלא' : !validPhone(phone) ? 'יש להזין מספר טלפון נייד ישראלי תקין (לדוגמה 050-1234567)' : ''
  const goToPayment = () => {
    if (!firstName.trim()) {
      setContactError('יש להזין שם פרטי')
      return
    }
    if (!lastName.trim()) {
      setContactError('יש להזין שם משפחה')
      return
    }
    if (!validPhone(phone)) {
      setContactError('יש להזין מספר טלפון נייד ישראלי תקין (לדוגמה 050-1234567)')
      return
    }
    setContactError('')
    setStep(2)
  }

  const handleSubmit = async () => {
    // One press is one order, also with a double tap.
    if (sending.current) return
    if (!quote) {
      setTermsError('המחיר עדיין לא חושב. נסו שוב בעוד רגע.')
      return
    }
    if (roomsToPay > 0 && !acceptExtraRooms) {
      setTermsError('יש לאשר את הרכישה של החדרים הנוספים, או לחזור ולהשאיר רק את החדרים שהמתנה מכסה')
      return
    }
    if (!acceptDesignModel || !acceptTerms) {
      setTermsError('יש לסמן את שני האישורים כדי להשלים את ההזמנה')
      return
    }
    setTermsError('')
    sending.current = true
    setProcessing(true)
    // The designs being replaced, before the refreshed profile moves them to the archive.
    if (renewal && rooms) {
      setPreviousDesigns(
        rooms.flatMap((room) => {
          const now = user.children.find((child) => child.roomId === room.roomId && !child.archivedAt)
          const theme = now?.theme || (now ? getPackageById(now.packageId)?.name : '') || ''
          return theme ? [themeEnglishName(currentThemeName(theme)) || currentThemeName(theme)] : []
        }),
      )
    }

    try {
      const orderRooms: OrderRoomRequest[] = rooms
        ? rooms.map((room, index) => {
            const pkg = index === 0 ? mainPkg : siblingOrders[index - 1]?.pkg || mainPkg
            return {
              roomId: room.roomId,
              displayName: formatRoomNames(room.children),
              children: room.children.map((child) => ({ name: child.name, age: child.age, gender: child.gender, ...rememberedBirthDate(child.name, child.age) })),
              ...roomOrderMeta(room),
              ageChoice: room.ageChoice,
              packageId: pkg.id,
              packageName: pkg.name,
              packageSnapshot: previewLock ? undefined : snapshotFor(pkg, room.wallDesignOption),
              theme: room.theme,
              colorPreference: room.colorPreference,
              wallDesignOption: room.wallDesignOption,
            }
          })
        : [
            { name: childName, age: childAge, gender: childGender, theme: childTheme, colorPreference: childColorPreference, wallDesignOption: searchParams.get('wallDesignOption') || '', pkg: mainPkg },
            ...siblingOrders.map((order) => ({ ...order.child, pkg: order.pkg })),
          ].map((entry) => ({
            displayName: entry.name,
            children: [{ name: entry.name, age: entry.age, gender: entry.gender }],
            designGender: entry.gender,
            designAge: entry.age,
            ageChoice: null,
            ageGroup: getAgeGroupIdForAge(entry.age),
            ageTrack: 'child' as const,
            packageId: entry.pkg.id,
            packageName: entry.pkg.name,
            packageSnapshot: previewLock ? undefined : snapshotFor(entry.pkg, entry.wallDesignOption),
            theme: entry.theme,
            colorPreference: entry.colorPreference,
            wallDesignOption: entry.wallDesignOption,
          }))

      const result = await submitOrder({
        requestId: orderRequestId(`${packageId}?${searchParams.toString()}`),
        // What the customer saw and approved. A gift that covers less by now, or a changed price, comes back as a message.
        acceptedTotal: quote ? quote.total : undefined,
        rooms: orderRooms,
        previewLock: previewLock?.token,
        // Sent also when the price preview did not load: the server decides, so a gift is never skipped and charged in full.
        couponCode: couponCode && !quote?.couponError ? couponCode : undefined,
        voucherCode: voucherCode && !quote?.voucherError ? voucherCode : undefined,
        referral: getActiveReferral(),
        paymentOption,
        sessionId: peekQuestionnaireSessionId(),
        phone: phone.trim(),
        marketingOptIn,
        fullName: fullName.trim(),
        acceptedTerms: acceptDesignModel && acceptTerms,
        acceptedConsents: [designModelText, TERMS_CONSENT],
      })
      clearOrderRequestId()
      // A gift with packages left stays with the family; the home page shows what remains.
      if (result.order.voucherPackagesUsed > 0) {
        if ((quote?.voucher?.packagesRemaining ?? 0) > result.order.voucherPackagesUsed) keepGift(voucherCode)
        else setPendingVoucher(null)
      }
      setPendingFriendCode(null)
      setCompleted({ orderNumber: result.order.orderNumber, packages: orderRooms.length, gift: result.order.voucherPackagesUsed > 0 && result.order.total === 0 })
    } catch (err) {
      alert(err instanceof ApiError && [409, 429].includes(err.status) ? err.message : paidInFull ? 'מימוש המתנה לא הושלם. המתנה שלכם שמורה, אפשר לנסות שוב.' : 'התשלום נכשל. נסו שוב.')
      // The sum or the gift may have changed: the page shows what is true now.
      if (err instanceof ApiError && err.status === 409) setQuoteRound((n) => n + 1)
    } finally {
      sending.current = false
      setProcessing(false)
    }
  }

  const shownStep: Step = shortFlow && step === 1 ? 2 : step
  const steps = (
    <nav className="steps" data-checkout-steps>
      {STEPS.filter((item) => !shortFlow || item.id > 1).map((item) => (
        <span key={item.id} className={item.id <= shownStep ? 'done' : ''} aria-current={item.id === shownStep ? 'step' : undefined}>
          {paidInFull && item.id === 2 ? 'מימוש המתנה' : item.label}
        </span>
      ))}
    </nav>
  )

  const membership = (
    <section className="membership">
      <h2>{roomCount === 1 ? 'חבילת העיצוב המלאה שלכם' : `${roomCount} חבילות העיצוב המלאות שלכם`}</h2>
      {!member && <p>כולל חברות במועדון</p>}
      <div className="serif">Petite Club</div>
      {member && <p>החברות במועדון כבר כלולה אצלכם.</p>}
      <p>גישה {roomCount === 1 ? 'לחבילה' : 'לחבילות'}{!member && ' ולמועדון'} ללא הגבלת זמן.</p>
      <p className="brown">ללא דמי מנוי.</p>
    </section>
  )
  const ella = <MeetElla variant="mini" />
  const renewOffer = (
    <section className="renew-offer" data-renew-offer>
      <h2>{roomCount === 1 ? 'החבילה החדשה שלכם' : 'החבילות החדשות שלכם'}</h2>
      <p className="off">{quote?.lines.some((l) => l.discountType === 'friend_reward') ? `${FRIEND_REWARD_PERCENT}% הנחה, הטבת Petite Friends` : `${UPGRADE_DISCOUNT_PERCENT}% הנחה לחידוש חדר קיים`}</p>
      <div className="serif">Petite Club</div>
      {quote && total < quote.subtotal && (
        <>
          <p className="prices">
            <s>{ilsAfter(quote.subtotal)}</s>
            <span aria-hidden="true">←</span>
            <strong>{priceText(total)}</strong>
          </p>
          <p className="done">ההנחה כבר חושבה עבורכם.</p>
        </>
      )}
    </section>
  )

  if (completed) {
    const first = orderLines[0]
    return (
      <div className="min-h-screen bg-[#F8F6F2]">
        <Header />
        <div className="v11-s10" data-screen="v11-s10">
          <main>
            <section className="success">
              <div className="eyebrow">LET THE MAGIC BEGIN</div>
              <h1>עכשיו הקסם באמת מתחיל.</h1>
              <p className="sub">{completed.gift ? 'המתנה מומשה בהצלחה!' : 'הרכישה הושלמה בהצלחה!'}</p>
              <TextSignature />
              <OrderTeaser line={first} className="hero" />
              <CollectionName
                enClassName="serif"
                en={first.theme ? themeEnglishName(currentThemeName(first.theme)) : ''}
                he={first.theme ? currentThemeName(first.theme) : first.pkg.name}
              />
              <p>{first.name ? `החדר של ${first.name}` : ''}</p>
              {orderLines.length > 1 && <p>ועוד {orderLines.length - 1} {orderLines.length === 2 ? 'חדר' : 'חדרים'} בהזמנה</p>}
              <p className="copy">העיצוב המלא וכל הכלים להפוך אותו למציאות כבר מחכים לכם באזור האישי.</p>
            </section>
            {member ? (
              <section className="welcome renew-done" data-renew-done={renewal ? '' : undefined} data-member-done={renewal ? undefined : ''}>
                <div className="eyebrow">PETITE CLUB</div>
                <h2>
                  {renewal
                    ? orderLines.length === 1 ? 'החדר הבא שלכם כבר כאן.' : 'החדרים הבאים שלכם כבר כאן.'
                    : orderLines.length === 1 ? 'החדר החדש שלכם כבר כאן.' : 'החדרים החדשים שלכם כבר כאן.'}
                </h2>
                <p>{orderLines.length === 1 ? 'החבילה החדשה מחכה באזור האישי.' : 'החבילות החדשות מחכות באזור האישי.'}</p>
                <p className="quiet">
                  {previousDesigns.length > 0 && (
                    <>
                      <span dir="ltr">{previousDesigns.join(', ')}</span> {previousDesigns.length === 1 ? 'נשמרה' : 'נשמרו'} ב־Design Archive.
                      <br />
                    </>
                  )}
                  {renewal ? 'כל הבחירות והתיעוד הקודמים נשמרו.' : 'החדרים הקודמים וכל מה ששמרתם בהם נשארו כפי שהיו.'}
                </p>
                <MeetElla variant="mini" />
                <button
                  className="primary"
                  type="button"
                  onClick={() => navigate(renewal && orderLines.length === 1 ? `/package/${mainPkg.id}?room=${encodeURIComponent(rooms?.[0].roomId ?? '')}` : '/account')}
                >
                  {renewal && orderLines.length === 1 ? 'לחבילת העיצוב החדשה' : 'לאזור האישי ולחשיפת העיצוב'} <span aria-hidden="true">←</span>
                </button>
                <p className="mail">{completed.gift ? 'אישור המימוש' : 'אישור הרכישה'} נשלח למייל שלכם.</p>
                <p className="order-ref">
                  מספר הזמנה: <bdi id="order-number">{orderRef(completed.orderNumber)}</bdi>
                </p>
              </section>
            ) : (
            <section className="welcome">
              <div className="eyebrow">WELCOME TO</div>
              <div className="serif">Petite Club</div>
              <h2>איזה כיף שאתם איתנו.</h2>
              <p>
                עולם מתחדש של השראה, רעיונות והטבות.
                <br />
                שלכם, ללא הגבלת זמן.
              </p>
              <MeetElla variant="mini" />
              <button className="primary" type="button" onClick={() => navigate('/account')}>
                לאזור האישי ולחשיפת העיצוב ←
              </button>
              <p className="mail">{completed.gift ? 'אישור המימוש' : 'אישור הרכישה'} ופרטי ההזמנה נשלחו למייל שלכם.</p>
              <p className="order-ref">
                מספר הזמנה: <bdi id="order-number">{orderRef(completed.orderNumber)}</bdi>
              </p>
            </section>
            )}
          </main>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#F8F6F2]">
      <Header />

      {shownStep === 1 && (
        <div className="v11-s07" data-screen="v11-s07">
          <main>
            <div className="content">
              {steps}
              <div className="intro">
                <div className="eyebrow">01 | CONTACT DETAILS</div>
                <h1>פרטי הקשר שלכם</h1>
                <p>כדי שנוכל לשלוח לכם את פרטי ההזמנה.</p>
                <TextSignature />
              </div>
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault()
                  goToPayment()
                }}
              >
                <label>
                  שם פרטי
                  <input autoComplete="given-name" required type="text" value={firstName} maxLength={60} onChange={(event) => setFirstName(event.target.value)} />
                </label>
                <label>
                  שם משפחה
                  <input autoComplete="family-name" required type="text" value={lastName} maxLength={60} onChange={(event) => setLastName(event.target.value)} />
                </label>
                <label>
                  כתובת מייל
                  <input autoComplete="email" type="email" value={user.email} readOnly dir="ltr" />
                </label>
                <label>
                  טלפון נייד
                  <input autoComplete="tel" required type="tel" inputMode="tel" dir="ltr" value={phone} onChange={(event) => setPhone(event.target.value)} />
                </label>
                {contactError && (
                  <p className="hint error" role="alert">
                    {contactError}
                  </p>
                )}
                <div className="nav">
                  <button type="button" onClick={() => navigate(-1)}>
                    חזרה
                  </button>
                  <button className="primary" type="submit">
                    {paidInFull ? 'המשך למימוש המתנה ←' : 'המשך לתשלום ←'}
                  </button>
                </div>
              </form>
            </div>
          </main>
        </div>
      )}

      {shownStep === 2 && (
        <div className={`v11-s08 ${renewal ? 'renewal' : ''}`} data-screen="v11-s08">
          <main>
            <div className="content">
              {steps}
              <div className="intro">
                <div className="eyebrow">{paidInFull ? `${shortFlow ? '01' : '02'} | YOUR GIFT` : shortFlow ? '01 | PAYMENT' : '02 | PAYMENT DETAILS'}</div>
                <h1>{paidInFull ? 'מימוש המתנה' : 'פרטי התשלום'}</h1>
                <p>{paidInFull ? 'המתנה מכסה את כל ההזמנה. אין צורך בפרטי אשראי.' : 'בחרו את אופן התשלום הנוח לכם.'}</p>
                <TextSignature />
              </div>
              {shortFlow && (
                <SavedContact
                  name={fullName}
                  email={user.email}
                  phone={phone}
                  error={contactError}
                  open={Boolean(contactProblem)}
                  onSave={(name, nextPhone) => {
                    const [first, ...rest] = name.trim().split(/\s+/)
                    setFirstName(first || '')
                    setLastName(rest.join(' '))
                    setPhone(nextPhone.trim())
                    setContactError('')
                  }}
                />
              )}
              {renewal ? renewOffer : membership}
              {ella}
              {!paidInFull && (
                <div className="plans">
                  <label className="plan">
                    <input name="plan" type="radio" checked={paymentOption === 'installments'} onChange={() => setPaymentOption('installments')} />
                    <div className="amount">{!priceReady ? 'מחשבים את המחיר…' : renewal ? <BigIls value={monthlyPayment} /> : ilsAfter(monthlyPayment)}</div>
                    <p>
                      לחודש לשישה חודשים <u>בלבד</u>
                    </p>
                    <p className="total">סה״כ {priceText(total)}</p>
                  </label>
                  <label className="plan">
                    <input name="plan" type="radio" checked={paymentOption === 'full'} onChange={() => setPaymentOption('full')} />
                    <p>{priceReady ? <>{ilsAfter(total)} בתשלום אחד</> : 'מחשבים את המחיר…'}</p>
                  </label>
                  {paymentOption === 'installments' && <p className="one-time" data-one-time>{INSTALLMENTS_NOTE}</p>}
                </div>
              )}
              {discountRows.length > 0 && (!renewal || Boolean(quote?.voucherPackagesUsed)) && (
                <div className="discounts" data-discounts>
                  {discountRows.map((row) => (
                    <p key={row.label}>
                      <span>{row.label}</span>
                      <span dir="ltr">{row.value}</span>
                    </p>
                  ))}
                </div>
              )}
              <div className="extras">
                {!renewal && <CodeField
                  summary="יש לכם קוד הטבה?"
                  note={
                    <p style={{ fontSize: 13, marginTop: 6 }}>
                      כולל קוד חברים של <span style={{ fontFamily: 'Georgia,serif' }}>Petite Friends</span>
                    </p>
                  }
                  placeholder="קוד הטבה"
                  value={couponInput}
                  onChange={setCouponInput}
                  applied={Boolean(quote?.coupon && couponCode)}
                  appliedText={quote?.coupon?.code ?? couponCode}
                  error={couponError}
                  loading={quoteLoading && couponInput.trim().toUpperCase() === couponCode}
                  onApply={() => setCouponCode(couponInput.trim().toUpperCase())}
                  onRemove={() => {
                    setPendingFriendCode(null)
                    setCouponCode('')
                    setCouponInput('')
                  }}
                  message={
                    quote?.coupon && couponCode && !quote.couponApplied
                      ? 'ההנחה הקיימת בהזמנה גבוהה יותר, לכן הקוד לא שינה את המחיר (אין כפל הטבות).'
                      : ''
                  }
                />}
                <CodeField
                  summary="יש לכם קוד מתנה?"
                  action="מימוש קוד"
                  placeholder="קוד מתנה"
                  value={voucherInput}
                  onChange={setVoucherInput}
                  applied={Boolean(quote?.voucher && voucherCode)}
                  appliedText={quote?.voucher?.code ?? voucherCode}
                  error={voucherError}
                  loading={quoteLoading && voucherInput.trim().toUpperCase() === voucherCode}
                  onApply={() => setVoucherCode(voucherInput.trim().toUpperCase())}
                  onRemove={() => {
                    setVoucherCode('')
                    setVoucherInput('')
                    setPendingVoucher(null)
                  }}
                  message={
                    quote?.voucher && voucherCode
                      ? voucherCoverText(quote.voucherPackagesUsed, quote.voucher.packagesRemaining)
                      : ''
                  }
                />
              </div>
              {roomsToPay > 0 && <p className="gift-extra" data-gift-extra>{giftExtraText(giftUsed, roomsToPay)} לתשלום: {priceText(total)}.</p>}
              {!paidInFull && (
                <section className="cardfields">
                  <h3>פרטי כרטיס אשראי</h3>
                  <input
                    className="mock"
                    type="text"
                    aria-label="מספר כרטיס אשראי"
                    placeholder="מספר כרטיס אשראי"
                    value={cardNumber}
                    onChange={(event) => setCardNumber(formatCardNumber(event.target.value))}
                    maxLength={19}
                    inputMode="numeric"
                    autoComplete="cc-number"
                  />
                  <div className="pair">
                    <input
                      className="mock"
                      type="text"
                      aria-label="תוקף הכרטיס"
                      placeholder="תוקף הכרטיס"
                      value={expiry}
                      onChange={(event) => setExpiry(formatExpiry(event.target.value))}
                      maxLength={5}
                      inputMode="numeric"
                      autoComplete="cc-exp"
                    />
                    <input
                      className="mock"
                      type="text"
                      aria-label="CVV"
                      placeholder="CVV"
                      value={cvv}
                      onChange={(event) => setCvv(event.target.value.replace(/\D/g, '').slice(0, 4))}
                      maxLength={4}
                      inputMode="numeric"
                      autoComplete="cc-csc"
                    />
                  </div>
                </section>
              )}
              <div className="nav">
                <button type="button" onClick={() => (shortFlow ? navigate(-1) : setStep(1))}>
                  חזרה{renewal && <span aria-hidden="true">←</span>}
                </button>
                <button className="primary" type="button" onClick={() => {
                    if (contactProblem) {
                      setContactError(contactProblem)
                      if (!shortFlow) setStep(1)
                      window.scrollTo(0, 0)
                      return
                    }
                    setStep(3)
                  }} disabled={quoteLoading && !quote}>
                  {renewal ? <>המשך לסיכום ההזמנה<span aria-hidden="true">←</span></> : 'המשך לסיכום ההזמנה ←'}
                </button>
              </div>
            </div>
          </main>
        </div>
      )}

      {shownStep === 3 && (
        <div className={`v11-s09 ${renewal ? 'renewal' : ''}`} data-screen="v11-s09">
          <main>
            <div className="content">
              {steps}
              <div className="intro">
                <div className="eyebrow">{shortFlow ? '02' : '03'} | YOUR ORDER</div>
                <h1>סיכום ואישור ההזמנה</h1>
                <p>עוד רגע, כל הקסם שלכם.</p>
                <TextSignature />
              </div>
              {orderLines.map((line, index) => (
                <OrderCollection key={`${line.name}-${index}`} line={line} price={<LinePrice studio={quote?.voucher?.studio} line={quote?.lines[index]} />} showPrice={orderLines.length > 1} />
              ))}
              {renewal ? (
                <section className="renew-package">
                  <h2>{roomCount === 1 ? 'חבילת העיצוב החדשה שלכם' : `${roomCount} חבילות העיצוב החדשות שלכם`}</h2>
                  <div className="serif">Petite Club</div>
                  <p>החברות במועדון כבר כלולה.</p>
                </section>
              ) : (
                membership
              )}
              {ella}
              <section className={`pay ${renewal ? 'renew' : ''}`} data-pay-summary>
                <h3>{paidInFull ? 'סיכום המתנה' : 'סיכום לתשלום'}</h3>
                {giftUsed > 0 && <p className="gift-covers" data-gift-covers>{giftCoversText(giftUsed)}</p>}
                {installmentsText && !renewal ? (
                  <div className="payment-line">
                    <span>לחודש לשישה חודשים בלבד</span>
                    <strong>{priceText(monthlyPayment)}</strong>
                  </div>
                ) : null}
                {quote && discountRows.length > 0 && (
                  <div className="payment-line">
                    <span>{quote.lines.length === 1 ? 'מחיר החבילה' : 'מחיר החבילות'}</span>
                    <span>{ilsAfter(quote.subtotal)}</span>
                  </div>
                )}
                {discountRows.map((row) => (
                  <div className="payment-line discount" key={row.label}>
                    <span>{row.label}</span>
                    <span dir="ltr">{row.value}</span>
                  </div>
                ))}
                <div className="payment-line total">
                  <span>סה״כ לתשלום</span>
                  <span>{priceText(total)}</span>
                </div>
                {installmentsText && renewal && (
                  <div className="payment-line">
                    <span>{INSTALLMENT_COUNT} תשלומים חודשיים של</span>
                    <span>{priceText(monthlyPayment)}</span>
                  </div>
                )}
                {installmentsText && <p className="one-time" data-one-time>{INSTALLMENTS_NOTE}</p>}
                {!renewal && <p className="access-note muted">מיד לאחר {paidInFull ? 'המימוש' : 'הרכישה'}, {orderLines.length === 1 ? 'חבילת העיצוב תחכה' : 'חבילות העיצוב יחכו'} לכם באזור האישי.</p>}
              </section>
              {renewal ? (
                <p className="archive-note">{roomCount === 1 ? 'החבילה הקודמת תישמר בארכיון לאחר הרכישה.' : 'החבילות הקודמות יישמרו בארכיון לאחר הרכישה.'}</p>
              ) : (
                <p className="email">{paidInFull ? 'אישור המימוש' : 'אישור הרכישה'} יישלח לכתובת המייל שלכם.</p>
              )}
              <section className="consent">
                <h3>{paidInFull ? 'רגע לפני מימוש המתנה' : 'רגע לפני השלמת הרכישה'}</h3>
                <p className="muted">
                  למידע נוסף ניתן לעיין בעמוד <Link to="/faq">לפני שרוכשים</Link>.
                </p>
                <label>
                  <input className="agree" type="checkbox" checked={acceptDesignModel} onChange={(event) => setAcceptDesignModel(event.target.checked)} />
                  <span data-consent="design-model">{designModelText}</span>
                </label>
                <label>
                  <input className="agree" type="checkbox" checked={acceptTerms} onChange={(event) => setAcceptTerms(event.target.checked)} />
                  <span data-consent="terms">
                    קראתי ואני מסכים/ה ל<Link to="/terms">תקנון ותנאי השימוש</Link> ול<Link to="/privacy">מדיניות הפרטיות</Link>.
                  </span>
                </label>
                {roomsToPay > 0 && (
                  <label>
                    <input className="agree" type="checkbox" checked={acceptExtraRooms} onChange={(event) => setAcceptExtraRooms(event.target.checked)} />
                    <span data-consent="extra-rooms">
                      {giftExtraText(giftUsed, roomsToPay)} אני מאשר/ת לרכוש {roomsToPay === 1 ? 'אותו' : 'אותם'} בתשלום של {priceText(total)}.
                    </span>
                  </label>
                )}
              </section>
              <button className="primary confirm" id="pay" type="button" onClick={handleSubmit} disabled={processing || !quote || !acceptDesignModel || !acceptTerms || (roomsToPay > 0 && !acceptExtraRooms)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                  <rect x="5" y="11" width="14" height="10" rx="1" />
                  <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                </svg>
                {processing ? 'מעבדים את ההזמנה…' : paidInFull ? 'מימוש המתנה' : 'לתשלום ואישור ההזמנה'}
              </button>
              <button className="back" id="back" type="button" onClick={() => setStep(2)}>
                {paidInFull ? 'חזרה' : 'חזרה לפרטי התשלום'}{renewal && ' ←'}
              </button>
              <p className="hint" id="status" role="status">
                {termsError || (!quote && quoteFailed ? 'לא הצלחנו לחשב את המחיר. אפשר לנסות שוב.' : '')}
              </p>
              {quoteFailed && !quote && (
                <button className="back" type="button" onClick={() => setQuoteRound((n) => n + 1)}>
                  ניסיון נוסף לחישוב המחיר
                </button>
              )}
            </div>
          </main>
        </div>
      )}
    </div>
  )
}

/** "₪ 540" — V12: the shekel sign on the left of the number. */
function ilsAfter(value: number) {
  return <Ils value={Math.round(Number(value) * 100) / 100} />
}

/** "מחוברים לחשבון שלכם": the saved details, masked, with editing in place (approved screens 10–11). */
function SavedContact({
  name,
  email,
  phone,
  error,
  open,
  onSave,
}: {
  name: string
  email: string
  phone: string
  error: string
  /** Something is missing, so the fields are shown right away. */
  open: boolean
  onSave: (name: string, phone: string) => void
}) {
  const [editing, setEditing] = useState(open)
  const [draftName, setDraftName] = useState(name)
  const [draftPhone, setDraftPhone] = useState(phone)
  const [problem, setProblem] = useState('')
  const save = () => {
    if (draftName.trim().split(/\s+/).length < 2) return setProblem('יש להזין שם פרטי ושם משפחה')
    if (!validPhone(draftPhone)) return setProblem('יש להזין מספר טלפון נייד ישראלי תקין (לדוגמה 050-1234567)')
    setProblem('')
    onSave(draftName, draftPhone)
    setEditing(false)
  }
  return (
    <section className="saved-contact" data-saved-contact>
      <div className="on">
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" aria-hidden="true">
          <circle cx="10" cy="10" r="9" />
          <path d="m6 10.2 2.7 2.7L14 7.5" />
        </svg>
        מחוברים לחשבון שלכם
      </div>
      <div className="row">
        <span>פרטי הקשר השמורים בחשבון</span>
        {!(editing && open) && (
          <button
            type="button"
            onClick={() => {
              setDraftName(name)
              setDraftPhone(phone)
              setProblem('')
              setEditing(!editing)
            }}
          >
            {editing ? 'ביטול עדכון' : 'לעדכון פרטים'}
          </button>
        )}
      </div>
      <p className="masked">{[maskEmail(email), maskPhone(phone)].filter(Boolean).join(' · ')}</p>
      {editing && (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            save()
          }}
        >
          <label>
            שם מלא
            <input autoComplete="name" value={draftName} maxLength={120} onChange={(event) => setDraftName(event.target.value)} />
          </label>
          <label>
            כתובת מייל
            <input type="email" value={email} readOnly dir="ltr" />
          </label>
          <label>
            טלפון נייד
            <input autoComplete="tel" type="tel" inputMode="tel" dir="ltr" value={draftPhone} onChange={(event) => setDraftPhone(event.target.value)} />
          </label>
          <button className="save" type="submit">
            שמירת הפרטים <span aria-hidden="true">←</span>
          </button>
        </form>
      )}
      {(problem || error) && (
        <p className="error" role="alert">
          {problem || error}
        </p>
      )}
    </section>
  )
}

interface OrderLineView {
  name: string
  gender: CatalogGender
  age: number
  theme: string
  colorPreference: string
  wall: string
  pkg: ThemePackage
  frozenTeaser?: RoomTeaser
}


function OrderTeaser({ line, className }: { line: OrderLineView; className?: string }) {
  const liveTeaser = useRoomTeaser({ gender: line.gender, age: line.age, theme: line.theme, colorPreference: line.colorPreference, wall: line.wall, package: line.pkg })
  const teaser = line.frozenTeaser ?? liveTeaser
  return (
    <CollectionTeaser teaser={teaser} alt={`${teaser.themeName} – טיזר הקולקציה`} className={className} width={900} />
  )
}

function OrderCollection({ line, price, showPrice }: { line: OrderLineView; price: ReactNode; showPrice: boolean }) {
  const liveTeaser = useRoomTeaser({ gender: line.gender, age: line.age, theme: line.theme, colorPreference: line.colorPreference, wall: line.wall, package: line.pkg })
  const teaser = line.frozenTeaser ?? liveTeaser
  return (
    <section className="collection" data-order-line>
      {/* QA-07: a slow or broken optimised copy falls back to the original file, never an empty frame. */}
      <CollectionTeaser teaser={teaser} alt={`${teaser.themeName} – טיזר הקולקציה`} width={600} />
      <div>
        <CollectionName enClassName="collection-name" en={teaser.themeNameEn} he={teaser.themeName} />
        <p>{line.name ? `החדר של ${line.name}` : 'החדר'}</p>
        <p className="muted">{teaser.scaleName}</p>
        <div className="swatches">
          {[...teaser.colors].reverse().map((hex, index) => (
            <i key={`${hex}-${index}`} style={{ background: hex }} />
          ))}
        </div>
        {showPrice && <div className="line-price">{price}</div>}
      </div>
    </section>
  )
}

/** What the server gives a member for a friend's first purchase (design-back lib/friends.js). */
const FRIEND_REWARD_PERCENT = 15

function CodeField({
  summary,
  action = 'החלה',
  note,
  placeholder,
  value,
  onChange,
  applied,
  appliedText,
  error,
  loading,
  onApply,
  onRemove,
  message,
}: {
  summary: string
  action?: string
  note?: ReactNode
  placeholder: string
  value: string
  onChange: (value: string) => void
  applied: boolean
  appliedText: string
  error?: string
  loading: boolean
  onApply: () => void
  onRemove: () => void
  message?: string
}) {
  return (
    <details open={applied || Boolean(value) || undefined}>
      <summary>{summary}</summary>
      {note}
      {applied ? (
        <p className="code-applied" data-code-applied>
          <span dir="ltr">{appliedText}</span> הופעל
          <button type="button" className="code-remove" onClick={onRemove}>
            הסרה
          </button>
        </p>
      ) : (
        <div className="code-row">
          <input
            aria-label={placeholder}
            placeholder={placeholder}
            type="text"
            value={value}
            dir="ltr"
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && value.trim()) {
                event.preventDefault()
                onApply()
              }
            }}
          />
          <button type="button" className="code-apply" disabled={!value.trim() || loading} onClick={onApply}>
            {loading ? 'בודקים…' : action}
          </button>
        </div>
      )}
      {error && <p className="code-error">{error}</p>}
      {message && <p className="code-message">{message}</p>}
    </details>
  )
}
