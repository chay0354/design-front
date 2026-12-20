import type {Product} from './model'
// Explicit bilingual vocabulary. No made-up fields. AI may rank matches, but a
// failed model response cannot hide genuine local text matches.
const vocabulary = [
 ['מנורה','מנורת','תאורה','lamp','light','lighting'],
 ['שטיח','שטיחים','rug','carpet'],['מיטה','עריסה','bed','crib','cot'],
 ['קישוט','קישוטים','decoration','decor','garland','bunting','accessories','אביזרים'],
 ['תלוי','תלייה','hanging','pendant'],['כותנה','מכותנה','cotton'],
 ['וילון','וילונות','curtain','blind','blinds','roman'],['עץ','wood','wooden'],
 ['ראטן','rattan','wicker'],['תמונות','תמונה','פוסטר','poster','print','frame','frames'],
 ['מדף','מדפים','shelf','shelves'],['כחול','blue'],['ירוק','green'],['ורוד','pink'],
 ['שמנת','cream','beige','בז׳','בז'],['לבן','white'],['נורדי','nordic','scandinavian'],
 ['טבעי','natural'],['פרחים','floral','flower'],['ילדים','kids','children','nursery','תינוקות','baby'],
 ['שידה','שידת','dresser','changing','cabinet'],['טפט','wallpaper'],['צבע','paint']
]
const words=(s:string)=>s.toLocaleLowerCase().normalize('NFKC').replace(/[״׳'’]/g,'').split(/[^\p{L}\p{N}-]+/u).filter(w=>w.length>1)
const variants=(w:string)=>[w,...(w.length>3 && /^[ובלמהשכ]/.test(w)?[w.slice(1)]:[])]
export function productText(p:Product) {
 return [p.title,p.category,p.tags,p.note,p.supplier,p.variant,p.ageTags,p.genderTags,p.colorTags,p.styleTags,p.locationTags,p.extraCategories,p.themeTags,p.materialTags,...Object.values(p.facts||{})].filter(Boolean).join(' ')
}
export function textScore(query:string,p:Product) {
 const terms=words(query), hay=new Set(words(productText(p)))
 return terms.reduce((n,t)=>{
  const v=variants(t)
  if(v.some(w=>hay.has(w)))return n+3
  if(vocabulary.some(group=>group.some(w=>v.includes(w))&&group.some(w=>hay.has(w))))return n+2
  return n
 },0)
}
export function localMatches(query:string,pool:Product[]){
 const matches=pool.map(p=>({p,score:textScore(query,p)})).filter(r=>r.score>0).sort((a,b)=>b.score-a.score)
 const cutoff=(matches[0]?.score||0)*0.5
 return matches.filter(r=>r.score>=cutoff).map(r=>r.p)
}
export function proposedItems(pool:Product[]){
 const votes=new Map<string,number>()
 const feature=(p:Product)=>[p.supplier,p.category,...p.tags.split(/[,،]/)].map(x=>x.trim()).filter(Boolean)
 for(const p of pool)for(const x of feature(p)) votes.set(x,(votes.get(x)||0)+(p.status==='approved'?1:p.status==='rejected'?-1:0))
 return pool.filter(p=>p.status==='pending'||p.status==='maybe').sort((a,b)=>feature(b).reduce((n,x)=>n+(votes.get(x)||0),0)-feature(a).reduce((n,x)=>n+(votes.get(x)||0),0))
}


export type AlternativeSearch = 'similar'|'cheaper'|'color'|'supplier'
const knownCurrency=(p:Product)=>p.facts?.currency||(/₪|ILS/i.test(p.price)?'ILS':/USD|\$/i.test(p.price)?'USD':/EUR|€/i.test(p.price)?'EUR':'')
function knownTotal(p:Product){
  const currency=knownCurrency(p), parsed=String(p.price).replace(/,/g,'').match(/\d+(?:\.\d+)?/g)
  const shipping=p.facts?.shippingCost?.trim()
  if(!currency||parsed?.length!==1||!shipping||!/^\d+(?:\.\d+)?$/.test(shipping))return null
  return {currency,total:+parsed[0]+Number(shipping)}
}
export function alternativeMatches(product:Product, pool:Product[], mode:AlternativeSearch){
  const group=pool.filter(p=>p.id!==product.id&&p.status!=='rejected'&&p.facts?.availability!=='out'&&(p.category===product.category||p.extraCategories?.split(',').map(t=>t.trim()).includes(product.category)))
  const comparison=knownTotal(product)
  const colors=(p:Product)=>new Set((p.colorTags||'').split(',').map(t=>t.trim().toLowerCase()).filter(Boolean))
  const oldColors=colors(product)
  return group.filter(p=>{
    if(mode==='cheaper'){const next=knownTotal(p);return !!comparison&&!!next&&next.currency===comparison.currency&&next.total<comparison.total}
    if(mode==='supplier')return !!product.supplier&&!!p.supplier&&product.supplier.trim().toLowerCase()!==p.supplier.trim().toLowerCase()
    if(mode==='color'){const next=colors(p);return oldColors.size>0&&next.size>0&&[...next].some(t=>!oldColors.has(t))}
    return true
  }).sort((a,b)=>mode==='cheaper'?(knownTotal(a)!.total-knownTotal(b)!.total):textScore(productText(product),b)-textScore(productText(product),a))
}
