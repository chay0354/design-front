import { useEffect, useMemo, useState } from 'react'
import { MeetElla } from '../components/MeetElla'
import { GIFT_DESIGN_MODEL_CONSENT, TERMS_CONSENT } from '../utils/consultConfig'
import { Link, useNavigate } from 'react-router-dom'
import { Check, Copy, Gift, Mail, MessageCircle, Minus, Plus, Send, User } from 'lucide-react'
import { BRAND } from '../components/brand'
import { Header } from '../components/Header'
import { Footer } from '../components/Footer'
import { BrushTitle } from '../components/BrushTitle'
import {
  DEFAULT_GIFT_BLESSING,
  VoucherCard,
  packagesPhrase,
  receivedPackagesLine,
} from '../components/VoucherCard'
import { useAuth } from '../contexts/AuthContext'
import { apiFetch, ApiError } from '../utils/backend'
import { EXTRA_ROOM_DISCOUNT_PERCENT, SHOW_PACKAGE_PRICE } from '../utils/questionnaire'
import { EditableText } from '../components/EditableText'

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
    if (!raw) return emptyDraft
    const parsed = JSON.parse(raw) as Partial<GiftDraft>
    return {
      ...emptyDraft,
      ...parsed,
      personalMessage: parsed.personalMessage?.trim() ? parsed.personalMessage : DEFAULT_GIFT_BLESSING,
    }
  } catch {
    return emptyDraft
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

const inputClass =
  'w-full rounded-[3px] border border-[#D3C8BC] bg-white/90 py-3 pe-4 ps-11 text-[15px] text-[#3C3834] placeholder:text-[#9A8F84] focus:border-[#A99B8A] focus:outline-none'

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
    <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
      <a
        href={whatsappHref(voucher)}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center justify-center gap-2 rounded-full bg-[#25D366] px-6 py-3 text-white hover:bg-[#1EBE5A]"
      >
        <MessageCircle className="h-4 w-4" />
        שיתוף בוואטסאפ
      </a>
      <button
        type="button"
        onClick={copy}
        className="inline-flex items-center justify-center gap-2 rounded-full border border-[#E2D8CC] bg-white px-6 py-3 text-[#3C3834] hover:bg-[#F8F4EF]"
      >
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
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
      return `שלחנו את השובר במייל אל ${voucher.recipientEmail}, ואישור רכישה אלייך.`
    }
    if (voucher.deliveryMethod === 'whatsapp') {
      return delivery?.buyerEmailed
        ? 'עכשיו נשאר רק לשתף את השובר בוואטסאפ. שלחנו לך גם אישור רכישה במייל.'
        : 'עכשיו נשאר רק לשתף את השובר בוואטסאפ.'
    }
    return delivery?.buyerEmailed || delivery?.recipientEmailed
      ? 'שלחנו את השובר אלייך במייל — אפשר להעביר אותו בכל דרך.'
      : 'השובר מוכן — אפשר להעביר אותו בכל דרך, או לשלוח שוב במייל למטה.'
  })()

  const resendEmail = async () => {
    setResending(true)
    setResendNote('')
    try {
      await apiFetch(`/api/vouchers/purchased/${voucher.id}/resend-email`, { method: 'POST', body: {} })
      setResendNote('המייל נשלח מחדש. בדקי גם בספאם.')
    } catch (err) {
      setResendNote(err instanceof ApiError ? err.message : 'שליחה מחדש נכשלה.')
    } finally {
      setResending(false)
    }
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-10 text-center">
      <BrushTitle as="h1">השובר מוכן!</BrushTitle>
      <p className="mt-4 text-sm leading-6 text-[#6F6A64]">
        {statusText}
        {orderNumber ? ` מספר הזמנה: ${orderNumber}.` : ''}
      </p>
      <div className="mt-6">
        <VoucherCard {...voucher} />
      </div>
      <div className="mt-6">
        <VoucherShareActions voucher={voucher} />
      </div>
      <div className="mt-4">
        <button
          type="button"
          onClick={resendEmail}
          disabled={resending}
          className="text-sm text-[#A88A72] underline hover:text-[#8A6A52] disabled:opacity-60"
        >
          {resending ? 'שולח מייל...' : 'שליחת השובר במייל מחדש'}
        </button>
        {resendNote ? <p className="mt-2 text-xs text-[#6F6A64]">{resendNote}</p> : null}
      </div>
      <p className="mt-6 text-xs text-[#8A847C]">
        החשבונית תונפק על שמך. אפשר לחזור לשובר בכל עת מהקישור:{' '}
        <Link to={`/gift/voucher/${voucher.id}`} className="underline">
          השובר שלי
        </Link>
      </p>
    </div>
  )
}

