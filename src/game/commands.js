// Orders and selection, ported from Ironvale's input.js without the DOM.
// Desktop right-click becomes "tap with units selected". Hotkeys become the
// command grid, and building placement waits for an explicit confirm.
import {defs,tech,label,available,TILE,SQUAD,resources} from '../core/data.js'
import {grid,index,get,pass,reachable,allied} from '../core/grid.js'
import {visible,selected,message,knownTerrain} from '../core/world.js'
import {check,placement,order,gather,construct,cancel,enqueue} from '../core/economy.js'
import {cast} from '../core/combat.js'
import {slots} from './slots.js'
import {harvestTarget,center,clamp,view} from '../gfx/render.js'

let feedback=()=>{}
// Hook for haptics and sound: kind is 'select', 'group', 'order', 'error',
// 'click', 'place' or 'magic', then the faction whose voice answers.
export function onFeedback(fn){feedback=fn}

export const names={
  move:'Move',stop:'Stop',hold:'Hold',patrol:'Patrol',attack:'Attack',march:'Attack-move',
  gather:'Harvest',repair:'Repair',build:'Build',cancel:'Cancel',more:'More',rally:'Rally point',queue:'Queue orders'
}
export function title(e,p){
  const key=e.kind==='hall'?p.done.includes('tier3')?'tier3':p.done.includes('tier2')?'tier2':'hall':e.kind
  return label(key,p.faction)
}
export function nameOf(s,k){return names[k]||label(k,s.players[0].faction)}

