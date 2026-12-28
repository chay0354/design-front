import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Header } from '../components/Header'
import { Footer, readFooterConfig } from '../components/Footer'
import { GiftLine } from '../components/GiftBanner'
import { PageLoading } from '../components/PageLoading'
import { BRAND, BrandDivider } from '../components/brand'
import { VoucherCard } from '../components/VoucherCard'
import { useSiteTexts } from '../data/siteTexts'
import { apiFetch } from '../utils/backend'
import { setPendingVoucher } from '../utils/tracking'

interface VoucherStatus {
  valid: boolean
  reason: 'not_found' | 'cancelled' | 'used' | 'expired' | null
  code?: string
  packagesCount?: number
  packagesRemaining?: number
  recipientNames?: string
  giverName?: string
  personalMessage?: string
}

const reasons: Record<string, string> = {
  not_found: 'לא הצלחנו למצוא את השובר הזה. כדאי לבדוק שהקישור הועתק במלואו.',
  cancelled: 'השובר הזה אינו פעיל עוד.',
  used: 'כל חבילות העיצוב שבשובר הזה כבר מומשו. מקווים שנהניתם מהחדר החדש!',
  expired: 'תוקף השובר הזה הסתיים.',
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
    apiFetch<VoucherStatus>(`/api/vouchers/${encodeURIComponent(code)}`, { auth: false })
      .then(setStatus)
      .catch(() => setStatus({ valid: false, reason: 'not_found' }))
  }, [code])

  // The gift opens at the top of the page once it has loaded (the email link must not land mid-page).
  useEffect(() => {
    if (status) window.scrollTo(0, 0)
  }, [status])

  if (!status) return <PageLoading />

  const start = () => {
    // The code rides along through the questionnaire to the order, where it is redeemed.
    setPendingVoucher(status.code || code)
    navigate('/questionnaire')
  }

  // Saves only the card itself — no header, buttons or page text — as a sharp PNG for sharing or printing.
  const saveCard = async () => {
    const node = card.current?.querySelector<HTMLElement>('[data-voucher-card]')
    if (!node) return
    setSaving(true)
    try {
      const { toPng } = await import('html-to-image')
      const dataUrl = await toPng(node, { pixelRatio: 3, backgroundColor: '#F8F6F2', cacheBust: true })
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
      <main className="mx-auto max-w-md px-5 pt-8 pb-14 text-center sm:pt-12">
        {status.valid ? (
          <>
            <p className="text-[14px] font-light tracking-[0.45em] [word-spacing:0.5em] text-[#6E6A55] [direction:ltr]">
              JUST FOR YOU
            </p>
            <BrandDivider />
            <div ref={card} className="mt-4 print:mt-0">
              <VoucherCard
                recipientNames={status.recipientNames || ''}
                giverName={status.giverName || ''}
                personalMessage={status.personalMessage || ''}
                packagesCount={status.packagesRemaining || status.packagesCount || 1}
                code={status.code}
                showValidity
              />
            </div>
            <div className="print:hidden">
              <button
                type="button"
                onClick={start}
                className="mt-8 w-full max-w-[340px] py-3.5 text-[17px] text-white transition-opacity hover:opacity-90"
                style={{ backgroundColor: BRAND.brown }}
              >
                העיצוב מתחיל כאן
              </button>
              <div>
                <button type="button" onClick={() => void saveCard()} disabled={saving} className="mt-4 text-[15px] underline underline-offset-4 disabled:opacity-60" style={{ color: BRAND.ink }}>
                  {saving ? 'שומרים…' : 'שמירת השובר'}
                </button>
              </div>
              <p className="mx-auto mt-5 max-w-[340px] text-[14px] leading-7">
                בחרו את חבילת העיצוב המתאימה לכם והתחילו ליצור לילדים מרחב משלהם.
              </p>
            </div>
          </>
        ) : (
          <div className="pt-6">
            <p className="text-[12px] tracking-[0.4em] text-[#7E7469] [direction:ltr]">GIFT VOUCHER</p>
            <h1 className="mt-3 text-[1.9rem] font-normal" style={{ color: BRAND.ink }}>
              שובר מתנה
            </h1>
            <BrandDivider />
            <p className="mt-2 text-[15px] leading-7">{reasons[status.reason || 'not_found']}</p>
            <p className="mt-4 text-[14px] leading-7">נשמח לעזור בכל שאלה.</p>
            <a
              href={`mailto:${supportEmail}?subject=${encodeURIComponent(`שאלה לגבי שובר מתנה ${status.code || code}`)}`}
              className="mt-5 inline-block border border-[#3C3834] bg-white/60 px-8 py-3 text-[15px]"
              style={{ color: BRAND.ink }}
            >
              יצירת קשר
            </a>
          </div>
        )}
      </main>
      <Footer />
    </div>
  )
}
