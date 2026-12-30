import { useEffect, useState } from 'react'
import { categories } from './model'
import { apiFetch } from '../utils/backend'

export const destinations = ['home','review','library','board','options','production']
export const defaults = { landing:'board', width:350, suppliers:'', minRating:0, rules:{} as Record<string,{rating:number,purchases:number,width:number}> }
export type Preferences = typeof defaults
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{outcome:string}> }

export function StudioSetup({ embedded, settings, onSave }: {
  embedded:boolean; settings:Preferences; onSave:(p:Preferences)=>void
}) {
  const [draft, edit] = useState(settings)
  const [category,setCategory]=useState(categories[0])
  const [prompt, offer] = useState<InstallEvent>()
  const [busy, wait] = useState(false)
  const [note, notify] = useState('')
  const [installed, mark] = useState(()=>window.matchMedia('(display-mode: standalone)').matches || !!(navigator as Navigator & {standalone?:boolean}).standalone)
  useEffect(()=>{
    const capture = (e:Event)=>{e.preventDefault();offer(e as InstallEvent)}
    const done = ()=>{mark(true);offer(undefined)}
    window.addEventListener('beforeinstallprompt',capture)
    window.addEventListener('appinstalled',done)
    return ()=>{window.removeEventListener('beforeinstallprompt',capture);window.removeEventListener('appinstalled',done)}
  },[])
  if(installed && !embedded)return null
  const field='block mt-1 w-full border border-[#dad2c7] bg-white p-3 text-base'
  const button='inline-block bg-[#463e35] text-white px-4 py-3 text-sm'
  return <section className="mb-5 border-y border-[#d9d0c5] py-4 text-sm">
    <div className="flex items-center gap-3">
      <img className="h-12 w-12" alt="" src="/studio-icon-192.png"/>
      <div><h3 className="text-lg font-normal">אפליקציית הסטודיו</h3>
        <p>{installed?'האפליקציה מותקנת במכשיר הזה':'התקנה על מסך הבית · לאדמין בלבד'}</p></div>
    </div>
    <div className="my-3 flex flex-wrap items-center gap-3">
      {embedded&&<a className={button} href="/studio?setup=1">פתיחת מסך ההתקנה</a>}
      {!installed && prompt&&<button className={button} onClick={async()=>{
        try{await prompt.prompt();await prompt.userChoice}
        catch{notify('יש לפתוח את הסטודיו בדפדפן להתקנה ידנית')}
        finally{offer(undefined)}
      }}>התקנת הסטודיו כאפליקציה</button>}
      {embedded&&<button className="underline underline-offset-4" onClick={async()=>{
        const url=location.origin+'/studio?setup=1'
        try{await navigator.clipboard.writeText(url);notify('קישור ההתקנה הועתק')}catch{notify(url)}
      }}>העתקת קישור לטלפון</button>}
    </div>
    {!installed&&<p className="leading-6">{embedded?'פתחו את מסך ההתקנה במכשיר הרצוי. ':''}באייפון פתחו ב־Safari, לחצו על שיתוף ובחרו ״הוספה למסך הבית״. באנדרואיד פתחו ב־Chrome ובחרו בתפריט ״התקנת אפליקציה״ או ״הוספה למסך הבית״.</p>}
    {embedded&&<details className="mt-3">
      <summary className="cursor-pointer py-2 font-medium">הגדרות PWA לכל מכשירי הסטודיו</summary>
      <form className="space-y-3 py-3" onSubmit={async e=>{
        e.preventDefault();wait(true);notify('')
        try{
          const result=await apiFetch<{preferences:Preferences}>('/api/admin/studio/preferences',{method:'PUT',body:draft})
          onSave(result.preferences);edit(result.preferences);notify('נשמר. ההגדרות יחולו בפתיחה הבאה של הסטודיו.')
        }catch(err){notify(String(err))}finally{wait(false)}
      }}>
        <label className="block">מסך פתיחה<select className={field} value={draft.landing} onChange={e=>edit({...draft,landing:e.target.value})}>
          {['בית הסטודיו','הצעות AI','ספרייה','יצירה','יצירה, בחלק של Mix & Match','יצירה, בחלק של ההדמיות'].map((name,i)=><option key={name} value={destinations[i]}>{name}</option>)}
        </select></label>
        <label className="block">ספקים מועדפים, מופרדים בפסיקים<input className={field} maxLength={600} value={draft.suppliers} onChange={e=>edit({...draft,suppliers:e.target.value})}/></label>
        <label className="block">דירוג מינימלי לסינון (0 מבטל)<input className={field} type="number" min="0" max="5" step="0.1" required value={draft.minRating} onChange={e=>edit({...draft,minRating:+e.target.value})}/></label>
        <label className="block">רוחב קיר ללוח חדש בס״מ<input className={field} type="number" min="50" max="3000" required value={draft.width||''} onChange={e=>edit({...draft,width:+e.target.value})}/></label>
        <div className="space-y-2"><h4>ספי ברירת מחדל לפי קטגוריה</h4>
          <select aria-label="קטגוריית סינון" className={field} value={category} onChange={e=>setCategory(e.target.value)}>{categories.map(c=><option key={c}>{c}</option>)}</select>
          {(['rating','purchases','width'] as const).map((key,i)=><label className="block" key={key}>{['דירוג מזערי','רכישות מזעריות','רוחב מרבי בס״מ'][i]}<input className={field} type="number" min="0" max={key==='rating'?5:1000000} step={key==='rating'?0.1:1} value={draft.rules?.[category]?.[key]||0} onChange={e=>edit({...draft,rules:{...draft.rules,[category]:{...(draft.rules?.[category]??{rating:0,purchases:0,width:0}),[key]:+e.target.value}}})}/></label>)}
        </div>
        <button disabled={busy} className={button}>{busy?'שומר…':'שמירת הגדרות הסטודיו'}</button>
      </form>
    </details>}
    {note&&<p className="mt-2 break-all" role="status">{note}</p>}
  </section>
}

// Only management controls live on the site. The workspace opens as its own document.
export function StudioSettings() {
  const [settings, set] = useState<Preferences>()
  const [failed, fail] = useState(false)
  const [attempt,retry] = useState(0)
  useEffect(()=>{
    let active = true
    fail(false)
    apiFetch<{preferences?:Preferences}>('/api/admin/studio')
      .then(r=>{if(active)set(r.preferences ?? defaults)})
      .catch(()=>{if(active)fail(true)})
    return ()=>{active=false}
  },[attempt])
  return <div className="mx-auto max-w-xl">
    <a className="mb-5 block bg-[#463e35] px-5 py-4 text-center text-white" href="/studio" target="_blank" rel="noopener">פתיחת אפליקציית הסטודיו ↗</a>
    {settings ? <StudioSetup embedded settings={settings} onSave={set}/> : failed ?
      <button onClick={()=>retry(n=>n+1)}>טעינת ההגדרות נכשלה. ניסיון נוסף</button> : 'טוען הגדרות…'}
  </div>
}
