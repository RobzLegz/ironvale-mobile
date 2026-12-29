import {available,defs,TICK,difficulties,BABY} from './data.js'
import {distance,point,get,grid,near,index,allied} from './grid.js'
import {rand,visible} from './world.js'
import {order,gather,food,deposit,closest,enqueue,check,construct,placement,owns,pending} from './economy.js'
import {cast} from './combat.js'

function place(s,p,builder,k,center,limit=10){
  for(let r=0;r<=limit;r++)for(let y=center.y-r;y<=center.y+r;y++)for(let x=center.x-r;x<=center.x+r;x++){
    if(Math.max(Math.abs(x-center.x),Math.abs(y-center.y))!==r||placement(s,p,k,x,y))continue
    let spaced=true
    near(s,{x,y,kind:k},1,b=>{if(defs[b.kind].building)spaced=false})
    if(spaced&&!construct(s,builder,k,x,y))return true
  }
  return false
}
function explore(s,p,e){
  for(let j=0;j<35;j++){
    const i=Math.floor(rand(s)*s.map.length)
    if(!p.vision[i]||!s.opts.fog){
      order(e,{type:'march',...point(s,i)});break
    }
  }
}
export function think(s,p,emit){
  const ai=p.ai,level=difficulties[s.opts.difficulty],baby=s.opts.difficulty===BABY
  ai.next=s.time+level.think
  const all=s.entities.filter(e=>e.owner===p.id)
  const of=k=>all.filter(e=>e.kind===k),has=k=>all.some(e=>e.kind===k)
  const workers=of('worker'),hall=of('hall').find(b=>!b.build)
  if(!workers.length&&!all.some(e=>defs[e.kind].building))return
  // Settlers without a hall raise one beside their first gold mine.
  const home=hall||p.start
  const troops=all.filter(e=>!defs[e.kind].building&&e.kind!=='worker'&&defs[e.kind].damage)
  const allies=s.players.filter(a=>allied(s,a.id,p.id))
  const enemies=s.entities.filter(b=>!allied(s,b.owner,p.id)&&visible(s,p.id,b))
  ai.known=ai.known.filter(a=>p.vision[index(s,a.x,a.y)]!==2||get(s,a.id))
  for(const b of enemies)if(defs[b.kind].building&&!ai.known.some(a=>a.id===b.id))ai.known.push({x:b.x,y:b.y,id:b.id})
  const train=(kind,key)=>{
    const b=of(kind).find(b=>!b.queue.length&&!b.build)
    return b&&!enqueue(s,b,key)
  }
  const [used,cap]=food(s,p)
  const free=workers.filter(e=>e.order?.type!=='repair')
  const unfinished=all.find(e=>e.build&&e.kind!=='platform'&&!workers.some(w=>w.order?.id===e.id))
  if(unfinished&&free.length)order(free.shift(),{type:'repair',id:unfinished.id})
  const damaged=all.find(b=>defs[b.kind].building&&!b.build&&b.kind!=='platform'&&b.hp<defs[b.kind].hp*.8&&!workers.some(w=>w.order?.id===b.id))
  if(damaged&&p.bank[1]>40&&free.length>2)order(free.shift(),{type:'repair',id:damaged.id})
  if(workers.length<9&&used<cap)train('hall','worker')
  const build=k=>{
    if(!free.length||check(s,p,k))return false
    const w=free[0]
    if(place(s,p,w,k,home,13)){free.shift();return true}
    return false
  }
  // Without a hall there is no income. Save everything for a new one.
  const plan=has('hall')?['barracks','mill','smith','tower','works','stable','dock','foundry','refinery','spire','temple','roost'].filter(k=>available(s).includes(k)):['hall']
  if(has('hall')&&used>=cap-2&&!of('farm').some(b=>b.build))build('farm')
  for(const k of plan)if(!has(k)&&build(k))break
  if(free.length&&s.time>140*TICK*level.delay&&s.time>ai.expand&&of('hall').length<2&&!check(s,p,'hall')){
    ai.expand=s.time+TICK*20
    for(let i=0;i<s.map.length;i++)if(p.vision[i]&&s.map[i]===6&&distance(home,point(s,i))>10&&
      !s.entities.some(b=>b.kind==='hall'&&b.owner!==p.id&&allied(s,b.owner,p.id)&&distance(b,point(s,i))<8)){
      if(place(s,p,free[0],'hall',point(s,i),4)){free.shift();break}
    }
  }
  for(const [j,e] of free.entries()){
    const resource=(j%3===1||p.bank[1]*2<p.bank[0]&&j%3===2)?3:6
    if(e.order?.type==='gather'&&e.order.t===resource)continue
    const t=deposit(s,e,resource)||deposit(s,e,resource===6?3:6)
    if(t)gather(s,e,t)
    else if(!e.order)explore(s,p,e)
  }
  for(const k of ['tier2','blade','mail','bow','tier3','payload','spell','storm','navy']){
    if(!owns(s,p,k)&&!pending(s,p,k)&&!check(s,p,k)){
      const b=all.find(e=>defs[e.kind].commands.includes(k)&&!e.build&&!e.queue.length)
      if(b){enqueue(s,b,k);break}
    }
  }
  if(has('dock')&&!has('tanker'))train('dock','tanker')
  for(const u of of('tanker'))if(!u.order){
    const rig=of('platform').find(b=>s.stock[index(s,b.x,b.y)]>0)
    if(rig&&s.map[index(s,rig.x,rig.y)]===7){
      if(rig.build)order(u,{type:'repair',id:rig.id})
      else gather(s,u,rig)
    }else{
      const oil=s.map.findIndex((t,i)=>t===7&&p.vision[i]===2&&!grid(s).land[i])
      if(oil>=0)construct(s,u,'platform',oil%s.n,Math.floor(oil/s.n))
      else order(u,{type:'move',x:s.n/2,y:s.n/2})
    }
  }
  if(has('roost')&&!has('scout'))train('roost','scout')
  if(troops.length<level.troops&&used<cap&&(!has('mill')?troops.length<4:true)){
    const options=['mage','siege','drake','knight','ship','galley','guard','archer','sword']
    const start=Math.floor(rand(s)*options.length)
    for(const k of options.slice(start).concat(options.slice(0,start)))if(train(defs[k].from,k))break
  }
  // Leave time for one late wave in timed defenses.
  const survival=s.opts.mission===1||s.opts.objective==='survive'
  const vigil=s.opts.objective==='vigil'
  const firstRaid=(baby&&(survival||vigil)?300:level.firstRaid)*TICK
  if(s.time>=ai.scout&&(!level.waitToScout||s.time>=firstRaid)){
    ai.scout=s.time+TICK*14*level.delay
    const u=of('scout')[0]||troops.find(t=>!t.order&&defs[t.kind].domain==='land')
    if(u)explore(s,p,u)
  }
  let threat=closest(home,enemies.filter(e=>distance(e,home)<12))
  // Once old enough to raid, march to the aid of an allied hall nearby.
  if(!threat&&s.time>=firstRaid)for(const a of allies){
    const hall=a!==p&&get(s,a.home)
    if(hall&&distance(hall,home)<=s.n/2)threat??=closest(home,enemies.filter(e=>distance(e,hall)<10))
  }
  const raid=s.opts.objective!=='bells'&&s.time>=firstRaid&&s.time>=ai.raid
  let target=threat||closest(home,ai.known)
  if(raid){
    ai.raid=s.time+TICK*level.raidInterval
    if(vigil)target=s.entities.find(e=>e.landmark==='protect')||target
    // Search an opposing spawn region when no structures have been spotted.
    const foes=s.players.filter(a=>!allied(s,a.id,p.id))
    target??=foes[Math.floor(rand(s)*foes.length)].start
  }
  for(const u of troops){
    if(s.opts.objective==='bells'&&u.landmark==='destroy')continue
    if(u.kind==='mage'&&!u.cast){
      const t=enemies.find(t=>distance(t,u)<=6)
      if(t)cast(s,u,p.done.includes('storm')?'storm':'spell',p.done.includes('storm')?t:u,emit)
    }
    if((raid||threat)&&target&&!u.target)order(u,{type:'march',x:target.x,y:target.y})
  }
}
