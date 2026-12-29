import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {TICK,SQUAD,buildings,available} from '../src/core/data.js'
import {create,paint,remove,spawn} from '../src/core/world.js'
import {grid,index} from '../src/core/grid.js'
import {tick} from '../src/core/sim.js'
import {encode,decode} from '../src/core/storage.js'
import {slots} from '../src/game/slots.js'

const stub=`export const view={width:600,height:270,zoom:1.5}
export const clamp=()=>{},center=()=>{},resize=()=>{},harvestTarget=(s,ui,pos)=>pos`
registerHooks({
  resolve:(name,context,next)=>name.endsWith('gfx/render.js')?{url:'stub:render',format:'module',shortCircuit:true}:next(name,context),
  load:(url,context,next)=>url==='stub:render'?{format:'module',source:stub,shortCircuit:true}:next(url,context)
})
const {act,boxSelect,choose,desc,issue,tap}=await import('../src/game/commands.js')
const blank=()=>({action:null,build:null,page:0,pointer:null,queue:false})
const run=(s,n)=>{for(let i=0;i<n;i++)tick(s)}
// Open grass around one hall, with a quiet opponent.
function field(opts={}){
  const s=create({fog:false,...opts})
  for(const p of s.players)p.ai.next=1e6
  for(const e of s.entities.slice())if(!e.owner&&e.kind!=='hall')remove(s,e)
  for(let y=0;y<30;y++)for(let x=0;x<45;x++)if(!grid(s).land[index(s,x,y)])paint(s,x,y,0)
  return s
}
test('with Queue lit, taps line up behind the current order until it is switched off',()=>{
  const s=field(),ui=blank(),e=spawn(s,0,'sword',10,20)
  choose(s,ui,[e])
  act(s,ui,'queue');assert.ok(ui.queue)
  for(const [x,y] of [[14,20],[14,24],[10,24]])tap(s,ui,{x,y})
  assert.equal(e.order.x,14);assert.equal(e.plan.length,2);assert.ok(ui.queue)
  decode(encode(s))
  const seen=new Set()
  for(let i=0;i<10*TICK;i++){tick(s);seen.add([e.x,e.y].join())}
  assert.ok(seen.has('14,20')&&seen.has('14,24')&&seen.has('10,24'))
  tap(s,ui,{x:14,y:20});tap(s,ui,{x:14,y:24})
  act(s,ui,'queue');tap(s,ui,{x:20,y:20})
  assert.ok(!e.plan&&e.order.x===20)
  act(s,ui,'queue');choose(s,ui,[e]);assert.ok(!ui.queue)
})
test('Queue keeps the footprint out for the next building until the money runs out',()=>{
  const s=field(),ui=blank(),e=spawn(s,0,'worker',20,20)
  s.camera={x:20*32-300,y:20*32-135};s.players[0].bank=[150,1000,0]
  choose(s,ui,[e]);act(s,ui,'queue');act(s,ui,'build');act(s,ui,'farm')
  const farms=()=>s.entities.filter(b=>!b.owner&&b.kind==='farm')
  issue(s,ui,ui.pointer)
  assert.equal(farms().length,1);assert.equal(ui.build,'farm')
  issue(s,ui,ui.pointer)
  assert.equal(farms().length,2);assert.equal(ui.build,null)
  run(s,35*TICK)
  assert.ok(farms().every(b=>!b.build))
})
test('allies are never attacked by a tap, and enemies are',()=>{
  const s=field({opponents:2,teams:[1,1,2]}),ui=blank(),e=spawn(s,0,'sword',10,20)
  const mate=spawn(s,1,'sword',14,20),foe=spawn(s,2,'sword',14,24)
  choose(s,ui,[e]);tap(s,ui,{x:mate.x,y:mate.y})
  assert.equal(e.order.type,'move')
  tap(s,ui,{x:foe.x,y:foe.y})
  assert.equal(e.order.type,'attack');assert.equal(ui.ping.id,foe.id)
})
test('a box prefers fighters to workers and holds a full squad',()=>{
  const s=field(),ui=blank(),all=[spawn(s,0,'worker',10,20)]
  const box=()=>{
    ui.targets=all.map(e=>({e,x:e.x*32,y:e.y*32,w:32}))
    boxSelect(s,ui,{px:0,py:0},{px:2000,py:2000})
  }
  box();assert.equal(s.selected.length,1)
  for(let i=0;i<14;i++)all.push(spawn(s,0,'sword',11+i,20))
  box();assert.equal(s.selected.length,SQUAD)
  assert.ok(!s.selected.includes(all[0].id))
})
test('landlocked maps leave the harbor out of the build pages',()=>{
  const list=available(create({layout:1}))
  const shown=[1,2].flatMap(page=>slots('worker',{page,list})).flat().filter(k=>buildings.includes(k))
  assert.deepEqual(shown,list)
  assert.ok(!shown.includes('dock'))
})
test('command help lists prices and what is missing',()=>{
  const s=field(),hall=s.entities.find(e=>!e.owner)
  s.players[0].bank=[10,0,0]
  const tip=desc(s,hall,'worker')
  assert.deepEqual([tip.cost,tip.short,tip.food],[[65],[true],1])
})
