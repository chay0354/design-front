import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blank, categories, limits, publicationIssues, alternatives, wallDetails, wallInstruction, legalCompositions, isHoop } from '../src/studio/model.ts'
import { lightingMissing, lightingLine, warmLightNote } from '../src/studio/lighting.ts'
const LAMP = {lightingKind:'fixed',code:'fixture-synthetic',verifiedModel:'fixture-synthetic',verifiedSource:'https://supplier.example/synthetic',sourceUrl:'https://supplier.example/synthetic',marketDelivery:'verified_match',marketRequirements:'verified_match',childUse:'verified_match',manufacturerEvidence:'synthetic',requirementsEvidence:'synthetic',checkedAt:'2026-12-30',powerSupply:'synthetic',earthing:'synthetic',socketRating:'synthetic',voltage:'AC 90-260V',frequency:'50/60Hz',connector:'E27',colorTemp:'2700-3000K',israelFit:'כן'}
const product = (id, category, patch = {}) => ({id, title: id, category, status:'approved',url:'https://supplier.example/'+id,image:'/item.png',price:'₪ 10',width:'20',size:'20 cm',guide:'Verified manufacturer guide',facts:{availability:'in',...(category===categories[0]?LAMP:{})},supplier:'supplier',tags:'',note:'',...patch})
const piece = (id,qty=1) => ({id,qty,x:0,y:0,w:10,locked:false})
const shades = ['#112233','#223344','#334455','#445566'].map((hex,i)=>({name:'s'+i,code:i===0?'NRC006':undefined,hex,verified:true}))
function fixture() {
  const b={...blank(),wallLayout:'PD-W05',composition:'none',shades}, pool=[]
  for(let i=0;i<limits.length;i++){
    const category=categories[i], primary='p'+i
    pool.push(product(primary,category))
    b.pieces.push(piece(primary,i===2?2:1))
    for(let j=1;j<limits[i];j++){
      const id='a'+i+j
      pool.push(product(id,category))
      b.options.push({id,approved:true,...(i===2?{quantity:j===1?3:6}:{})})
    }
  }
  return {b,pool}
}
test('all four complete groups, including 2/3/6 pictures, are ready',()=>{
  const {b,pool}=fixture()
  assert.deepEqual(publicationIssues(b,pool),[])
})
test('missing facts or removed products in alternatives block publication',()=>{
  const {b,pool}=fixture()
  pool.find(p=>p.id==='a01').price=''
  assert.ok(publicationIssues(b,pool).some(x=>x.includes('a01')))
  assert.ok(publicationIssues(b,pool).includes('מנורה 2/3'))
  assert.ok(publicationIssues(b,pool.filter(p=>p.id!=='a02')).some(x=>x.includes('מוצר חסר')))
})
test('duplicates, invalid picture counts, wider-than-wall products cannot pass',()=>{
  const {b,pool}=fixture()
  b.options[1]={...b.options[0]}
  b.options.find(x=>x.id==='a21').quantity=6
  pool.find(x=>x.id==='p1').width='999'
  assert.ok(publicationIssues(b,pool).includes('מנורה 2/3'))
  assert.ok(publicationIssues(b,pool).includes('קומפוזיציות של 2 / 3 / 6 תמונות'))
  assert.ok(publicationIssues(b,pool).includes('מוצר ראשי רחב מהקיר'))
  b.options=[]
  const impossible=product('too-wide',categories[0],{width:'999'})
  assert.ok(!alternatives(b,[...pool,impossible]).some(x=>x.id===impossible.id))
})

