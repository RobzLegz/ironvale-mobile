// The desktop game's effects, rendered from its Web Audio code to files by
// scripts/render-sounds.mjs. Only mix events heard by the local player.
import {createAudioPlayer,setAudioModeAsync} from 'expo-audio'
import {read,write} from '../core/storage.js'

// Files and how many copies of each may overlap. An array has one file per faction.
const effects={
  click:[require('../../assets/sounds/click.wav'),1],
  strike:[require('../../assets/sounds/strike.wav'),3],
  bow:[require('../../assets/sounds/bow.wav'),3],
  chop:[require('../../assets/sounds/chop.wav'),2],
  hammer:[require('../../assets/sounds/hammer.wav'),2],
  ready:[require('../../assets/sounds/ready.wav'),1],
  magic:[require('../../assets/sounds/magic.wav'),2],
  alarm:[require('../../assets/sounds/alarm.wav'),1],
  select:[[require('../../assets/sounds/select0.wav'),require('../../assets/sounds/select1.wav')],1],
  move:[[require('../../assets/sounds/move0.wav'),require('../../assets/sounds/move1.wav')],1],
  death:[[require('../../assets/sounds/death0.wav'),require('../../assets/sounds/death1.wav')],2]
}
export const levels=[[0,'Off'],[25,'Low'],[55,'Normal'],[100,'Loud']]
let fx=55,pools=null
const last={}

// A finished clip stays at its end, where play() is ignored until a seek has
// completed. Rewind each one as it ends, so the next start is immediate.
function voice(file){
  const player=createAudioPlayer(file,{keepAudioSessionActive:true}),v={player,ready:true}
  player.volume=fx/100
  player.addListener('playbackStatusUpdate',status=>{
    if(!status.didJustFinish)return
    // Android would start again on a seek without the pause.
    player.pause()
    player.seekTo(0,0,0).then(()=>{v.ready=true},()=>{})
  })
  return v
}
// Create every player up front, so the first use of a sound is not late.
export function loadSounds(){
  if(pools)return
  const saved=read('settings',{}).fx
  if(Number.isInteger(saved)&&saved>=0&&saved<=100)fx=saved
  // Obey the silent switch and leave the player's own music running.
  setAudioModeAsync({playsInSilentMode:false,interruptionMode:'mixWithOthers',shouldPlayInBackground:false}).catch(()=>{})
  pools={}
  for(const [k,[files,copies]] of Object.entries(effects))
    pools[k]=[files].flat().map(file=>({next:0,voices:Array.from({length:copies},()=>voice(file))}))
}
export const volume=()=>fx
export function setVolume(value){
  fx=value
  for(const pool of Object.values(pools||{}).flat())for(const v of pool.voices)v.player.volume=fx/100
  write('settings',{version:1,...read('settings',{}),fx})
}
export function sound(k,f=0){
  const list=pools?.[k],now=performance.now()
  // The same limit as on desktop: one start of each effect per 75 ms.
  if(!list||!fx||now-(last[k]??-1000)<75)return
  last[k]=now
  const pool=list[f]||list[0]
  let v=pool.voices.find(v=>v.ready)
  if(v){
    v.ready=false
    v.player.play()
    return
  }
  // Every copy is busy: restart the one that began first.
  v=pool.voices[pool.next]
  pool.next=(pool.next+1)%pool.voices.length
  v.player.seekTo(0,0,0).then(()=>v.player.play(),()=>{})
}
