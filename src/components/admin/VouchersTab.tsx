import { CornersGuideAdmin } from './CornersGuideAdmin'
import { MediaField } from './MediaField'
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
  source?: 'studio' | 'purchase'
  internalNote?: string
  issuedBy?: string
  boundEmail?: string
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
  supplierBenefits: SupplierBenefit[]
  emailConfigured: boolean
  paymentProvider: string
}

interface SupplierBenefit { id: string; supplier: string; text: string; code: string; image: string; url: string; published: boolean }

export interface GuideVideo {
  id: string
  title: string
  description: string
  image: string
  videoUrl: string
  /** A lesson with a link can wait as a draft. */
  published?: boolean
  ageGroups?: string[]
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
        supplierBenefits: data.supplierBenefits ?? [],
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
          supplierBenefits: draft.supplierBenefits,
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
            <p className="mb-3 text-xs text-[#6F6A64]">קישור YouTube או Vimeo, או העלאת קובץ וידאו. עד שיש שיעור אחד מפורסם, באזור האישי מופיע ״בקרוב״ וכל האזכורים של ה-Masterclass בתוך החבילות, בשאלות ותשובות ואצל Ella מוסתרים. הם חוזרים לבד עם הפרסום.</p>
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
                    <MediaField accept="video/mp4,video/webm,video/quicktime" placeholder="https://youtube.com/..." value={video.videoUrl} onChange={(videoUrl) => set({ videoUrl })} />
                    <input className={inputClass} placeholder="תיאור" value={video.description} onChange={(e) => set({ description: e.target.value })} />
                    <MediaField placeholder="תמונה" value={video.image} onChange={(image) => set({ image })} />
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs sm:col-span-2">
                      <label className="flex items-center gap-1.5"><input type="checkbox" checked={video.published !== false} onChange={(e) => set({ published: e.target.checked })} /> מפורסם</label>
                      <span className="text-[#6F6A64]">לקבוצות גיל (בלי סימון = כולן):</span>
                      {['0-2', '3-5', '6-10', '11-17'].map((age) => (
                        <label key={age} className="flex items-center gap-1.5"><input type="checkbox" checked={video.ageGroups?.includes(age) ?? false} onChange={(e) => set({ ageGroups: e.target.checked ? [...(video.ageGroups ?? []), age] : (video.ageGroups ?? []).filter((x) => x !== age) })} /><bdi>{age}</bdi></label>
                      ))}
                      <button type="button" className="ms-auto underline" onClick={() => confirm(`למחוק את השיעור ״${video.title}״?`) && setDraft({ ...draft, guideVideos: draft.guideVideos.filter((_, i) => i !== index) })}>מחיקה</button>
                    </div>
                  </div>
                )
              })}
            </div>
            <button type="button" className={`${secondaryButton} mt-3`} disabled={draft.guideVideos.length >= 12} onClick={() => setDraft({ ...draft, guideVideos: [...draft.guideVideos, { id: crypto.randomUUID(), title: 'שיעור חדש', description: '', image: '', videoUrl: '', published: false }] })}>הוספת שיעור</button>
          </div>

          <div className={cardClass} data-benefits-admin>
            <h3 className="mb-1 text-lg font-normal text-[#4A4A4A]">הטבות אצל ספקים</h3>
            <p className="mb-3 text-xs text-[#6F6A64]">מוצגות לחברי המועדון באזור האישי. עד שיש הטבה מפורסמת אחת, מופיע שם ״בקרוב״.</p>
            <div className="space-y-4">
              {draft.supplierBenefits.map((benefit, index) => {
                const set = (patch: Partial<SupplierBenefit>) => setDraft({ ...draft, supplierBenefits: draft.supplierBenefits.map((b, i) => (i === index ? { ...b, ...patch } : b)) })
                return (
                  <div key={benefit.id} className="grid gap-2 rounded-sm bg-[#F9F7F4] p-3 sm:grid-cols-2">
                    <input className={inputClass} placeholder="שם הספק" value={benefit.supplier} onChange={(e) => set({ supplier: e.target.value })} />
                    <input className={inputClass} dir="ltr" placeholder="קישור (https://)" value={benefit.url} onChange={(e) => set({ url: e.target.value })} />
                    <textarea className={inputClass} rows={2} placeholder="מה כוללת ההטבה" value={benefit.text} onChange={(e) => set({ text: e.target.value })} />
                    <input className={inputClass} dir="ltr" placeholder="קוד הטבה (לא חובה)" value={benefit.code} onChange={(e) => set({ code: e.target.value })} />
                    <MediaField placeholder="לוגו או תמונה" value={benefit.image} onChange={(image) => set({ image })} />
                    <div className="flex items-center gap-4 text-xs">
                      <label className="flex items-center gap-1.5"><input type="checkbox" checked={benefit.published} onChange={(e) => set({ published: e.target.checked })} /> מפורסם</label>
                      <button type="button" className="ms-auto underline" onClick={() => confirm(`למחוק את ההטבה של ${benefit.supplier}?`) && setDraft({ ...draft, supplierBenefits: draft.supplierBenefits.filter((_, i) => i !== index) })}>מחיקה</button>
                    </div>
                  </div>
                )
              })}
            </div>
            <button type="button" className={`${secondaryButton} mt-3`} onClick={() => setDraft({ ...draft, supplierBenefits: [...draft.supplierBenefits, { id: crypto.randomUUID(), supplier: 'ספק חדש', text: '', code: '', image: '', url: '', published: false }] })}>הוספת הטבה</button>
          </div>

          <div className={cardClass}>
            <h3 className="mb-1 text-lg font-normal text-[#4A4A4A]">מדריכי יישום (ארגז הכלים באזור האישי)</h3>
            <p className="mb-3 text-xs text-[#6F6A64]">
              טקסט המדריך המלא: שורה ריקה מפרידה בין פסקאות, ושורות שמתחילות ב־"- " יוצגו כרשימה. בלי טקסט מלא מופיע ״בקרוב״.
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
                      <MediaField placeholder="תמונת מדריך" value={guide.image||''} onChange={image=>set({image})}/>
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
                <MediaField value={article.image} onChange={image=>set({image})} placeholder="תמונת שער"/>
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

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false)
  return (
    <button type="button" className={secondaryButton} onClick={() => void navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1800) }, () => prompt('אפשר להעתיק מכאן', text))}>
      {done ? 'הועתק ✓' : label}
    </button>
  )
}

