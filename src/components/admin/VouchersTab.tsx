import { CornersGuideAdmin } from './CornersGuideAdmin'
import { MAGAZINE_CATEGORIES, type MagazineArticle } from '../../data/magazine'
import { useEffect, useState } from 'react'
import { Download, ExternalLink, Mail, X } from 'lucide-react'
import { apiFetch, downloadFile } from '../../utils/backend'
import { VoucherCard } from '../VoucherCard'
import { DEFAULT_APPLICATION_GUIDES, type ApplicationGuide } from '../../utils/guideVideos'
import {
  Badge,
  LoadingState,
  cardClass,
  formatDate,
  inputClass,
  labelClass,
  primaryButton,
  secondaryButton,
  shekel,
  useAdminData,
} from './shared'

interface AdminVoucher {
  id: string
  code: string
  packagesCount: number
  packagesRedeemed: number
  packagesRemaining: number
  recipientNames: string
  recipientEmail: string
  recipientPhone: string
  giverName: string
  personalMessage: string
  deliveryMethod: 'email' | 'whatsapp' | 'self'
  status: 'pending_send' | 'sent' | 'partially_redeemed' | 'redeemed' | 'cancelled'
  redeemUrl: string
  buyerName: string
  buyerEmail: string
  pricePaid: number
  createdAt: string
  validUntil?: string | null
  problem?: 'cancelled' | 'used' | 'expired' | null
  sentAt: string | null
  redemptions: { orderId: string; packagesUsed: number; createdAt: string }[]
}

const statusInfo = {
  pending_send: { label: 'ממתין לשליחה', tone: 'warn' },
  sent: { label: 'נשלח', tone: 'ok' },
  partially_redeemed: { label: 'מומש חלקית', tone: 'warn' },
  redeemed: { label: 'מומש במלואו', tone: 'neutral' },
  cancelled: { label: 'בוטל', tone: 'bad' },
} as const

const deliveryLabel = { email: 'מייל למקבל', whatsapp: 'וואטסאפ', self: 'לרוכש' }

interface Settings {
  roomPrice: number
  giftVoucherPrices: Record<string, number>
  giftVoucherEmail: Record<string, string>
  guideVideos: GuideVideo[]
  applicationGuides: ApplicationGuide[]
  magazineArticles: MagazineArticle[]
  emailConfigured: boolean
  paymentProvider: string
}

export interface GuideVideo {
  id: string
  title: string
  description: string
  image: string
  videoUrl: string
}

export const DEFAULT_GUIDE_VIDEOS: GuideVideo[] = [
  { id: 'corner', title: 'הפינה המושלמת', description: 'איך לבחור מיטה ושידה שלא תופסות את כל החדר.', image: '/assets/masterclass-corner.png', videoUrl: '' },
  { id: 'cabinet', title: 'אחסון חכם', description: 'איך לתכנן ארונות ומדפים שנשארים מסודרים גם כשהילד גדל.', image: '/assets/masterclass-storage.png', videoUrl: '' },
  { id: 'play', title: 'משחקים או למידה?', description: 'פינה אחת שאפשר לשחק בה וגם להכין בה שיעורים.', image: '/assets/masterclass-play.png', videoUrl: '' },
]

const EMAIL_KINDS: { kind: string; label: string }[] = [
  { kind: 'order-one', label: 'אישור רכישה, חדר אחד' },
  { kind: 'order-many', label: 'אישור רכישה, כמה חדרים' },
  { kind: 'gift-recipient', label: 'שובר מתנה, למקבלי המתנה' },
  { kind: 'gift-buyer', label: 'שובר מתנה, אישור לרוכש' },
]

