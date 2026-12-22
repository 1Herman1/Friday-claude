import test from 'node:test'
import assert from 'node:assert/strict'
import {rowTransforms,interpolateRow} from '../src/components/catalog/catalog-row-motion.ts'
const widths=[279.65625,279.65625,569.328125,279.65625,279.65625]
let left=96
const slots=widths.map(width=>{const slot={left,top:800,width};left+=width+10;return slot})
const grid={left:96,width:left-106}
const paint=state=>state.map(({x,scale},i)=>({left:slots[i].left+slots[i].width*(1-scale)/2+x,right:slots[i].left+slots[i].width*(1+scale)/2+x}))
function safe(state){const boxes=paint(state);assert.ok(boxes[0].left>=grid.left-1e-8);assert.ok(boxes.at(-1).right<=grid.left+grid.width+1e-8);for(let i=1;i<boxes.length;i++)assert.ok(boxes[i].left-boxes[i-1].right>=10-1e-8)}
test('all active and idle endpoints retain exact compact gap and containment',()=>{
 for(const active of [null,0,1,2,3,4]){const t=rowTransforms(slots,grid,10,active);safe(t);t.forEach((v,i)=>assert.equal(v.scale,active===null?1:i===active?1.05:.95))}
})
test('common interpolation remains safe through interrupted/reversed history without a jump',()=>{
 let current=rowTransforms(slots,grid,10,null)
 for(let pass=0;pass<8;pass++)for(const active of [0,4,1,3,2,4,2,0,1,3,0,2,4,1,2,null]){
  const start=current,target=rowTransforms(slots,grid,10,active)
  assert.deepEqual(interpolateRow(start,target,0),start)
  for(let step=0;step<=320;step++)safe(interpolateRow(start,target,step/320))
  current=interpolateRow(start,target,[0,8,23,61,137][pass%5]/320)
  safe(current)
 }
})
test('negative control: independent progress can collide despite safe endpoints',()=>{
 const start=rowTransforms(slots,grid,10,0),end=rowTransforms(slots,grid,10,4)
 const mutant=start.map((v,i)=>interpolateRow([v],[end[i]],i===0?0:1)[0])
 assert.throws(()=>safe(mutant))
})
