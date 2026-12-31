import { orderRef } from '../utils/orderRef'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { GIFT_DESIGN_MODEL_CONSENT, TERMS_CONSENT } from '../utils/consultConfig'
import { Link } from 'react-router-dom'
import { Check, Copy, Lock, MessageCircle } from 'lucide-react'
import { Header } from '../components/Header'
import { GiftFooter } from '../components/GiftFooter'
import { DEFAULT_GIFT_BLESSING, VOUCHER_VALIDITY, VoucherCard, packagesForRooms, packagesPhrase } from '../components/VoucherCard'
import { useAuth } from '../contexts/AuthContext'
import { apiFetch, ApiError } from '../utils/backend'
import { EXTRA_ROOM_DISCOUNT_PERCENT, INSTALLMENTS_NOTE, amountText } from '../utils/questionnaire'
import { EditableText } from '../components/EditableText'
import '../styles/gift-v15.css'

const DRAFT_KEY = 'pd_gift_draft'

type Delivery = 'email' | 'whatsapp' | 'self'

interface GiftDraft {
  packagesCount: number
  recipientNames: string
  recipientEmail: string
  recipientPhone: string
  giverName: string
  personalMessage: string
  deliveryMethod: Delivery
  buyerEmail?: string
  /** The same purchase when it is sent again (refresh, lost connection): the server answers with the voucher already made. */
  requestId?: string
}

export interface PurchasedVoucher {
  id: string
  code: string
  packagesCount: number
  recipientNames: string
  recipientEmail: string
  recipientPhone: string
  giverName: string
  personalMessage: string
  deliveryMethod: Delivery
  status: string
  redeemUrl: string
  shareUrl: string
  whatsappText: string
  validUntil?: string | null
}

const emptyDraft: GiftDraft = {
  packagesCount: 1,
  recipientNames: '',
  recipientEmail: '',
  recipientPhone: '',
  giverName: '',
  personalMessage: DEFAULT_GIFT_BLESSING,
  deliveryMethod: 'email',
}

function loadDraft(): GiftDraft {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY)
    if (!raw) return { ...emptyDraft, requestId: crypto.randomUUID() }
    const parsed = JSON.parse(raw) as Partial<GiftDraft>
    return {
      ...emptyDraft,
      requestId: crypto.randomUUID(),
      ...parsed,
      personalMessage: parsed.personalMessage?.trim() ? parsed.personalMessage : DEFAULT_GIFT_BLESSING,
    }
  } catch {
    return { ...emptyDraft, requestId: crypto.randomUUID() }
  }
}

function saveDraft(draft: GiftDraft | null) {
  try {
    if (draft) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
    else sessionStorage.removeItem(DRAFT_KEY)
  } catch {
    // ignore
  }
}

function whatsappHref(voucher: PurchasedVoucher) {
  const phone = voucher.recipientPhone.replace(/\D/g, '').replace(/^0/, '972')
  const base = phone ? `https://wa.me/${phone}` : 'https://wa.me/'
  return `${base}?text=${encodeURIComponent(voucher.whatsappText)}`
}

export function VoucherShareActions({ voucher }: { voucher: PurchasedVoucher }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(voucher.shareUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('העתיקו את הקישור:', voucher.shareUrl)
    }
  }
  return (
    <div>
      <a href={whatsappHref(voucher)} target="_blank" rel="noreferrer" className="gv-primary">
        <MessageCircle />
        שיתוף בוואטסאפ
      </a>
      <button type="button" onClick={copy} className="gv-secondary">
        {copied ? <Check /> : <Copy />}
        {copied ? 'הקישור הועתק' : 'העתקת הקישור'}
      </button>
    </div>
  )
}

type DeliveryStatus = {
  emailed?: boolean
  recipientEmailed?: boolean
  buyerEmailed?: boolean
  emailConfigured?: boolean
  error?: string
}

