import {EllaReport,type Report} from './EllaReport'
import { useState } from 'react'
import { apiFetch } from '../../utils/backend'
import { EllaChat, type EllaRoom } from '../EllaChat'
import { EllaScenarios } from './EllaScenarios'
import { Badge, cardClass, formatDate, inputClass, primaryButton, secondaryButton, useAdminData } from './shared'

type Field = 'text' | 'never' | 'example' | 'source' | 'ageBands' | 'searchTerms'
interface EllaRecord {
  id: string; domain: string; domainName: string; topic: string; source: string; revision: string; status: 'draft' | 'approved'
  /** decided = a rule the studio already settled, waiting to be confirmed; review = new professional text. */
  kind: 'decided' | 'review'
  text: string; never: string; example: string; ageBands?: string; searchTerms?: string; guide?: string; triggers: string[]; ask: string[]; ages: string[]
  core?: boolean; approvedAt: string; approvedBy: string; publishedRevision?: string; canRollback?: boolean; qa?: {pass:boolean; evidence:string; at:string}
}
interface Gap { history?:{reason:string;revision:string;evidence?:{checkedAt:string}}[];gap_id:string; sanitized_question:string; category:string; reason_code:string; priority:string; route:string; period:string; aggregate_occurrence_count:number; status:string; linkedRecord?:string; referenced_knowledge_ids:string[]}
interface View { report?:Report; canApprove?: boolean; releaseReady?: boolean; missingPublished?: string[]; gaps?: Gap[]; improvement?: boolean; testReply?: string; testRecordId?: string; enabled?: boolean; photos?: boolean; dictation?: boolean; playback?: boolean; scenarios?: number; open?: boolean; missing?: string[]; records?: EllaRecord[] }
type Filter = 'all' | 'core' | 'decided' | 'review' | 'approved'

const FILTERS: { id: Filter; label: string; test: (r: EllaRecord) => boolean }[] = [
  { id: 'all', label: 'הכול', test: () => true },
  { id: 'core', label: 'נדרש לפתיחה', test: (r) => !!r.core && r.status === 'draft' },
  { id: 'decided', label: 'הוכרע, ממתין לאישור', test: (r) => r.kind === 'decided' && r.status === 'draft' },
  { id: 'review', label: 'לסקירה מקצועית', test: (r) => r.kind === 'review' && r.status === 'draft' },
  { id: 'approved', label: 'אושר', test: (r) => r.status === 'approved' },
]
const FIELDS: { id: Field; label: string; rows: number }[] = [
  { id: 'ageBands', label: 'טווחי גיל (all, 0–2, 3–5, 6–10, 11+)', rows: 2 },
  { id: 'searchTerms', label: 'מילות חיפוש / שאלות סינתטיות', rows: 2 },
  { id: 'source', label: 'מקור לאימות', rows: 2 },
  { id: 'text', label: 'העמדה המקצועית', rows: 8 },
  { id: 'never', label: 'מה לא להציע', rows: 2 },
  { id: 'example', label: 'תשובה לדוגמה', rows: 3 },
]