export function reset(ui){
  Object.assign(ui,{action:null,build:null,page:0,drag:null,pointer:null})
}
// The command grid for the selection: rows from the bottom up, null is a gap.
export function options(s,u,ui){
  if(!u||u.owner||u.build)return []
  return slots(u.kind,{done:s.players[0].done,queue:u.queue.length,page:ui.page,list:available(s)})
}
export function locked(s,u,k){
  const p=s.players[0]
  if(u.kind==='mage'&&tech[k])return !p.done.includes(k)||u.cast>0
  return !!((defs[k]||tech[k])&&check(s,p,k))
}
// One line of help. Anything with a price also lists it, for display with icons.
export function desc(s,u,k){
  const p=s.players[0],d=defs[k]||tech[k]
  if(k==='cancel')return {text:u.queue.length?'Cancel last production order and refund its cost':'Cancel command'}
  if(k==='attack')return {text:'Attack an enemy, or tap the ground to attack-move'}
  if(k==='queue')return {text:'While lit, new orders wait their turn and you can place several buildings'}
  if(!d)return {text:names[k]||''}
  if(u.kind==='mage')return {text:label(k,p.faction)+' · '+(p.done.includes(k)?(k==='spell'?35:55)+' mana · '+d.description:'Research at '+label('spire',p.faction))}
  return {text:label(k,p.faction),cost:d.cost,food:d.food||0,short:d.cost.map((v,i)=>p.bank[i]<v),note:check(s,p,k)||d.description||d.time+' sec'}
}
const doing={move:'Moving',march:'Attack-moving',patrol:'Patrolling',attack:'Attacking',hold:'Holding',gather:'Harvesting',repair:'Building',return:'Returning'}
// What one of your own units is up to.
export function activity(u){
  if(u.mine)return u.mine.leaving?'Leaving mine':'Mining'
  if(u.delivery)return u.delivery.leaving?'Leaving':'Unloading'
  if(u.order?.type==='gather'&&u.order.t===3&&u.work)return 'Chopping'
  return doing[u.order?.type]||(u.target?'Fighting':'Idle')
}
const crew=s=>selected(s).find(e=>!e.owner&&(e.kind==='worker'||e.kind==='tanker'))
// Put a new building footprint on the free ground nearest the middle of the view.
function placeAtCenter(s,ui,k){
  const size=defs[k].size
  placeNear(s,ui,k,Math.floor((s.camera.x+view.width/2)/TILE-size/2),Math.floor((s.camera.y+view.height/2)/TILE-size/2))
}
function placeNear(s,ui,k,x,y){
  const builder=crew(s)
  let spot={x,y},best=Infinity
  for(let dy=-5;dy<=5;dy++)for(let dx=-8;dx<=8;dx++){
    const r=dx*dx+dy*dy
    if(r<best&&!placement(s,s.players[0],k,x+dx,y+dy,builder)){best=r;spot={x:x+dx,y:y+dy}}
  }
  ui.pointer=spot
}
// Is a point of the battlefield on the footprint being placed?
export function onFootprint(ui,pos,pad=8){
  if(!ui.build||!ui.pointer)return false
  const x=ui.pointer.x*TILE,y=ui.pointer.y*TILE,w=defs[ui.build].size*TILE
  return pos.px>=x-pad&&pos.px<x+w+pad&&pos.py>=y-pad&&pos.py<y+w+pad
}
export function act(s,ui,k){
  const u=selected(s)[0],p=s.players[0]
  if(!u||u.owner)return
  const page=ui.page,armed=ui.action
  if(ui.build===k)return
  if(k==='queue'){
    ui.queue=!ui.queue
    return feedback('click')
  }
  reset(ui)
  // The lit command is its own cancel button.
  if(armed===k)return feedback('click')
  if(k==='cancel'){
    if(!page&&!armed&&u.queue.length)cancel(u,p)
  }else if(k==='build')ui.page=1
  else if(k==='more')ui.page=page===1?2:1
  else if(k==='stop'||k==='hold'){
    for(const e of selected(s)){delete e.plan;order(e,k==='stop'?null:{type:'hold'})}
  }else if(defs[u.kind].building&&k!=='rally'){
    const err=enqueue(s,u,k)
    if(err){message(s,err);feedback('error');return}
  }else{
    if(defs[k]?.building){
      const err=check(s,p,k)
      if(err){message(s,err);ui.page=page;feedback('error');return}
      // Stay on the page, so no other command slides under the finger.
      ui.page=page
      ui.build=k
      placeAtCenter(s,ui,k)
    }
    if(tech[k]&&!p.done.includes(k)){message(s,'Research at '+label('spire',p.faction));return}
    ui.action=k
  }
  feedback('click')
}
export function choose(s,ui,units){
  reset(ui);ui.queue=false
  s.selected=units.slice(0,SQUAD).sort((a,b)=>Number(b.kind==='worker')-Number(a.kind==='worker')).map(e=>e.id)
  if(units.length)feedback('select',s.players[units[0].owner].faction)
}
// Fingers are imprecise: accept a tap a few pixels outside a sprite and
// prefer the sprite whose center is nearest.
export function at(s,ui,pos,pad=10){
  if(ui.targets&&pos.px!==undefined){
    let best,r=Infinity
    for(const t of ui.targets){
      const {x,y,w}=t
      if(pos.px<x-pad||pos.px>=x+w+pad||pos.py<y-pad||pos.py>=y+w+pad)continue
      const d=Math.hypot(pos.px-x-w/2,pos.py-y-w/2)-(pos.px>=x&&pos.px<x+w&&pos.py>=y&&pos.py<y+w?w:0)
      if(d<=r){r=d;best=t.e}
    }
    if(best)return best
  }
  const i=index(s,pos.x,pos.y),g=grid(s)
  return [g.air[i],g.land[i]].find(e=>e&&visible(s,0,e))
}
export function troopsIn(ui,left,top,right,bottom){
  return (ui.targets||[]).filter(({e,x,y,w})=>
    !e.owner&&!defs[e.kind].building&&x+w>left&&y+w>top&&x<=right&&y<=bottom
  ).map(t=>t.e)
}
// Spread a group over free tiles around the target. The closest pairs of unit and
// tile match up first, so soldiers fan out instead of crossing each other.
function formation(s,pos,units){
  const slots=new Map()
  for(const domain of ['land','sea','air']){
    const group=units.filter(e=>defs[e.kind].domain===domain)
    if(!group.length)continue
    const free=[]
    for(let r=0;r<=5&&free.length<group.length;r++)for(let y=pos.y-r;y<=pos.y+r;y++)for(let x=pos.x-r;x<=pos.x+r;x++){
      if(Math.max(Math.abs(x-pos.x),Math.abs(y-pos.y))!==r)continue
      const i=index(s,x,y),u=grid(s)[domain==='air'?'air':'land'][i]
      if(i<0)continue
      // Unseen ground may hold obstacles. Never hint at them.
      if(s.players[0].vision[i]===2&&(!pass(s,i,domain,true)||u&&!units.includes(u)&&visible(s,0,u)||!reachable(s,group[0],{x,y})))continue
      free.push({x,y})
    }
    free.length=Math.min(free.length,group.length)
    const pairs=group.flatMap(e=>free.map(t=>({e,t,d:Math.hypot(e.x-t.x,e.y-t.y)}))).sort((a,b)=>a.d-b.d)
    const taken=new Set()
    for(const {e,t} of pairs)if(!slots.has(e)&&!taken.has(t)){slots.set(e,t);taken.add(t)}
  }
  return slots
}
export function issue(s,ui,pos){
  const target=at(s,ui,pos),p=s.players[0],list=selected(s).filter(e=>!e.owner)
  const {x,y}=pos,i=index(s,x,y)
  if(i<0)return false
  const terrain=knownTerrain(s,p,i)
  const work=(!ui.action||ui.action==='gather')&&list.some(e=>e.kind==='worker')?harvestTarget(s,ui,pos):pos
  const resource=knownTerrain(s,p,index(s,work.x,work.y))
  const foe=target&&!allied(s,0,target.owner),queued=!!ui.queue
  let sent=false,err='',ping=pos,hostile=false
  const placing=!!ui.build
  const slots=list.length>1?formation(s,pos,list):new Map()
  for(const e of list){
    let k=ui.action
    if(ui.build){
      if(e.kind!=='worker'&&e.kind!=='tanker')continue
      if(!queued)delete e.plan
      err=construct(s,e,ui.build,x,y,queued);sent=!err;break
    }
    if(defs[e.kind].building){
      if(defs[e.kind].commands.some(c=>defs[c])){
        // New workers rallied onto a mine or tree start gathering at once.
        const spot=defs[e.kind].commands.includes('worker')?harvestTarget(s,ui,pos):pos
        e.rally={x:spot.x,y:spot.y};ping=spot;sent=true
      }
      continue
    }
    if(k&&!defs[e.kind].commands.includes(k))continue
    if(!k){
      if(foe&&defs[e.kind].damage)k='attack'
      else if(e.cargo&&target&&!target.owner&&['hall','mill','dock','refinery'].includes(target.kind))k='return'
      else if((e.kind==='worker'||e.kind==='tanker')&&target&&!target.owner&&defs[target.kind].building&&(target.build||target.hp<defs[target.kind].hp))k='repair'
      else if(e.kind==='worker'&&[3,6].includes(resource)||e.kind==='tanker'&&terrain===7)k='gather'
      else k='move'
    }
    if(k==='attack'&&!foe)k='march'
    if(k==='attack'&&defs[target.kind].domain==='air'&&!defs[e.kind].antiAir){err='Cannot strike air units';continue}
    if(k==='repair'&&(!target||target.owner||!defs[target.kind].building)){err='Choose a friendly building';continue}
    if(k==='attack')hostile=true
    // Queued orders wait their turn. Gathering and holding never end.
    const later=queued&&(e.order||e.plan?.length)&&!['gather','hold'].includes(e.order?.type)&&!['storm','spell'].includes(k)
    if(!later)delete e.plan
    else if(k!=='gather'){
      const dest=k==='attack'||k==='repair'?pos:slots.get(e)||pos,from=e.plan?.at(-1)||e.order||e
      ;(e.plan??=[]).push({type:k,x:dest.x,y:dest.y,id:target?.id||0,ax:from.x??e.x,ay:from.y??e.y})
      sent=true;continue
    }
    if(k==='gather'){
      const dest=e.kind==='worker'?work:pos
      const before=later&&{order:e.order,route:e.route,dest:e.dest,work:e.work}
      err=p.vision[i]?gather(s,e,dest):'Explore this area first'
      if(!err)ping=dest
      if(before&&!err){
        (e.plan??=[]).push(e.order);Object.assign(e,before)
      }
    }
    else if(k==='storm'||k==='spell')err=cast(s,e,k,{x,y},()=>feedback('magic'))
    else {
      const dest=['move','patrol','march'].includes(k)?slots.get(e):null
      order(e,{type:k,x:dest?.x??x,y:dest?.y??y,id:target?.id||0,ax:e.x,ay:e.y})
    }
    if(!err)sent=true
  }
  if(sent){
    ui.ping={x:ping.x,y:ping.y,end:s.time+13}
    if(hostile)ui.ping.id=target.id
    const k=ui.build,short=k&&queued&&check(s,p,k)
    if(k&&queued&&!short)placeNear(s,ui,k,x+defs[k].size+1,y)
    else reset(ui)
    if(short)message(s,short)
    feedback(placing?'place':'order',p.faction)
  }else if(err){message(s,err);feedback('error')}
  return sent
}

