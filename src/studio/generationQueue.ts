import { apiFetch } from '../utils/backend'
import { PACKAGE_AGE_GROUPS } from '../data/packageCatalog'
import { wallInstruction, type Board, type MoodImage, type Product } from './model'
import { moodboardKey, moodContent, renderBlockers, renderBrief } from './moodboard'
import type { ColorScale } from '../data/colorScales'
export type GenerationKind = 'render'|'angle'|'teaser'|'fix'
export type QueueJob = {id:string;boardId:string;fingerprint:string;kind:'render'|'angle'|'teaser'|'touchup';angle?:number;status:'queued'|'running'|'done'|'failed'|'cancelled';estimatedUsd:number;createdAt:number;finishedAt?:number;url?:string;error?:string;input:{themeName:string;sourceUrl:string;refs?:{moodboard?:{url:string}};engine?:string}}
export type QueueStatus = { jobs: QueueJob[]; estimatedUsd: number }
export function boardFingerprint(b:Board,pool:Product[],source:string) {
  const data=JSON.stringify([b.id,b.name,b.concept,b.scale,b.roomWidth,b.roomHeight,b.wallMode||'single',b.wallFinish||'paint',...(b.wallLayout||b.shades?.length?[wallInstruction(b)]:[]),...(b.composition||b.materials?.length||b.removedPalette?.length?[moodContent(b)]:[]),b.pieces,b.pieces.map(p=>{const x=pool.find(y=>y.id===p.id);return [x?.title,x?.image,x?.url,x?.variant,x?.size,x?.status]}),source])
  let a=2166136261,c=5381
  for(let i=0;i<data.length;i++){a=Math.imul(a^data.charCodeAt(i),16777619);c=Math.imul(c,33)^data.charCodeAt(i)}
  return (a>>>0).toString(36)+'-'+(c>>>0).toString(36)
}
export function generationReady(b:Board,pool:Product[],source:string){
  return generationInputIssues(b,pool,source,true,true).length===0
}
/** One readiness check for both the UI and actual requests. */
export function generationInputIssues(b:Board,pool:Product[],source:string|undefined,hasScale=true,conceptOnly=false){
  const issues: string[] = []
  if(!source&&!conceptOnly)issues.push('תמונת מקור')
  if(!hasScale)issues.push('משפחת גוונים')
  if(!b.pieces.length)issues.push('לפחות מוצר אחד בלוח')
  else for(const piece of b.pieces){
    const p=pool.find(x=>x.id===piece.id)
    if(!p){issues.push('מוצר חסר בספרייה');continue}
    const missing=[
      p.status!=='approved'&&'אישור מוצר',
      p.facts?.availability==='out'&&'מוצר שאזל מהמלאי',
      !p.image&&'תמונת מוצר',
      !/^https?:\/\//.test(p.url)&&'קישור למוצר',
    ].filter(Boolean)
    if(missing.length)issues.push(p.title+' — '+missing.join(', '))
  }
  return [...new Set(issues)]
}
/** The engine takes twelve separate product pictures. Required items go first; every other item still reaches it in the moodboard picture and the written list. */
export const MAX_REFERENCES=12
/** The age of the room, so a teen room is not drawn with nursery furniture and the other way round. */
function ageInstruction(b: Board) {
  const range = PACKAGE_AGE_GROUPS.find((g) => g.id === b.age)?.range
  if (!range) return ''
  return 'The room is for ages ' + range[0] + '-' + range[1] + (b.age === '11-17' ? ': a teenager\'s room, mature styling and full-size furniture, no toys or nursery items. ' : '. ')
}
export async function generationJob(b:Board,pool:Product[],scale:ColorScale | undefined,kind:GenerationKind,source:string,prompt='',angle=1,mood?:MoodImage){
  const missing=generationInputIssues(b,pool,source,!!scale,kind==='render')
  if(!scale||missing.length)throw new Error('לפני הפקת הדמיה חסר: '+missing.join(' · '))
  if(kind==='render'){
    const open=renderBlockers(b)
    if(open.length)throw new Error('לפני הפקת הדמיה חסר: '+open.join(', '))
    // The picture goes out with the request itself, drawn from the same state. An older file is never sent.
    if(!mood||mood.key!==moodboardKey(b))throw new Error('תמונת המודבורד לא עדכנית. יש לייצא אותה מחדש.')
  }
  const picked=b.pieces.map(x=>({...pool.find(p=>p.id===x.id)!,position:x}))
  const lead=[...picked].sort((a,c)=>Number(!!a.position.optional)-Number(!!c.position.optional)).slice(0,MAX_REFERENCES)
  const items=picked.map(p=>[p.title,'quantity '+p.position.qty,p.variant,p.size,p.position.locked?'locked':'',p.position.optional?'optional accessory':'required',p.position.mountCm?'mounted '+p.position.mountCm+' cm from the floor':'',p.position.x+'%',p.position.y+'%'].join(' '))
  const refs:string[]=[]
  for(const p of lead){
    if(p.image.startsWith('/')||p.image.includes('/package-images/'))refs.push(p.image)
    else{
      const stored=await apiFetch<{url:string}>('/api/admin/products/store-image',{body:{url:p.image}})
      if(!stored.url)throw new Error('לא ניתן לשמור את תמונת המוצר '+p.title)
      refs.push(stored.url)
    }
  }
  const body={
    mode:kind==='teaser'?'studio-teaser':kind==='render'?'studio-render':kind==='angle'?'studio-angle':'touchup',
    sourceUrl:source||'',themeName:b.name,themeNote:b.concept,scale,
    refs:{...(kind==='render'&&mood?{moodboard:{url:mood.url,sha256:mood.sha256,mimeType:'image/jpeg',collectionVersionId:b.id,renderRequestId:crypto.randomUUID()},brief:(renderBrief(b)+'\nItems:\n'+items.join('\n')).slice(0,7000)}:{}),extra:refs,studio:true,labels:lead.map(p=>[p.title,p.variant,p.size,'quantity '+p.position.qty,p.position.optional?'optional':'required'].filter(Boolean).join(' · '))},
    prompt:[kind==='render'?(source?'Furnish the supplied studio room with the referenced products. Keep centered window, 2.4m ceiling, natural Roman shade, bed in corner and realistic proportions. ':'Create a conceptual catalogue room, not a measured client room: neutral basic architecture, age-appropriate base furniture, centered window, natural Roman shade, 2.4m studio reference ceiling and realistic proportions. Use only actual referenced styling products; do not invent purchasable items. ')+ageInstruction(b)+wallInstruction(b)+' Items marked required must appear; items marked optional accessory may be left out if the space is too tight.':kind==='angle'?'Show this exact approved room from '+(['','an angle facing the bed','an angle facing the window','an angle from the opposite corner'][angle])+', keeping every object fixed.':kind==='teaser'?'Square collage using only the approved products.':'Only correct the requested detail.',prompt,...items].join('\n').slice(0,2000),
  }
  return {boardId:b.id,fingerprint:boardFingerprint(b,pool,source),input:body,angle:kind==='angle'?angle:undefined}
}
