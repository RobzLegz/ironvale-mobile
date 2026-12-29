import test from 'node:test'
import assert from 'node:assert/strict'
import {CHOP_HIT,DOOR_STEPS,TICK} from '../src/core/data.js'
import {create,paint,remove,spawn,visible} from '../src/core/world.js'
import {index,get,grid,squares} from '../src/core/grid.js'
import {gather,order} from '../src/core/economy.js'
import {tick} from '../src/core/sim.js'
import {encode,decode} from '../src/core/storage.js'

function setup(faction=0){
  const s=create({fog:false,faction})
  s.players[1].ai.next=1000
  return {s,hall:s.entities[0],bank:s.players[0].bank}
}
function advance(s,n){
  for(let i=0;i<n;i++)tick(s)
}
function returnLoad(s,b,x,y){
  const e=spawn(s,0,'worker',x,y)
  e.cargo={type:1,n:60}
  order(e,{type:'return',id:b.id})
  return e
}

test('three impacts per lumber load, then a walk inside the sawmill and back to the tree',()=>{
  for(const faction of [0,1]){
    const {s,bank}=setup(faction)
    const mill=spawn(s,0,'mill',6,8)
    const e=spawn(s,0,'worker',5,9)
    paint(s,4,9,3)
    gather(s,e,{x:4,y:9})
    const hits=[]
    for(let i=0;i<3*TICK;i++)tick(s,(k,f,u)=>{if(u===e&&k==='chop')hits.push(e.work)})
    assert.deepEqual(hits,[CHOP_HIT,TICK+CHOP_HIT,2*TICK+CHOP_HIT])
    assert.equal(s.stock[index(s,4,9)],120)
    for(let i=0;i<40&&!e.delivery;i++)tick(s)
    assert.equal(e.delivery.id,mill.id)
    assert.deepEqual(e.prev,{x:6+faction,y:10})
    assert.equal(e.cargo.n,60)
    assert.equal(bank[1],450)
    advance(s,DOOR_STEPS)
    assert.equal(bank[1],510)
    assert.ok(!e.cargo&&!visible(s,1,e))
    assert.equal(get(s,e.id),e)
    squares(s,mill,i=>assert.equal(grid(s).land[i],mill))
    advance(s,30)
    assert.ok(!e.delivery&&e.work>0)
    assert.equal(e.order.type,'gather')
  }
})

test('cancelling entry or destroying the hall before unloading keeps the cargo',()=>{
  for(const destroy of [false,true]){
    const {s,hall,bank}=setup()
    const e=returnLoad(s,hall,11,13)
    advance(s,4)
    if(destroy){
      spawn(s,0,'farm',6,8) // Keep the match running after losing the hall.
      remove(s,hall)
    }
    else order(e,{type:'move',x:10,y:14})
    tick(s)
    assert.ok(e.delivery.leaving)
    advance(s,25)
    assert.ok(!e.delivery)
    assert.equal(e.cargo.n,60)
    assert.equal(bank[1],450)
    if(!destroy)assert.deepEqual([e.x,e.y],[10,14])
  }
})

test('shared doors, blocked steps and reloads preserve reservations and single payments',()=>{
  const {s,hall,bank}=setup()
  const a=returnLoad(s,hall,11,13)
  tick(s)
  assert.ok(a.delivery)
  const block=spawn(s,0,'sword',11,13)
  const b=returnLoad(s,hall,10,13)
  for(let i=0;i<45;i++){
    const copy=decode(encode(s))
    squares(copy,hall,j=>assert.equal(grid(copy).land[j].id,hall.id))
    tick(s);tick(copy)
    assert.equal(grid(s).land[index(s,11,13)],block)
    assert.ok(encode(s)===encode(copy))
  }
  assert.equal(bank[1],570)
  assert.ok(!a.delivery&&!b.delivery&&!a.cargo&&!b.cargo)
  assert.ok(!a.order&&!b.order)
})

test('a worker waiting inside for a free exit cannot be paid twice',()=>{
  const {s,hall,bank}=setup()
  const e=returnLoad(s,hall,11,13)
  tick(s)
  for(let y=9;y<=13;y++)for(let x=9;x<=13;x++){
    if(!grid(s).land[index(s,x,y)])paint(s,x,y,4)
  }
  advance(s,30)
  assert.equal(bank[1],510)
  assert.ok(e.delivery&&!e.delivery.leaving)
  paint(s,11,13,0)
  advance(s,DOOR_STEPS+1)
  assert.equal(grid(s).land[index(s,11,13)],e)
  assert.ok(!e.delivery)
  assert.equal(bank[1],510)
})
