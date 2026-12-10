import { useEffect,useState } from 'react'
import { apiFetch } from '../utils/backend'
import type { MagazineArticle } from '../data/magazine'
export function ClubMagazine({archive,onClose}:{archive:boolean;onClose:()=>void}){
 const [articles,setArticles]=useState<MagazineArticle[]>([])
 const [status,setStatus]=useState<'loading'|'ready'|'error'>('loading')
 const [subscribed,setSubscribed]=useState<boolean|null>(null)
 const [saving,setSaving]=useState(false)
 const [subscriptionError,setSubscriptionError]=useState('')
 useEffect(()=>{let active=true;apiFetch<{subscribed:boolean}>('/api/rooms/magazine/subscription').then(r=>{if(active)setSubscribed(r.subscribed)},()=>{if(active)setSubscriptionError('לא ניתן לטעון את העדפות הדיוור')});return()=>{active=false}},[])
 const toggleSubscription=async()=>{if(subscribed===null||saving)return;setSaving(true);setSubscriptionError('');try{const r=await apiFetch<{subscribed:boolean}>('/api/rooms/magazine/subscription',{method:'PUT',body:{subscribed:!subscribed}});setSubscribed(r.subscribed)}catch{setSubscriptionError('שמירת העדפת הדיוור נכשלה')}finally{setSaving(false)}}
 const [opened,setOpened]=useState<string|null>(new URLSearchParams(window.location.search).get('article'))
 useEffect(()=>{let active=true;apiFetch<{articles:MagazineArticle[]}>('/api/rooms/magazine').then(r=>{if(active){setArticles(r.articles);setStatus('ready')}},()=>{if(active)setStatus('error')});return()=>{active=false}},[])
 const current=articles.filter((a,i)=>articles.findIndex(b=>b.category===a.category)===i)
 const selected=articles.find(a=>a.id===opened)
 const visible=archive?articles:current
 return <section className="mt-5 border-t border-[#ded5cb] py-5"><div className="flex items-center justify-between"><h3 className="text-xl font-light">{archive?'ארכיון המגזין':'מגזין העיצוב שלנו'}</h3><button type="button" onClick={onClose} className="text-sm underline">סגירה</button></div><div className="my-3 border-y border-[#ded5cb] py-3 text-sm"><label className="flex items-start gap-2"><input type="checkbox" checked={subscribed===true} disabled={subscribed===null||saving} onChange={()=>void toggleSubscription()} className="mt-1 accent-[#795f4c]"/><span>אני מסכים/ה לקבל עדכוני מגזין במייל. ניתן לבטל בכל עת.</span></label>{subscriptionError&&<p className="mt-1 text-xs">{subscriptionError}</p>}</div>{status==='loading'?<p>טוען...</p>:status==='error'?<p>לא ניתן לטעון את המגזין כרגע.</p>:selected?<article className="mt-4"><button className="underline text-sm" onClick={()=>setOpened(null)}>חזרה לכתבות</button>{selected.image&&<img src={selected.image} className="mt-3 w-full" alt=""/>}<h4 className="mt-3 text-2xl font-light">{selected.title}</h4><p>{selected.subtitle}</p><p className="mt-3 whitespace-pre-wrap leading-relaxed">{selected.body}</p></article>:visible.length?<div className="mt-3 grid grid-cols-2 gap-3">{visible.map(a=><button type="button" key={a.id} onClick={()=>setOpened(a.id)} className="text-center bg-white/70 pb-3">{a.image&&<img src={a.image} alt="" className="w-full aspect-[4/3] object-cover"/>}<p className="mt-2 text-[10px] tracking-widest" dir="ltr">{a.category}</p><h4 className="mt-1 text-lg">{a.title}</h4><p className="text-xs">{a.subtitle}</p></button>)}</div>:<p className="mt-3 text-sm">עדיין אין כתבות שפורסמו.</p>}</section>
}
