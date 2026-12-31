import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { voucherDate } from './VoucherCard'
import { apiFetch } from '../utils/backend'
import { getPendingVoucher, setPendingVoucher } from '../utils/tracking'
import '../styles/home-gift.css'

type Gift = { valid: boolean; packagesCount?: number; packagesRemaining?: number; giverName?: string; validUntil?: string | null }

/** The top line a gift recipient sees: which gift this is and what happens with it. Never a price. */
export function GiftLine({ gift, next }: { gift: Gift; next: string }) {
  const count = gift.packagesRemaining || gift.packagesCount || 1
  const until = voucherDate(gift.validUntil)
  return (
    <p role="status" data-gift-banner className="bg-[#7A5F44] px-4 py-3 text-center text-[15px] leading-6 text-white">
      <strong className="font-medium">
        {count === 1 ? 'חבילת עיצוב אחת מחכה לכם במתנה' : `${count} חבילות עיצוב מחכות לכם במתנה`}
        {gift.giverName ? <> מ<bdi>{/^[א-ת]/.test(gift.giverName) ? '' : '־'}{gift.giverName}</bdi></> : null}
      </strong>
      <span className="block text-[14px]">{next}</span>
      {until && (
        <span className="block text-[14px]" data-gift-until>
          למימוש עד <bdi dir="ltr">{until}</bdi>
        </span>
      )}
    </p>
  )
}

/** The last answer about the kept gift, so moving between pages does not blink. The server is asked again each time. */
let known: { code: string; gift: Gift } | null = null

/** The gift this visitor came with, while it is still valid. `checking`: a gift is kept and its state is on the way. */
export function usePendingGift(): { gift: Gift | null; checking: boolean } {
  const [code] = useState(getPendingVoucher)
  const [gift, setGift] = useState<Gift | null>(() => (code && known?.code === code ? known.gift : null))
  const [checking, setChecking] = useState(Boolean(code) && !gift)
  useEffect(() => {
    if (!code) return
    let active = true
    const load = () =>
      apiFetch<Gift>(`/api/vouchers/${encodeURIComponent(code)}`, { auth: false })
        .then((g) => {
          if (!active) return
          known = g.valid ? { code, gift: g } : null
          setGift(g.valid ? g : null)
          if (g.valid === false) setPendingVoucher(null)
        })
        .catch(() => {})
        .finally(() => { if (active) setChecking(false) })
    void load()
    // Back from another tab or device, or from the browser's page cache: the balance may have changed.
    const again = () => { if (document.visibilityState === 'visible') void load() }
    document.addEventListener('visibilitychange', again)
    window.addEventListener('pageshow', again)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', again)
      window.removeEventListener('pageshow', again)
    }
  }, [code])
  return { gift, checking }
}

const HIDDEN_KEY = 'pd_gift_home_hidden'
const session = {
  get: () => { try { return sessionStorage.getItem(HIDDEN_KEY) } catch { return null } },
  set: (value: string | null) => { try { if (value) sessionStorage.setItem(HIDDEN_KEY, value); else sessionStorage.removeItem(HIDDEN_KEY) } catch { /* private mode */ } },
}

/** Keeps the gift for this visit. Opening the gift again on purpose also brings back a strip that was closed. */
export function keepGift(code: string) {
  setPendingVoucher(code)
  session.set(null)
}

/** The approved gift strip of the home page (17.12), right under the header. Never a code, a name or a price. */
export function HomeGiftBanner() {
  const { gift, checking } = usePendingGift()
  const [hidden, setHidden] = useState(() => session.get() !== null)
  const left = gift?.packagesRemaining ?? 0
  const all = gift?.packagesCount ?? 0
  if (hidden || (!checking && (!gift || left < 1))) return null
  const first = left >= all
  const toHero = () => {
    const hero = document.querySelector<HTMLElement>('.pd-homepage .hero')
    if (!hero) return
    const header = document.querySelector('header')?.getBoundingClientRect().height ?? 0
    window.scrollTo({
      top: window.scrollY + hero.getBoundingClientRect().top - header,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    })
  }
  return (
    <section className="pd-home-gift" dir="rtl" data-home-gift={gift ? (first ? 'first' : 'remaining') : 'checking'} aria-label="המתנה שלכם">
      <img className="bow" src="/assets/gift/home-bow.webp" alt="" width={262} height={193} />
      <button type="button" className="close" aria-label="סגירת פס המתנה" onClick={() => { session.set('1'); setHidden(true) }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4l16 16M20 4L4 20" /></svg>
      </button>
      <p className="ey" dir="ltr" lang="en"><span>YOUR PETITE DREAMS GIFT</span></p>
      <div className="words" role="status" style={gift ? undefined : { visibility: 'hidden' }}>
        <h2>{first ? 'קיבלתם במתנה' : 'המתנה שלכם ממשיכה'}</h2>
        <p className="count">
          {first
            ? all === 1 ? 'חבילת עיצוב אחת לחדר ילדים' : `${all} חבילות עיצוב לחדרי ילדים`
            : left === 1 ? `נותרה לכם חבילת עיצוב אחת מתוך ${all} למימוש` : `נותרו לכם ${left} מתוך ${all} חבילות עיצוב למימוש`}
        </p>
        <p className="invite">בואו לגלות את כל מה שמחכה לכם.</p>
      </div>
      <button type="button" className="go" aria-label="המשך לדף הבית" onClick={toHero}>
        <svg viewBox="0 0 24 12" aria-hidden="true"><path d="M2 2l10 8L22 2" /></svg>
      </button>
    </section>
  )
}

/** Shown along the questionnaire when the visitor came from a gift that is still valid. */
export function GiftBanner() {
  const { gift } = usePendingGift()
  return gift ? <GiftLine gift={gift} next="השובר שמור, ויתווסף להזמנה באופן אוטומטי." /> : null
}

type OpenGift = { code: string; packagesRemaining: number; validUntil: string | null }

/** Personal area: a gift voucher that still holds packages after the first one was redeemed. */
export function GiftBalance() {
  const navigate = useNavigate()
  const [gifts, setGifts] = useState<OpenGift[]>([])
  useEffect(() => {
    let active = true
    apiFetch<{ vouchers?: OpenGift[] }>('/api/vouchers/mine').then((r) => { if (active) setGifts(r?.vouchers ?? []) }).catch(() => {})
    return () => { active = false }
  }, [])
  return gifts.map((gift) => (
    <div key={gift.code} data-gift-balance className="mx-5 mb-6 border border-[#DAD4CB] bg-[#FCFAF6] px-4 py-5 text-center text-[#3B3834]">
      <p className="text-[16px] font-medium leading-6">
        {gift.packagesRemaining === 1 ? 'נותרה לכם חבילת עיצוב אחת במתנה' : `נותרו לכם ${gift.packagesRemaining} חבילות עיצוב במתנה`}
      </p>
      {gift.validUntil && (
        <p className="mt-1 text-[14px] leading-6 text-[#5A5147]">
          למימוש עד <bdi dir="ltr">{voucherDate(gift.validUntil)}</bdi>
        </p>
      )}
      <button
        type="button"
        onClick={() => {
          keepGift(gift.code)
          navigate('/questionnaire')
        }}
        className="mt-3 min-h-[46px] w-full border border-[#7A5F44] bg-[#7A5F44] px-3 text-[16px] font-medium text-white"
      >
        למימוש החבילה הבאה
      </button>
    </div>
  ))
}