export function VoucherConfirmation({
  voucher,
  orderNumber,
  delivery,
}: {
  voucher: PurchasedVoucher
  orderNumber?: number
  delivery?: DeliveryStatus | null
}) {
  const [resending, setResending] = useState(false)
  const [resendNote, setResendNote] = useState('')
  const emailFailed = delivery && delivery.emailed === false

  const statusText = (() => {
    if (emailFailed) {
      if (voucher.deliveryMethod === 'whatsapp') {
        return 'השובר מוכן לשיתוף בוואטסאפ. שליחת המייל לא הצליחה כרגע — אפשר לנסות שוב למטה.'
      }
      if (voucher.deliveryMethod === 'email') {
        return `השובר נוצר, אבל המייל אל ${voucher.recipientEmail || 'מקבל המתנה'} עדיין לא נשלח. אפשר לשתף בוואטסאפ בינתיים או לנסות שליחה מחדש.`
      }
      return 'השובר נוצר, אבל שליחת המייל לא הצליחה כרגע. אפשר לנסות שוב למטה.'
    }
    if (voucher.deliveryMethod === 'email') {
      return 'שובר המתנה נשלח למקבלי המתנה במייל.\nאפשר גם להעביר אותו באופן אישי.'
    }
    if (voucher.deliveryMethod === 'whatsapp') {
      return delivery?.buyerEmailed
        ? 'עכשיו נשאר רק לשתף את השובר בוואטסאפ. שלחנו לך גם אישור רכישה במייל.'
        : 'עכשיו נשאר רק לשתף את השובר בוואטסאפ.'
    }
    return delivery?.buyerEmailed || delivery?.recipientEmailed
      ? 'שלחנו את השובר אליכם במייל. אפשר להעביר אותו בכל דרך.'
      : 'השובר מוכן. אפשר להעביר אותו בכל דרך, או לשלוח שוב במייל למטה.'
  })()

  const resendEmail = async () => {
    setResending(true)
    setResendNote('')
    try {
      await apiFetch(`/api/vouchers/purchased/${voucher.id}/resend-email`, { method: 'POST', body: {} })
      setResendNote('המייל נשלח מחדש. כדאי לבדוק גם בתיקיית הספאם.')
    } catch (err) {
      setResendNote(err instanceof ApiError ? err.message : 'שליחה מחדש נכשלה.')
    } finally {
      setResending(false)
    }
  }

  return (
    <main className="pd-voucher-page">
      <p className="gv-ey">GIFT READY</p>
      <h1>המתנה שלכם מוכנה!</h1>
      <p className="gv-lead">
        {statusText}
        {orderNumber ? ` מספר הזמנה: ${orderRef(orderNumber)}.` : ''}
      </p>
      <VoucherCard {...voucher} />
      <div className="gv-actions">
        <VoucherShareActions voucher={voucher} />
        <button type="button" onClick={resendEmail} disabled={resending} className="gv-link">
          {resending ? 'שולח מייל...' : 'שליחת השובר במייל מחדש'}
        </button>
        {resendNote ? <p className="gv-note">{resendNote}</p> : null}
        <p className="gv-info">החשבונית תונפק על שמכם.</p>
        <p className="gv-note">אפשר לחזור לשובר בכל עת דרך הקישור:</p>
        <Link to={`/gift/voucher/${voucher.id}`} className="gv-link">
          השובר שלי
        </Link>
      </div>
    </main>
  )
}

/** The prices of this visit, so coming back to the page shows them at once. */
let knownPrices: { maxPackages: number; prices: Record<string, number> } | null = null

const ils = (value: number) =>
  `₪ ${value.toLocaleString('he-IL', { minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 })}`

function Signature() {
  return (
    <div className="signature" aria-hidden="true">
      <span />
      <svg viewBox="0 0 24 24" fill="#866B44">
        <path d="M12 0c.6 6.3 5.7 11.4 12 12-6.3.6-11.4 5.7-12 12-.6-6.3-5.7-11.4-12-12C6.3 11.4 11.4 6.3 12 0z" />
      </svg>
      <span />
    </div>
  )
}

/** Meet Ella as she appears in the gift (Ella Gift Meet V11). */
function GiftElla() {
  return (
    <>
      <div className="pd-gift-ella-plus" aria-hidden="true">
        +
      </div>
      <div className="pd-gift-ella" data-meet-ella="gift">
        <div className="ella-head">
          <div className="mark">
            <div className="meet" dir="ltr">
              MEET
            </div>
            <div className="name" dir="ltr">
              Ella
            </div>
          </div>
          <h3>
            מעצבת הפנים
            <br />
            הדיגיטלית שלכם
          </h3>
        </div>
        <p className="desc">הכוונה דיגיטלית ליישום העיצוב בבית.</p>
        <p className="ella-included">כלולה במועדון, ללא תשלום נוסף.</p>
      </div>
    </>
  )
}

