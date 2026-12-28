import { apiUrl } from '../utils/api'
import '../styles/voucher.css'

export const DEFAULT_GIFT_BLESSING = 'כי לכל ילד מגיע מקום משלו לחלום, לדמיין ולגדול בו.'

export function packagesPhrase(count: number) {
  return count === 1 ? 'חבילת עיצוב אחת' : `${count} חבילות עיצוב`
}

/** Singular "קיבלת" for one recipient; "קיבלתם" for 2+ names or a family. */
export function isPluralRecipients(names: string): boolean {
  const n = names.trim()
  if (!n) return true
  if (/משפח|כולם|הילדים|הנכדים/.test(n)) return true
  if (/[,،/&+]/.test(n)) return true
  // "ליאב וניר" / "ליאב ו ניר"
  if (/\S\s+ו\S/.test(n) || /\S\s+ו\s+\S/.test(n)) return true
  return false
}

/** "למתן" / "לליאב, ניר ואלון" — ל' before the typed recipient(s). */
export function toRecipientLabel(names: string): string {
  const n = names.trim()
  if (!n) return 'למקבלי המתנה'
  return `ל${n}`
}

export function receivedPackagesLine(names: string, count: number): string {
  const verb = isPluralRecipients(names) ? 'קיבלתם' : 'קיבלת'
  return `${verb} ${packagesPhrase(count)} לחדרי הילדים`
}

/** What a voucher bought today gets. An issued voucher always shows the real date from its own record. */
export const VOUCHER_VALIDITY = 'תוקף למימוש השובר: שנתיים ממועד הרכישה'

/** "28.12.2028", by Israel time. */
export function voucherDate(validUntil?: string | null) {
  const date = new Date(validUntil || NaN)
  if (Number.isNaN(date.getTime())) return ''
  const part = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric' }).formatToParts(date).map((p) => [p.type, p.value]),
  )
  return `${part.day}.${part.month}.${part.year}`
}

/** "חבילת עיצוב אחת לחדר ילדים" / "3 חבילות עיצוב לחדרי ילדים". */
export function packagesForRooms(count: number) {
  return count === 1 ? 'חבילת עיצוב אחת לחדר ילדים' : `${count} חבילות עיצוב לחדרי ילדים`
}

/** The small star between two hairlines, as on the approved voucher. */
export function VoucherSignature({ className = 'v-signature' }: { className?: string }) {
  return (
    <div className={className} aria-hidden="true">
      <span />
      <svg viewBox="0 0 24 24">
        <path d="M12 0c.6 6.3 5.7 11.4 12 12-6.3.6-11.4 5.7-12 12-.6-6.3-5.7-11.4-12-12C6.3 11.4 11.4 6.3 12 0z" />
      </svg>
      <span />
    </div>
  )
}

/**
 * The gift voucher card — one design everywhere: the preview while buying, the page the recipient opens,
 * the buyer's copy, the admin and the saved file. Built to the approved V6 file. Never shows the price.
 */
export function VoucherCard({
  recipientNames,
  giverName,
  personalMessage,
  packagesCount,
  code,
  validUntil,
}: {
  recipientNames: string
  giverName: string
  personalMessage: string
  packagesCount: number
  code?: string
  validUntil?: string | null
}) {
  const until = voucherDate(validUntil)
  return (
    <article data-voucher-card className="pd-voucher">
      <img src="/assets/logo-designed-to-grow.png" alt="Petite Dreams — Designed to Grow" className="v-brand" />
      <div className="v-ribbon">
        <img src="/assets/gift/ribbon-v6.png" alt="" />
      </div>
      <h2 className="v-title">שובר מתנה</h2>
      <p className="v-sub">מתנה קטנה, חלומות גדולים.</p>
      <VoucherSignature />
      <h3 className="v-to">{toRecipientLabel(recipientNames)},</h3>
      <p className="v-message">{(personalMessage || '').trim() || DEFAULT_GIFT_BLESSING}</p>
      {giverName.trim() && <p className="v-sender">{giverName.trim()}</p>}
      <p className="v-label">קיבלתם במתנה</p>
      <h3 className="v-package" data-voucher-packages>
        {packagesForRooms(packagesCount)}
      </h3>
      <div className="v-plus" aria-hidden="true">
        +
      </div>
      <h3 className="v-club" dir="ltr">
        Petite Club
      </h3>
      <p className="v-membership">חברות במועדון ללא דמי מנוי וללא צורך בחידוש.</p>
      <p className="v-copy">
        גם אחרי שהחדר מוכן, מחכים לכם באזור האישי ידע מקצועי, טיפים, השראות מתחדשות והטבות בלעדיות, בהתאמה לגילם ולצורכיהם המשתנים של ילדיכם לאורך השנים.
      </p>
      <div className="v-ella-plus" aria-hidden="true">
        +
      </div>
      <div className="v-ella" data-voucher-ella>
        <div className="v-ella-head">
          <div className="v-ella-mark">
            <div className="v-ella-meet">MEET</div>
            <div className="v-ella-name">Ella</div>
          </div>
          <h3 className="v-ella-role">
            מעצבת הפנים
            <br />
            הדיגיטלית שלכם
          </h3>
        </div>
        <p className="v-ella-desc">ליווי אישי לאורך יישום העיצוב בבית.</p>
        <p className="v-ella-included">כלולה במועדון, ללא תשלום נוסף.</p>
      </div>
      <div className="v-code">
        <span>קוד מימוש</span>
        <b dir="ltr">{code || 'PD-XXXXXXXX'}</b>
      </div>
      {code ? (
        <img src={apiUrl(`/api/vouchers/${encodeURIComponent(code)}/qr.png`)} alt="קוד QR למימוש השובר" crossOrigin="anonymous" className="v-qr" />
      ) : (
        <div className="v-qr v-qr-demo">
          <span>
            QR
            <br />
            להמחשה
          </span>
        </div>
      )}
      <p className="v-expiry">{until ? <>תוקף למימוש השובר: עד <bdi dir="ltr">{until}</bdi></> : code ? 'התאריך האחרון למימוש מופיע באישור הרכישה' : VOUCHER_VALIDITY}</p>
      <p className="v-url">petite-dreams.com</p>
    </article>
  )
}
