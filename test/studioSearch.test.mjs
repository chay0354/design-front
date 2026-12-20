import {test} from 'node:test'
import assert from 'node:assert/strict'
import {alternativeMatches} from '../src/studio/search.ts'
const item=(id,p={})=>({id,title:id,category:'מנורה',status:'approved',price:'₪ 100',facts:{currency:'ILS',shippingCost:'0',availability:'in'},supplier:'A',colorTags:'כחול',tags:'',...p})
test('cheaper means verified total with shipping in comparable currency',()=>{
 const reference=item('ref')
 const cheap=item('cheap',{price:'₪ 60',facts:{currency:'ILS',shippingCost:'8'}})
 const missing=item('unknown',{price:'₪ 15',facts:{currency:'ILS'}})
 const other=item('foreign',{price:'USD 1',facts:{currency:'USD',shippingCost:'0'}})
 const costly=item('shipping',{price:'₪ 50',facts:{currency:'ILS',shippingCost:'80'}})
 assert.deepEqual(alternativeMatches(reference,[reference,missing,other,costly,cheap],'cheaper').map(x=>x.id),['cheap'])
})
test('same product category, known different color or supplier, never rejected or sold-out',()=>{
 const reference=item('ref'), color=item('pink',{colorTags:'ורוד'}), shop=item('other',{supplier:'B'}), rejected=item('rejected',{status:'rejected',supplier:'C',colorTags:'שחור'}), rug=item('rug',{category:'שטיח',supplier:'B',colorTags:'ורוד'})
 assert.deepEqual(alternativeMatches(reference,[color,shop,rejected,rug],'color').map(x=>x.id),['pink'])
 assert.deepEqual(alternativeMatches(reference,[color,shop,rejected,rug],'supplier').map(x=>x.id),['other'])
 assert.deepEqual(alternativeMatches(reference,[item('sold',{facts:{availability:'out'}})],'similar'),[])
})
