import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {create} from '../src/core/world.js'
import {placement} from '../src/core/economy.js'

// The touch code only needs the camera from the renderer, not Skia.
const stub=`export const view={width:600,height:270,zoom:1.5}
export const clamp=()=>{},center=()=>{},resize=()=>{},harvestTarget=(s,ui,pos)=>pos`
registerHooks({
  resolve:(name,context,next)=>name.endsWith('gfx/render.js')?{url:'stub:render',format:'module',shortCircuit:true}:next(name,context),
  load:(url,context,next)=>url==='stub:render'?{format:'module',source:stub,shortCircuit:true}:next(url,context)
})
const {act,choose}=await import('../src/game/commands.js')
const {createTouch}=await import('../src/game/touch.js')

function placing(){
  const s=create({seed:8392,fog:false,size:48}),ui={action:null,build:null,page:0,pointer:null}
  const hall=s.entities.find(e=>!e.owner&&e.kind==='hall')
  s.camera={x:hall.x*32-250,y:hall.y*32-100}
  choose(s,ui,[s.entities.find(e=>!e.owner&&e.kind==='worker')])
  act(s,ui,'build');act(s,ui,'farm')
  const touch=createTouch({s,ui})
  // Screen point over the middle of a two-tile footprint.
  const on=({x,y})=>({x:(x*32+32-s.camera.x)*1.5,y:(y*32+32-s.camera.y)*1.5})
  const farms=()=>s.entities.filter(e=>!e.owner&&e.kind==='farm')
  return {s,ui,touch,on,farms}
}
test('a new footprint starts on free ground, and tapping it builds there',()=>{
  const {s,ui,touch,on,farms}=placing(),spot={...ui.pointer}
  assert.equal(placement(s,s.players[0],'farm',spot.x,spot.y),'')
  touch.begin([on(spot)]);touch.end([])
  assert.equal(farms().length,1)
  assert.deepEqual({x:farms()[0].x,y:farms()[0].y},spot)
  assert.equal(ui.build,null)
})
test('dragging the footprint moves it without building or panning',()=>{
  const {s,ui,touch,on,farms}=placing(),from={...ui.pointer},to={x:from.x+2,y:from.y-1},camera={...s.camera}
  touch.begin([on(from)]);touch.move([on({x:from.x+1,y:from.y})]);touch.move([on(to)]);touch.end([])
  assert.deepEqual(ui.pointer,to)
  assert.deepEqual(s.camera,camera)
  assert.equal(farms().length,0)
})
test('dragging elsewhere pans, and tapping elsewhere brings the footprint over',()=>{
  const {s,ui,touch,on,farms}=placing(),from={...ui.pointer},away={x:from.x+5,y:from.y},x=s.camera.x
  const p=on(away)
  touch.begin([p]);touch.move([{x:p.x-60,y:p.y}]);touch.end([])
  assert.equal(s.camera.x,x+40)
  assert.deepEqual(ui.pointer,from)
  touch.begin([on(away)]);touch.end([])
  assert.ok(Math.abs(ui.pointer.x-away.x)<=1)
  assert.equal(farms().length,0)
})
