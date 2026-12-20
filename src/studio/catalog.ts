export type CatalogRow = {name:string; supplier:string; code:string; dimensions:string; price:string; url:string; image:string; material:string; transparency:string; currency:string}
export const emptyRow=():CatalogRow=>({name:'',supplier:'',code:'',dimensions:'',price:'',url:'',image:'',material:'',transparency:'',currency:''})
const aliases:Record<keyof CatalogRow,string[]> = {
 name:['name','title','product','שם','שם מוצר','שם גוון'],supplier:['supplier','brand','vendor','ספק','יצרן'],code:['code','sku','mpn','קוד','מק"ט','מקט','קוד גוון'],dimensions:['dimensions','size','מידות','מידה'],price:['price','מחיר'],url:['url','link','קישור','כתובת'],image:['image','image_url','תמונה'],material:['material','fabric','בד','חומר'],transparency:['transparency','opacity','שקיפות'],currency:['currency','מטבע']
}
const clean=(v:unknown)=>typeof v==='string'||typeof v==='number'?String(v).trim().slice(0,1500):''
export function catalogRows(records:Record<string,unknown>[]):CatalogRow[] {
 return records.slice(0,500).filter(record=>record&&typeof record==='object'&&!Array.isArray(record)).map(record=>{
  const keys=Object.fromEntries(Object.entries(record).map(([k,v])=>[k.toLowerCase().replace(/^\uFEFF/,'').trim(),v]))
  const row=emptyRow()
  for(const field of Object.keys(aliases) as (keyof CatalogRow)[]) row[field]=clean(aliases[field].map(k=>keys[k]).find(v=>v!==undefined&&v!==''))
  return row
 }).filter(r=>r.name)
}
export function parseDelimited(text:string){
 const separator=text.split(/\r?\n/,1)[0].includes('\t')?'\t':text.split(/\r?\n/,1)[0].includes(';')&&!text.split(/\r?\n/,1)[0].includes(',')?';':','
 const rows:string[][]=[]; let row:string[]=[],cell='',quote=false
 for(let i=0;i<text.length;i++){const ch=text[i];if(ch==='"'){if(quote&&text[i+1]==='"'){cell+='"';i++}else quote=!quote}
 else if(!quote&&ch===separator){row.push(cell);cell=''}
 else if(!quote&&(ch==='\n'||ch==='\r')){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell=''}
 else cell+=ch}
 if(cell||row.length){row.push(cell);rows.push(row)}
 const [header,...body]=rows
 return header?catalogRows(body.map(r=>Object.fromEntries(header.map((h,i)=>[h,r[i]||''])))):[]
}
// Read the standard worksheet XML of an XLSX without running macros or formulas.
// Central directory is used so archives with data descriptors are handled.
export async function parseXlsx(file:File){
 const bytes=new Uint8Array(await file.arrayBuffer()),v=new DataView(bytes.buffer)
 let end=bytes.length-22
 for(;end>=Math.max(0,bytes.length-65557);end--)if(v.getUint32(end,true)===0x06054b50)break
 if(end<0||end<bytes.length-65557)throw new Error('קובץ Excel לא תקין')
 const count=v.getUint16(end+10,true), entries=new Map<string,{offset:number;size:number;length:number;method:number}>()
 let pos=v.getUint32(end+16,true)
 if(count>2500)throw new Error('קובץ Excel גדול מדי')
 for(let i=0;i<count;i++){
  if(pos+46>bytes.length||v.getUint32(pos,true)!==0x02014b50)throw new Error('קובץ Excel לא תקין')
  const nameLength=v.getUint16(pos+28,true), extra=v.getUint16(pos+30,true),comment=v.getUint16(pos+32,true)
  const name=new TextDecoder().decode(bytes.subarray(pos+46,pos+46+nameLength))
  entries.set(name,{offset:v.getUint32(pos+42,true),size:v.getUint32(pos+20,true),length:v.getUint32(pos+24,true),method:v.getUint16(pos+10,true)})
  pos+=46+nameLength+extra+comment
 }
 async function xml(name:string){
  const e=entries.get(name); if(!e)return null
  if(e.length>8_000_000||e.offset+30>bytes.length||v.getUint32(e.offset,true)!==0x04034b50)throw new Error('גיליון גדול מדי או פגום')
  const start=e.offset+30+v.getUint16(e.offset+26,true)+v.getUint16(e.offset+28,true)
  if(start+e.size>bytes.length)throw new Error('קובץ פגום')
  const chunk=bytes.slice(start,start+e.size)
  let data:Uint8Array=chunk
  if(e.method===8){
   const reader=new Blob([chunk]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
   const parts:Uint8Array[]=[];let length=0
   while(true){const r=await reader.read();if(r.done)break;length+=r.value.length;if(length>8_000_000){await reader.cancel();throw new Error('גיליון גדול מדי')}parts.push(r.value)}
   data=new Uint8Array(length);let n=0;for(const x of parts){data.set(x,n);n+=x.length}
  } else if(e.method!==0)throw new Error('פורמט כיווץ לא נתמך')
  return new DOMParser().parseFromString(new TextDecoder().decode(data),'application/xml')
 }
 const shared=await xml('xl/sharedStrings.xml')
 const strings=shared?Array.from(shared.getElementsByTagName('si')).map(si=>Array.from(si.getElementsByTagName('t')).map(t=>t.textContent||'').join('')):[]
 const first=[...entries.keys()].find(k=>/^xl\/worksheets\/sheet\d+\.xml$/.test(k))
 if(!first)throw new Error('לא נמצא גיליון')
 const sheet=await xml(first); if(!sheet)throw new Error('לא נמצא גיליון')
 const rows=Array.from(sheet.getElementsByTagName('row')).slice(0,501).map(row=>{
  const cells:string[]=[]
  for(const c of Array.from(row.getElementsByTagName('c'))){
   const letters=(c.getAttribute('r')||'').match(/^[A-Z]+/)?.[0]||'A'
   const index=[...letters].reduce((n,l)=>n*26+l.charCodeAt(0)-64,0)-1
   if(index>100||c.getElementsByTagName('f').length)continue
   const value=c.getElementsByTagName('v')[0]?.textContent||''
   cells[index]=c.getAttribute('t')==='s'?strings[Number(value)]||'':c.getAttribute('t')==='inlineStr'?Array.from(c.getElementsByTagName('t')).map(x=>x.textContent||'').join(''):value
  }return cells
 })
 const [header,...body]=rows
 return header?catalogRows(body.map(r=>Object.fromEntries(header.flatMap((h,i)=>h?[[h,r[i]||'']]:[])))):[]
}
// Connector-neutral JSON contract: a licensed supplier adapter can emit this
// same array (or {products: [...]}) without a change to the approval flow.
export async function readCatalog(file:File){
 if(file.size>5_000_000)throw new Error('קובץ קטלוג עד 5MB')
 if(/\.xlsx$/i.test(file.name))return parseXlsx(file)
 const text=await file.text()
 if(/\.json$/i.test(file.name))return parseSupplierPayload(text)
 return parseDelimited(text)
}

// Licensed adapters can send the same contract via a public, CORS-enabled HTTPS feed.
export function parseSupplierPayload(text:string){
  const json=JSON.parse(text)
  const records=Array.isArray(json)?json:json?.products
  if(!Array.isArray(records))throw new Error('נדרש מערך products')
  return catalogRows(records)
}
export async function readSupplierFeed(source:string){
  const url=new URL(source)
  if(url.protocol!=='https:'||url.username||url.password||url.hostname==='localhost'||!url.hostname.includes('.'))throw new Error('יש להזין קישור HTTPS רשמי ללא פרטי התחברות')
  const res=await fetch(url,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Accept:'application/json'}})
  if(!res.ok)throw new Error('הספק לא החזיר קטלוג מורשה. אפשר להעלות קובץ JSON במקום.')
  if(Number(res.headers.get('content-length'))>5_000_000)throw new Error('קטלוג גדול מדי (עד 5MB)')
  const text=await res.text()
  if(text.length>5_000_000)throw new Error('קטלוג גדול מדי (עד 5MB)')
  return parseSupplierPayload(text)
}
