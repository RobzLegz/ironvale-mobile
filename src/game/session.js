// One running match: the simulation state, the touch UI state and the fixed
// 12 Hz tick accumulator. Saves go to localStorage (SQLite on device).
import {TICK,themes} from '../core/data.js'
import {tick} from '../core/sim.js'
import {save,load,read,write} from '../core/storage.js'
import {applyPace} from './pace.js'

let current=null,games=0
export function startGame(s){
  applyPace(s)
  current={
    id:++games,s,acc:0,paused:false,
    ui:{zoom:1.5,action:null,build:null,page:0,queue:false,drag:null,pointer:null,targets:null,ping:null}
  }
  return current
}
export const gameName=s=>s.opts.daily?'Daily Battle':s.opts.title||themes[s.opts.theme]+' skirmish'
export const session=()=>current
export function endGame(){current=null}
export function setPaused(game,paused){game.paused=paused}
export function setSpeed(game,speed){game.s.opts.speed=speed}

// Advance the simulation by dt seconds. Returns true when a tick ran.
export function step(game,dt,sound){
  const s=game.s
  if(game.paused||s.result)return false
  game.acc+=Math.min(.25,dt)*TICK*s.opts.speed
  let ran=false
  while(game.acc>=1&&!s.result){
    tick(s,sound);game.acc--;ran=true
    if(!s.result&&s.time%(60*TICK)===0)autosave(s)
  }
  if(s.result)finish(s)
  return ran
}
export const autosave=s=>!s.result&&save(0,s)
export const saveSlot=(slot,s)=>save(slot,s)
export function savedAt(slot){
  return read('slot'+slot,null)?.saved||0
}
export function restore(slot){
  return load(slot)
}
function finish(s){
  if(s.opts.daily&&s.result==='Victory'){
    const best=read('daily.'+s.opts.daily,0)
    if(!best||s.time<best)write('daily.'+s.opts.daily,s.time)
  }
  write('slot0',null)
}
export function dailyKey(date=new Date()){
  return date.toISOString().slice(0,10)
}
// Every player gets the same map on the same day, with no server.
export function dailySeed(key=dailyKey()){
  let h=2166136261
  for(const c of key)h=Math.imul(h^c.charCodeAt(0),16777619)
  return (h>>>0)%100000
}
export const dailyBest=key=>read('daily.'+key,0)
