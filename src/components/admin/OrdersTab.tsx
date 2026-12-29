import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronUp, Download, X } from 'lucide-react'
import { apiFetch, downloadFile } from '../../utils/backend'
import { orderRef } from '../../utils/orderRef'
import { Badge, LoadingState, cardClass, formatDate, inputClass, secondaryButton, shekel, useAdminData, readSharedRange, saveSharedRange } from './shared'

export interface OrdersFilter {
  influencerId?: string
  couponId?: string
  from?: string
  to?: string
  label?: string
}

interface OrderItem {
  id: string
  package_name: string
  theme: string
  color_preference: string
  children: { name: string; age: number }[]
  list_price: number
  price: number
  discount_type: string
  is_upgrade: boolean
  archived_at: string | null
}

interface Order {
  id: string
  order_number: number
  created_at: string
  email: string
  customer_name?: string | null
  is_test?: boolean
  studio_gift?: boolean
  kind: 'packages' | 'gift_voucher'
  status: 'paid' | 'cancelled' | 'refunded' | 'pending'
  subtotal: number
  discount_total: number
  total: number
  coupon_code: string
  attribution: string
  influencer?: { name: string } | null
  commission_amount: number
  voucher_packages_used: number
  payment_provider: string
  items: OrderItem[]
}

const statusTone = { paid: 'ok', cancelled: 'bad', refunded: 'warn', pending: 'neutral' } as const
const statusLabel = { paid: 'שולם', cancelled: 'בוטל', refunded: 'הוחזר', pending: 'ממתין' }
const discountLabel: Record<string, string> = {
  sibling: 'הנחת חדר נוסף',
  upgrade: 'הנחת חידוש חדר קיים',
  returning: 'הטבת חדר נוסף (לקוח חוזר)',
  coupon: 'קופון',
  voucher: 'שובר מתנה',
  friend: 'קוד Petite Friends',
  friend_reward: 'הטבת Petite Friends לממליצים',
}