test('four verified shades replace the paint alternatives; an unverified or missing shade blocks the draft',()=>{
  const {b,pool}=fixture()
  b.pieces=b.pieces.filter(p=>p.id!=='p3');b.options=b.options.filter(o=>!o.id.startsWith('a3'))
  b.shades=shades
  assert.deepEqual(publicationIssues(b,pool),[])
  b.shades=shades.map((s,i)=>i===2?{...s,verified:false}:s)
  assert.match(publicationIssues(b,pool).join(),/לא אומתו: 1/)
  b.shades=shades.slice(0,3)
  assert.match(publicationIssues(b,pool).join(),/3\/4/)
})
test('the package gets the wall decision, with verified shades only and a supplier only beside a code',()=>{
  const b={...blank(),wallLayout:'PD-W01',composition:'C02',shades}
  const d=wallDetails(b)
  assert.equal(d.wallLayout,'PD-W01');assert.equal(d.wallCode,'NRC006');assert.equal(d.wallHex,'#112233');assert.equal(d.wallShadeOptions.length,3)
  assert.equal('code' in d.wallShadeOptions[0],false)
  assert.deepEqual(wallDetails({...b,shades:shades.map(s=>({...s,verified:false}))}),{wallLayout:'PD-W01',composition:'C02'})
  // An unverified original must not let an alternative take its place.
  assert.equal(wallDetails({...b,shades:shades.map((s,i)=>({...s,verified:i>0}))}).wallHex,undefined)
})
test('a treatment with stickers or wallpaper needs them on the board; an open list line blocks',()=>{
  const {b,pool}=fixture()
  Object.assign(b,{shades,wallLayout:'PD-W02',composition:'C02',plan:[{id:'x',name:'item',category:'מדף'}]})
  const issues=publicationIssues(b,pool).join()
  assert.match(issues,/דורש מדבקות/);assert.match(issues,/רשימת הקולקציה: 1/)
})
test('moulding only on request and only on the 120 cm line; six pictures never offered there',()=>{
  assert.match(wallInstruction({wallLayout:'PD-W01',cornice:true}),/slim horizontal moulding/)
  assert.match(wallInstruction({wallLayout:'PD-W01'}),/No cornices/)
  assert.match(wallInstruction({wallLayout:'PD-W05',cornice:true}),/No cornices/)
  assert.equal(legalCompositions('PD-W01').some(c=>c.id==='C06'),false)
})

test('lighting: a lamp without a full checked specification stays for checking and blocks publication',()=>{
  const lamp=(facts)=>product('l',categories[0],{facts})
  assert.deepEqual(lightingMissing(lamp(LAMP)),[])
  assert.match(lightingLine(lamp(LAMP)),/E27.*חשמלאי בעל רישיון/)
  assert.ok(lightingMissing(lamp({})).includes('סיווג סוג התאורה'))
  assert.equal(lightingLine(lamp({...LAMP,israelFit:''})),'')
  assert.match(lightingMissing(lamp({...LAMP,voltage:'110V'})).join(),/230V/)
  assert.match(lightingMissing(lamp({...LAMP,frequency:'60Hz'})).join(),/50Hz/)
  assert.match(lightingMissing(lamp({...LAMP,israelFit:'לא'})).join(),/ישראל/)
  assert.deepEqual(lightingMissing(lamp({...LAMP,lightingKind:'usb',connector:'USB',voltage:'5V',israelFit:'כן'})),[])
  assert.equal(warmLightNote(lamp(LAMP)),'')
  assert.match(warmLightNote(lamp({...LAMP,colorTemp:'6500K'})),/2700/)
  const {b,pool}=fixture()
  pool.find(p=>p.id==='a01').facts={availability:'in'}
  assert.ok(publicationIssues(b,pool).some(x=>x.startsWith('תאורה לבדיקה: a01')))
})
test('a basketball hoop needs a height decided for this room; other items may have one',()=>{
  const {b,pool}=fixture()
  pool.push(product('hoop','אביזרים',{title:'סל כדורסל לקיר'}))
  b.pieces.push(piece('hoop'))
  assert.ok(publicationIssues(b,pool).includes('גובה התקנה לפי גיל, מוצר וחדר: סל כדורסל לקיר'))
  b.pieces.at(-1).mountCm=210
  assert.deepEqual(publicationIssues(b,pool),[])
  b.pieces.at(-1).mountCm=240
  assert.match(publicationIssues(b,pool).join(),/מעל התקרה/)
  for(const title of ['פוסטר כדורסל','סל כביסה','כדור כדורסל'])assert.equal(isHoop({title,tags:''}),false,title)
})
