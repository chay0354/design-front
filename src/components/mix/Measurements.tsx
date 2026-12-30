import { useState } from 'react'

type Footprint = { x:number; y:number; width:number; length:number; bedIndex?:number }
export type Geometry = {
  complete:boolean
  furniture:Footprint[]
  openings:Footprint[]
  operations:Footprint[]
  passages:{use:string; width:number}[]
}

const sections = { furniture:'רהיט', openings:'שטח פתיחה של דלת או חלון', operations:'שטח תפעול פנוי לרהיט' }
const uses = {
  central_free_space:'שטח מרכזי פנוי', accessible_bed_side:'צד נגיש של מיטה',
  center_between_opposite_parallel_beds:'בין מיטות מקבילות בצדדים מנוגדים',
  local_side_or_end_passage:'מעבר צדדי או בקצה המיטה', crib_access:'גישה למיטת תינוק',
  changing_table_front:'לפני שידת החתלה', sliding_wardrobe_front:'לפני ארון הזזה',
  hinged_wardrobe_front:'לפני ארון עם דלתות פתיחה', drawer_front:'לפני מגירה',
  desk_chair_behind:'מאחורי כיסא עבודה', desk_chair_plus_passage:'כיסא עבודה ומעבר'
}
const fields = {x:'מרחק מהצד',y:'מרחק מהקיר האחורי',width:'רוחב',length:'עומק'}
type Section = keyof typeof sections
export function Measurements({value,save,count}:{value?:Geometry;save:(g:Geometry)=>void;count:number}) {
  const [kind,setKind] = useState<Section|'passages'>('furniture')
  const g = value ?? {complete:false,furniture:[],openings:[],operations:[],passages:[]}
  const sufficient = g.furniture.length && g.openings.length && g.operations.length && g.passages.length
  return <details className="yr-sub">
    <summary>מיקומים ומרווחים שנמדדו בחדר (רשות)</summary>
    <p>הזינו בס״מ מהפינה האחורית השמאלית, במבט אל הקיר האחורי. מדדו מהצד השמאלי ומאחור עד לקצה הקרוב של כל שטח. כללו את המסגרת החיצונית של הרהיט.</p>
    {(['furniture','openings','operations','passages'] as const).map(k=>g[k].map((r,i)=>
      <div key={k+i} className="flex flex-wrap justify-between gap-2">
        <span>{'use' in r ? uses[r.use as keyof typeof uses]+' · '+r.width : (r.bedIndex===undefined?sections[k as Section]:'מיטה '+(r.bedIndex+1))+' · '+r.width+' × '+r.length+' · מהצד '+r.x+' · מאחור '+r.y}</span>
        <button type="button" onClick={()=>save({...g,complete:false,[k]:g[k].filter((_,j)=>i!==j)})}>הסרה</button>
      </div>))}
    <form className="grid gap-3 my-3" onSubmit={event=>{
      event.preventDefault()
      const form=event.currentTarget
      const data=new FormData(form)
      const n=(key:string)=>Number(data.get(key))
      const width=n('width')
      if(kind==='passages') save({...g,complete:false,passages:[...g.passages,{width,use:String(data.get('use'))}]})
      else save({...g,complete:false,[kind]:[...g[kind],{width,x:n('x'),y:n('y'),length:n('length'),...(data.get('bed')?{bedIndex:n('bed')-1}:{})}]})
      form.reset()
    }}>
      <label>סוג מדידה <select value={kind} onChange={e=>setKind(e.target.value as typeof kind)}>
        {Object.entries({...sections,passages:'מרווח פנוי'}).map(([k,label])=><option key={k} value={k}>{label}</option>)}
      </select></label>
      <div key={kind} className="grid grid-cols-2 gap-2">
        {kind==='passages' && <label>מיקום המעבר<select name="use" className="w-full">{Object.entries(uses).map(([k,label])=><option key={k} value={k}>{label}</option>)}</select></label>}
        {kind==='furniture' && <label>שיוך<select name="bed"><option value="">רהיט אחר</option>{Array.from({length:count},(_,i)=><option key={i} value={i+1} disabled={g.furniture.some(r=>r.bedIndex===i)}>מיטה {i+1}</option>)}</select></label>}
        {Object.entries(fields).filter(([k])=>kind!=='passages'||k==='width').map(([k,label])=><label key={k}>{label}
          <input name={k} type="number" required step="any" min={k==='x'||k==='y'?0:0.01} max={1500} className="w-full border rounded-lg p-2" />
        </label>)}
      </div>
      <button type="submit" disabled={g[kind].length>=40}>הוספת מדידה</button>
    </form>
    {!!sufficient && <label className="yr-check"><input type="checkbox" checked={g.complete} onChange={e=>save({...g,complete:e.target.checked})}/>כל הרהיטים, הפתחים, שטחי התפעול והמעברים נמדדו והוזנו</label>}
    <p>הבדיקה מתייחסת רק למידות שנשמרו. היא אינה אישור בטיחות או התאמה.</p>
  </details>
}