/** The same gift, straight to the home page in gift mode (what the QR on the voucher opens). */
const startUrl = (redeemUrl: string) => redeemUrl.replace('/gift/redeem/', '/gift/start/')
/** The list shows only the end of a code; the whole code is copied on purpose. */
const maskCode = (code: string) => `PD-••••${code.slice(-3)}`

/** Studio Gift: design packages the studio gives for free. No order and no charge are created; redeeming is the regular gift path. */
function StudioGiftForm({ onIssued }: { onIssued: () => Promise<void> }) {
  const empty = { packagesCount: 1, recipientNames: '', recipientEmail: '', personalMessage: '', internalNote: '', validUntil: '', personal: true, sendEmail: true }
  // Nothing is issued or sent before the summary is confirmed.
  const [confirming, setConfirming] = useState(false)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(empty)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [issued, setIssued] = useState<{ voucher: { code: string; redeemUrl: string }; emailed: boolean; wanted: boolean } | null>(null)
  const set = (patch: Partial<typeof empty>) => setForm({ ...form, ...patch })
  const email = form.recipientEmail.trim()
  const wantsMail = Boolean(email) && form.sendEmail
  const missing = !form.recipientNames.trim() ? 'חסר שם מקבלי המתנה' : !(Number.isInteger(form.packagesCount) && form.packagesCount >= 1 && form.packagesCount <= 5) ? 'אפשר להעניק בין חבילה אחת ל־5' : form.personal && !email ? 'למתנה אישית צריך את המייל של מקבלי המתנה' : ''
  const submit = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const result = await apiFetch<{ voucher: { code: string; redeemUrl: string }; emailed: boolean }>('/api/admin/vouchers/studio-gift', {
        body: { ...form, recipientEmail: email || undefined, sendEmail: wantsMail, validUntil: form.validUntil || undefined },
      })
      setIssued({ ...result, wanted: wantsMail })
      setForm(empty)
      setConfirming(false)
      await onIssued()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'הפעולה נכשלה')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className={cardClass} data-studio-gift>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-light text-[#4A4A4A]"><bdi dir="ltr">Studio Gift</bdi> / מתנות מטעם הסטודיו</h2>
          <p className="mt-1 text-xs text-[#6F6A64]">הענקת חבילות עיצוב ללא תשלום, לחברים, לבני משפחה, ללקוחות ניסיון ולשיתופי פעולה. אין חיוב ואין סליקה.</p>
        </div>
        <button type="button" className={open ? secondaryButton : primaryButton} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'סגירה' : 'יצירת מתנת סטודיו'}
        </button>
      </div>
      {issued && (
        <div className="mt-4 rounded-sm bg-[#F9F7F4] p-4 text-sm" data-studio-gift-issued>
          <p>
            המתנה מוכנה. קוד אישי: <b dir="ltr">{issued.voucher.code}</b>
          </p>
          <p className="mt-1 text-xs text-[#6F6A64]">
            {issued.emailed ? 'השובר נשלח במייל למקבלי המתנה.' : issued.wanted ? 'המייל לא נשלח. אפשר להעתיק את הקישור ולשלוח אותו, או לנסות שוב מהרשימה.' : 'העתיקו את הקישור או את הקוד ומסרו אותם למקבלי המתנה.'}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <CopyButton text={issued.voucher.redeemUrl} label="העתקת קישור לשובר" />
            <CopyButton text={startUrl(issued.voucher.redeemUrl)} label="העתקת קישור לאתר במצב מתנה" />
            <CopyButton text={issued.voucher.code} label="העתקת הקוד" />
          </div>
        </div>
      )}
      {open && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label>
            <span className={labelClass}>שם מקבלי המתנה</span>
            <input className={inputClass} dir="rtl" value={form.recipientNames} onChange={(e) => set({ recipientNames: e.target.value })} />
          </label>
          <label>
            <span className={labelClass}>מספר חבילות</span>
            <input className={inputClass} type="number" min="1" max="5" value={form.packagesCount} onChange={(e) => set({ packagesCount: Number(e.target.value) })} />
          </label>
          <label>
            <span className={labelClass}>{form.personal ? 'המייל של מקבלי המתנה (רק החשבון עם המייל הזה יוכל לממש)' : 'המייל של מקבלי המתנה (לא חובה)'}</span>
            <input className={inputClass} type="email" dir="ltr" value={form.recipientEmail} onChange={(e) => set({ recipientEmail: e.target.value })} />
          </label>
          <label>
            <span className={labelClass}>בתוקף עד (ריק = שנתיים)</span>
            <input className={inputClass} type="date" value={form.validUntil} onChange={(e) => set({ validUntil: e.target.value })} />
          </label>
          <label>
            <span className={labelClass}>ברכה שתופיע בשובר</span>
            <textarea className={inputClass} rows={2} value={form.personalMessage} onChange={(e) => set({ personalMessage: e.target.value })} />
          </label>
          <label>
            <span className={labelClass}>הערה פנימית (לא מוצגת למקבלי המתנה)</span>
            <textarea className={inputClass} rows={2} value={form.internalNote} onChange={(e) => set({ internalNote: e.target.value })} />
          </label>
          <fieldset className="space-y-2 text-sm sm:col-span-2">
            <legend className={labelClass}>מי יכול לממש</legend>
            <label className="flex min-h-[32px] items-center gap-2">
              <input type="radio" name="gift-kind" checked={form.personal} onChange={() => set({ personal: true })} /> אישית: רק החשבון עם המייל שנרשם כאן
            </label>
            <label className="flex min-h-[32px] items-center gap-2">
              <input type="radio" name="gift-kind" checked={!form.personal} onChange={() => set({ personal: false })} /> ניתנת להעברה: מי שמחזיק בקוד
            </label>
          </fieldset>
          <fieldset className="space-y-2 text-sm sm:col-span-2">
            <legend className={labelClass}>איך המתנה נמסרת</legend>
            <label className="flex min-h-[32px] items-center gap-2">
              <input type="radio" name="gift-delivery" checked={wantsMail} disabled={!email} onChange={() => set({ sendEmail: true })} /> שליחה במייל למקבלי המתנה
            </label>
            <label className="flex min-h-[32px] items-center gap-2">
              <input type="radio" name="gift-delivery" checked={!wantsMail} onChange={() => set({ sendEmail: false })} /> אעתיק את הקוד או הקישור ואמסור בעצמי
            </label>
          </fieldset>
          {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{error}</p>}
          {confirming && !missing ? (
            <div className="rounded-sm border border-[#C4B49A] p-4 text-sm leading-7 sm:col-span-2" data-studio-gift-confirm>
              <p className="font-medium">לפני ההנפקה</p>
              <p>{form.packagesCount === 1 ? 'חבילת עיצוב אחת' : `${form.packagesCount} חבילות עיצוב`} ל{form.recipientNames.trim()}, ללא תשלום</p>
              <p>{form.validUntil ? `בתוקף עד ${formatDate(form.validUntil)}` : 'בתוקף לשנתיים מהיום'}</p>
              <p>{form.personal ? <>מימוש רק בחשבון של <bdi dir="ltr">{email}</bdi></> : 'מי שמחזיק בקוד יכול לממש'}</p>
              <p>{wantsMail ? <>השובר יישלח מיד אל <bdi dir="ltr">{email}</bdi></> : 'לא יישלח מייל, מוסרים קוד או קישור'}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className={primaryButton} disabled={busy} onClick={() => void submit()}>{busy ? 'רגע…' : 'אישור והנפקה'}</button>
                <button type="button" className={secondaryButton} disabled={busy} onClick={() => setConfirming(false)}>חזרה לעריכה</button>
              </div>
            </div>
          ) : (
            <div className="sm:col-span-2">
              <button type="button" className={primaryButton} disabled={Boolean(missing)} onClick={() => setConfirming(true)}>המשך לאישור</button>
              {missing && <p className="mt-2 text-xs text-[#6F6A64]">{missing}</p>}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

export function VouchersTab() {
  const { data, loading, error, reload } = useAdminData<{ vouchers: AdminVoucher[] }>('/api/admin/vouchers')
  const [viewing, setViewing] = useState<AdminVoucher | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [filter, setFilter] = useState('')
  const [source, setSource] = useState('')

  const act = async (voucher: AdminVoucher, action: 'resend' | 'cancel') => {
    if (action === 'cancel' && !confirm(`לבטל את השובר ${maskCode(voucher.code)} של ${voucher.recipientNames}? ${voucher.packagesRemaining === voucher.packagesCount ? 'הוא לא יהיה ניתן למימוש.' : `ייסגרו ${voucher.packagesRemaining} החבילות שנותרו. חבילות שכבר נפתחו נשארות אצל המשפחות.`}`)) return
    const refundOrder = action === 'cancel' && voucher.source !== 'studio' && confirm('לסמן גם את עסקת הרכישה כהחזר כספי?')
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

  const vouchers = (data?.vouchers || []).filter((v) => (!filter || v.status === filter) && (!source || (v.source ?? 'purchase') === source))

  return (
    <div className="space-y-8">
      <StudioGiftForm onIssued={reload} />
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-light text-[#4A4A4A]">שוברי מתנה</h2>
          <select aria-label="סוג השובר" className={`${inputClass} me-auto !w-auto`} value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">כל השוברים</option>
            <option value="purchase">שוברים שנרכשו</option>
            <option value="studio">מתנות סטודיו</option>
          </select>
          <select className={`${inputClass} !w-auto`} value={filter} onChange={(e) => setFilter(e.target.value)}>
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
                  <span dir="ltr" className="font-medium text-[#3C3834]" data-voucher-code>{maskCode(v.code)}</span>
                  {v.source === 'studio' && <Badge tone="ok">מתנת סטודיו</Badge>}
                  <Badge tone={statusInfo[v.status].tone}>{statusInfo[v.status].label}</Badge>
                  {v.problem === 'expired' && <Badge tone="bad">פג תוקף</Badge>}
                  <span>{formatDate(v.createdAt)}</span>
                  {v.validUntil && <span>בתוקף עד {formatDate(v.validUntil)}</span>}
                  <span>
                    {v.packagesCount} חבילות · נותרו {v.packagesRemaining}
                  </span>
                  <span className="ms-auto">{v.source === 'studio' ? 'ללא תשלום' : shekel(v.pricePaid)}</span>
                </div>
                <div className="mt-2 grid gap-1 text-xs text-[#6B6B6B] sm:grid-cols-2">
                  {v.source === 'studio' ? <p>נוצר על ידי: {v.issuedBy || '—'} · {v.boundEmail ? <>אישית ל־<bdi dir="ltr">{v.boundEmail}</bdi></> : 'ניתנת להעברה'} · הערה פנימית: {v.internalNote || '—'}</p> : <p>רוכש: {v.buyerName || '—'} · {v.buyerEmail}</p>}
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
                  {v.source === 'studio' && v.status !== 'cancelled' && <CopyButton text={v.redeemUrl} label="העתקת הקישור" />}
                  {v.status !== 'cancelled' && <CopyButton text={v.code} label="העתקת הקוד" />}
                  {v.status !== 'cancelled' && (
                    <>
                      {(v.source !== 'studio' || v.recipientEmail) && <button type="button" className={secondaryButton} disabled={busy === v.id} onClick={() => act(v, 'resend')}>
                        <Mail className="h-3.5 w-3.5" /> שליחה חוזרת
                      </button>}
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