export function OrdersTab({ filter, onClearFilter }: { filter: OrdersFilter; onClearFilter: () => void }) {
  // The date range follows the dashboard (and back), unless a filter link set one.
  const [from, setFrom] = useState(filter.from || readSharedRange(29).from)
  const [to, setTo] = useState(filter.to || readSharedRange(29).to)
  useEffect(() => saveSharedRange(from, to), [from, to])
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput), 350)
    return () => clearTimeout(timer)
  }, [searchInput])
  const [kind, setKind] = useState('')
  const [status, setStatus] = useState('')
  const [open, setOpen] = useState<string | null>(null)

  const query = useMemo(() => {
    const params = new URLSearchParams({ from, to })
    if (kind) params.set('kind', kind)
    if (status) params.set('status', status)
    if (filter.influencerId) params.set('influencerId', filter.influencerId)
    if (filter.couponId) params.set('couponId', filter.couponId)
    if (search.trim()) params.set('q', search.trim())
    return params.toString()
  }, [from, to, kind, status, filter.influencerId, filter.couponId, search])

  const { data, loading, error, reload } = useAdminData<{ orders: Order[] }>(`/api/admin/orders?${query}`)

  const changeStatus = async (order: Order, next: 'cancelled' | 'refunded' | 'paid') => {
    const messages = {
      cancelled:
        `לבטל את הזמנה ${orderRef(order.order_number)}?\n\n` +
        '• הלקוח יאבד את הגישה לחבילות שבהזמנה.\n• ההזמנה תצא מנתוני המכירות ומעמלת המשפיענית.\n• חבילות שמומשו משובר יחזרו לשובר.\n\n' +
        'שימו לב: הביטול כאן לא מחזיר כסף ללקוח. החזר כספי מבצעים במערכת הסליקה, ואז מסמנים כאן "החזר כספי".',
      refunded:
        `לסמן את הזמנה ${orderRef(order.order_number)} כהחזר כספי?\n\n` +
        'מסמנים רק אחרי שההחזר בוצע בפועל במערכת הסליקה. הגישה לחבילות תיסגר וההזמנה תצא מהמכירות ומהעמלות.',
      paid: `להחזיר את הזמנה ${orderRef(order.order_number)} לסטטוס שולם? הגישה, המכירות והעמלה יחזרו.`,
    }
    if (!confirm(messages[next])) return
    try {
      await apiFetch(`/api/admin/orders/${order.id}`, { method: 'PATCH', body: { status: next } })
      await reload()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'העדכון נכשל')
    }
  }

  const toggleTest = async (order: Order) => {
    const next = !order.is_test
    if (!confirm(next ? `לסמן את ${orderRef(order.order_number)} כהזמנת ניסיון? היא תצא מהמכירות, מההכנסות, מהסטטיסטיקות ומעמלות המשפיעניות.` : `לבטל את סימון הניסיון של ${orderRef(order.order_number)}?`)) return
    try {
      await apiFetch(`/api/admin/orders/${order.id}/test`, { method: 'PATCH', body: { isTest: next } })
      await reload()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'העדכון נכשל')
    }
  }

  const orders = data?.orders || []
  const paidTotal = orders.filter((o) => o.status === 'paid' && !o.is_test).reduce((s, o) => s + Number(o.total), 0)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-[14rem] flex-1 text-xs text-[#6B6B6B]">
          חיפוש
          <input
            className={`${inputClass} mt-1`}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="שם המזמין, שם הילד, מייל או מספר הזמנה"
          />
        </label>
        <label className="text-xs text-[#6B6B6B]">
          מתאריך
          <input type="date" className={`${inputClass} mt-1`} value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="text-xs text-[#6B6B6B]">
          עד תאריך
          <input type="date" className={`${inputClass} mt-1`} value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <label className="text-xs text-[#6B6B6B]">
          סוג
          <select className={`${inputClass} mt-1`} value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">הכל</option>
            <option value="packages">חבילות</option>
            <option value="gift_voucher">שוברי מתנה</option>
          </select>
        </label>
        <label className="text-xs text-[#6B6B6B]">
          סטטוס
          <select className={`${inputClass} mt-1`} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">הכל</option>
            <option value="paid">שולם</option>
            <option value="cancelled">בוטל</option>
            <option value="refunded">הוחזר</option>
          </select>
        </label>
        <button
          type="button"
          className={secondaryButton}
          onClick={() => downloadFile(`/api/admin/orders.csv?${query}`, `orders-${from}-${to}.csv`).catch((e) => alert(e.message))}
        >
          <Download className="h-4 w-4" /> ייצוא לאקסל
        </button>
      </div>

      {filter.label && (
        <p className="flex items-center gap-2 text-sm text-[#4A4A4A]">
          <Badge>{filter.label}</Badge>
          <button type="button" onClick={onClearFilter} aria-label="הסרת הסינון" className="text-[#6F6A64]">
            <X className="h-4 w-4" />
          </button>
        </p>
      )}

      <LoadingState loading={loading} error={error}>
        <p className="text-sm text-[#6B6B6B]">
          {orders.length} הזמנות · {shekel(paidTotal)} ששולמו
        </p>
        <div className="space-y-2">
          {orders.map((order) => (
            <div key={order.id} className={`${cardClass} p-0`}>
              <button
                type="button"
                onClick={() => setOpen(open === order.id ? null : order.id)}
                className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 p-4 text-right text-sm"
              >
                <span className="font-medium text-[#3C3834]">{orderRef(order.order_number)}</span>
                <span className="text-[#6F6A64]">{formatDate(order.created_at)}</span>
                {order.customer_name && <span className="text-[#3C3834]">{order.customer_name}</span>}
                <span className="truncate text-[#6B6B6B]">{order.email}</span>
                {order.kind === 'packages' && order.items.length > 0 && (
                  <span className="text-xs text-[#6F6A64]">ילדים: {[...new Set(order.items.flatMap((i) => i.children.map((c) => c.name)))].join(', ')}</span>
                )}
                {order.studio_gift && <Badge tone="ok">מתנת סטודיו</Badge>}
                {order.is_test && <Badge tone="warn">הזמנת ניסיון</Badge>}
                <Badge tone={statusTone[order.status]}>{statusLabel[order.status]}</Badge>
                {order.kind === 'gift_voucher' ? <Badge>שובר מתנה</Badge> : <span>{order.items.length} חבילות</span>}
                {order.coupon_code && <Badge>{order.coupon_code}</Badge>}
                {order.influencer && <span className="text-xs text-[#6F6A64]">{order.influencer.name} ({order.attribution === 'coupon' ? 'קוד' : 'קישור'})</span>}
                <span className="ms-auto font-medium">{shekel(order.total)}</span>
                {open === order.id ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
              {open === order.id && (
                <div className="border-t border-[#F1ECE5] p-4 text-sm">
                  {order.items.map((item) => (
                    <div key={item.id} className="flex flex-wrap gap-x-4 gap-y-1 border-b border-[#F7F3EE] py-2 last:border-0">
                      <span className="text-[#3C3834]">{item.package_name || item.theme}</span>
                      <span className="text-[#6F6A64]">{item.children.map((c) => `${c.name} (${c.age})`).join(', ')}</span>
                      {item.color_preference && <span className="text-[#6F6A64]">{item.color_preference}</span>}
                      {item.is_upgrade && <Badge tone="warn">שדרוג חדר קיים</Badge>}
                      {item.archived_at && <Badge>בארכיון</Badge>}
                      <span className="ms-auto">
                        {item.discount_type && <span className="me-2 text-xs text-[#7BA05B]">{discountLabel[item.discount_type]}</span>}
                        {shekel(item.price)}
                      </span>
                    </div>
                  ))}
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#6B6B6B]">
                    <span>מחירון {shekel(order.subtotal)}</span>
                    <span>הנחה {shekel(order.discount_total)}</span>
                    {order.voucher_packages_used > 0 && <span>{order.voucher_packages_used} חבילות משובר</span>}
                    {Number(order.commission_amount) > 0 && <span>עמלה {shekel(order.commission_amount)}</span>}
                    <span>תשלום: {order.payment_provider}</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" className={secondaryButton} onClick={() => toggleTest(order)}>
                      {order.is_test ? 'ביטול סימון ניסיון' : 'סימון כהזמנת ניסיון'}
                    </button>
                    {order.status === 'paid' ? (
                      <>
                        <button type="button" className={secondaryButton} onClick={() => changeStatus(order, 'cancelled')}>
                          ביטול הזמנה
                        </button>
                        <button type="button" className={secondaryButton} onClick={() => changeStatus(order, 'refunded')}>
                          סימון החזר כספי
                        </button>
                      </>
                    ) : (
                      <button type="button" className={secondaryButton} onClick={() => changeStatus(order, 'paid')}>
                        החזרה לסטטוס שולם
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </LoadingState>
    </div>
  )
}
