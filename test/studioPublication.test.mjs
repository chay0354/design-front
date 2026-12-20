import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blank, categories, limits, publicationIssues, alternatives } from '../src/studio/model.ts'
const product = (id, category, patch = {}) => ({id, title: id, category, status:'approved',url:'https://supplier.example/'+id,image:'/item.png',price:'₪ 10',width:'20',size:'20 cm',guide:'Verified manufacturer guide',facts:{availability:'in'},supplier:'supplier',tags:'',note:'',...patch})
const piece = (id,qty=1) => ({id,qty,x:0,y:0,w:10,locked:false})
function fixture() {
  const b=blank(), pool=[]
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