/** The automatic emails as customers get them (sample data), with a test send to any address. */
function EmailPreviews() {
  const [kind, setKind] = useState('order-one')
  const [preview, setPreview] = useState<{ subject: string; html: string } | null>(null)
  const [to, setTo] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setPreview(null)
    apiFetch<{ subject: string; html: string }>(`/api/admin/emails/preview?kind=${kind}`)
      .then(setPreview)
      .catch((err) => setNote(err instanceof Error ? err.message : 'הטעינה נכשלה'))
  }, [kind])

  const sendTest = async () => {
    setBusy(true)
    setNote('')
    try {
      const r = await apiFetch<{ sent: boolean; reason: string; to: string }>('/api/admin/emails/test', { body: { kind, to: to.trim() || undefined } })
      setNote(r.sent ? `נשלח מייל ניסיון אל ${r.to} ✓` : `לא נשלח: ${r.reason}`)
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'השליחה נכשלה')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={cardClass} data-email-previews>
      <h3 className="mb-1 text-lg font-normal text-[#4A4A4A]">המיילים האוטומטיים</h3>
      <p className="mb-3 text-xs text-[#6F6A64]">כך נראים המיילים שהלקוחות מקבלים (עם נתוני דוגמה). אפשר לשלוח מייל ניסיון לכל כתובת לבדיקה ב-Gmail וב-Outlook.</p>
      <div className="mb-3 flex flex-wrap gap-2">
        {EMAIL_KINDS.map((k) => (
          <button
            key={k.kind}
            type="button"
            onClick={() => setKind(k.kind)}
            className={`rounded-full border px-3 py-1 text-xs ${kind === k.kind ? 'border-[#7F5E40] bg-[#7F5E40] text-white' : 'border-[#E8DED2] text-[#4A4A4A]'}`}
          >
            {k.label}
          </button>
        ))}
      </div>
      {preview && <p className="mb-2 text-sm text-[#4A4A4A]">נושא: {preview.subject}</p>}
      <div className="overflow-hidden rounded border border-[#E8DED2] bg-[#F1EEE9]">
        {preview ? (
          <iframe title="תצוגת המייל" srcDoc={preview.html} className="h-[560px] w-full" sandbox="" />
        ) : (
          <p className="p-6 text-center text-sm text-[#6F6A64]">טוען…</p>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input className={`${inputClass} w-64`} dir="ltr" placeholder="כתובת לניסיון (ברירת מחדל: שלך)" value={to} onChange={(e) => setTo(e.target.value)} />
        <button type="button" onClick={() => void sendTest()} disabled={busy} className="inline-flex items-center gap-1.5 rounded bg-[#7F5E40] px-4 py-2 text-sm text-white disabled:opacity-60">
          <Mail className="h-4 w-4" /> {busy ? 'שולח…' : 'שליחת מייל ניסיון'}
        </button>
        {note && <span className="text-xs text-[#6F6A64]">{note}</span>}
      </div>
    </div>
  )
}

export function SettingsPanel() {
  const { data, loading, error, reload } = useAdminData<Settings>('/api/admin/settings')
  const [draft, setDraft] = useState<Settings | null>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (data) {
      setDraft({
        ...data,
        magazineArticles: data.magazineArticles ?? [],
        guideVideos: data.guideVideos?.length ? data.guideVideos : DEFAULT_GUIDE_VIDEOS,
        applicationGuides: data.applicationGuides?.length ? data.applicationGuides : DEFAULT_APPLICATION_GUIDES,
      })
    }
  }, [data])

  const save = async () => {
    if (!draft) return
    setSaving(true)
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: {
          roomPrice: draft.roomPrice,
          giftVoucherPrices: draft.giftVoucherPrices,
          giftVoucherEmail: draft.giftVoucherEmail,
          guideVideos: draft.guideVideos,
          applicationGuides: draft.applicationGuides,
          magazineArticles: draft.magazineArticles,
        },
      })
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
      await reload()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'שמירה נכשלה')
    } finally {
      setSaving(false)
    }
  }

  return (
    <LoadingState loading={loading} error={error}>
      {draft && (
        <div className="space-y-5">
          {(!draft.emailConfigured || draft.paymentProvider === 'demo') && (
            <div className="rounded-sm border border-[#F0DFC0] bg-[#FBF3E3] p-4 text-sm text-[#8B6A2B]">
              {draft.paymentProvider === 'demo' && <p>מצב תשלום: דמו — כל רכישה מאושרת בלי חיוב. יש לחבר ספק סליקה לפני ההשקה.</p>}
              {!draft.emailConfigured && <p>שליחת מיילים לא הוגדרה בשרת (RESEND_API_KEY) — שוברים ודוחות לא יישלחו במייל.</p>}
            </div>
          )}

          <div className={cardClass}>
            <h3 className="mb-3 text-lg font-normal text-[#4A4A4A]">מחירים</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <label>
                <span className={labelClass}>מחיר חבילה לחדר (חדר נוסף באותה הזמנה: 15% הנחה)</span>
                <input className={inputClass} type="number" min="1" value={draft.roomPrice} onChange={(e) => setDraft({ ...draft, roomPrice: Number(e.target.value) })} />
              </label>
              {Object.keys(draft.giftVoucherPrices).sort().map((count) => (
                <label key={count}>
                  <span className={labelClass}>שובר מתנה — {count === '1' ? 'חבילה אחת' : `${count} חבילות`}</span>
                  <input
                    className={inputClass}
                    type="number"
                    min="1"
                    value={draft.giftVoucherPrices[count]}
                    onChange={(e) => setDraft({ ...draft, giftVoucherPrices: { ...draft.giftVoucherPrices, [count]: Number(e.target.value) } })}
                  />
                </label>
              ))}
            </div>
          </div>

          <EmailPreviews />

          <div className={cardClass}>
            <h3 className="mb-1 text-lg font-normal text-[#4A4A4A]">סרטוני הדרכה באזור האישי (Masterclass)</h3>
            <p className="mb-3 text-xs text-[#6F6A64]">קישור YouTube, Vimeo או קובץ וידאו (https). בלי קישור יוצג "בקרוב".</p>
            <div className="space-y-4">
              {draft.guideVideos.map((video, index) => {
                const set = (partial: Partial<GuideVideo>) => {
                  const next = [...draft.guideVideos]
                  next[index] = { ...video, ...partial }
                  setDraft({ ...draft, guideVideos: next })
                }
                return (
                  <div key={video.id} className="grid gap-2 rounded-sm bg-[#F9F7F4] p-3 sm:grid-cols-2">
                    <input className={inputClass} placeholder="כותרת" value={video.title} onChange={(e) => set({ title: e.target.value })} />
                    <input className={inputClass} dir="ltr" placeholder="https://youtube.com/..." value={video.videoUrl} onChange={(e) => set({ videoUrl: e.target.value })} />
                    <input className={inputClass} placeholder="תיאור" value={video.description} onChange={(e) => set({ description: e.target.value })} />
                    <input className={inputClass} dir="ltr" placeholder="תמונה" value={video.image} onChange={(e) => set({ image: e.target.value })} />
                  </div>
                )
              })}
            </div>
          </div>

          <div className={cardClass}>
            <h3 className="mb-1 text-lg font-normal text-[#4A4A4A]">מדריכי יישום (ארגז הכלים באזור האישי)</h3>
            <p className="mb-3 text-xs text-[#6F6A64]">
              טקסט המדריך המלא: שורה ריקה מפרידה בין פסקאות, ושורות שמתחילות ב־"- " יוצגו כרשימה. בלי טקסט מלא הכפתור מוביל
              לעמוד הטיפים.
            </p>
            <div className="space-y-4">
              {draft.applicationGuides.map((guide, index) => {
                const set = (partial: Partial<ApplicationGuide>) => {
                  const next = [...draft.applicationGuides]
                  next[index] = { ...guide, ...partial }
                  setDraft({ ...draft, applicationGuides: next })
                }
                return (
                  <div key={guide.id} className="space-y-2 rounded-sm bg-[#F9F7F4] p-3">
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input className={inputClass} placeholder="כותרת" value={guide.title} onChange={(e) => set({ title: e.target.value })} />
                      <input className={inputClass} placeholder="כותרת משנה" value={guide.subtitle} onChange={(e) => set({ subtitle: e.target.value })} />
                    </div>
                    <input className={inputClass} placeholder="תקציר לכרטיס" value={guide.summary} onChange={(e) => set({ summary: e.target.value })} />
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input className={inputClass} placeholder="תמונת מדריך (כתובת)" value={guide.image||''} onChange={e=>set({image:e.target.value})}/>
                      <input className={inputClass} placeholder="מזהי חבילות, מופרדים בפסיק" value={(guide.packageIds||[]).join(',')} onChange={e=>set({packageIds:e.target.value.split(',').map(x=>x.trim()).filter(Boolean)})}/>
                      <label>סוג קיר <select className={inputClass} value={guide.walls?.length===1?guide.walls[0]:''} onChange={e=>set({walls:e.target.value?[e.target.value]:[]})}><option value="">הכל</option><option value="paint">צביעה</option><option value="covering">חיפוי</option></select></label>
                      <label>גיל מינימלי <input className={inputClass} type="number" min="0" max="18" value={guide.minAge??''} onChange={e=>set({minAge:e.target.value===''?null:Number(e.target.value)})}/></label>
                      <label>גיל מקסימלי <input className={inputClass} type="number" min="0" max="18" value={guide.maxAge??''} onChange={e=>set({maxAge:e.target.value===''?null:Number(e.target.value)})}/></label>
                    </div>
                    <div className="flex gap-2 text-xs"><button type="button" disabled={index===0} onClick={()=>{const next=[...draft.applicationGuides];[next[index-1],next[index]]=[next[index],next[index-1]];setDraft({...draft,applicationGuides:next})}}>העבר מעלה</button><button type="button" disabled={index===draft.applicationGuides.length-1} onClick={()=>{const next=[...draft.applicationGuides];[next[index+1],next[index]]=[next[index],next[index+1]];setDraft({...draft,applicationGuides:next})}}>העבר מטה</button></div>
                    <textarea
                      className={`${inputClass} min-h-32`}
                      placeholder="טקסט המדריך המלא"
                      value={guide.body}
                      onChange={(e) => set({ body: e.target.value })}
                    />
                  </div>
                )
              })}
            </div>
          </div>

          <CornersGuideAdmin />

          <button type="button" className={secondaryButton} disabled={draft.applicationGuides.length>=12} onClick={()=>setDraft({...draft,applicationGuides:[...draft.applicationGuides,{id:crypto.randomUUID(),title:'מדריך חדש',subtitle:'',summary:'',body:''}]})}>הוספת מדריך</button>
          <div className={cardClass}>
            <h3 className="text-lg">THE PETITE EDIT – מגזין המועדון</h3>
            <p className="text-xs">תכנים מתוזמנים מופיעים לחברי המועדון במועד שנבחר. תכנים קודמים נשמרים בארכיון.</p>
            <button type="button" className={secondaryButton} onClick={()=>setDraft({...draft,magazineArticles:[...draft.magazineArticles,{id:crypto.randomUUID(),title:'כתבה חדשה',subtitle:'',body:'',image:'',category:MAGAZINE_CATEGORIES[0],status:'draft',publishAt:null,minAge:null,maxAge:null,newsletter:false}]})}>כתבה חדשה</button>
            {draft.magazineArticles.map((article,index)=>{
              const set=(patch:Partial<MagazineArticle>)=>setDraft({...draft,magazineArticles:draft.magazineArticles.map((a,i)=>i===index?{...a,...patch}:a)})
              return <div key={article.id} className="mt-4 space-y-2 border-t pt-4">
                <input className={inputClass} value={article.title} onChange={e=>set({title:e.target.value})} placeholder="כותרת"/>
                <input className={inputClass} value={article.subtitle} onChange={e=>set({subtitle:e.target.value})} placeholder="כותרת משנה"/>
                <input className={inputClass} value={article.image} onChange={e=>set({image:e.target.value})} placeholder="כתובת תמונת שער"/>
                <select className={inputClass} value={article.category} onChange={e=>set({category:e.target.value})}>{MAGAZINE_CATEGORIES.map(c=><option key={c}>{c}</option>)}</select>
                <select className={inputClass} value={article.status} onChange={e=>set({status:e.target.value as MagazineArticle['status'],publishAt:article.publishAt||new Date().toISOString()})}><option value="draft">טיוטה</option><option value="scheduled">מתוזמן</option><option value="published">פורסם</option></select>
                <label className="block text-xs">מועד פרסום (זמן מקומי)<input className={inputClass} type="datetime-local" value={article.publishAt?new Date(Date.parse(article.publishAt)-new Date(article.publishAt).getTimezoneOffset()*60000).toISOString().slice(0,16):''} onChange={e=>set({publishAt:e.target.value?new Date(e.target.value).toISOString():null})}/></label>
                <div className="grid grid-cols-2 gap-2"><input className={inputClass} type="number" min="0" max="18" placeholder="גיל מינימלי" value={article.minAge??''} onChange={e=>set({minAge:e.target.value===''?null:Number(e.target.value)})}/><input className={inputClass} type="number" min="0" max="18" placeholder="גיל מקסימלי" value={article.maxAge??''} onChange={e=>set({maxAge:e.target.value===''?null:Number(e.target.value)})}/></div>
                <textarea className={inputClass} rows={8} value={article.body} onChange={e=>set({body:e.target.value})} placeholder="תוכן מלא"/>
                <label className="text-xs"><input type="checkbox" checked={article.newsletter} onChange={e=>set({newsletter:e.target.checked})}/> עדכון במייל (בכפוף להסכמה ולהגדרת השליחה)</label>
              </div>
            })}
          </div>
          <button type="button" onClick={save} disabled={saving} className={primaryButton}>
            {saved ? 'נשמר ✓' : 'שמירת ההגדרות'}
          </button>
        </div>
      )}
    </LoadingState>
  )
}

