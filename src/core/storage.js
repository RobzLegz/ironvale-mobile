import {campaigns,missions,defs,tech,MINE_STEPS,DOOR_STEPS,UNLOAD_PAUSE,difficulties,SQUAD,TEAMS,layouts} from './data.js'
import {index,squares,area,distance} from './grid.js'
// Version 1 stored a single number for the original campaign. Missing new
// campaigns start at chapter one. Never let a loaded save revoke local wins.
export function campaignProgress(value){
  const counts=Array.isArray(value)?value:[value]
  if(counts.length>campaigns.length||counts.some((v,i)=>!Number.isInteger(v)||v<0||v>campaigns[i].chapters.length))return null
  return campaigns.map((_,i)=>counts[i]??0)
}
export function encode(s){return JSON.stringify({version:1,game:s})}
export function decode(raw){
  const data=JSON.parse(raw),s=data?.game
  const valid=test=>{if(!test)throw Error('Invalid or incompatible Ironvale save')}
  valid(data?.version===1&&s?.version===1)
  const int=(x,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=0&&x<=max
  valid(int(s.n,128)&&s.n>=32&&int(s.next)&&int(s.time)&&int(s.rng)&&s.opts&&int(s.opts.theme,3)&&int(s.opts.difficulty,difficulties.length-1)&&[.5,1,1.5,2].includes(s.opts.speed))
  const layer=(a,m)=>Array.isArray(a)&&a.length===s.n*s.n&&a.every(v=>int(v,m))
  valid(layer(s.map,9)&&layer(s.stock)&&s.players.length>=2&&s.players.length<=8)
  s.players.forEach((p,i)=>{
    valid(p.id===i&&int(p.faction,1)&&p.bank.length===3&&p.bank.every(v=>int(v))&&layer(p.vision,2))
    // Older saves used 1 for dimmed tiles and cached the last terrain seen.
    if(p.vision.includes(1))p.vision=p.vision.map(v=>v?2:0)
    delete p.memory
    valid(Array.isArray(p.ai.known)&&int(p.ai.next)&&p.done.every(k=>Object.hasOwn(tech,k))&&int(p.start.x,s.n-1)&&int(p.start.y,s.n-1))
  })
  valid(Number.isFinite(s.camera.x)&&Number.isFinite(s.camera.y)&&Array.isArray(s.selected)&&s.groups&&Array.isArray(s.entities)&&Array.isArray(s.shots)&&Array.isArray(s.effects))
  const position=a=>a&&int(a.x,s.n-1)&&int(a.y,s.n-1)
  const group=a=>Array.isArray(a)&&a.length<=SQUAD&&a.every(n=>int(n,s.next-1))
  valid(s.opts.layout===undefined||int(s.opts.layout,layouts.length-1))
  // A short-lived earlier format could only ally all computers.
  if(s.opts.allied)s.opts.teams=s.players.map((_,i)=>i?2:1)
  delete s.opts.allied
  valid(!s.opts.teams||Array.isArray(s.opts.teams)&&s.opts.teams.length===s.players.length&&s.opts.teams.every(t=>int(t,TEAMS)))
  valid(group(s.selected)&&Object.values(s.groups).every(group))
  valid((s.opts.mission===-1||int(s.opts.mission,missions.length-1))&&typeof s.opts.fog==='boolean'&&['','Victory','Defeat'].includes(s.result))
  const mission=missions[s.opts.mission]
  if(mission?.objective==='beacons')valid(Array.isArray(s.lit)&&s.lit.length===mission.sites.length&&s.lit.every(v=>typeof v==='boolean'))
  if(mission?.objective==='ransom')valid(typeof s.ransomed==='boolean')
  if(mission?.objective==='fords')valid(int(s.fortified,s.time))
  valid(s.players.every(p=>p.ai.known.every(position)))
  if(s.profile){
    const {music,fx,edge,zoom,unlocked}=s.profile
    valid(int(music,100)&&int(fx,100)&&typeof edge==='boolean'&&Number.isFinite(zoom)&&zoom>=1&&zoom<=3&&campaignProgress(unlocked))
  }
  const taken=new Set(),ids=new Set()
  for(const e of s.entities){
    valid(Object.hasOwn(defs,e.kind)&&int(e.owner,s.players.length-1)&&int(e.id,s.next-1)&&!ids.has(e.id)&&Number.isFinite(e.hp)&&e.hp>0)
    ids.add(e.id)
    valid(int(e.x)&&int(e.y)&&int(e.build)&&int(e.walk)&&(!e.walk||e.prev&&e.duration>0)&&Array.isArray(e.queue)&&Array.isArray(e.route))
    valid(e.queue.every(q=>int(q.left)&&(defs[q.key]||tech[q.key])?.from===e.kind)&&e.route.every(i=>int(i,s.n*s.n-1)))
    valid(int(e.dir,7)&&int(e.cool)&&int(e.cast)&&Number.isFinite(e.mana)&&int(e.work))
    if(e.walk)valid(position(e.prev)&&int(e.duration)&&e.walk<=e.duration)
    if(e.post)valid(position(e.post))
    if(e.plan)valid(Array.isArray(e.plan))
    if(e.cargo)valid(int(e.cargo.type,2)&&int(e.cargo.n,90))
    for(const o of [e.order,...e.plan||[]])if(o){
      valid(['move','hold','march','patrol','attack','repair','return','gather'].includes(o.type))
      if(['move','march','patrol','gather'].includes(o.type))valid(position(o))
      if(o.type==='patrol')valid(position({x:o.ax,y:o.ay}))
      if(o.type==='gather')valid([3,6,7].includes(o.t))
      if(['attack','repair'].includes(o.type))valid(int(o.id,s.next-1))
    }
    if(e.delivery){
      const d=e.delivery
      valid(e.kind==='worker'&&!e.walk&&!e.mine&&position(e.prev)&&position(d)&&['hall','mill'].includes(d.kind))
      valid(int(d.id,s.next-1)&&int(d.ticks,DOOR_STEPS+UNLOAD_PAUSE)&&typeof d.leaving==='boolean'&&distance(d,e.prev)===1)
      valid(d.x+area(d)<=s.n&&d.y+area(d)<=s.n)
      if(!d.leaving){
        valid(distance(d,e)===0&&!!e.cargo===(d.ticks<DOOR_STEPS))
        continue
      }
      valid(d.ticks>0&&d.ticks<=DOOR_STEPS&&distance(d,e)===1)
    }
    if(e.mine){
      const m=e.mine,at=index(s,m.x,m.y)
      valid(e.kind==='worker'&&!e.walk&&int(m.ticks)&&typeof m.leaving==='boolean'&&int(m.x)&&int(m.y)&&[6,9].includes(s.map[at]))
      valid(e.prev&&int(e.prev.x)&&int(e.prev.y)&&index(s,e.prev.x,e.prev.y)>=0)
      if(!m.leaving){
        valid(e.x===m.x&&e.y===m.y)
        continue
      }
      valid(m.ticks>0&&m.ticks<=MINE_STEPS)
    }
    squares(s,e,i=>{
      const key=i+(defs[e.kind].domain==='air'?'a':'l')
      valid(i>=0&&!taken.has(key));taken.add(key)
    })
  }
  for(const a of s.shots)valid(a.from&&a.to&&int(a.left)&&a.duration>0)
  for(const a of s.effects){
    valid(int(a.life)&&position(a))
    if(a.type==='death')valid(Object.hasOwn(defs,a.kind)&&int(a.owner,s.players.length-1)&&int(a.dir,7))
  }
  return s
}
export function read(key,fallback){
  try{return JSON.parse(localStorage.getItem('ironvale.'+key))??fallback}catch{return fallback}
}
export function write(key,data){
  try{
    if(data===null)localStorage.removeItem('ironvale.'+key)
    else localStorage.setItem('ironvale.'+key,JSON.stringify(data))
    return true
  }catch{return false}
}
export function save(slot,s){
  return write('slot'+slot,{version:1,game:s,saved:Date.now()})
}
export function load(slot){return decode(localStorage.getItem('ironvale.slot'+slot))}

// Skip damaged slots and completed matches without hiding earlier playable saves.
export function recentSave(){
  let recent=null
  for(let slot=0;slot<=5;slot++){
    const data=read('slot'+slot,null)
    if(!data||data.game?.result||!Number.isFinite(data.saved)||data.saved<=(recent?.saved??0))continue
    try{
      const game=decode(JSON.stringify(data))
      recent={game,slot,saved:data.saved}
    }catch{}
  }
  return recent
}
