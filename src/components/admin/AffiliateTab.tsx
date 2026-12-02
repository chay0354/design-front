import { useMemo, useState } from 'react'
import { AlertCircle, CheckCircle2, Link2, Loader2, RefreshCw } from 'lucide-react'
import { apiFetch } from '../../utils/backend'
import { AFFILIATE_LABEL, affiliateStateOf, type AffiliateStatus } from '../../utils/affiliate'
import { productKey } from '../../utils/productKey'
import { useProductLibrary } from './ProductIntake'
import { useData } from '../../contexts/DataContext'
import { BarList, LoadingState, cardClass, formatDate, inputClass, primaryButton, secondaryButton, toDateInput, useAdminData } from './shared'

/**
 * Admin › "אפיליאייט": the connection to the affiliate program, converting every
 * stored link, each product's affiliate state, and a report — clicks measured on
 * the site next to orders and commissions reported by AliExpress (kept separate
 * from package sales).
 */

interface Provider {
  id: string
  label: string
  configured: boolean
}

interface AffiliateOrder {
  orderId: string
  productId: string
  productTitle: string
  status: string
  paidAmount: number
  estimatedCommission: number
  finalCommission: number
  currency: string
  paidAt: string | null
  settled: boolean
  /** The package the buyer came from (last click on this product before paying), when known. */
  packageId?: string | null
}

interface Report {
  providers: Provider[]
  clicks: { url: string; product_name: string; package_id: string; created_at: string }[]
  clicksError: string
  orders: AffiliateOrder[] | null
  ordersError: string
}

interface ConvertSummary {
  links: number
  converted: number
  error: number
  not_eligible: number
  no_program: number
  rows: number
  failed: { url: string; message: string }[]
}

const money = (n: number, currency = 'USD') => `${n.toFixed(2)} ${currency}`

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-sm border border-[#E8DED2] bg-white px-3 py-2.5">
      <b className="block text-xl font-semibold text-[#4A4A4A]">{value}</b>
      <span className="text-[11px] text-[#8B8B8B]">{label}</span>
    </div>
  )
}

