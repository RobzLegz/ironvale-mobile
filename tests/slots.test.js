import test from 'node:test'
import assert from 'node:assert/strict'
import {defs,tech,buildings} from '../src/core/data.js'
import {slots,COLUMNS} from '../src/game/slots.js'

test('commands keep their cell when production starts or research finishes',()=>{
  for(const kind of buildings){
    const [before]=slots(kind)
    for(const queue of [0,2])for(const done of [[],['tier2'],['tier2','tier3'],Object.keys(tech)]){
      const [after]=slots(kind,{queue,done})
      if(!after)continue
      assert.equal(after.length,before.length,kind)
      after.forEach((k,i)=>{
        if(!k||k==='cancel'||k==='tier3')return
        assert.equal(before[i],k,kind+' '+k)
      })
    }
  }
})
test('selections fit one row, and only the mage needs a second',()=>{
  for(const kind of Object.keys(defs)){
    const rows=slots(kind,{queue:1})
    assert.ok(rows.length<=(kind==='mage'?2:1),kind)
    for(const row of rows)assert.ok(row.length<=COLUMNS,kind)
  }
})
test('the build pages offer every building and Back sits where Build was',()=>{
  const pages=[1,2].map(page=>slots('worker',{page}))
  assert.deepEqual(pages.flat(2).filter(k=>defs[k]),buildings)
  assert.equal(slots('worker')[0].at(-1),'build')
  for(const [bottom,top] of pages){
    assert.equal(bottom.length,COLUMNS);assert.equal(top.length,COLUMNS)
    assert.equal(bottom.at(-1),'cancel');assert.equal(top.at(-1),'more')
  }
})
