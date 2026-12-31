import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Header } from '../components/Header'
import { GiftLine, keepGift } from '../components/GiftBanner'
import { GiftFooter } from '../components/GiftFooter'
import { readFooterConfig } from '../components/Footer'
import { PageLoading } from '../components/PageLoading'
import { BRAND } from '../components/brand'
import { VoucherCard, VoucherSignature } from '../components/VoucherCard'
import { useSiteTexts } from '../data/siteTexts'
import { ApiError, apiFetch } from '../utils/backend'

interface VoucherStatus {
  valid: boolean
  reason: 'not_found' | 'cancelled' | 'used' | 'expired' | 'offline' | 'busy' | null
  code?: string
  packagesCount?: number
  packagesRemaining?: number
  recipientNames?: string
  giverName?: string
  personalMessage?: string
  validUntil?: string | null
}

const reasons: Record<string, string> = {
  not_found: 'לא הצלחנו למצוא את השובר הזה. כדאי לבדוק שהקישור הועתק במלואו.',
  cancelled: 'השובר הזה אינו פעיל עוד.',
  used: 'כל חבילות העיצוב שבשובר הזה כבר מומשו. מקווים שנהניתם מהחדר החדש!',
  expired: 'תוקף השובר הזה הסתיים.',
  busy: 'היו יותר מדי ניסיונות. אפשר לנסות שוב בעוד כמה דקות.',
  offline: 'לא הצלחנו לטעון את השובר כרגע. כדאי לרענן את העמוד ולנסות שוב.',
}

/** Shown when a gift link or code cannot be used. `retry` only when the answer did not arrive. */
const loadGift = (code: string) =>
  apiFetch<VoucherStatus>(`/api/vouchers/${encodeURIComponent(code)}`, { auth: false }).catch((err): VoucherStatus => ({ valid: false, reason: err instanceof ApiError && err.status === 429 ? 'busy' : 'offline' }))

/**
 * Where the QR on the voucher leads: checks the gift, keeps it for this visit and opens the home page with the gift
 * strip. The code never reaches the home page address. A gift that cannot be used shows why, with a way to get help.
 */
export function GiftStartPage() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    void loadGift(code).then((status) => {
      if (!active) return
      if (!status.valid) return setFailed(true)
      keepGift(status.code || code)
      navigate('/', { replace: true })
    })
    return () => { active = false }
  }, [code, navigate])
  return failed ? <GiftRedeemPage /> : <PageLoading />
}

/**
 * The gift, opened: the page behind the "לפתיחת המתנה" button in the recipient's email (and the WhatsApp link).
 * No sign-in needed to open, view or save it — the voucher is redeemed only when an order completes.
 */
export function GiftRedeemPage() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const { saved } = useSiteTexts()
  const supportEmail = readFooterConfig(saved).email || 'studio@petite-dreams.com'
  const [status, setStatus] = useState<VoucherStatus | null>(null)
  const [saving, setSaving] = useState(false)
  const card = useRef<HTMLDivElement>(null)

  useEffect(() => {
    document.title = 'מתנה מחכה לכם | PETITE DREAMS'
    void loadGift(code).then(setStatus)
  }, [code])

  // The gift opens at the top of the page once it has loaded (the email link must not land mid-page).
  useEffect(() => {
    if (status) window.scrollTo(0, 0)
  }, [status])

  if (!status) return <PageLoading />

  const packages = status.packagesRemaining || status.packagesCount || 1

  const start = () => {
    // The gift rides along through the site and the questionnaire to the order, where it is redeemed.
    keepGift(status.code || code)
    navigate('/')
  }

  // Saves only the card itself — no header, buttons or page text — as a sharp PNG for sharing or printing.
  const saveCard = async () => {
    const node = card.current?.querySelector<HTMLElement>('[data-voucher-card]')
    if (!node) return
    setSaving(true)
    try {
      const { toPng } = await import('html-to-image')
      const options = { pixelRatio: 3, backgroundColor: '#FCFAF6', cacheBust: true }
      // Safari can leave the pictures (the QR among them) out of the first drawing; the second one has them.
      if (/^((?!chrome|android|crios).)*safari/i.test(navigator.userAgent)) await toPng(node, options)
      const dataUrl = await toPng(node, options)
      const link = document.createElement('a')
      link.href = dataUrl
      link.download = `petite-dreams-gift-${status.code || code}.png`
      link.click()
    } catch {
      window.print()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F8F6F2]" style={{ color: BRAND.body }}>
      <Header />
      {status.valid && <div className="print:hidden"><GiftLine gift={status} next="לחצו על ״העיצוב מתחיל כאן״, והשובר יישמר להזמנה." /></div>}
      <main className="pd-voucher-page">
        {status.valid ? (
          <>
            <p className="gv-ey">JUST FOR YOU</p>
            <VoucherSignature className="gv-signature" />
            <div ref={card}>
              <VoucherCard
                recipientNames={status.recipientNames || ''}
                giverName={status.giverName || ''}
                personalMessage={status.personalMessage || ''}
                packagesCount={packages}
                code={status.code}
                validUntil={status.validUntil}
              />
            </div>
            <div className="gv-actions print:hidden">
              <button type="button" onClick={start} className="gv-primary">
                העיצוב מתחיל כאן
              </button>
              <button type="button" onClick={() => void saveCard()} disabled={saving} className="gv-secondary">
                {saving ? 'שומרים…' : 'שמירת השובר'}
              </button>
              <p className="gv-help">
                {packages === 1
                  ? 'בחרו את חבילת העיצוב המתאימה לכם והתחילו ליצור לילדים מרחב משלהם.'
                  : 'בחרו את חבילות העיצוב המתאימות לכם והתחילו ליצור לילדים מרחבים משלהם.'}
              </p>
            </div>
          </>
        ) : (
          <div>
            <p className="gv-ey">GIFT VOUCHER</p>
            <h1>שובר מתנה</h1>
            <VoucherSignature className="gv-signature" />
            <p className="gv-lead">{reasons[status.reason || 'not_found']}</p>
            <p className="gv-lead">נשמח לעזור בכל שאלה.</p>
            <a
              href={`mailto:${supportEmail}?subject=${encodeURIComponent(`שאלה לגבי שובר מתנה ${status.code || code}`)}`}
              className="gv-secondary"
            >
              יצירת קשר
            </a>
          </div>
        )}
      </main>
      <GiftFooter />
    </div>
  )
}