export function AffiliateTab() {
  const [to, setTo] = useState(toDateInput(new Date()))
  const [from, setFrom] = useState(toDateInput(new Date(Date.now() - 29 * 86400000)))
  const { data, loading, error, reload } = useAdminData<Report>(`/api/admin/affiliate/report?from=${from}&to=${to}`)
  const library = useProductLibrary()
  const { getPackageById } = useData()
  const packageLabel = (id: string) => getPackageById(id)?.name || id
  const [converting, setConverting] = useState(false)
  const [convertResult, setConvertResult] = useState<ConvertSummary | null>(null)
  const [convertError, setConvertError] = useState('')

  const states = useMemo(() => {
    const counts: Record<AffiliateStatus | 'pending', number> = { converted: 0, not_eligible: 0, error: 0, no_program: 0, not_configured: 0, pending: 0 }
    const attention: { name: string; link: string; state: AffiliateStatus; message: string; usedIn: string[] }[] = []
    for (const entry of library.values()) {
      const state = affiliateStateOf(entry.item)
      if (!state) counts.pending += 1
      else {
        counts[state] += 1
        if (state === 'not_eligible' || state === 'error')
          attention.push({ name: entry.item.name, link: entry.item.link, state, message: entry.item.affiliateMessage ?? '', usedIn: entry.usedIn })
      }
    }
    return { counts, attention }
  }, [library])

  /** One click: every link in every package, list and the library; failures can be retried together. */
  const convertAll = async (retryFailed = false) => {
    setConverting(true)
    setConvertError('')
    try {
      setConvertResult(await apiFetch<ConvertSummary>('/api/admin/affiliate/convert-all', { body: { retryFailed } }))
    } catch (err) {
      setConvertError(err instanceof Error ? `ההמרה נכשלה: ${err.message}` : 'ההמרה נכשלה')
    } finally {
      setConverting(false)
    }
  }

  const aliexpress = data?.providers.find((p) => p.id === 'aliexpress')
  const clicks = data?.clicks ?? []
  const orders = data?.orders ?? []
  const currency = orders[0]?.currency || 'USD'
  const clicksByProduct = Object.entries(clicks.reduce<Record<string, number>>((m, c) => ((m[c.product_name || c.url] = (m[c.product_name || c.url] || 0) + 1), m), {}))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
  const clicksByPackage = Object.entries(clicks.reduce<Record<string, number>>((m, c) => ((m[c.package_id || '—'] = (m[c.package_id || '—'] || 0) + 1), m), {}))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
  // Which themes use each ordered product (by AliExpress product id).
  const themesFor = (productId: string) => library.get(`aliexpress:${productId}`)?.usedIn ?? []
  const revenueByTheme = Object.entries(
    orders.reduce<Record<string, number>>((m, o) => {
      // Exact package from the click when known; otherwise every theme that uses the product.
      for (const theme of o.packageId ? [packageLabel(o.packageId)] : themesFor(o.productId)) m[theme] = (m[theme] || 0) + o.estimatedCommission
      return m
    }, {}),
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
  const popular = Object.entries(orders.reduce<Record<string, number>>((m, o) => ((m[o.productTitle || o.productId] = (m[o.productTitle || o.productId] || 0) + 1), m), {}))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)

  return (
    <div className="space-y-6">
      <section className={cardClass}>
        <h3 className="mb-2 flex items-center gap-2 text-lg font-light text-[#4A4A4A]">
          <Link2 className="h-5 w-5 text-[#8B7340]" /> חיבור לתוכנית האפיליאייט
        </h3>
        {aliexpress?.configured ? (
          <p className="flex items-center gap-1.5 text-sm text-[#4F6B47]">
            <CheckCircle2 className="h-4 w-4" /> AliExpress מחובר — כל לינק חדש או מוחלף מומר אוטומטית לקישור האפיליאייט שלך.
          </p>
        ) : (
          <p className="flex items-start gap-1.5 text-sm text-[#8B6A2B]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            AliExpress עדיין לא מחובר. אחרי שמגדירים בשרת את ALIEXPRESS_APP_KEY, ALIEXPRESS_APP_SECRET ו-ALIEXPRESS_TRACKING_ID, הלינקים יומרו אוטומטית — כולל כל הלינקים הקיימים בלחיצה אחת.
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" className={primaryButton} disabled={converting || !aliexpress?.configured} onClick={() => void convertAll(false)}>
            {converting ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            המרת כל הקישורים לאפיליאייט
          </button>
          {(convertResult?.error || states.counts.error > 0) && (
            <button type="button" className={secondaryButton} disabled={converting || !aliexpress?.configured} onClick={() => void convertAll(true)}>
              ניסיון חוזר לקישורים שנכשלו
            </button>
          )}
        </div>
        <p className="mt-1 text-[11px] text-[#8B8B8B]">
          סורק את כל החבילות, כל הגוונים, המוצרים הקבועים לגיל וספריית המוצרים. מדלג על קישורים שכבר הומרו לחשבון שלך, שומר את הקישור המקורי לצד קישור האפיליאייט, ומעדכן גם חבילות שכבר נרכשו.
          הקישורים נשלחים ל-AliExpress בקבוצות של 50.
        </p>
        {convertError && <p className="mt-2 text-sm text-[#A05A5A]">{convertError}</p>}
        {convertResult && (
          <div className="mt-3 rounded-sm bg-[#FBF9F6] p-3 text-sm">
            {convertResult.links === 0 ? (
              <p className="text-[#4F6B47]">כל הקישורים כבר הומרו — אין מה להמיר.</p>
            ) : (
              <>
                <p className="text-[#3C3834]">
                  נבדקו {convertResult.links} קישורים: <b className="text-[#4F6B47]">{convertResult.converted} הומרו</b> ·{' '}
                  <b className="text-[#A05A5A]">{convertResult.error} נכשלו</b> · {convertResult.not_eligible} אינם זכאים לעמלה · {convertResult.no_program} מספקים ללא תוכנית
                </p>
                <p className="text-xs text-[#8B8B8B]">עודכנו {convertResult.rows} חבילות ורשימות.</p>
                {convertResult.failed.length > 0 && (
                  <ul className="mt-2 space-y-0.5 text-xs text-[#A05A5A]">
                    {convertResult.failed.slice(0, 10).map((f) => (
                      <li key={f.url} className="truncate" dir="ltr">
                        {f.url} — {f.message}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        )}
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Stat label="קישורי אפיליאייט" value={states.counts.converted} />
        <Stat label="לא מזכים בעמלה" value={states.counts.not_eligible} />
        <Stat label="ספקים ללא תוכנית" value={states.counts.no_program} />
        <Stat label="תקלות בהמרה" value={states.counts.error} />
        <Stat label="ממתינים להמרה" value={states.counts.pending + states.counts.not_configured} />
      </section>

      {states.attention.length > 0 && (
        <section className={cardClass}>
          <h4 className="mb-2 text-base font-medium text-[#3C3834]">מוצרים שלא מזכים בעמלה או שההמרה שלהם נכשלה</h4>
          <ul className="divide-y divide-[#F1ECE5] text-sm">
            {states.attention.slice(0, 50).map((a) => (
              <li key={productKey(a.link)} className="flex flex-wrap items-center gap-2 py-2">
                <span className={`rounded-full px-2 py-0.5 text-[11px] ${AFFILIATE_LABEL[a.state].tone}`}>{AFFILIATE_LABEL[a.state].text}</span>
                <span className="text-[#3C3834]">{a.name}</span>
                <span className="text-[11px] text-[#8B8B8B]">{a.usedIn.slice(0, 3).join(', ')}</span>
                {a.message && <span className="text-[11px] text-[#A05A5A]">{a.message}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs text-[#6B6B6B]">
            מתאריך
            <input type="date" className={inputClass} value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="text-xs text-[#6B6B6B]">
            עד תאריך
            <input type="date" className={inputClass} value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          <button type="button" className={secondaryButton} onClick={reload}>
            <RefreshCw className="h-3.5 w-3.5" /> רענון
          </button>
        </div>
        <LoadingState loading={loading} error={error}>
          {data && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Stat label="הקלקות מהאתר" value={clicks.length} />
                <Stat label="רכישות שדווחו" value={data.orders ? orders.length : '—'} />
                <Stat label="שיעור המרה" value={data.orders && clicks.length ? `${((orders.length / clicks.length) * 100).toFixed(1)}%` : '—'} />
                <Stat label="סכום הרכישות" value={data.orders ? money(orders.reduce((s, o) => s + o.paidAmount, 0), currency) : '—'} />
                <Stat label="עמלות צפויות" value={data.orders ? money(orders.filter((o) => !o.settled).reduce((s, o) => s + o.estimatedCommission, 0), currency) : '—'} />
                <Stat label="עמלות שאושרו / שולמו" value={data.orders ? money(orders.filter((o) => o.settled).reduce((s, o) => s + o.estimatedCommission, 0), currency) : '—'} />
              </div>
              <p className="text-xs text-[#8B8B8B]">
                הקלקות נמדדות באתר (לפני המעבר לחנות). רכישות ועמלות מגיעות מ-AliExpress כפי שדווחו בפועל. הכנסות האפיליאייט מוצגות בנפרד ממכירות חבילות העיצוב.
              </p>
              {data.clicksError && <p className="text-xs text-[#8B6A2B]">{data.clicksError}</p>}
              {data.ordersError && <p className="text-xs text-[#A05A5A]">{data.ordersError}</p>}
              <div className="grid gap-4 lg:grid-cols-2">
                <div className={cardClass}>
                  <h4 className="mb-2 text-sm font-medium text-[#3C3834]">מוצרים עם הכי הרבה הקלקות</h4>
                  <BarList items={clicksByProduct.map(([name, count]) => ({ name, count }))} empty="אין עדיין הקלקות" />
                </div>
                <div className={cardClass}>
                  <h4 className="mb-2 text-sm font-medium text-[#3C3834]">הקלקות לפי חבילה</h4>
                  <BarList items={clicksByPackage.map(([name, count]) => ({ name, count }))} empty="אין עדיין הקלקות" />
                </div>
                <div className={cardClass}>
                  <h4 className="mb-2 text-sm font-medium text-[#3C3834]">מוצרים פופולריים (רכישות)</h4>
                  <BarList items={popular.map(([name, count]) => ({ name, count }))} empty={data.orders ? 'אין רכישות בטווח' : 'יוצג אחרי חיבור החשבון'} />
                </div>
                <div className={cardClass}>
                  <h4 className="mb-2 text-sm font-medium text-[#3C3834]">חבילות שמייצרות עמלות</h4>
                  <BarList items={revenueByTheme.map(([name, count]) => ({ name, count }))} format={(v) => money(v, currency)} empty={data.orders ? 'אין עמלות בטווח' : 'יוצג אחרי חיבור החשבון'} />
                </div>
              </div>
              {orders.length > 0 && (
                <div className={cardClass}>
                  <h4 className="mb-2 text-sm font-medium text-[#3C3834]">הזמנות אפיליאייט</h4>
                  <ul className="divide-y divide-[#F1ECE5] text-xs">
                    {orders.slice(0, 100).map((o) => (
                      <li key={o.orderId} className="flex flex-wrap gap-3 py-1.5">
                        <span className="text-[#8B8B8B]">{o.paidAt ? formatDate(o.paidAt) : ''}</span>
                        <span className="min-w-0 flex-1 truncate text-[#3C3834]">{o.productTitle || o.productId}</span>
                        <span>{money(o.paidAmount, o.currency)}</span>
                        <span className="text-[#55634A]">עמלה {money(o.estimatedCommission, o.currency)}</span>
                        <span className="text-[#8B6A2B]">{o.packageId ? `מחבילה: ${packageLabel(o.packageId)}` : 'חבילה לא ידועה'}</span>
                        <span className="text-[#8B8B8B]">{o.status}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </LoadingState>
      </section>
    </div>
  )
}