export function GiftVoucherPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [draft, setDraft] = useState<GiftDraft>(loadDraft)
  const [prices, setPrices] = useState<Record<string, number>>({})
  const [maxPackages, setMaxPackages] = useState(5)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{
    voucher: PurchasedVoucher
    orderNumber: number
    delivery?: DeliveryStatus
  } | null>(null)
  const [step, setStep] = useState<'form' | 'summary'>('form')
  const [acceptTerms, setAcceptTerms] = useState(false)
  const [acceptGiftModel, setAcceptGiftModel] = useState(false)

  useEffect(() => {
    document.title = 'שובר מתנה | PETITE DREAMS'
    apiFetch<{ maxPackages: number; prices: Record<string, number> }>('/api/vouchers/prices', { auth: false })
      .then((data) => {
        setPrices(data.prices)
        setMaxPackages(data.maxPackages)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    saveDraft(draft)
  }, [draft])

  const update = (partial: Partial<GiftDraft>) => setDraft((current) => ({ ...current, ...partial }))
  const price = prices[String(draft.packagesCount)]

  const validation = useMemo(() => {
    if (!draft.recipientNames.trim()) return 'יש למלא את שמות מקבלי המתנה'
    if (!draft.giverName.trim()) return 'יש למלא את שם מעניק המתנה'
    if (draft.deliveryMethod === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.recipientEmail.trim())) {
      return 'יש למלא כתובת מייל תקינה של מקבל המתנה'
    }
    return ''
  }, [draft])

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    if (validation) {
      setError(validation)
      return
    }
    if (!user) {
      sessionStorage.setItem('intended_path', '/gift')
      navigate('/login')
      return
    }
    setError('')
    setStep('summary')
    window.scrollTo(0, 0)
  }

  const handlePay = async () => {
    if (!acceptTerms || !acceptGiftModel) {
      setError('יש לסמן את שני האישורים כדי להשלים את ההזמנה')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const data = await apiFetch<{
        voucher: PurchasedVoucher
        orderNumber: number
        delivery?: DeliveryStatus
      }>('/api/vouchers', {
        body: { ...draft, acceptedTerms: true, acceptedConsents: [GIFT_DESIGN_MODEL_CONSENT, TERMS_CONSENT] },
      })
      saveDraft(null)
      setResult(data)
      window.scrollTo(0, 0)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'התשלום נכשל. נסי שוב.')
    } finally {
      setSubmitting(false)
    }
  }

  if (result) {
    return (
      <div className="min-h-screen bg-[#E3DED6]">
        <Header />
        <VoucherConfirmation
          voucher={result.voucher}
          orderNumber={result.orderNumber}
          delivery={result.delivery}
        />
        <div className="mx-auto max-w-md px-4 pb-8">
          <MeetElla variant="mini" />
        </div>
        <Footer />
      </div>
    )
  }

  const deliveryLabel: Record<Delivery, string> = {
    email: `במייל אל ${draft.recipientEmail}`,
    whatsapp: 'שיתוף בוואטסאפ על ידך',
    self: 'למייל שלך, להעברה עצמית',
  }

  if (step === 'summary') {
    return (
      <div className="min-h-screen bg-[#E3DED6]">
        <Header />
        <main className="mx-auto max-w-md px-4 py-8">
          <EditableText k="gift.1" as="h1" className="text-center text-[22px] font-medium text-[#2F2A26]">{"סיכום הזמנה"}</EditableText>
          <div className="mt-6 space-y-4">
            <section className="rounded-[18px] border border-[#EEE6DC] bg-white p-4">
              <div className="flex items-baseline justify-between gap-3">
                <EditableText k="gift.2" as="h2" className="text-[16px] font-medium text-[#2F2A26]">{"שובר מתנה"}</EditableText>
                {SHOW_PACKAGE_PRICE && price ? <span className="text-[16px] text-[#2F2A26]">₪{price}</span> : null}
              </div>
              <p className="mt-1 text-[14px] leading-6 text-[#5F574F]">
                {receivedPackagesLine(draft.recipientNames, draft.packagesCount)}
              </p>
              <dl className="mt-3 space-y-1 text-[14px] text-[#5F574F]">
                <div className="flex gap-2">
                  <dt>למי:</dt>
                  <dd>{draft.recipientNames}</dd>
                </div>
                <div className="flex gap-2">
                  <dt>ממי:</dt>
                  <dd>{draft.giverName}</dd>
                </div>
                <div className="flex gap-2">
                  <dt>מסירה:</dt>
                  <dd>{deliveryLabel[draft.deliveryMethod]}</dd>
                </div>
              </dl>
              {SHOW_PACKAGE_PRICE && price ? (
                <div className="mt-3 flex justify-between border-t border-[#F0E9E0] pt-3 text-[15px] text-[#2F2A26]">
                  <EditableText k="gift.3" as="span">{"סה״כ לתשלום"}</EditableText>
                  <span>₪{price}</span>
                </div>
              ) : null}
            </section>

            <aside>
              <EditableText k="gift.4" as="p" className="mb-3 text-center text-[13px] text-[#6F665D]">{"כך ייראה השובר"}</EditableText>
              <VoucherCard {...draft} />
            </aside>

            <MeetElla variant="mini" />

            <div className="space-y-3" data-gift-consents>
              <label className="flex cursor-pointer items-start gap-3 text-[13px] leading-6 text-[#3B342E]">
                <input
                  type="checkbox"
                  checked={acceptGiftModel}
                  onChange={(e) => setAcceptGiftModel(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#8A917D]"
                />
                <span data-consent="gift-model">{GIFT_DESIGN_MODEL_CONSENT}</span>
              </label>
              <label className="flex cursor-pointer items-start gap-3 text-[13px] leading-6 text-[#3B342E]">
                <input
                  type="checkbox"
                  checked={acceptTerms}
                  onChange={(e) => setAcceptTerms(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#8A917D]"
                />
                <span data-consent="terms">
                  קראתי ואני מסכים/ה ל
                  <Link to="/terms" className="underline">
                    תקנון ותנאי השימוש
                  </Link>{' '}
                  ול
                  <Link to="/privacy" className="underline">
                    מדיניות הפרטיות
                  </Link>
                  .
                </span>
              </label>
            </div>

            {error && <p className="text-sm text-[#A05A5A]">{error}</p>}

            <button
              type="button"
              onClick={handlePay}
              disabled={submitting || !acceptTerms || !acceptGiftModel}
              className="flex w-full items-center justify-center py-3.5 text-[16px] text-white hover:opacity-90 disabled:opacity-60"
              style={{ backgroundColor: BRAND.brown }}
            >
              {submitting ? 'מעבדים את ההזמנה…' : 'לתשלום ואישור ההזמנה'}
            </button>
            <button
              type="button"
              onClick={() => {
                setStep('form')
                setError('')
              }}
              className="mx-auto flex text-[14px] text-[#5F574F] hover:text-[#2F2A26]"
            >
              חזרה לעריכת השובר
            </button>
          </div>
        </main>
        <Footer />
      </div>
    )
  }

  const deliveryOptions: { value: Delivery; label: string; icon: typeof Mail }[] = [
    { value: 'email', label: 'שליחה במייל למקבלי המתנה', icon: Mail },
    { value: 'whatsapp', label: 'אשתף בעצמי בוואטסאפ', icon: MessageCircle },
    { value: 'self', label: 'שלחו אליי ואעביר בעצמי', icon: Send },
  ]

  return (
    <div className="min-h-screen bg-[#E3DED6]" style={{ color: BRAND.body }}>
      <Header />
      <main className="mx-auto max-w-md px-5 pt-8 pb-14 sm:max-w-lg sm:pt-12">
        <div className="text-center">
          <LinedLabel>
            <EditableText k="gift.label">{'שובר מתנה'}</EditableText>
          </LinedLabel>
          <h1 className="mt-3 text-[1.9rem] leading-tight font-normal sm:text-[2.3rem]" style={{ color: BRAND.ink }}>
            <EditableText k="gift.title">{'מתנה קטנה, חלומות גדולים.'}</EditableText>
          </h1>
          <EditableText k="gift.5" as="p" className="mx-auto mt-3 max-w-sm text-[15px] leading-7">
            {'העניקו לילדים מרחב משלהם לגדול, לחלום וליצור זיכרונות יפים.'}
          </EditableText>
        </div>

        {/* The horizontal gift card: off-white card, linen ribbon, a soft real shadow on the stone background. */}
        <img
          src="/assets/gift/gift-card.webp"
          alt="כרטיס מתנה של Petite Dreams"
          width={1200}
          height={630}
          className="mx-auto mt-6 block h-auto w-full max-w-[420px] drop-shadow-[0_10px_16px_rgba(60,45,30,0.16)]"
        />

        <div className="mt-8">
          <MeetElla variant="mini" />
        </div>

        <div data-gift-discount className="mt-8 flex items-center gap-4 bg-[#F1EEEA] px-5 py-3.5">
          <Gift className="h-8 w-8 shrink-0 text-[#6F5B4B]" strokeWidth={1.1} aria-hidden="true" />
          <span className="h-9 w-px shrink-0 bg-[#C9BDB0]" aria-hidden="true" />
          <p className="text-[15px] leading-6" style={{ color: BRAND.ink }}>
            <EditableText k="gift.7">{'מוסיפים חדר נוסף'}</EditableText>
            <br />
            ונהנים מ־{EXTRA_ROOM_DISCOUNT_PERCENT}% הנחה
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-10 space-y-10">
          <section>
            <div className="flex items-center justify-between gap-4">
              <EditableText k="gift.6" as="h2" className="min-w-0 flex-1 text-[17px] leading-6" >
                {'כמה חבילות עיצוב תרצו להעניק במתנה?'}
              </EditableText>
              <div className="flex shrink-0 items-center gap-2.5" dir="ltr">
                <button
                  type="button"
                  aria-label="פחות חבילות"
                  onClick={() => update({ packagesCount: Math.max(1, draft.packagesCount - 1) })}
                  disabled={draft.packagesCount <= 1}
                  className="flex h-9 w-9 items-center justify-center border border-[#BFB2A4] bg-white/70 text-[#5A544E] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Minus className="h-3.5 w-3.5" strokeWidth={1.6} />
                </button>
                <span className="min-w-6 text-center text-xl" style={{ color: BRAND.ink }}>
                  {draft.packagesCount}
                </span>
                <button
                  type="button"
                  aria-label="יותר חבילות"
                  onClick={() => update({ packagesCount: Math.min(maxPackages, draft.packagesCount + 1) })}
                  disabled={draft.packagesCount >= maxPackages}
                  className="flex h-9 w-9 items-center justify-center border border-[#BFB2A4] bg-white/70 text-[#5A544E] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={1.6} />
                </button>
              </div>
            </div>
            <p className="mt-2.5 text-[14px] text-[#6F6860]" data-gift-total>
              {packagesPhrase(draft.packagesCount)}
              {SHOW_PACKAGE_PRICE && price ? ` · ₪${price}` : ''}
            </p>
          </section>

          <section className="space-y-3">
            <EditableText k="gift.8" as="h2" className="text-[17px]" >{'למי המתנה?'}</EditableText>
            <FieldWithIcon icon={User}>
              <input
                className={inputClass}
                placeholder="שם או שמות מקבלי המתנה"
                value={draft.recipientNames}
                onChange={(e) => update({ recipientNames: e.target.value })}
                maxLength={200}
              />
            </FieldWithIcon>
            <FieldWithIcon icon={Mail}>
              <input
                className={`${inputClass} text-right placeholder:text-right`}
                style={{ paddingRight: '2.75rem', paddingLeft: '1rem' }}
                type="email"
                dir="ltr"
                placeholder={draft.deliveryMethod === 'email' ? 'כתובת המייל של מקבלי המתנה' : 'כתובת המייל של מקבלי המתנה (לא חובה)'}
                value={draft.recipientEmail}
                onChange={(e) => update({ recipientEmail: e.target.value })}
              />
            </FieldWithIcon>
            {draft.deliveryMethod === 'whatsapp' && (
              <input
                className={`${inputClass} ps-4`}
                type="tel"
                dir="ltr"
                placeholder="טלפון מקבלי המתנה לוואטסאפ (לא חובה)"
                value={draft.recipientPhone}
                onChange={(e) => update({ recipientPhone: e.target.value })}
              />
            )}
          </section>

          <section className="space-y-3">
            <EditableText k="gift.9" as="h2" className="text-[17px]" >{'ממי המתנה?'}</EditableText>
            <input
              className={`${inputClass} ps-4`}
              placeholder="שם מעניקי המתנה, למשל: סבא וסבתא"
              value={draft.giverName}
              onChange={(e) => update({ giverName: e.target.value })}
              maxLength={120}
            />
            <div className="pt-2">
              <label htmlFor="gift-blessing" className="mb-2 block text-[17px]">
                ברכה אישית
              </label>
              <textarea
                id="gift-blessing"
                className={`${inputClass} min-h-28 ps-4 leading-7`}
                value={draft.personalMessage}
                onChange={(e) => update({ personalMessage: e.target.value })}
                maxLength={600}
              />
              <EditableText k="gift.10" as="p" className="mt-1.5 text-[13px] text-[#7E7469]">
                {'אפשר לערוך את הברכה או להשאיר אותה כפי שהיא.'}
              </EditableText>
            </div>
          </section>

          <section>
            <EditableText k="gift.11" as="h2" className="mb-3 text-[17px]" >{'איך למסור את המתנה?'}</EditableText>
            <div className="border border-[#D3C8BC] bg-white/70" role="radiogroup">
              {deliveryOptions.map((option, index) => {
                const Icon = option.icon
                const selected = draft.deliveryMethod === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => update({ deliveryMethod: option.value })}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-right text-[15px] ${index > 0 ? 'border-t border-[#E3DBD2]' : ''} ${
                      selected ? 'bg-[#ECE5DC]' : ''
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px] shrink-0 text-[#6F5B4B]" strokeWidth={1.3} />
                    <span className="flex-1" style={{ color: BRAND.ink }}>
                      {option.label}
                    </span>
                    <span className={`flex h-4 w-4 items-center justify-center rounded-full border ${selected ? 'border-[#6F5B4B]' : 'border-[#BFB2A4]'}`}>
                      {selected && <span className="h-2 w-2 rounded-full bg-[#6F5B4B]" />}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>

          <div>
            {error && <p className="mb-3 text-sm text-[#A05A5A]">{error}</p>}
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2.5 py-3.5 text-[17px] text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: BRAND.brown }}
            >
              <Gift className="h-5 w-5" strokeWidth={1.3} />
              {user ? 'המשך לתשלום' : 'התחברות והמשך לתשלום'}
            </button>
            <EditableText k="gift.12" as="p" className="mt-3 text-center text-[12.5px] leading-6 text-[#6F6860]">
              {'התשלום מתבצע במערכת התשלום של האתר. השובר יופק ויישלח בהתאם לאופן המסירה שנבחר, לאחר אישור התשלום בלבד. החשבונית תונפק על שם הרוכש.'}
            </EditableText>
          </div>
        </form>

        <section className="mt-12" data-gift-preview>
          <LinedLabel>
            <EditableText k="gift.13">{'תצוגה מקדימה'}</EditableText>
          </LinedLabel>
          <div className="mt-5">
            <VoucherCard {...draft} />
          </div>
          <p className="mt-3 text-center text-[12px] text-[#7E7469]">קוד השובר וה־QR מוצגים להמחשה. הפעילים יופקו לאחר אישור התשלום.</p>
        </section>
      </main>
      <Footer />
    </div>
  )
}

/** A small heading with thin lines on both sides ("שובר מתנה", "תצוגה מקדימה"). */
function LinedLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-center justify-center gap-4 text-[17px]" style={{ color: BRAND.ink }}>
      <span className="h-px w-16 bg-[#B9AE9F] sm:w-24" aria-hidden="true" />
      {children}
      <span className="h-px w-16 bg-[#B9AE9F] sm:w-24" aria-hidden="true" />
    </p>
  )
}

function FieldWithIcon({ icon: Icon, children }: { icon: typeof Mail; children: React.ReactNode }) {
  return (
    <span className="relative block">
      {children}
      <Icon className="pointer-events-none absolute top-1/2 right-3.5 h-[18px] w-[18px] -translate-y-1/2 text-[#6F6860]" strokeWidth={1.3} />
    </span>
  )
}