/** What Ella knows, by subject. Only an approved record is ever used with customers. */
export function EllaKnowledge() {
  const { data, loading, error, setData } = useAdminData<View>('/api/ella/knowledge')
  const [links, setLinks] = useState<Record<string,string>>({})
  const [busy, setBusy] = useState('')
  const [failed, setFailed] = useState('')
  const [drafts, setDrafts] = useState<Record<string, Partial<Record<Field, string>>>>({})
  const [preview, setPreview] = useState<EllaRoom[] | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const records = data?.records ?? []
  const missing = data?.missingPublished ?? data?.missing ?? []
  const decided = records.filter((r) => r.kind === 'decided' && r.status === 'draft')

  const words = query.trim().split(/\s+/).filter(Boolean)
  const shown = records.filter((r) => FILTERS.find((f) => f.id === filter)!.test(r) && words.every((w) => [r.topic, r.domainName, r.text, r.never, r.example, r.guide, ...(r.triggers ?? [])].join(' ').includes(w)))
  const domains = [...new Set(shown.map((r) => r.domainName))]

  const run = async (key: string, work: () => Promise<void>) => {
    setBusy(key)
    setFailed('')
    try { await work() } catch (err) { setFailed(err instanceof Error ? err.message : 'השמירה נכשלה') } finally { setBusy('') }
  }
  const save = (r: EllaRecord, body: { status?: string } & Partial<Record<Field, string>>) =>
    run(r.id, async () => {
      setData(await apiFetch<View>(`/api/ella/knowledge/${r.id}`, { body: {...body,revision:r.revision} }))
      setDrafts(({ [r.id]: _done, ...rest }) => rest)
    })
  const approveAll = (list: EllaRecord[], what: string) => {
    if (!window.confirm(`לאשר ${list.length} רשומות: ${what}?\nהאישור אינו פרסום; נדרשות בדיקה ופעולת פרסום נפרדת.`)) return
    void run('many', async () => setData(await apiFetch<View>('/api/ella/knowledge/approve', { body: { seen: Object.fromEntries(list.map((r) => [r.id, r.revision])) } })))
  }

  return (
    <section className={`${cardClass} mx-auto max-w-3xl`} data-ella-knowledge>
      <h2 className="text-xl font-light text-[#4A4A4A]">הידע של Ella</h2>
      <p className="mt-1 text-sm text-[#6F6A64]">רק ידע מאושר, בדוק ומפורסם משמש לקוחות. שינוי נוסח נשאר טיוטה עד אישור ופרסום מחדש.</p>
      {loading && <p className="mt-3 text-sm">טוען…</p>}
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      {data && (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Badge tone={data.open ? 'ok' : 'neutral'}>{data.open ? 'פתוחה ללקוחות' : 'סגורה ללקוחות'}</Badge>
            <button type="button" className={data.enabled ? secondaryButton : primaryButton} disabled={!!busy || (!data.enabled && (missing.length > 0 || !data.releaseReady || !data.canApprove))}
              onClick={() => run('enabled', async () => setData(await apiFetch<View>('/api/ella/enabled', { body: { enabled: !data.enabled } })))}>
              {data.enabled ? 'סגירה ללקוחות' : 'פתיחה ללקוחות'}
            </button>
            <button type="button" className={secondaryButton} disabled={!!busy}
              onClick={() => {if(!window.confirm('שיחת ניסיון משתמשת ב-AI בתשלום. להמשיך?'))return;void run('preview', async () => setPreview((await apiFetch<{ rooms?: EllaRoom[] }>('/api/ella/status?preview=1')).rooms ?? []))}}>
              שיחת ניסיון לצוות
            </button>
          </div>
          {([['photos', 'לקוחות יכולים לצרף תמונה לשיחה'], ['dictation', 'הכתבה קולית ללקוחות (לנסות קודם בטלפון, בשיחת הניסיון)'], ['playback', 'השמעת התשובות בקול ללקוחות (לנסות קודם בטלפון, בשיחת הניסיון)']] as const).map(([key, label]) => (
            <label key={key} className="mt-2 flex min-h-[44px] items-center gap-2 text-sm">
              <input type="checkbox" checked={data[key] === true} disabled={!!busy || !data.releaseReady} onChange={(e) => { const body = { [key]: e.target.checked }; void run(key, async () => setData(await apiFetch<View>('/api/ella/gates', { body }))) }} />
              {label}
            </label>
          ))}
          {!data.releaseReady && <p className="mt-2 text-sm">פתיחה חסומה עד בדיקות קבלה אמיתיות.</p>}
          {missing.length > 0 && <p className="mt-2 text-sm text-[#6F6A64]">לפני הפתיחה צריך לפרסם לאחר אישור ובדיקה: {missing.join(', ')}.</p>}
          {failed && <p role="alert" className="mt-3 text-sm text-red-700">{failed}</p>}

          <section className="mt-5 border border-[#E8DED2] p-3">
            <h3 className="text-base">שיפור מתמיד / שאלות להשלמה</h3>
            <label className="flex items-center gap-2 text-sm mt-2"><input type="checkbox" checked={data.improvement===true} disabled={!!busy||!data.releaseReady} onChange={e=>void run('improvement',async()=>setData(await apiFetch<View>('/api/ella/gates',{body:{improvement:e.target.checked}})))}/> רישום מצטבר אנונימי של פערים</label>
            <p className="text-sm mt-2">חדשים: {(data.gaps??[]).filter(g=>g.status==='new').length} · בטיפול: {(data.gaps??[]).filter(g=>!['new','resolved','dismissed'].includes(g.status)).length} · סגורים: {(data.gaps??[]).filter(g=>['resolved','dismissed'].includes(g.status)).length}</p>
            <EllaReport report={data.report} gaps={data.gaps??[]} />
            {!(data.gaps??[]).length && <p className="text-sm mt-2">אין פערים מתועדים.</p>}
            {(data.gaps??[]).map(g=>{
              const professional=['design','safety'].includes(g.category)
              const linked=professional?(links[g.gap_id]??(g.linkedRecord||g.referenced_knowledge_ids[0]||'')):''
              const verification=({catalog:'BUILDER_VERIFIED',service:'SERVICE_VERIFIED',qa:'RENDER_VERIFIED'} as Record<string,string>)[g.category]
              const update=(status:string,reason?:string)=>void run(g.gap_id,async()=>setData(await apiFetch<View>(`/api/ella/gaps/${g.gap_id}`,{body:{status,linkedRecord:linked,reason,verified:!!verification&&reason===verification,revision:records.find(r=>r.id===linked)?.revision}})))
              return <details key={g.gap_id} className="mt-3 border-t border-[#E8DED2] pt-2">
                <summary className="cursor-pointer py-2 text-sm">{g.sanitized_question} · {g.aggregate_occurrence_count} · {g.status}</summary>
                <p className="text-sm">{g.category} · {g.route} · {g.reason_code} · {g.period} · {g.priority}</p>
                {professional && <><p>כללים שזוהו · {g.referenced_knowledge_ids.join(', ')||'אין'}</p></>}
                {g.history?.filter(h=>h.reason).map((h,i)=><p key={i}>{h.reason==='VERIFIED_PUBLICATION'?'שימוש בגרסה שפורסמה אומת':h.reason.endsWith('_VERIFIED')?'אימות ידני של התיקון במקור':h.reason==='ALREADY_COVERED'?'כבר מכוסה':'אינו פער ידע'} · {h.revision} {h.evidence?.checkedAt && formatDate(h.evidence.checkedAt)}</p>)}
                {professional && <label className="block text-sm">רשומת ידע קשורה<select className={inputClass} value={linked} onChange={e=>setLinks(v=>({...v,[g.gap_id]:e.target.value}))}><option value="">לא נבחרה</option>{records.map(r=><option key={r.id} value={r.id}>{r.topic}</option>)}</select></label>}
                <div className="flex flex-wrap gap-2 mt-2">
                  <button className={secondaryButton} disabled={!!busy} onClick={()=>update('triaged')}>סיווג</button>
                  <button className={secondaryButton} disabled={!!busy} onClick={()=>update('routed_to_owner')}>העברה לתפקיד המתאים</button>
                {professional && <button className={secondaryButton} disabled={!!busy||!linked} onClick={()=>{update('linked_to_existing');setFilter('all');setQuery(records.find(r=>r.id===linked)?.topic??'')}}>פתיחת כלל קיים</button>}
                  {['design','safety'].includes(g.category) && !g.referenced_knowledge_ids.length && !g.linkedRecord && <button className={secondaryButton} disabled={!!busy||!data.canApprove} onClick={()=>void run(g.gap_id,async()=>{setData(await apiFetch<View>(`/api/ella/gaps/${g.gap_id}/draft`,{body:{}}));setFilter('all');setQuery(g.sanitized_question)})}>יצירת טיוטת ידע חדשה</button>}
                {professional && <button className={secondaryButton} disabled={!!busy||!linked} onClick={()=>{update('draft_new_or_update');setFilter('all');setQuery(records.find(r=>r.id===linked)?.topic??'')}}>טיוטה / תיקון</button>}
                  {['design','safety'].includes(g.category)&&g.linkedRecord&&data.canApprove && <button className={secondaryButton} disabled={!!busy} onClick={()=>{const r=records.find(x=>x.id===g.linkedRecord);if(!r||!window.confirm('הצעת טיוטה סינתטית דורשת קריאת AI בתשלום. לא יתפרסם דבר. להמשיך?'))return;void run(g.gap_id,async()=>{const suggestion=await apiFetch<{id:string;revision:string;draft:Partial<Record<Field,string>>}>(`/api/ella/gaps/${g.gap_id}/suggest`,{body:{revision:r.revision}});setDrafts(v=>({...v,[suggestion.id]:{...v[suggestion.id],...suggestion.draft}}));setFilter('all');setQuery(r.topic)})}}>הציעי תשובה כטיוטה</button>}
                {professional && <button className={secondaryButton} disabled={!!busy||!linked} onClick={()=>update('QA_pending')}>ממתין ל-QA</button>}
                {professional && <button className={secondaryButton} disabled={!!busy||!linked||!data.canApprove} onClick={()=>update('resolved','VERIFIED_PUBLICATION')}>סגירת פער לאחר פרסום</button>}
                {professional && <button className={secondaryButton} disabled={!!busy||!linked||!data.canApprove} onClick={()=>update('dismissed','ALREADY_COVERED')}>סגור – כבר מכוסה</button>}
                  {verification && g.status==='routed_to_owner' && data.canApprove && <button className={secondaryButton} disabled={!!busy} onClick={()=>{if(window.confirm('האם הגורם האחראי בדק את התיקון במקור ואישר שהוא עובד? יירשם אישור ידני.'))update('resolved',verification)}}>אישור ידני של תיקון במקור</button>}
                  <button className={secondaryButton} disabled={!!busy||!data.canApprove} onClick={()=>update('dismissed','NOT_A_KNOWLEDGE_GAP')}>אינו פער ידע</button>
                </div>
              </details>
            })}
          </section>
          {!!data.scenarios && <EllaScenarios count={data.scenarios} />}

          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="סינון">
            {FILTERS.map((f) => (
              <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)} className={`min-h-[44px] border px-3 text-sm ${filter === f.id ? 'border-[#7A5F44] bg-[#7A5F44] text-white' : 'border-[#E8DED2] bg-white text-[#4A4A4A]'}`}>
                {f.label} ({records.filter(f.test).length})
              </button>
            ))}
          </div>
          <input className={`${inputClass} mt-3`} type="search" aria-label="חיפוש בידע" placeholder="חיפוש לפי שאלה או מונח" value={query} onChange={(e) => setQuery(e.target.value)} />
          {decided.length > 1 && (
            <button type="button" className={`${secondaryButton} mt-3`} disabled={!!busy || !data.canApprove} onClick={() => approveAll(decided, 'כל הכללים שכבר הוכרעו')}>
              אישור כל הכללים שכבר הוכרעו ({decided.length})
            </button>
          )}

          {domains.map((name) => {
            const group = shown.filter((r) => r.domainName === name)
            const waiting = group.filter((r) => r.status === 'draft')
            return (
              <section key={name} className="mt-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base text-[#4A4A4A]">{name}</h3>
                  {waiting.length > 1 && <button type="button" className="min-h-[44px] text-sm text-[#7A5F44] underline" disabled={!!busy || !data.canApprove} onClick={() => approveAll(waiting, name)}>אישור כל הנושא ({waiting.length})</button>}
                </div>
                <div className="divide-y divide-[#E8DED2] border-y border-[#E8DED2]">
                  {group.map((r) => {
                    const draft = drafts[r.id] ?? {}
                    const changes = Object.fromEntries(FIELDS.flatMap((f) => (draft[f.id] !== undefined && draft[f.id]!.trim() !== r[f.id] ? [[f.id, draft[f.id]!]] : [])))
                    const changed = Object.keys(changes).length > 0
                    return (
                      <details key={r.id} data-ella-record={r.status}>
                        <summary className="flex min-h-[48px] cursor-pointer flex-wrap items-center gap-2 py-2">
                          <span className="flex-1">{r.topic}</span>
                          {r.core && <small className="text-[#6F6A64]">נדרש לפתיחה</small>}
                          <Badge tone={r.status === 'approved' ? 'ok' : 'warn'}>{r.publishedRevision === r.revision ? 'פורסם' : r.status === 'approved' ? 'אושר, טרם פורסם' : r.kind === 'decided' ? 'הוכרע, ממתין לאישור' : 'לסקירה'}</Badge>
                        </summary>
                        {!!r.triggers?.length && <p className="text-sm"><span className="text-[#6F6A64]">מתי נשאלת השאלה: </span>{r.triggers.join(' · ')}</p>}
                        {!!r.ask?.length && <p className="mt-1 text-sm"><span className="text-[#6F6A64]">מה כדאי לברר: </span>{r.ask.join(' · ')}</p>}
                        {FIELDS.map((f) => (
                          <label key={f.id} className="mt-3 block text-sm text-[#6F6A64]">{f.label}
                            <textarea aria-label={`${f.label}: ${r.topic}`} className={inputClass} rows={f.rows} maxLength={f.id === 'text' ? 12000 : f.id === 'source' ? 1200 : 2000} value={draft[f.id] ?? r[f.id] ?? ''} onChange={(e) => setDrafts((d) => ({ ...d, [r.id]: { ...d[r.id], [f.id]: e.target.value } }))} />
                          </label>
                        ))}
                        {r.guide && <details className="mt-2 text-sm"><summary className="min-h-[44px] cursor-pointer py-2 text-[#7A5F44]">מתוך המדריך המאושר</summary><p className="whitespace-pre-line leading-relaxed">{r.guide}</p></details>}
                        <p className="mt-1 text-xs break-words text-[#6F6A64]">
                          {r.ages?.length && !r.ages.includes('all') ? <>גיל: <bdi>{r.ages.join(', ')}</bdi> · </> : null}מקור: <bdi>{r.source}</bdi> · גרסה <bdi>{r.revision}</bdi>
                          {r.approvedAt && ` · אושר ${formatDate(r.approvedAt)}${r.approvedBy ? ' על ידי ' + r.approvedBy : ''}`}
                        </p>
                        <div className="my-3 flex flex-wrap gap-2">
                          {changed && <button type="button" className={primaryButton} disabled={!!busy || Object.values(changes).some((v) => !v.trim())} onClick={() => save(r, changes)}>שמירת הנוסח כטיוטה</button>}
                          {!changed && r.status === 'draft' && <button type="button" className={primaryButton} disabled={!!busy || !data.canApprove} onClick={() => save(r, { status: 'approved' })}>אישור הידע</button>}
                          {!changed && r.status === 'approved' && <button type="button" className={secondaryButton} disabled={!!busy} onClick={() => save(r, { status: 'draft' })}>ביטול האישור</button>}
                          {!changed && <button type="button" className={secondaryButton} disabled={!!busy} onClick={()=>{if(window.confirm('בדיקת ניסיון סינתטית דורשת שתי קריאות ל-AI בתשלום. להמשיך?'))void run(r.id,async()=>setData(await apiFetch<View>(`/api/ella/knowledge/${r.id}/qa`,{body:{revision:r.revision}})))}}>תשובת ניסיון / QA</button>}
                          {!changed && r.status==='approved' && r.qa?.pass && r.publishedRevision!==r.revision && <button className={primaryButton} disabled={!!busy||!data.canApprove} onClick={()=>{if(window.confirm('האם אימתת את המקור, הרשאות הגישה ותוצאת ה-QA? הפרסום יכלול שתי קריאות נוספות ל-AI בתשלום לבדיקת שימוש בגרסה.'))void run(r.id,async()=>setData(await apiFetch<View>(`/api/ella/knowledge/${r.id}/publish`,{body:{revision:r.revision,sourceVerified:true,aclVerified:true}})))}}>פרסום ידע</button>}
                          {!!r.publishedRevision && <button className={secondaryButton} disabled={!!busy} onClick={()=>void run(r.id,async()=>setData(await apiFetch<View>(`/api/ella/knowledge/${r.id}/withdraw`,{body:{revision:r.revision}})))}>ביטול פרסום</button>}
                          {r.canRollback && <button className={secondaryButton} disabled={!!busy||!data.canApprove} onClick={()=>void run(r.id,async()=>setData(await apiFetch<View>(`/api/ella/knowledge/${r.id}/withdraw`,{body:{revision:r.revision,rollback:true}})))}>חזרה לגרסה קודמת</button>}
                        </div>
                        {r.qa && <p className="text-sm">QA: {r.qa.pass?'עבר':'לא עבר'} · {r.qa.evidence}</p>}
                        {r.qa && data.testRecordId===r.id && data.testReply && <p className="text-sm">{data.testReply}</p>}
                      </details>
                    )
                  })}
                </div>
              </section>
            )
          })}
          {!shown.length && <p className="mt-4 text-sm text-[#6F6A64]">אין רשומות מתאימות.</p>}
        </>
      )}
      {preview && <EllaChat rooms={preview} preview photos dictation playback onClose={() => setPreview(null)} />}
    </section>
  )
}
