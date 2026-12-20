import {test} from 'node:test'
import assert from 'node:assert/strict'
import {buildPlacementPlan} from '../src/utils/placement.ts'
const board={roomWidth:300,roomHeight:240,scaleMode:true,pieces:[{id:'a',x:10,y:25,w:25,qty:1}]}
test('verified product dimensions produce diagram coordinates based on declared wall',()=>{
 const plan=buildPlacementPlan(board,[{id:'a',title:'frame',width:'60',facts:{height:'60'}}])
 assert.equal(plan.items[0].w,20);assert.equal(plan.items[0].h,25);assert.equal(plan.items[0].leftCm,30);assert.equal(plan.items[0].floorCm,120)
})
test('missing size or multiple objects never generates invented installation measurements',()=>{
 for (const b of [board,{...board,pieces:[{...board.pieces[0],qty:3}]}]) {
   const plan=buildPlacementPlan(b,[{id:'a',title:'frame',width:'60',facts:b===board?{}:{height:'60'}}])
   assert.equal(plan.items[0].floorCm,undefined)
 }
})
