import test from 'node:test'
import assert from 'node:assert/strict'
import {openings} from '../src/core/data.js'
import {opening} from '../src/core/world.js'
import {encode,decode} from '../src/core/storage.js'
import {alliances,begin,deleteMode,lastSetup,modeSetup,nextTeam,rememberSetup,restoreSetup,savedModes,sides,storeMode,summary} from '../src/game/setup.js'

const store=new Map()
globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}

test('the last setup is remembered, and damaged choices fall back to the defaults',()=>{
  const o={...restoreSetup({}),size:96,layout:1,opponents:3,teams:alliances[2][1].slice(),fog:false}
  o.start=[opening(openings[3][1]),opening(openings[0][1])]
  rememberSetup(o)
  assert.deepEqual({...lastSetup(),seed:o.seed},o)
  const odd=restoreSetup({size:7,layout:'x',fog:'no',teams:[9,1],start:[{hall:8}]})
  assert.equal(odd.size,48);assert.equal(odd.layout,0);assert.equal(odd.fog,true)
  assert.deepEqual(odd.teams,[0,1,0,0,0,0,0,0])
  assert.equal(odd.start[0].hall,1)
  for(const bad of [null,5,[]])assert.equal(restoreSetup(bad).size,48)
})
test('a match starts from the setup without sharing its lists, and can be saved',()=>{
  const o={...restoreSetup({}),layout:1,opponents:2,teams:alliances[1][1].slice(),seed:77}
  o.start=[opening(openings[2][1]),opening(openings[1][1])]
  const s=begin(o,'Woodland')
  assert.equal(s.opts.title,'Woodland');assert.equal(s.opts.mission,-1)
  assert.deepEqual(s.opts.teams,[1,2,2])
  assert.notEqual(s.opts.start,o.start)
  decode(encode(s))
})
test('modes can be saved, renamed in place, replayed on the same map and deleted',()=>{
  store.clear()
  const o={...restoreSetup({}),seed:4242}
  assert.ok(storeMode('  ',true,o))
  assert.equal(storeMode('Duel',false,o),'')
  assert.ok(storeMode('duel',true,o))
  assert.equal(modeSetup(savedModes()[0]).seed,4242)
  assert.equal(storeMode('Skirmish',true,{...o,size:64},'Duel'),'')
  assert.deepEqual(savedModes().map(m=>[m.name,m.fresh,m.setup.size]),[['Skirmish',true,64]])
  deleteMode('Skirmish')
  assert.deepEqual(savedModes(),[])
  store.set('ironvale.modes',JSON.stringify([null,{name:'x'},{name:'ok',setup:{}}]))
  assert.deepEqual(savedModes().map(m=>m.name),['ok'])
})
test('cycling teams never puts everybody on one side',()=>{
  let o={...restoreSetup({}),opponents:1,teams:[1,2,0,0,0,0,0,0]}
  for(let i=0;i<12;i++){
    o={...o,teams:nextTeam(o,i%2)}
    assert.ok(!o.teams[0]||o.teams[0]!==o.teams[1])
  }
})
test('setups are described in words',()=>{
  const o={...restoreSetup({}),opponents:3,teams:alliances[2][1]}
  assert.equal(sides(o),'You + Computer 2 vs Computers 1, 3')
  assert.equal(sides({...o,teams:alliances[0][1]}),'Every side for itself')
  assert.equal(summary(opening(openings[2][1])),'Village')
  assert.equal(summary({hall:0,workers:1,army:0,buildings:['mill']}),'No hall, 1 worker, no army, 1 extra building')
})
