import {defs,tech,resources,label,TICK,MINE_STEPS,DOOR_STEPS,UNLOAD_PAUSE,CHOP_HIT,difficulties} from './data.js'
import {area,distance,get,grid,index,pass,point,squares,vacant,path,stepLegal,occupy,reachable,idle,allied} from './grid.js'
import {spawn,paint} from './world.js'
const workDelay=(s,e)=>e.owner?difficulties[s.opts.difficulty].delay:1
function workTick(s,e){
  // At a 1.5 tick delay, two out of every three ticks advance work.
  const delay=workDelay(s,e)
  return Math.floor(s.time/delay)>Math.floor((s.time-1)/delay)
}
export const owns=(s,p,key)=>p.done.includes(key)||s.entities.some(e=>e.owner===p.id&&e.kind===key&&!e.build)
export const pending=(s,p,key)=>s.entities.some(e=>e.owner===p.id&&e.queue.some(q=>q.key===key))
export function food(s,p){
  let used=0,cap=0
  for(const e of s.entities)if(e.owner===p.id){
    if(!e.build)cap+=defs[e.kind].supply||0
    used+=defs[e.kind].food
    for(const q of e.queue)used+=defs[q.key]?.food||0
  }
  return [used,cap]
}
export function check(s,p,k){
  const d=defs[k]||tech[k]
  if(d.research&&(owns(s,p,k)||pending(s,p,k)))return 'Already researched or in progress'
  const missing=d.req.find(key=>!owns(s,p,key))
  if(missing)return 'Requires '+label(missing,p.faction)
  const short=d.cost.findIndex((v,i)=>p.bank[i]<v)
  if(short>=0)return 'Need more '+resources[short].toLowerCase()
  if(d.food){
    const [used,cap]=food(s,p)
    if(used+d.food>cap)return 'Build another farm for food'
  }
  return ''
}
export function pay(p,d,sign=1){d.cost.forEach((v,i)=>p.bank[i]-=v*sign)}
export function enqueue(s,e,key){
  const p=s.players[e.owner],d=defs[key]||tech[key]
  if(e.build||!d||d.from!==e.kind||e.queue.length>=5)return 'Production unavailable'
  const error=check(s,p,key)
  if(error)return error
  pay(p,d);e.queue.push({key,left:d.time*TICK})
  return ''
}
export function cancel(e,p){
  const q=e.queue.pop()
  if(q)pay(p,defs[q.key]||tech[q.key],-1)
}
export function produce(s,e,emit){
  const q=e.queue[0]
  if(!q||!workTick(s,e)||--q.left>0)return
  const p=s.players[e.owner],k=q.key
  if(tech[k])p.done.push(k)
  else{
    const pos=vacant(s,e,defs[k].domain,2)
    if(!pos){q.left=1;return}
    const u=spawn(s,e.owner,k,pos.x,pos.y)
    if(e.rally){
      const {x,y}=e.rally,t=s.map[index(s,x,y)]
      // New workers rallied onto a mine or tree go straight to work.
      const work=(k==='worker'&&(t===3||t===6)||k==='tanker'&&t===7)&&p.vision[index(s,x,y)]
      if(!work||gather(s,u,e.rally))order(u,{type:'move',x,y})
    }
  }
  e.queue.shift()
  emit(e,'ready',label(k,p.faction)+' ready')
}
// Why a single tile of a footprint is unusable, if it is.
export function obstacle(s,p,k,i,builder){
  const u=grid(s).land[i]
  if(i<0||u&&u!==builder||p.vision[i]!==2)return 'Choose clear, visible terrain'
  if(defs[k].sea)return s.map[i]===7?'':'Choose an offshore oil field'
  if(defs[k].coast&&s.map[i]===2)return ''
  return s.map[i]===2?'Requires dry land':pass(s,i,'land',true)?'':'Terrain is blocked'
}
export function placement(s,p,k,x,y,builder){
  const d=defs[k]
  let water=0,err=''
  squares(s,{x,y,kind:k},i=>{
    err=obstacle(s,p,k,i,builder)||err
    if(s.map[i]===2)water++
  })
  if(!err&&d.coast&&(!water||water===d.size**2))return 'Place across the shoreline'
  return err
}
export function order(e,o){
  e.order=o;e.route=[];e.work=0;e.stuck=0;e.retry=0;e.target=0
  if(o)delete e.post
}
export function construct(s,u,k,x,y,queued=false){
  if(!defs[k]?.building||u.kind!==(k==='platform'?'tanker':'worker'))return 'Invalid builder'
  const p=s.players[u.owner],error=check(s,p,k)||placement(s,p,k,x,y,u)
  if(error)return error
  const site={x,y,kind:k}
  if(distance(u,site)>1){
    const route=path(s,u,site,1,true)
    if(!route.length||distance(point(s,route.at(-1)),site)>1)return 'No route to site'
  }
  // A builder standing on the plot steps off before the foundation goes down.
  if(!distance(u,site)&&grid(s).land[index(s,u.x,u.y)]===u){
    const edge=vacant(s,site,defs[u.kind].domain,1)
    if(!edge)return 'No room for the builder'
    step(s,u,edge)
  }
  pay(p,defs[k])
  const e=spawn(s,u.owner,k,x,y,false)
  if(k==='hall'&&!p.home)p.home=e.id
  if(queued&&u.order?.type==='repair')(u.plan??=[]).push({type:'repair',id:e.id})
  else order(u,{type:'repair',id:e.id})
  return ''
}
export function face(e,t){e.dir=(Math.round(Math.atan2(t.y-e.y,t.x-e.x)*4/Math.PI)+8)%8}
// When the selected tree is enclosed or requires a long detour, try the
// worker-facing edge of the same grove. Never skip across gaps or fog.
function forestRoute(s,e,o,route){
  const vision=s.players[e.owner].vision
  const reaches=(steps,t)=>distance(steps.length?point(s,steps.at(-1)):e,t)<=1
  const direct=reaches(route,o)
  if(direct&&route.length<=2*distance(e,o))return route
  let edge=o,best=Math.hypot(o.x-e.x,o.y-e.y)
  while(true){
    const tree=edge
    for(let y=tree.y-1;y<=tree.y+1;y++)for(let x=tree.x-1;x<=tree.x+1;x++){
      const i=index(s,x,y),d=Math.hypot(x-e.x,y-e.y)
      if(d<best&&vision[i]&&s.map[i]===3){edge={x,y};best=d}
    }
    if(edge===tree)break
  }
  if(edge===o)return route
  const shorter=path(s,e,edge,1)
  if(!reaches(shorter,edge)||direct&&shorter.length>=route.length)return route
  Object.assign(o,edge)
  return shorter
}
// Occupy the new tile atomically. The renderer interpolates from the previous tile.
function step(s,e,pos){
  const d=defs[e.kind]
  face(e,pos);e.stuck=e.wait=0
  e.prev={x:e.x,y:e.y}
  e.walk=e.duration=Math.round(TICK*(e.dir%2?1.414:1)*(e.slow>s.time?1.8:1)/d.speed)
  occupy(s,e,true);Object.assign(e,pos);occupy(s,e)
}
// Two friends trade tiles in a single move, so narrow passes never jam.
function swap(s,e,b){
  const to={x:b.x,y:b.y},from={x:e.x,y:e.y}
  occupy(s,b,true)
  step(s,e,to)
  Object.assign(b,to)
  // step() lifts the unit off its old tile, which now belongs to the other one.
  face(b,from);b.stuck=b.wait=0
  b.prev=to
  b.walk=b.duration=e.duration
  if(b.id>e.id)b.walk++ // It still has its own turn to come during this tick.
  Object.assign(b,from);occupy(s,b)
}
// Ask an idle friend to step off the route, or squeeze past if there is no room.
function makeWay(s,e,b,ask){
  if(!allied(s,b.owner,e.owner)||b.walk)return false
  if(b.route[0]===index(s,e.x,e.y)&&!b.mine&&!b.delivery){
    b.route.shift();swap(s,e,b)
    return true
  }
  if(!ask||!idle(b))return false
  const ahead=new Set(e.route.slice(0,8)),domain=defs[b.kind].domain
  for(const [dx,dy] of [[0,1],[1,0],[0,-1],[-1,0],[1,1],[-1,1],[1,-1],[-1,-1]]){
    const to={x:b.x+dx,y:b.y+dy}
    if(ahead.has(index(s,to.x,to.y))||!stepLegal(s,b,to,domain))continue
    step(s,b,to)
    if(b.id>e.id)b.walk++
    return false // The tile is free now. The caller takes an ordinary step.
  }
  swap(s,e,b)
  return true
}
function giveUp(s,e,t,r){
  const o=e.order
  e.stuck=(e.stuck||0)+1;e.retry=s.time+Math.min(TICK,3*e.stuck)
  if(!o||t!==o&&o.id!==t.id&&!['gather','return'].includes(o.type))return
  if(!reachable(s,e,t,r))return order(e,null)
  if(o.type==='gather'){
    // Every place around this tree is taken. Start on a neighbor, but never
    // wander off to another grove: the player may want this one gone.
    const tree=o.t===3&&!e.cargo&&e.stuck>4&&deposit(s,e,3,index(s,o.x,o.y))
    if(tree&&distance(tree,o)<=3)gather(s,e,tree)
  }else if(o.type!=='return'&&(e.stuck>=8||['move','march'].includes(o.type)&&distance(e,t)<=2))order(e,null)
}
export function walk(s,e,t,r=0){
  if(e.walk||s.time<e.retry)return
  const key=[t.x,t.y,r].join(','),domain=defs[e.kind].domain
  function plan(){
    e.route=path(s,e,t,r);e.dest=key;e.wait=0
    if(t.type==='gather'&&t.t===3){
      e.route=forestRoute(s,e,t,e.route)
      e.dest=[t.x,t.y,r].join(',')
    }
  }
  const fresh=e.dest!==key||!e.route.length
  if(fresh)plan()
  for(let attempt=fresh?1:0;attempt<2;attempt++){
    if(!e.route.length){
      if(distance(e,t)>r)giveUp(s,e,t,r)
      return
    }
    const next=e.route[0],pos=point(s,next)
    if(stepLegal(s,e,pos,domain,true)){
      const b=grid(s)[domain==='air'?'air':'land'][next]
      // A small detour is politer. Only ask when the fresh route still goes through.
      if(b&&makeWay(s,e,b,attempt>0)){e.route.shift();return}
      if(stepLegal(s,e,pos,domain)){
        e.route.shift()
        return step(s,e,pos)
      }
      // Let moving traffic pass before looking for a way around it.
      if((b.walk||b.route.length)&&(e.wait=(e.wait||0)+1)<6)return
    }
    if(!attempt)plan()
  }
  // Even a new route begins behind someone. Try again on the next tick.
}
export function closest(e,list){
  let best,r=Infinity
  for(const a of list){const d=distance(e,a);if(d<r){r=d;best=a}}
  return best
}
// Search from the unit, or from the last deposit to keep working the same grove.
export function deposit(s,e,t,exclude=-1,from=e){
  let best,r=Infinity
  const p=s.players[e.owner]
  for(let i=0;i<s.map.length;i++)if(i!==exclude&&p.vision[i]&&s.map[i]===t){
    if(t===7){
      const rig=grid(s).land[i]
      if(!rig||rig.owner!==e.owner||rig.build)continue
    }
    const pos=point(s,i),d=distance(from,pos)+(from===e?0:distance(e,pos)/100)
    if(d<r&&workable(s,e,pos,t)){r=d;best=pos}
  }
  return best
}
// Skip deposits behind walls, and trees that have no free place to stand.
function workable(s,e,pos,t){
  if(!reachable(s,e,pos,1))return false
  if(t!==3)return true
  for(let y=pos.y-1;y<=pos.y+1;y++)for(let x=pos.x-1;x<=pos.x+1;x++){
    const i=index(s,x,y),u=grid(s).land[i]
    if(pass(s,i,'land',true)&&(!u||u===e||u.walk||u.route.length)&&reachable(s,e,{x,y}))return true
  }
  return false
}
export function gather(s,e,pos){
  const i=index(s,pos.x,pos.y),t=s.map[i]
  if(e.kind==='worker'&&(t===6||t===3)||e.kind==='tanker'&&t===7){
    if(t===7&&(!grid(s).land[i]||grid(s).land[i].owner!==e.owner||grid(s).land[i].build))return 'Complete an oil platform here first'
    order(e,{type:'gather',x:pos.x,y:pos.y,t})
    return ''
  }
  return e.kind==='worker'?'Choose a tree or gold mine':'Choose your oil platform'
}
function enterMine(s,e,o){
  // Approach the front of the tunnel. Side access still works on crowded maps.
  const door={x:o.x,y:o.y+1}
  const front=index(s,door.x,door.y)
  if(distance(e,door)&&pass(s,front,'land')){
    if(distance(e,o)>1||path(s,e,door).at(-1)===front)return walk(s,e,door)
  }
  if(distance(e,o)>1)return walk(s,e,o,1)
  // Stagger footfalls in the doorway without limiting how many can work inside.
  if(s.entities.some(({mine:m})=>m&&m.x===o.x&&m.y===o.y&&
    (m.leaving?m.ticks>2:m.ticks<MINE_STEPS-2)))return
  occupy(s,e,true)
  e.prev={x:e.x,y:e.y}
  e.mine={x:o.x,y:o.y,ticks:0,leaving:false}
  e.x=o.x;e.y=o.y;e.work=0;e.route=[]
  occupy(s,e)
}
// Entry and exit are part of the original two-second harvest cycle. New orders
// interrupt the work, but the worker still has to walk back out of the tunnel.
export function mineTick(s,e,emit){
  const m=e.mine,o=e.order
  if(m.leaving){
    if(--m.ticks>0)return true
    delete e.mine
    return false
  }
  const i=index(s,m.x,m.y)
  const mining=o?.type==='gather'&&o.t===6&&o.x===m.x&&o.y===m.y&&s.map[i]===6
  if(mining&&++m.ticks<2*TICK-MINE_STEPS){
    if(m.ticks===MINE_STEPS||m.ticks===MINE_STEPS+5)emit(e,'chop')
    return true
  }
  const door={x:m.x,y:m.y+1}
  const free=a=>pass(s,index(s,a.x,a.y),'land')
  const exit=[e.prev,door,{x:m.x+1,y:door.y},{x:m.x-1,y:door.y}].find(free)||vacant(s,m,'land',1)
  if(!exit)return true
  if(mining){
    const n=Math.min(s.stock[i],60/workDelay(s,e))
    e.cargo={n,type:0};s.stock[i]-=n
    if(!s.stock[i])paint(s,m.x,m.y,9)
  }
  m.leaving=true;m.ticks=Math.max(1,Math.min(m.ticks,MINE_STEPS))
  e.x=exit.x;e.y=exit.y;e.dir=2
  occupy(s,e)
  return true
}
function unload(s,e){
  s.players[e.owner].bank[e.cargo.type]+=e.cargo.n
  s.effects.push({type:'income',x:e.x,y:e.y,n:e.cargo.n,life:12})
  e.cargo=null;e.work=0
  if(e.order?.type==='return')order(e,null)
  else delete e.order.store
}
function entrance(s,b){
  // The two mill sprites have their open bay on opposite sides.
  return {x:b.x+(b.kind==='hall'?1:s.players[b.owner].faction),y:b.y+area(b)}
}
function enterStore(s,e,b){
  const door=entrance(s,b)
  if(distance(e,door)){
    // Use the next front step when another unit is in the doorway.
    const steps=[door,{x:door.x-1,y:door.y},{x:door.x+1,y:door.y}]
    for(const step of steps){
      if(step.x<b.x||step.x>=b.x+area(b))continue
      if(!distance(e,step))break
      const i=index(s,step.x,step.y)
      if(pass(s,i,'land')&&(distance(e,b)>1||path(s,e,step).at(-1)===i))return walk(s,e,step)
    }
    // Still allow access on maps where the entire front is walled in.
    if(distance(e,b)>1)return walk(s,e,b,1)
  }
  if(s.entities.some(({delivery:d})=>d?.id===b.id&&!d.leaving&&d.ticks<DOOR_STEPS-1))return
  occupy(s,e,true)
  e.prev={x:e.x,y:e.y}
  e.delivery={id:b.id,kind:b.kind,x:b.x,y:b.y,ticks:0,leaving:false}
  e.x=door.x;e.y=door.y-1;e.work=0;e.route=[]
  occupy(s,e)
}
export function deliveryTick(s,e){
  const d=e.delivery
  if(d.leaving){
    if(--d.ticks>0)return true
    delete e.delivery
    return false
  }
  const b=get(s,d.id)
  const delivering=b?.hp>0&&['gather','return'].includes(e.order?.type)
  if(delivering&&e.cargo){
    if(++d.ticks<DOOR_STEPS)return true
    unload(s,e)
    return true
  }
  // Pause out of sight. A cancelled trip or destroyed store keeps the load.
  if(!e.cargo&&d.ticks<DOOR_STEPS+UNLOAD_PAUSE){d.ticks++;return true}
  const exit=[e.prev,{x:e.x-1,y:e.y+1},{x:e.x+1,y:e.y+1}].find(a=>pass(s,index(s,a.x,a.y),'land'))||vacant(s,d,'land',1)
  if(!exit)return true
  d.leaving=true;d.ticks=Math.max(1,Math.min(d.ticks,DOOR_STEPS))
  e.x=exit.x;e.y=exit.y;e.dir=2
  occupy(s,e)
  return true
}
export function labor(s,e,emit){
  const o=e.order,p=s.players[e.owner]
  if(o.type==='repair'){
    const b=get(s,o.id)
    if(!b||b.owner!==e.owner||!defs[b.kind].building)return order(e,null)
    if(distance(e,b)>1)return walk(s,e,b,1)
    face(e,b)
    const d=defs[b.kind]
    if(b.build){
      if(workTick(s,e)){
        b.build--;b.hp=Math.min(d.hp,b.hp+(d.hp-10)/(d.time*TICK))
      }
      if(!b.build){
        b.hp=Math.round(b.hp);emit(e,'ready',label(b.kind,p.faction)+' complete')
        if(b.kind==='platform')return gather(s,e,b)
        order(e,null)
      }
    }else if(b.hp>=d.hp||!p.bank[1])return order(e,null)
    else if(e.work%6===0){b.hp=Math.min(d.hp,b.hp+10);p.bank[1]--}
    if(++e.work%12===0)emit(e,'hammer')
    return
  }
  if(e.cargo){
    const stores=[['hall'],['hall','mill'],['dock','refinery']][e.cargo.type]
    const homes=s.entities.filter(b=>b.owner===p.id&&b.hp>0&&!b.build&&stores.includes(b.kind))
    const home=homes.find(b=>b.id===(o.type==='return'?o.id:o.store))||closest(e,homes)
    if(!home)return order(e,null)
    if(e.kind==='worker'){
      if(o.type==='gather')o.store=home.id
      return enterStore(s,e,home)
    }
    if(distance(e,home)>1)return walk(s,e,home,1)
    return unload(s,e)
  }
  const i=index(s,o.x,o.y)
  if(s.map[i]!==o.t||o.t===7&&grid(s).land[i]?.owner!==p.id){
    const pos=deposit(s,e,o.t,i,o)
    if(pos)gather(s,e,pos)
    else order(e,null)
    return
  }
  if(o.t===6)return enterMine(s,e,o)
  if(distance(e,o)>1)return walk(s,e,o,1)
  face(e,o)
  e.work++
  if(o.t===3?e.work%TICK===CHOP_HIT:e.work%10===0)emit(e,'chop')
  if(e.work>=TICK*(o.t===3?3:2)){
    const type=o.t===3?1:2
    const n=Math.min(s.stock[i],(type===2&&owns(s,p,'refinery')?90:60)/workDelay(s,e))
    e.cargo={n,type};s.stock[i]-=n;e.work=0
    if(!s.stock[i])paint(s,o.x,o.y,[9,8,2][type])
  }
}
