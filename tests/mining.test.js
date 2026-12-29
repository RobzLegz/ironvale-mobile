import test from 'node:test'
import assert from 'node:assert/strict'
import {MINE_STEPS,TICK,DOOR_STEPS} from '../src/core/data.js'
import {create,spawn,visible} from '../src/core/world.js'
import {get,grid,index,pass} from '../src/core/grid.js'
import {gather,order} from '../src/core/economy.js'
import {tick} from '../src/core/sim.js'
import {encode,decode} from '../src/core/storage.js'

const mine={x:6,y:13},door={x:6,y:14}
function setup(){
  const s=create({fog:false})
  s.players[1].ai.next=1000
  const e=s.entities[1]
  gather(s,e,mine)
  for(let n=0;n<60&&!e.mine;n++)tick(s)
  assert.deepEqual(e.prev,door)
  assert.equal(e.mine.ticks,0)
  return {s,e,i:index(s,mine.x,mine.y)}
}
function advance(s,n){
  for(let j=0;j<n;j++)tick(s)
}

test('miners walk in, work off the land grid and emerge carrying gold',()=>{
  const {s,e,i}=setup()
  assert.equal(index(s,e.x,e.y),i)
  assert.equal(grid(s).land[i],undefined)
  assert.ok(pass(s,index(s,door.x,door.y),'land'))
  assert.equal(get(s,e.id),e)
  assert.ok(visible(s,1,e))
  advance(s,MINE_STEPS)
  assert.ok(!visible(s,1,e))
  assert.equal(s.stock[i],14000)
  advance(s,2*TICK-2*MINE_STEPS)
  assert.ok(e.mine.leaving)
  assert.equal(e.cargo.n,60)
  assert.equal(grid(s).land[index(s,door.x,door.y)],e)
  assert.equal(s.players[0].bank[0],850)
  advance(s,MINE_STEPS)
  assert.ok(!e.mine)
  for(let n=0;n<40&&!e.delivery;n++)tick(s)
  assert.deepEqual(e.prev,{x:11,y:13})
  advance(s,DOOR_STEPS-1)
  assert.equal(e.cargo.n,60)
  assert.equal(s.players[0].bank[0],850)
  tick(s)
  assert.ok(!e.cargo)
  assert.equal(s.players[0].bank[0],910)
})

test('interrupted workers walk out before taking another order',()=>{
  for(const delay of [2,MINE_STEPS+2]){
    const {s,e,i}=setup()
    advance(s,delay)
    order(e,{type:'move',x:8,y:14})
    tick(s)
    assert.ok(e.mine.leaving)
    assert.equal(e.mine.ticks,Math.min(delay,MINE_STEPS))
    advance(s,30)
    assert.ok(!e.mine&&!e.cargo)
    assert.equal(e.x,8)
    assert.equal(e.y,14)
    assert.equal(s.stock[i],14000)
  }
})

test('workers sharing a mine survive reload, respect a blocked exit and split the last load',()=>{
  const {s,e,i}=setup()
  s.stock[i]=75
  const next=spawn(s,0,'worker',door.x,door.y)
  gather(s,next,mine)
  advance(s,MINE_STEPS)
  assert.ok(e.mine&&next.mine)
  const block=spawn(s,0,'sword',door.x,door.y)
  const copy=decode(encode(s))
  for(const game of [s,copy]){
    advance(game,2*TICK-MINE_STEPS)
    assert.equal(game.stock[i],0)
    assert.equal(game.map[i],9)
    assert.equal(get(game,e.id).cargo.n,60)
    assert.equal(get(game,next.id).cargo.n,15)
    assert.equal(grid(game).land[index(game,door.x,door.y)].id,block.id)
    advance(game,65)
    assert.equal(game.players[0].bank[0],925)
  }
  assert.equal(encode(s),encode(copy))
})
