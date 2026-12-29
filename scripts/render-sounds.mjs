// Renders the desktop game's Web Audio effects to assets/sounds/*.wav, because
// React Native has no Web Audio. It runs the desktop audio.js itself, so the
// files stay identical to what the browser plays. Run it again if that changes:
//   mkdir /tmp/render && cd /tmp/render && npm init -y && npm i node-web-audio-api
//   node <this repo>/scripts/render-sounds.mjs <desktop repo>/src/audio.js
import {createRequire} from 'node:module'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdirSync,writeFileSync} from 'node:fs'

// Resolved from the working directory: the renderer is not an app dependency.
const {OfflineAudioContext}=createRequire(join(process.cwd(),'x.js'))('node-web-audio-api')
const RATE=44100,out=join(import.meta.dirname,'../assets/sounds')
const source=process.argv[2]||join(import.meta.dirname,'../../warcraft/src/audio.js')
// Faction 0 and 1 have their own voices; other effects are shared.
const voices=['select','move','death'],shared=['click','strike','chop','hammer','bow','ready','magic','alarm']
const jobs=[...shared.map(k=>[k,0,k]),...voices.flatMap(k=>[0,1].map(f=>[k,f,k+f]))]

let ac
globalThis.window={AudioContext:true}
globalThis.AudioContext=function(){
  ac=new OfflineAudioContext(1,RATE*1.2,RATE)
  return new Proxy(ac,{
    get(t,k){
      if(k==='resume')return ()=>{}
      const v=t[k]
      return typeof v==='function'?v.bind(t):v
    }
  })
}
function wav(samples){
  const b=Buffer.alloc(44+samples.length*2)
  b.write('RIFF',0);b.writeUInt32LE(36+samples.length*2,4);b.write('WAVEfmt ',8)
  b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22)
  b.writeUInt32LE(RATE,24);b.writeUInt32LE(RATE*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34)
  b.write('data',36);b.writeUInt32LE(samples.length*2,40)
  samples.forEach((v,i)=>b.writeInt16LE(Math.round(Math.max(-1,Math.min(1,v))*32767),44+i*2))
  return b
}
mkdirSync(out,{recursive:true})
for(const [k,f,name] of jobs){
  // A fresh copy of the module per effect gives each its own audio context.
  const web=await import(pathToFileURL(resolve(source))+'?'+name)
  web.unlock({music:0,fx:100});web.sound(k,f)
  const all=(await ac.startRendering()).getChannelData(0)
  let end=all.length,peak=0
  while(end&&Math.abs(all[end-1])<.0002)end--
  for(const v of all)peak=Math.max(peak,Math.abs(v))
  if(!end)throw Error(name+' is silent')
  writeFileSync(join(out,name+'.wav'),wav(all.slice(0,end)))
  console.log(name.padEnd(8),(end/RATE).toFixed(2)+'s','peak',peak.toFixed(2))
}
