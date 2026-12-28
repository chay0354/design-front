import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { voucherDate } from './VoucherCard'
import { apiFetch } from '../utils/backend'
import { getPendingVoucher, setPendingVoucher } from '../utils/tracking'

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

/** Shown along the questionnaire when the visitor came from a gift that is still valid. */
export function GiftBanner() {
  const [gift, setGift] = useState<Gift | null>(null)
  useEffect(() => {
    const code = getPendingVoucher()
    if (!code) return
    let active = true
    apiFetch<Gift>(`/api/vouchers/${encodeURIComponent(code)}`, { auth: false }).then((g) => {
      if (!active) return
      if (g.valid) setGift(g)
      else setPendingVoucher(null)
    }).catch(() => {})
    return () => { active = false }
  }, [])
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
          setPendingVoucher(gift.code)
          navigate('/questionnaire')
        }}
        className="mt-3 min-h-[46px] w-full border border-[#7A5F44] bg-[#7A5F44] px-3 text-[16px] font-medium text-white"
      >
        למימוש החבילה הבאה
      </button>
    </div>
  ))
}
