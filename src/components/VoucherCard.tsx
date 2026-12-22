import { apiUrl } from '../utils/api'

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

export const VOUCHER_VALIDITY = 'תוקף השובר: 5 שנים ממועד הרכישה'

/** "חבילת עיצוב אחת לחדר ילדים" / "3 חבילות עיצוב לחדרי ילדים". */
export function packagesForRooms(count: number) {
  return count === 1 ? 'חבילת עיצוב אחת לחדר ילדים' : `${count} חבילות עיצוב לחדרי ילדים`
}

/**
 * The gift voucher card — one design everywhere: the preview while buying, the page the recipient opens,
 * the admin, and the saved / printed file. A vertical off-white card with a thin inner frame and a linen
 * ribbon; it reads like a personal greeting card: "ל<name>," → the giver's own words → the giver's name.
 * Never shows the price.
 */
export function VoucherCard({
  recipientNames,
  giverName,
  personalMessage,
  packagesCount,
  code,
  showValidity = false,
}: {
  recipientNames: string
  giverName: string
  personalMessage: string
  packagesCount: number
  code?: string
  showValidity?: boolean
}) {
  const ink = '#3C3834'
  return (
    <div
      data-voucher-card
      className="relative mx-auto w-full max-w-[340px] bg-[#FBF7F1] p-2.5 shadow-[0_10px_28px_rgba(60,56,52,0.14)]"
      style={{ color: ink }}
    >
      <div className="border border-[#B9A895] px-5 pt-6 pb-6 text-center">
        <img src="/assets/logo-designed-to-grow.png" alt="Petite Dreams" className="mx-auto h-11 w-auto" />
        <img src="/assets/gift/ribbon.png" alt="" aria-hidden="true" className="mx-[-1.25rem] mt-3 block w-[calc(100%+2.5rem)] max-w-none" />
        <p className="mt-5 text-[1.75rem] leading-tight font-normal">שובר מתנה</p>
        <p className="mt-1 text-[13px] text-[#7E7469]">מתנה קטנה, חלומות גדולים.</p>
        <span className="mx-auto my-4 flex items-center justify-center gap-2" aria-hidden="true">
          <span className="h-px w-10 bg-[#B9A895]" />
          <svg viewBox="0 0 24 24" className="h-2.5 w-2.5 fill-[#8B6A3E]"><path d="M12 0c.6 6.3 5.7 11.4 12 12-6.3.6-11.4 5.7-12 12-.6-6.3-5.7-11.4-12-12C6.3 11.4 11.4 6.3 12 0z" /></svg>
          <span className="h-px w-10 bg-[#B9A895]" />
        </span>

        <p className="text-[1.15rem]">{toRecipientLabel(recipientNames)},</p>
        <p className="mx-auto mt-2.5 max-w-[260px] text-[14px] leading-[1.75] break-words whitespace-pre-line text-[#544D47]">
          {(personalMessage || '').trim() || DEFAULT_GIFT_BLESSING}
        </p>
        {giverName.trim() && <p className="mt-2.5 text-[15px] whitespace-pre-line">{giverName.trim()}</p>}

        <p className="mx-auto mt-5 inline-block border-y border-[#D9CDBF] px-4 py-1 text-[12px] tracking-[0.12em] text-[#7A5F44]">קיבלתם במתנה</p>
        <p className="mt-2 text-[14px] text-[#3C3834]" data-voucher-packages>{packagesForRooms(packagesCount)}</p>
        <p className="mt-3 text-[#7A5F44]" aria-hidden="true">+</p>
        <p className="mt-1 font-serif text-[1.35rem] leading-tight text-[#7A5F44]" dir="ltr">Petite Club</p>
        <p className="mt-1 text-[12.5px] text-[#544D47]">חברות במועדון ללא דמי מנוי וללא צורך בחידוש.</p>
        <p className="mx-auto mt-1.5 max-w-[260px] text-[12px] leading-5 text-[#6F665D]">
          גם אחרי שהחדר מוכן, מחכים לכם באזור האישי ידע מקצועי, טיפים, השראות מתחדשות והטבות בלעדיות, בהתאמה לגילם ולצורכיהם המשתנים של ילדיכם לאורך השנים.
        </p>
        <p className="mt-3 text-[#7A5F44]" aria-hidden="true">+</p>
        <div className="mt-1 flex items-center justify-center gap-3" data-voucher-ella>
          {/* Approved composition (Gift V15, recipient email): MEET Ella on the right, a thin divider, the role on the left. */}
          <span className="flex flex-col items-center" dir="ltr">
            <span className="text-[9px] tracking-[0.3em] text-[#6F665D]">MEET</span>
            <span className="font-serif text-[1.5rem] leading-none text-[#7A5F44]">Ella</span>
          </span>
          <span className="h-9 w-px bg-[#A08670]" aria-hidden="true" />
          <span className="text-right text-[13px] leading-5 text-[#3C3834]">מעצבת הפנים<br />הדיגיטלית שלכם</span>
        </div>
        <p className="mt-1.5 text-[12px] text-[#6F665D]">ליווי אישי לאורך יישום העיצוב בבית. כלולה במועדון, ללא תשלום נוסף.</p>

        <div className="mx-auto mt-4 bg-[#EFE7DC] px-3 py-2.5">
          <p className="text-[12px] text-[#7E7469]">קוד מימוש</p>
          <p dir="ltr" className="mt-0.5 text-[1.2rem] tracking-[0.16em]">
            {code || 'PD-XXXXXXXX'}
          </p>
        </div>
        {code ? (
          <img
            src={apiUrl(`/api/vouchers/${encodeURIComponent(code)}/qr.png`)}
            alt="קוד QR למימוש השובר"
            crossOrigin="anonymous"
            className="mx-auto mt-4 h-28 w-28 bg-white p-1.5"
          />
        ) : (
          <div className="mx-auto mt-4 flex h-28 w-28 items-center justify-center border border-dashed border-[#CDBFAF] bg-white/70 text-[11px] leading-4 text-[#9A8F84]">
            QR
            <br />
            להמחשה
          </div>
        )}
        {showValidity && <p className="mt-3 text-[11.5px] text-[#7E7469]">{VOUCHER_VALIDITY}</p>}
        <p className="mt-2 text-[11.5px] tracking-[0.08em] text-[#7E7469] [direction:ltr]">petite-dreams.com</p>
      </div>
    </div>
  )
}