export function VouchersTab() {
  const { data, loading, error, reload } = useAdminData<{ vouchers: AdminVoucher[] }>('/api/admin/vouchers')
  const [viewing, setViewing] = useState<AdminVoucher | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [filter, setFilter] = useState('')

  const act = async (voucher: AdminVoucher, action: 'resend' | 'cancel') => {
    if (action === 'cancel' && !confirm(`לבטל את השובר ${voucher.code}? הוא לא יהיה ניתן למימוש.`)) return
    const refundOrder = action === 'cancel' && confirm('לסמן גם את עסקת הרכישה כהחזר כספי?')
    setBusy(voucher.id)
    try {
      await apiFetch(`/api/admin/vouchers/${voucher.id}/${action}`, { body: { refundOrder } })
      if (action === 'resend') alert('המייל נשלח שוב')
      await reload()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'הפעולה נכשלה')
    } finally {
      setBusy(null)
    }
  }

  const vouchers = (data?.vouchers || []).filter((v) => !filter || v.status === filter)

  return (
    <div className="space-y-8">
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-light text-[#4A4A4A]">שוברי מתנה</h2>
          <select className={`${inputClass} w-auto`} value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">כל הסטטוסים</option>
            {Object.entries(statusInfo).map(([key, info]) => (
              <option key={key} value={key}>
                {info.label}
              </option>
            ))}
          </select>
        </div>

        {viewing && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setViewing(null)}>
            <div className="max-h-full w-full max-w-md overflow-auto rounded-2xl bg-white p-4" onClick={(e) => e.stopPropagation()}>
              <button type="button" onClick={() => setViewing(null)} className="mb-2 text-[#6F6A64]" aria-label="סגירה">
                <X className="h-5 w-5" />
              </button>
              <VoucherCard {...viewing} />
            </div>
          </div>
        )}

        <LoadingState loading={loading} error={error}>
          {vouchers.length === 0 && <p className="text-sm text-[#7E7469]">אין שוברים</p>}
          <div className="space-y-2">
            {vouchers.map((v) => (
              <article key={v.id} className={`${cardClass} text-sm`}>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span dir="ltr" className="font-medium text-[#3C3834]">{v.code}</span>
                  <Badge tone={statusInfo[v.status].tone}>{statusInfo[v.status].label}</Badge>
                  {v.problem === 'expired' && <Badge tone="bad">פג תוקף</Badge>}
                  <span>{formatDate(v.createdAt)}</span>
                  {v.validUntil && <span>בתוקף עד {formatDate(v.validUntil)}</span>}
                  <span>
                    {v.packagesCount} חבילות · נותרו {v.packagesRemaining}
                  </span>
                  <span className="ms-auto">{shekel(v.pricePaid)}</span>
                </div>
                <div className="mt-2 grid gap-1 text-xs text-[#6B6B6B] sm:grid-cols-2">
                  <p>רוכש: {v.buyerName || '—'} · {v.buyerEmail}</p>
                  <p>
                    מקבל: {v.recipientNames} · {v.recipientEmail || v.recipientPhone || '—'} · {deliveryLabel[v.deliveryMethod]}
                  </p>
                  {v.redemptions.length > 0 && (
                    <p>מימושים: {v.redemptions.map((r) => `${r.packagesUsed} ב־${formatDate(r.createdAt)}`).join(', ')}</p>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className={secondaryButton} onClick={() => setViewing(v)}>
                    צפייה בשובר
                  </button>
                  <button
                    type="button"
                    className={secondaryButton}
                    onClick={() => downloadFile(`/api/admin/vouchers/${v.id}/download`, `voucher-${v.code}.html`).catch((e) => alert(e.message))}
                  >
                    <Download className="h-3.5 w-3.5" /> הורדת השובר
                  </button>
                  <a className={secondaryButton} href={v.redeemUrl} target="_blank" rel="noreferrer">
                    <ExternalLink className="h-3.5 w-3.5" /> עמוד המימוש
                  </a>
                  {v.status !== 'cancelled' && (
                    <>
                      <button type="button" className={secondaryButton} disabled={busy === v.id} onClick={() => act(v, 'resend')}>
                        <Mail className="h-3.5 w-3.5" /> שליחה חוזרת
                      </button>
                      <button type="button" className={secondaryButton} disabled={busy === v.id} onClick={() => act(v, 'cancel')}>
                        ביטול שובר
                      </button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        </LoadingState>
      </section>
    </div>
  )
}
