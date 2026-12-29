import test from 'node:test'
import assert from 'node:assert/strict'
import {TICK,defs,difficulties} from '../src/core/data.js'
import {create} from '../src/core/world.js'
import {tick} from '../src/core/sim.js'
import {encode,decode} from '../src/core/storage.js'
import {startGame} from '../src/game/session.js'

const desktop=structuredClone(difficulties)
const run=(s,seconds)=>{for(let i=0;i<seconds*TICK;i++)tick(s)}
// Everything the rival has finished, weighed by its hit points.
const strength=s=>s.entities.filter(e=>e.owner===1&&!e.build).reduce((n,e)=>n+defs[e.kind].hp,0)

// Must run before anything calls startGame, which applies the mobile pace.
const before=desktop.map((_,difficulty)=>{const s=create({difficulty,seed:8392,size:48});run(s,120);return strength(s)})

test('every difficulty develops more slowly than on desktop, but still develops',()=>{
  desktop.forEach((old,difficulty)=>{
    const s=create({difficulty,seed:8392,size:48}),start=strength(s)
    startGame(s);run(s,120)
    assert.ok(strength(s)<before[difficulty],old.name)
    assert.ok(strength(s)>start,old.name)
    assert.ok(difficulties[difficulty].firstRaid>old.firstRaid)
    decode(encode(s))
  })
})
test('starting again does not slow opponents further, and survival still gets a raid',()=>{
  startGame(create({}));const once=structuredClone(difficulties)
  startGame(create({}));assert.deepEqual(difficulties,once)
  startGame(create({mission:1}))
  assert.ok(difficulties.slice(0,3).every(d=>d.firstRaid<=300))
  startGame(create({}));assert.deepEqual(difficulties,once)
})