// A single tap on the battlefield. With troops selected it gives the
// context order a desktop right-click would; otherwise it selects.
export function tap(s,ui,pos,double=false){
  if(ui.build){
    if(onFootprint(ui,pos))return issue(s,ui,ui.pointer)
    const size=defs[ui.build].size,x=pos.x-Math.floor((size-1)/2),y=pos.y-Math.floor((size-1)/2)
    ui.pointer={x,y}
    return
  }
  if(ui.action)return issue(s,ui,pos)
  const e=at(s,ui,pos),mine=selected(s).filter(u=>!u.owner)
  const troops=mine.filter(u=>!defs[u.kind].building)
  if(double&&e&&!e.owner&&!defs[e.kind].building){
    const {x:left,y:top}=s.camera
    return choose(s,ui,troopsIn(ui,left,top,left+view.width,top+view.height).filter(u=>u.kind===e.kind))
  }
  if(e&&!e.owner){
    const fixable=defs[e.kind].building&&(e.build||e.hp<defs[e.kind].hp)
    if(fixable&&troops.some(u=>u.kind==='worker')&&!mine.includes(e))return issue(s,ui,pos)
    return choose(s,ui,[e])
  }
  if(e?.owner)return (allied(s,0,e.owner)?troops.length:troops.some(u=>defs[u.kind].damage))?issue(s,ui,pos):choose(s,ui,[e])
  if(troops.length)return issue(s,ui,pos)
  choose(s,ui,[])
}
export function boxSelect(s,ui,a,b){
  const list=troopsIn(ui,Math.min(a.px,b.px),Math.min(a.py,b.py),Math.max(a.px,b.px),Math.max(a.py,b.py))
  // A box around a battle picks up the fighters and leaves workers alone.
  const troops=list.filter(e=>e.kind!=='worker'&&e.kind!=='tanker')
  choose(s,ui,troops.length?troops:list)
}
export function nextIdle(s,ui){
  const idle=s.entities.filter(e=>!e.owner&&e.kind==='worker'&&!e.order&&!e.mine&&!e.delivery)
  const e=idle[(idle.findIndex(e=>e.id===s.selected[0])+1)%idle.length]
  if(e){choose(s,ui,[e]);center(s,e)}
  else message(s,'No idle workers')
}
export function idleCount(s){
  return s.entities.filter(e=>!e.owner&&e.kind==='worker'&&!e.order&&!e.mine&&!e.delivery).length
}
export function selectArmy(s,ui){
  const army=s.entities.filter(e=>!e.owner&&!defs[e.kind].building&&defs[e.kind].damage&&e.kind!=='worker')
  if(!army.length)return message(s,'No troops yet')
  choose(s,ui,army)
}
export function home(s){
  const p=s.players[0]
  center(s,get(s,p.home)||p.start)
}
// Center the view on a point of the minimap, given as fractions of the map.
export function lookAt(s,fx,fy){
  s.camera.x=fx*s.n*TILE-view.width/2
  s.camera.y=fy*s.n*TILE-view.height/2
  clamp(s)
}
export function locate(s,ui){
  const p=s.players[0]
  center(s,s.alarm>s.time&&s.alert||selected(s)[0]||get(s,p.home)||p.start)
}
export function recall(s,ui,slot){
  const group=(s.groups[slot]||[]).map(id=>get(s,id)).filter(Boolean)
  if(!group.length)return message(s,'Hold to save the selection as group '+slot)
  if(s.selected[0]===group[0].id)center(s,group[0])
  choose(s,ui,group)
}
// The first free group slot, when several selected troops are not a group yet.
export function freeSlot(s){
  const ids=selected(s).filter(e=>!e.owner&&!defs[e.kind].building).map(e=>e.id).sort().join()
  if(!ids.includes(','))return null
  const groups=['1','2','3'].map(g=>[...s.groups[g]||[]].sort().join())
  return groups.includes(ids)?null:['1','2','3'].find((g,i)=>!groups[i])||null
}
export function hasArmy(s){
  return s.entities.some(e=>!e.owner&&!defs[e.kind].building&&defs[e.kind].damage&&e.kind!=='worker')
}
export function assign(s,slot){
  s.groups[slot]=selected(s).filter(e=>!e.owner&&!defs[e.kind].building).map(e=>e.id)
  message(s,s.groups[slot].length?'Group '+slot+' saved':'Select troops first')
  feedback('group')
}
export {resources}