function Steps({ current }: { current: 1 | 2 | 3 }) {
  const labels = ['פרטי המתנה', 'פרטי תשלום', 'סיכום ואישור']
  return (
    <nav className="checkout-steps" aria-label="שלבי רכישה">
      {labels.map((label, index) => (
        <span key={label} className={index < current ? 'done' : ''} aria-current={index + 1 === current ? 'step' : undefined}>
          {label}
        </span>
      ))}
    </nav>
  )
}

function Intro({ eyebrow, title, sub }: { eyebrow: string; title: string; sub: string }) {
  return (
    <div className="checkout-intro">
      <div className="checkout-ey">{eyebrow}</div>
      <h1>{title}</h1>
      <p>{sub}</p>
      <Signature />
    </div>
  )
}

const ELLA_SHORT = 'כולל Meet Ella, מעצבת הפנים הדיגיטלית: הכוונה דיגיטלית ליישום העיצוב בבית.'
const CLUB_SHORT = 'כולל חברות ב־Petite Club למקבלי המתנה, ללא דמי מנוי וללא צורך בחידוש.'

/** Gift Checkout V15: gift details → payment → order summary → success. */
export function GiftVoucherPage() {
  const { user } = useAuth()
  const [draft, setDraft] = useState<GiftDraft>(loadDraft)
  const [prices, setPrices] = useState<Record<string, number>>(knownPrices?.prices ?? {})
  const [pricesFailed, setPricesFailed] = useState(false)
  const [maxPackages, setMaxPackages] = useState(knownPrices?.maxPackages ?? 5)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ voucher: PurchasedVoucher; orderNumber: number; delivery?: DeliveryStatus } | null>(null)
  const [step, setStep] = useState<'gift' | 'payment' | 'order'>('gift')
  const [plan, setPlan] = useState<'six' | 'one'>('six')
  const [acceptTerms, setAcceptTerms] = useState(false)
  const [acceptGiftModel, setAcceptGiftModel] = useState(false)
  const [card, setCard] = useState({ number: '', expiry: '', cvv: '' })

  const loadPrices = () => {
    setPricesFailed(false)
    apiFetch<{ maxPackages: number; prices: Record<string, number> }>('/api/vouchers/prices', { auth: false })
      .then((data) => {
        if (!(Number(data?.prices?.['1']) > 0)) throw new Error('no prices')
        knownPrices = data
        setPrices(data.prices)
        setMaxPackages(data.maxPackages)
      })
      .catch(() => setPricesFailed(true))
  }
  useEffect(() => {
    document.title = 'שובר מתנה | PETITE DREAMS'
    loadPrices()
  }, [])

  useEffect(() => {
    saveDraft(draft)
  }, [draft])

  const update = (partial: Partial<GiftDraft>) => setDraft((current) => ({ ...current, ...partial }))
  const n = draft.packagesCount
  // Prices come only from the server. Until they arrive their place is kept empty (data-prices-pending).
  const unit = prices['1'] || 0
  const total = prices[String(n)] || 0
  const pricesKnown = total > 0
  const subtotal = n * unit
  const discount = Math.max(0, subtotal - total)
  const monthly = Math.round((total / 6) * 100) / 100
  const discountLabel = n === 2 ? `הנחת חדר נוסף (${EXTRA_ROOM_DISCOUNT_PERCENT}%)` : `הנחת חדרים נוספים (${EXTRA_ROOM_DISCOUNT_PERCENT}%)`
  const direct = draft.deliveryMethod !== 'self'
  const buyerEmail = (draft.buyerEmail ?? '').trim() || user?.email || ''
  const deliveryEmail = direct ? draft.recipientEmail.trim() : buyerEmail
  const emailOk = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())

  const validation = useMemo(() => {
    if (!draft.recipientNames.trim()) return 'יש למלא את שמות מקבלי המתנה'
    if (direct && !emailOk(draft.recipientEmail)) return 'יש למלא כתובת מייל תקינה של מקבלי המתנה'
    if (!draft.giverName.trim()) return 'יש למלא את שם מעניקי המתנה'
    // No account needed to buy a gift: without one, the buyer's email is where the confirmation goes.
    if (!user && !buyerEmail) return 'יש למלא את כתובת המייל של הרוכש לאישור ההזמנה'
    if (buyerEmail && !emailOk(buyerEmail)) return 'יש למלא כתובת מייל תקינה של הרוכש'
    return ''
  }, [draft, direct, buyerEmail])

  const go = (next: typeof step) => {
    setAcceptGiftModel(false)
    setAcceptTerms(false)
    setError('')
    setStep(next)
    window.scrollTo(0, 0)
  }

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    if (validation) {
      setError(validation)
      return
    }
    go('payment')
  }

  const paying = useRef(false)
  const handlePay = async () => {
    // One press is one purchase, also with a double tap.
    if (paying.current) return
    if (!acceptTerms || !acceptGiftModel) {
      setError('יש לסמן את שני האישורים כדי להשלים את ההזמנה')
      return
    }
    paying.current = true
    setSubmitting(true)
    setError('')
    try {
      const data = await apiFetch<{ voucher: PurchasedVoucher; orderNumber: number; delivery?: DeliveryStatus }>('/api/vouchers', {
        body: {
          ...draft,
          buyerEmail,
          paymentOption: plan === 'six' ? 'installments' : 'full',
          acceptedTerms: true,
          acceptedConsents: [GIFT_DESIGN_MODEL_CONSENT, TERMS_CONSENT],
        },
      })
      saveDraft(null)
      setResult(data)
      window.scrollTo(0, 0)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'התשלום נכשל. נסו שוב.')
    } finally {
      paying.current = false
      setSubmitting(false)
    }
  }

  /** `after`: content that keeps its own styles, outside the checkout block (the voucher card itself). */
  const page = (children: ReactNode, after?: ReactNode) => (
    <div className="min-h-screen bg-[#F8F6F2]">
      <Header />
      <main className="gift-v15" data-screen="gift-v15">
        <div className="checkout">{children}</div>
        {after}
      </main>
      <GiftFooter />
    </div>
  )

  if (result) {
    const v = result.voucher
    const sentDirect = v.deliveryMethod === 'email'
    const recipient = v.recipientNames || 'מקבלי המתנה'
    const links = (
      <>
        <Link to={`/gift/voucher/${v.id}`} className="checkout-link gift-voucher-link">
          השובר שלי
        </Link>
        {user && (
          <Link to="/account" className="checkout-link gift-account-link">
            לאזור האישי שלי
          </Link>
        )}
        <Link to="/" className="checkout-primary checkout-home">
          חזרה לדף הבית ←
        </Link>
      </>
    )
    return page(
      <div className="checkout-success" data-step="success">
        <div className="checkout-success-top">
          <div className="checkout-ey">YOUR GIFT IS ON ITS WAY</div>
          <h1>המתנה שלכם בדרך!</h1>
          <p className="checkout-success-sub">רכישת שובר המתנה הושלמה בהצלחה.</p>
          <Signature />
          <div className="checkout-success-photo">
            <img className="checkout-gift-photo" src="/assets/gift/gift-card-v8.webp" alt="כרטיס המתנה של Petite Dreams" width={1200} height={737} />
            <p className="pd-ella-short">{ELLA_SHORT}</p>
          </div>
          <h2>{packagesForRooms(v.packagesCount)}</h2>
          <p className="checkout-small">{CLUB_SHORT}</p>
        </div>
        <div className="checkout-success-info">
          <h2>{sentDirect ? 'שובר המתנה יישלח למקבלים' : 'שובר המתנה יישלח אליכם'}</h2>
          <p>{sentDirect ? `השובר יישלח למייל של ${recipient}:` : 'השובר יישלח לכתובת המייל שבחרתם:'}</p>
          <p className="checkout-mail">{sentDirect ? v.recipientEmail : buyerEmail}</p>
          <p className="checkout-success-note">
            {sentDirect
              ? 'הברכה האישית וכל הפרטים למימוש יחכו להם במייל.'
              : 'תוכלו להעביר את השובר למקבלי המתנה בעצמכם, בזמן שמתאים לכם.'}
          </p>
          {result.delivery?.emailed === false && (
            <p className="checkout-hint" role="status">
              שליחת המייל לא הצליחה כרגע. אפשר לשלוח שוב מעמוד השובר.
            </p>
          )}
          <hr />
          <p className="checkout-small">אישור הרכישה והחשבונית יישלחו לכתובת המייל של הרוכש:</p>
          <p className="checkout-mail">{buyerEmail}</p>
          <p className="checkout-order-id">
            מספר הזמנה: <bdi dir="ltr">{orderRef(result.orderNumber)}</bdi>
          </p>
          {sentDirect && links}
        </div>
      </div>,
      !sentDirect && (
        <div className="gift-self-actions" data-gift-self>
          <VoucherCard {...v} code={v.code} />
          <div className="pd-voucher-page gift-self-share">
            <VoucherShareActions voucher={v} />
          </div>
          <div className="checkout">{links}</div>
        </div>
      ),
    )
  }

  if (step === 'payment') {
    return page(
      <div className="checkout-screen" data-step="payment">
        <Steps current={2} />
        <Intro eyebrow="02 | PAYMENT DETAILS" title="פרטי התשלום" sub="בחרו את אופן התשלום הנוח לכם." />
        <div className="checkout-membership">
          <h2>{packagesForRooms(n)}</h2>
          <p>כולל חברות במועדון</p>
          <div className="checkout-brand" dir="ltr">
            Petite Club
          </div>
          <p>למקבלי המתנה, ללא דמי מנוי וללא צורך בחידוש.</p>
          <p className="pd-ella-short">{ELLA_SHORT}</p>
        </div>
        <div className="checkout-plans" role="radiogroup" aria-label="אופן התשלום">
          <label className="checkout-plan">
            <input type="radio" name="giftPayPlan" checked={plan === 'six'} onChange={() => setPlan('six')} />
            <div className="checkout-amount" data-price>{ils(monthly)}</div>
            <p>
              לחודש לשישה חודשים <u>בלבד</u>
            </p>
            <p className="checkout-small">
              סה״כ <bdi data-price>{ils(total)}</bdi>
            </p>
          </label>
          <label className="checkout-plan checkout-once">
            <input type="radio" name="giftPayPlan" checked={plan === 'one'} onChange={() => setPlan('one')} />
            <span>
              <bdi data-price>{ils(total)}</bdi> בתשלום אחד
            </span>
          </label>
        </div>
        <div className="checkout-discount">
          <strong>{EXTRA_ROOM_DISCOUNT_PERCENT}% הנחה על כל חדר נוסף באותה הזמנה</strong>
          {discount > 0 && (
            <p className="checkout-discount-amount">
              <span>{n === 2 ? 'הנחת חדר נוסף' : 'הנחת חדרים נוספים'}</span>
              <bdi dir="ltr">− {ils(discount)}</bdi>
            </p>
          )}
        </div>
        <div className="checkout-cardfields">
          <h3>פרטי כרטיס אשראי</h3>
          <input
            className="checkout-input"
            aria-label="מספר כרטיס אשראי"
            placeholder="מספר כרטיס אשראי"
            inputMode="numeric"
            autoComplete="cc-number"
            value={card.number}
            onChange={(e) => setCard({ ...card, number: e.target.value })}
          />
          <div className="checkout-pair">
            <input
              className="checkout-input"
              aria-label="תוקף הכרטיס"
              placeholder="תוקף הכרטיס"
              autoComplete="cc-exp"
              value={card.expiry}
              onChange={(e) => setCard({ ...card, expiry: e.target.value })}
            />
            <input
              className="checkout-input"
              aria-label="CVV"
              placeholder="CVV"
              inputMode="numeric"
              autoComplete="cc-csc"
              value={card.cvv}
              onChange={(e) => setCard({ ...card, cvv: e.target.value })}
            />
          </div>
        </div>
        <div className="checkout-nav">
          <button type="button" className="checkout-secondary" onClick={() => go('gift')}>
            חזרה
          </button>
          <button type="button" className="checkout-primary" onClick={() => go('order')}>
            המשך לסיכום ההזמנה ←
          </button>
        </div>
      </div>,
    )
  }

  if (step === 'order') {
    return page(
      <div className="checkout-screen" data-step="order">
        <Steps current={3} />
        <Intro eyebrow="03 | YOUR ORDER" title="סיכום ואישור ההזמנה" sub="עוד רגע, המתנה שלכם יוצאת לדרך." />
        <div className="checkout-product">
          <div className="checkout-thumb">
            <img className="checkout-gift-photo" src="/assets/gift/gift-card-v8.webp" alt="כרטיס המתנה של Petite Dreams" width={1200} height={737} />
          </div>
          <div className="checkout-product-copy">
            <div className="checkout-brand" dir="ltr">
              Gift Card
            </div>
            <h2>{packagesForRooms(n)}</h2>
            <p className="checkout-small">{CLUB_SHORT}</p>
            <p className="pd-ella-short">{ELLA_SHORT}</p>
          </div>
        </div>
        <div className="checkout-gift-info">
          <div className="checkout-info-head">
            <h3>פרטי המתנה</h3>
            <button className="checkout-link" type="button" onClick={() => go('gift')}>
              לעריכת הפרטים
            </button>
          </div>
          <dl>
            <div>
              <dt>למי</dt>
              <dd>{draft.recipientNames}</dd>
            </div>
            <div>
              <dt>ממי</dt>
              <dd>{draft.giverName}</dd>
            </div>
            <div>
              <dt>אופן המסירה</dt>
              <dd>{direct ? 'שליחה ישירה למקבלי המתנה' : 'שליחה לרוכש, להעברה עצמית'}</dd>
            </div>
            <div>
              <dt>המייל למשלוח השובר</dt>
              <dd className="checkout-mail">{deliveryEmail}</dd>
            </div>
            <div>
              <dt>המייל של הרוכש</dt>
              <dd className="checkout-mail">{buyerEmail}</dd>
            </div>
          </dl>
          {draft.personalMessage.trim() && (
            <div className="checkout-message">
              <h4>הברכה האישית</h4>
              <p>{draft.personalMessage.trim()}</p>
            </div>
          )}
        </div>
        <div className="checkout-pay">
          <h3>סיכום לתשלום</h3>
          <div className="checkout-line">
            <span>{packagesPhrase(n)}</span>
            <bdi dir="ltr" data-price>{ils(subtotal)}</bdi>
          </div>
          {discount > 0 && (
            <div className="checkout-line checkout-discount-line">
              <span>{discountLabel}</span>
              <bdi dir="ltr">− {ils(discount)}</bdi>
            </div>
          )}
          <div className="checkout-line checkout-total">
            <span>סה״כ לתשלום</span>
            <strong data-price>{ils(total)}</strong>
          </div>
          <div className="checkout-line checkout-plan-summary">
            <span>{plan === 'six' ? '6 תשלומים של' : 'בתשלום אחד'}</span>
            <strong data-price>{ils(plan === 'six' ? monthly : total)}</strong>
          </div>
          {plan === 'six' && <p className="checkout-small one-time" data-one-time>{INSTALLMENTS_NOTE}</p>}
          <p className="checkout-small checkout-club-line">חברות ב־Petite Club כלולה במחיר המתנה, ללא דמי מנוי וללא צורך בחידוש.</p>
        </div>
        <p className="checkout-email-note">
          אישור הרכישה והחשבונית יישלחו למייל של הרוכש.
          <br />
          שובר המתנה יישלח בהתאם לאופן המסירה שבחרתם.
        </p>
        <div className="checkout-consent" data-gift-consents>
          <h3>רגע לפני השלמת הרכישה</h3>
          <p className="checkout-small">
            למידע נוסף ניתן לעיין בעמוד <Link to="/faq">לפני שרוכשים</Link>.
          </p>
          <label>
            <input type="checkbox" checked={acceptGiftModel} onChange={(e) => setAcceptGiftModel(e.target.checked)} />
            <span data-consent="gift-model">{GIFT_DESIGN_MODEL_CONSENT}</span>
          </label>
          <label>
            <input type="checkbox" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} />
            <span data-consent="terms">
              קראתי ואני מסכים/ה ל<Link to="/terms">תקנון ותנאי השימוש</Link> ול<Link to="/privacy">מדיניות הפרטיות</Link>.
            </span>
          </label>
        </div>
        {error && (
          <p className="checkout-hint gift-error" role="alert">
            {error}
          </p>
        )}
        <button
          className="checkout-primary checkout-confirm"
          type="button"
          onClick={handlePay}
          disabled={submitting || !acceptTerms || !acceptGiftModel}
        >
          {!submitting && <Lock aria-hidden="true" />}
          {submitting ? 'מעבדים את ההזמנה…' : 'לתשלום ואישור ההזמנה'}
        </button>
        <button type="button" className="checkout-back" onClick={() => go('payment')}>
          חזרה לפרטי התשלום
        </button>
      </div>,
    )
  }

  return (
    <div className="min-h-screen bg-[#F8F6F2]" data-prices-pending={pricesKnown ? undefined : true}>
      <Header />
      <main className="gift-v15" data-screen="gift-v15" aria-busy={!pricesKnown && !pricesFailed}>
        <section className="gift-intro">
          <p className="ey">Gift Card</p>
          <h1>
            <EditableText k="gift.title">{'מתנה קטנה, חלומות גדולים.'}</EditableText>
          </h1>
          <EditableText k="gift.5" as="p">
            {'העניקו לילדים מרחב משלהם לגדול, לחלום וליצור זיכרונות יפים.'}
          </EditableText>
          <Signature />
          <img className="gift-hero-photo" src="/assets/gift/gift-card-v8.webp" alt="כרטיס מתנה Petite Dreams בגוון שמנת עם סרט פשתן" width={1200} height={737} fetchPriority="high" />
          <div className="unit-price">
            <p className="unit-label">לחבילת עיצוב אחת</p>
            <span className="price">
              <bdi dir="ltr" data-price>{ils(Math.round((unit / 6) * 100) / 100)}</bdi>
            </span>
            <p>
              לחודש לשישה חודשים <u>בלבד</u>
              <br />
              <span data-price>או {unit.toLocaleString('he-IL')} ₪ בתשלום אחד</span>
            </p>
            <p className="one-time" data-one-time>{INSTALLMENTS_NOTE}</p>
          </div>
          <div className="quantity">
            <h2>כמה חבילות עיצוב תרצו להעניק?</h2>
            <div className="counter">
              <button type="button" aria-label="הפחתת כמות" disabled={n <= 1} onClick={() => update({ packagesCount: Math.max(1, n - 1) })}>
                −
              </button>
              <output aria-live="polite" data-gift-count>
                {n}
              </output>
              <button
                type="button"
                aria-label="הוספת כמות"
                disabled={n >= maxPackages}
                onClick={() => update({ packagesCount: Math.min(maxPackages, n + 1) })}
              >
                +
              </button>
            </div>
            <div className="offer" data-gift-discount>
              <strong dir="ltr">{EXTRA_ROOM_DISCOUNT_PERCENT}%</strong>
              <span>
                הנחה על כל חדר נוסף
                <br />
                באותה הזמנה
              </span>
            </div>
          </div>
        </section>

        <section className="gift-benefits-panel">
          <h2>מה כוללת המתנה?</h2>
          <div className="benefit">
            <h3>חבילת עיצוב מלאה לחדר ילדים</h3>
            <p>עיצוב שנבחר בהתאמה לילדים, הדמיות, רשימת קניות עם קישורים ישירים ומדריכים ליישום העיצוב בבית, בקצב שלכם.</p>
          </div>
          <div className="benefit-plus" aria-hidden="true">
            +
          </div>
          <div className="benefit club-benefit">
            <h3 className="club-brand" dir="ltr">
              Petite Club
            </h3>
            <p className="club-membership">
              <strong>חברות במועדון</strong> שממשיך ללוות את המשפחה גם כשהילדים גדלים והצרכים משתנים.
            </p>
            <p className="club-included">החברות כלולה במתנה, ללא דמי מנוי וללא צורך בחידוש.</p>
            <p className="club-copy">
              באזור האישי ייהנו מקבלי המתנה מתכנים מקצועיים, טיפים, השראות מתחדשות, המלצות והטבות בלעדיות, בהתאמה לחבילות העיצוב, לגיל
              הילדים ולצרכיהם המשתנים לאורך השנים.
            </p>
          </div>
          <GiftElla />
          <p className="support item-disclosure">הפריטים והחומרים לעיצוב החדר נרכשים בנפרד.</p>
        </section>

        <section>
          <form onSubmit={handleSubmit} noValidate>
            <div className="formgroup">
              <p className="ey">To</p>
              <h2>למי המתנה?</h2>
              <div className="field">
                <label htmlFor="gift-recipient">שם או שמות מקבלי המתנה</label>
                <input
                  id="gift-recipient"
                  dir="rtl"
                  placeholder="שם מקבלי המתנה"
                  value={draft.recipientNames}
                  maxLength={200}
                  onChange={(e) => update({ recipientNames: e.target.value })}
                />
              </div>
              {direct && (
                <div className="field">
                  <label htmlFor="gift-recipient-email">כתובת המייל של מקבלי המתנה</label>
                  <input
                    id="gift-recipient-email"
                    type="email"
                    dir="ltr"
                    placeholder="כתובת מייל"
                    value={draft.recipientEmail}
                    onChange={(e) => update({ recipientEmail: e.target.value })}
                  />
                </div>
              )}
            </div>
            <div className="formgroup">
              <p className="ey">From</p>
              <h2>ממי המתנה?</h2>
              <div className="field">
                <label htmlFor="gift-sender">שם מעניקי המתנה</label>
                <input
                  id="gift-sender"
                  dir="rtl"
                  placeholder="השם שיופיע על הברכה"
                  value={draft.giverName}
                  maxLength={120}
                  onChange={(e) => update({ giverName: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="gift-buyer-email">כתובת המייל של הרוכש</label>
                <input
                  id="gift-buyer-email"
                  type="email"
                  dir="ltr"
                  placeholder="כתובת מייל"
                  value={draft.buyerEmail ?? user?.email ?? ''}
                  onChange={(e) => update({ buyerEmail: e.target.value })}
                />
              </div>
            </div>
            <div className="formgroup">
              <p className="ey">Personal Message</p>
              <h2>ברכה אישית</h2>
              <textarea
                aria-label="ברכה אישית"
                dir="rtl"
                maxLength={500}
                value={draft.personalMessage}
                onChange={(e) => update({ personalMessage: e.target.value })}
              />
            </div>
            <div className="formgroup">
              <p className="ey">Delivery</p>
              <h2>איך תרצו למסור את המתנה?</h2>
              <label className="choice">
                שלחו ישירות למקבלי המתנה
                <input type="radio" name="delivery" checked={direct} onChange={() => update({ deliveryMethod: 'email' })} />
              </label>
              <label className="choice">
                שלחו אליי ואעביר בעצמי
                <input type="radio" name="delivery" checked={!direct} onChange={() => update({ deliveryMethod: 'self' })} />
              </label>
            </div>
            <div className="order-summary" aria-live="polite">
              <h2>סיכום ההזמנה</h2>
              <div className="summary-line">
                <div className="summary-description">
                  <span>{packagesPhrase(n)}</span>
                  {n > 1 && <small>{`${n} × ${unit} ₪`}</small>}
                </div>
                <bdi dir="ltr" data-price>{ils(subtotal)}</bdi>
              </div>
              {discount > 0 && (
                <div className="summary-line">
                  <span>{discountLabel}</span>
                  <bdi dir="ltr">− {ils(discount)}</bdi>
                </div>
              )}
              <p className="summary-club">
                חברות ב־<span dir="ltr">Petite Club</span> כלולה במחיר
              </p>
              <div className="summary-total">
                <span>סה״כ לתשלום</span>
                <strong data-gift-total>
                  <bdi dir="ltr" data-price>{ils(total)}</bdi>
                </strong>
              </div>
              <p className="support" data-price>או 6 תשלומים של {amountText(monthly)} ₪</p>
              <p className="summary-validity">{VOUCHER_VALIDITY}.</p>
            </div>
            {error && (
              <p className="gift-error" role="alert">
                {error}
              </p>
            )}
            {pricesFailed && !pricesKnown && (
              <p className="gift-error" role="alert" data-prices-failed>
                לא הצלחנו לטעון את המחירים כרגע.{' '}
                <button type="button" className="underline" onClick={loadPrices}>ניסיון נוסף</button>
              </p>
            )}
            <button className="primary" type="submit" disabled={!pricesKnown}>
              המשך לתשלום
            </button>
            <EditableText k="gift.12" as="p" className="support gift-payment-note">
              {'התשלום מתבצע במערכת התשלום של האתר. השובר יופק ויישלח בהתאם לאופן המסירה שנבחר, לאחר אישור התשלום בלבד. החשבונית תונפק על שם הרוכש.'}
            </EditableText>
          </form>
        </section>

        <section className="secondary preview" data-gift-preview>
          <p className="ey">Preview</p>
          <h2>תצוגה מקדימה</h2>
          <VoucherCard {...draft} />
          <p className="support preview-note">קוד השובר וה־QR מוצגים להמחשה. הפעילים יופקו לאחר אישור התשלום.</p>
        </section>
      </main>
      <GiftFooter />
    </div>
  )
}
