import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseSupplierPayload,parseDelimited} from '../src/studio/catalog.ts'
test('supplier adapter accepts both documented JSON envelopes and safe blank fields',()=>{
 const rows=parseSupplierPayload(JSON.stringify({products:[null,{title:'Lamp',sku:'A-1',price:100,currency:'ILS'}]}))
 assert.equal(rows.length,1);assert.equal(rows[0].code,'A-1');assert.equal(rows[0].price,'100');assert.equal(rows[0].image,'')
 assert.equal(parseDelimited('name,price\n"Frame, wood",12')[0].name,'Frame, wood')
 assert.throws(()=>parseSupplierPayload('{}'))
})
