import {frontierMap} from './frontiers.js'
import {plantForest,carveRoads} from './forest.js'
import {defs,missions,MINE_STEPS,DOOR_STEPS,armies,halls,startBuildings,STANDARD,lineup} from './data.js'
import {index,occupy,area,squares,get,pass,point,reshape,reachable,allied} from './grid.js'
export const defaults={size:64,seed:8392,theme:0,faction:0,opponents:1,rival:1,difficulty:1,wealth:1,speed:1,fog:true,layout:0,teams:null,mission:-1}
export function rand(s){
  s.rng=(Math.imul(1664525,s.rng)+1013904223)>>>0
  return s.rng/4294967296
}
export function spawn(s,owner,kind,x,y,ready=true){
  const d=defs[kind]
  const e={id:s.next++,owner,kind,x,y,hp:ready?d.hp:10,build:ready?0:d.time*12,
    queue:[],order:null,route:[],dir:2,cool:0,mana:kind==='mage'?80:0,cast:0,work:0,walk:0}
  s.entities.push(e);occupy(s,e)
  return e
}
export function remove(s,e){
  occupy(s,e,true)
  s.entities.splice(s.entities.indexOf(e),1)
}
export function paint(s,x,y,t){
  const i=index(s,x,y)
  if(i<0)return
  s.map[i]=t
  reshape(s)
  s.stock[i]=t===3?180:t===6?14000:t===7?12000:0
}
export function reveal(s){
  if(!s.opts.fog){
    for(const p of s.players)p.vision.fill(2)
    return
  }
  // Sight only expands each player's explored area. Teammates share theirs.
  for(const e of s.entities){
    const team=s.players.filter(p=>allied(s,p.id,e.owner)),r=e.build?3:defs[e.kind].sight
    const cx=e.x+(area(e)-1)/2,cy=e.y+(area(e)-1)/2
    for(let y=Math.max(0,Math.ceil(cy-r));y<=Math.min(s.n-1,cy+r);y++){
      const w=Math.sqrt(r*r-(y-cy)**2)
      for(const p of team)p.vision.fill(2,y*s.n+Math.max(0,Math.ceil(cx-w)),y*s.n+Math.min(s.n,Math.floor(cx+w)+1))
    }
  }
}
export function knownTerrain(s,p,i){
  return p.vision[i]?s.map[i]:undefined
}
export function visible(s,p,e){
  if(allied(s,p,e.owner))return true
  if(e.mine&&!e.mine.leaving&&e.mine.ticks>=MINE_STEPS)return false
  if(e.delivery&&!e.delivery.leaving&&e.delivery.ticks>=DOOR_STEPS)return false
  let seen=false
  squares(s,e,i=>{if(s.players[p].vision[i]===2)seen=true})
  return seen
}
function terrain(s){
  const n=s.n,m=n/2
  if(s.opts.layout===1)return plantForest(s,{rand,paint})
  function patch(cx,cy,r,t){
    for(let y=cy-r;y<=cy+r;y++)for(let x=cx-r;x<=cx+r;x++)
      if(Math.hypot(x-cx,y-cy)<r+rand(s)*1.6-0.65)paint(s,x,y,t)
  }
  for(let k=0;k<n*n/76;k++)patch(Math.floor(rand(s)*n),Math.floor(rand(s)*n),1+Math.floor(rand(s)*4),1)
  for(let k=0;k<n*n/60;k++)patch(Math.floor(rand(s)*n),Math.floor(rand(s)*n),1+Math.floor(rand(s)*3),rand(s)<0.75?3:rand(s)<0.45?4:5)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const a=Math.atan2(y-m,x-m),r=Math.hypot(x-m,y-m)
    if(r<n*(.245+.025*Math.sin(a*5+s.opts.seed)+.014*Math.cos(a*9)))paint(s,x,y,2)
    else if(Math.abs(r-n*.31)<2||Math.abs(x-y)<1.6||Math.abs(x+y-n)<1.6)paint(s,x,y,1)
  }
  for(let a=0;a<6.28;a+=Math.PI/4){
    paint(s,Math.round(m+n*.155*Math.cos(a)),Math.round(m+n*.155*Math.sin(a)),7)
    patch(Math.round(m+n*.355*Math.cos(a)),Math.round(m+n*.355*Math.sin(a)),1,0)
    paint(s,Math.round(m+n*.355*Math.cos(a)),Math.round(m+n*.355*Math.sin(a)),6)
  }
  // The campaign maps add permanent landmarks and approaches to fixed seeds.
  if(s.opts.mission===0){
    for(let y=0;y<28;y++)if(y<8||y>12&&y<18)patch(19,y,1,4)
    for(let x=8;x<28;x++)paint(s,x,10,1)
  }else if(s.opts.mission===1){
    for(let x=0;x<23;x++)if(x<8||x>11&&x<17)paint(s,x,18,4)
    for(let y=0;y<19;y++)if(y<7||y>10)paint(s,19,y,4)
  }else if(s.opts.mission===2){
    for(let x=0;x<n;x++)for(let y=30;y<=33;y++)paint(s,x,y,1)
    for(const x of [23,40])for(const y of [29,34])paint(s,x,y,6)
  }
}
// Settings may come from an older save or an edited file. Fall back piece by piece.
export function opening(o={}){
  const pick=(v,max,fallback)=>Number.isInteger(v)&&v>=0&&v<=max?v:fallback
  const list=Array.isArray(o?.buildings)?o.buildings:STANDARD.buildings
  return {
    hall:pick(o?.hall,halls.length-1,STANDARD.hall),
    workers:Math.max(1,pick(o?.workers,12,STANDARD.workers)),
    army:pick(o?.army,armies.length-1,STANDARD.army),
    buildings:startBuildings.filter(k=>list.includes(k))
  }
}
// Keep a neighbor's hall site free, even before that hall goes up.
const claimed=(s,p,x,y)=>s.players.some(a=>a!==p&&x>a.start.x-3&&x<a.start.x+5&&y>a.start.y-3&&y<a.start.y+6)
// Find a plot around the hall with a lane on every side. Keep the walk from the
// mine to the hall door open. Trees are only cleared when the grass runs out.
function plot(s,p,kind,mine){
  const {x:hx,y:hy}=p.start,w=defs[kind].size,m=s.n/2
  const lane=[Math.min(hx,mine.x)-1,Math.min(hy,mine.y)-1,Math.max(hx+2,mine.x)+1,Math.max(hy+3,mine.y+1)+1]
  // Towers watch the approach. Everything else shelters around the hall.
  const front=kind==='tower'?4:0
  const cx=hx+1+Math.sign(m-hx)*front,cy=hy+1+Math.sign(m-hy)*front
  for(const allowed of [[0],[0,1,8],[0,1,3,4,5,8]])for(let r=2;r<13;r++)
    for(let y=cy-r;y<=cy+r;y++)for(let x=cx-r;x<=cx+r;x++){
      if(Math.max(Math.abs(x-cx),Math.abs(y-cy))!==r)continue
      if(x<=lane[2]&&x+w>lane[0]&&y<=lane[3]&&y+w>lane[1])continue
      let ok=true
      for(let v=y-1;ok&&v<=y+w;v++)for(let u=x-1;u<=x+w;u++){
        const i=index(s,u,v),edge=u<x||v<y||u===x+w||v===y+w
        if(i<0||!pass(s,i,'air')||!(edge&&s.map[i]===1||allowed.includes(s.map[i]))||occupied(s,i)||claimed(s,p,u,v)){ok=false;break}
      }
      if(ok)return {x,y}
    }
}
const occupied=(s,i)=>{
  const {x,y}=point(s,i)
  return s.entities.some(e=>x>=e.x&&y>=e.y&&x<e.x+area(e)&&y<e.y+area(e))
}
// Seat a unit close to a point, on ground connected to the settlement.
function muster(s,p,kind,at){
  const domain=defs[kind].domain,gate={kind,x:p.start.x+1,y:p.start.y+3}
  for(let r=0;r<16;r++)for(let y=at.y-r;y<=at.y+r;y++)for(let x=at.x-r;x<=at.x+r;x++)
    if(Math.max(Math.abs(x-at.x),Math.abs(y-at.y))===r&&pass(s,index(s,x,y),domain)&&!claimed(s,p,x,y)&&
      s.map[index(s,x,y-1)]!==6&&reachable(s,gate,{x,y}))return spawn(s,p.id,kind,x,y)
}
function settle(s,p,plan,dx,dy){
  const {x,y}=p.start,mine={x:x+1-5*dx,y:y+1+2*dy}
  p.home=plan.hall?spawn(s,p.id,'hall',x,y).id:0
  if(plan.hall>1)p.done.push('tier2')
  if(plan.hall>2)p.done.push('tier3')
  // No buildings yet: the last worker keeps this side in the match.
  p.nomad=!plan.hall&&!plan.buildings.length
  if(!plan.hall)[500,300].forEach((n,i)=>p.bank[i]=Math.max(p.bank[i],n))
  const army=Object.entries(armies[plan.army][1])
  const mouths=army.reduce((n,[k,count])=>n+defs[k].food*count,plan.workers)
  for(const kind of plan.buildings){
    // Raise enough farms to feed the opening army and leave room to train.
    const spare=mouths+4-(plan.hall?defs.hall.supply:0)
    const count=kind==='farm'?Math.max(1,Math.min(5,Math.ceil(spare/defs.farm.supply))):kind==='tower'?2:1
    for(let j=0;j<count;j++){
      const at=plot(s,p,kind,mine)
      if(!at)break
      for(let v=at.y-1;v<=at.y+defs[kind].size;v++)for(let u=at.x-1;u<=at.x+defs[kind].size;u++)
        if([3,4,5].includes(s.map[index(s,u,v)]))paint(s,u,v,0)
      spawn(s,p.id,kind,at.x,at.y)
    }
  }
  const places=[[-2,2],[0,3],[3,1]]
  for(let j=0;j<plan.workers;j++){
    const [i,k]=places[j]||[0,4]
    muster(s,p,'worker',{x:x+1+i*dx,y:y+1+k*dy})
  }
  const ranks=[[3,3],[1,4]]
  let j=0
  for(const [kind,count] of army)for(let c=0;c<count;c++){
    const [i,k]=ranks[j++]||[3,5]
    muster(s,p,kind,{x:x+1+i*dx,y:y+1+k*dy})
  }
}
export function create(options={}){
  const opts={...defaults,...options}
  const mission=missions[opts.mission]
  if(mission){
    const {size,seed,theme,faction,opponents=1,title,goal,objective}=mission
    Object.assign(opts,{size,seed,theme,faction,opponents,rival:1-faction,title,goal,objective,layout:0,teams:null})
  }
  opts.teams=lineup(opts.teams,opts.opponents)
  const n=opts.size,s={version:1,opts,n,rng:opts.seed>>>0,time:0,next:1,map:Array(n*n).fill(0),stock:Array(n*n).fill(0),players:[],entities:[],shots:[],effects:[],camera:{x:0,y:0},groups:{},selected:[],result:'',notice:'',until:0}
  terrain(s)
  const a=n<56?8:10,b=n-3-a,m=n/2-1
  const positions=[[a,a],[b,b],[b,a],[a,b],[m,5],[m,n-8],[5,m],[n-8,m]]
  const wide=opts.layout===1&&n>=56?9.4:7.7
  for(let id=0;id<=opts.opponents;id++){
    const [x,y]=positions[id],dx=x>m?-1:1,dy=y>m?-1:1
    const p={id,faction:id===0?opts.faction:opts.rival===2?id%2:opts.rival,
      bank:[[400,200,0],[850,450,0],[2400,1400,420]][opts.wealth].slice(),done:[],
      vision:Array(n*n).fill(0),ai:{raid:0,scout:0,known:[],next:id*3,expand:0},start:{x,y}}
    s.players.push(p)
    for(let j=-9;j<=9;j++)for(let i=-9;i<=9;i++){
      if(Math.hypot(i,j)>wide)continue
      const u=x+1+i,v=y+1+j
      if(s.map[index(s,u,v)]===2&&Math.hypot(i,j)>5)continue
      paint(s,u,v,Math.abs(i)<2&&j*dy>0||Math.abs(j-3*dy)<1.5&&i*dx<3?1:0)
    }
    if(opts.layout!==1){
      for(let j=-4;j<=3;j++)for(let i=6;i<9;i++)if(rand(s)>.14)paint(s,x+1+dx*i,y+1+dy*j,3)
      for(let i=-4;i<=3;i++)for(let j=6;j<8;j++)if(rand(s)>.18)paint(s,x+1+i*dx,y+1-j*dy,3)
    }
    paint(s,x+1-5*dx,y+1+2*dy,6)
  }
  if(opts.layout===1)carveRoads(s,{rand,paint})
  // Raise settlements after all terrain is final. A crowded map can overlap clearings.
  for(const p of s.players){
    const {x,y}=p.start
    settle(s,p,opening(mission?STANDARD:opts.start?.[Math.min(1,p.id)]),x>m?-1:1,y>m?-1:1)
    if(opts.mission===1&&!p.id)spawn(s,0,'tower',14,9)
    if(opts.mission===2&&!p.id)spawn(s,0,'barracks',6,6)
  }
  if(mission?.objective)campaignMap(s,mission)
  s.selected=[s.players[0].home||s.entities.find(e=>!e.owner&&e.kind==='worker').id]
  reveal(s)
  return s
}
export function message(s,msg){s.notice=msg;s.until=s.time+42}
export function selected(s){return s.selected.map(id=>get(s,id)).filter(e=>e&&visible(s,0,e))}

// Lay roads and garrisons after the starting clearings so the approaches stay open.
function campaignMap(s,mission){
  const {objective,sites}=mission
  const p=s.players[0]
  function fill(x,y,w,h,t){
    for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)paint(s,i,j,t)
  }
  function place(kind,x,y,owner=0,mark){
    const d=defs[kind]
    if(!d.coast&&d.domain!=='air')fill(x,y,d.size,d.size,d.domain==='sea'?2:0)
    const e=spawn(s,owner,kind,x,y)
    if(mark)e.landmark=mark
    return e
  }
  function army(...units){
    for(const unit of units)place(...unit)
  }
  function garrison(x,y,owner=1){
    place('tower',x,y,owner)
    place('archer',x+2,y,owner).order={type:'hold'}
  }
  if(mission.frontier)return frontierMap(s,mission,{fill,place,army,garrison,paint})
  // A common home layout keeps the hall door and the mine road clear.
  army(['mill',14,7],['farm',7,9])
  if(['fleet','batteries','ports','admirals','barges'].includes(objective)){
    fill(11,16,13,4,1)
    fill(12,18,14,7,2)
    fill(19,23,12,8,2)
    paint(s,20,21,7)
    place('dock',14,17,0,objective==='ports'?'protect':null)
    place('foundry',10,7)
    p.done.push('tier2')
    if(objective==='barges'){
      fill(13,19,8,30,2)
      fill(17,19,31,7,2)
      fill(...sites[0],7,7,2)
      fill(21,29,4,6,4)
      fill(28,26,5,4,4)
      place('tanker',45,22,0,'protect')
      place('tanker',16,46,0,'protect')
      army(['ship',17,20],['ship',18,21],['ship',16,23],['ship',33,23,1],['ship',17,35,1])
      p.bank[2]=120
      return
    }
    place('tanker',17,20)
    if(objective==='fleet')return
    p.done.push('tier3')
    p.bank[2]=180
    army(['galley',16,22],['ship',18,23],['ship',19,19])
    if(objective==='batteries'){
      for(const [x,y] of [[29,20],[24,36],[39,32]]){
        fill(x-3,y-3,8,8,2)
        fill(x-1,y-1,4,4,1)
        place('tower',x,y,1,'destroy')
        place('ship',x+3,y+2,1)
      }
    }else{
      fill(32,18,16,28,2)
      for(const [owner,y] of [[1,43],[2,18]]){
        fill(48,y-2,4,7,1)
        place('dock',46,y,owner,'destroy')
        garrison(49,y+1,owner)
        if(objective==='admirals')place('galley',43,y+1,owner,'destroy').order={type:'hold'}
        else place('ship',43,y+1,owner)
        place('ship',45,y+(owner===1?-2:3),owner)
      }
      army(['barracks',6,6],['tower',10,17])
    }
    return
  }

  place('barracks',6,6)
  if(objective==='fords'){
    s.fortified=0
    fill(24,0,11,39,2)
    fill(0,24,39,11,2)
    fill(16,11,36,4,1)
    fill(11,16,4,36,1)
    for(const [x,y] of sites){
      fill(x,y,7,7,1)
      place('sword',x+5,y+4,1)
    }
    army(['archer',15,11],['archer',12,16],['knight',15,14])
    return
  }
  if(objective==='restore'||objective==='works'){
    fill(15,10,42,5,1)
    fill(10,16,5,40,1)
    fill(11,51,44,5,1)
    for(const [x,y] of [[24,10],[10,24]]){
      const forge=place('smith',x,y,0,'protect')
      if(objective==='restore')forge.hp=110
    }
    if(objective==='restore'){
      army(['archer',15,11],['archer',12,16],['sword',35,12,1],['sword',13,35,1])
    }else{
      p.done.push('tier2')
      army(['works',5,15],['siege',14,16],['siege',15,11],['guard',12,16],['guard',15,13])
      for(const [owner,y] of [[1,52],[2,10]]){
        fill(43,y-3,12,10,0)
        place('works',49,y,owner,'destroy')
        garrison(45,y-2,owner)
        place('siege',48,y+4,owner).order={type:'hold'}
      }
    }
    return
  }
  if(objective==='outposts'){
    fill(15,10,22,3,1)
    fill(10,16,3,21,1)
    for(const [x,y] of sites){
      fill(x-1,y-1,9,9,0)
      fill(x,y,7,7,1)
      paint(s,x+7,y+3,6)
      place('sword',x+4,y+4,1)
    }
    army(['archer',15,11],['archer',12,16])
    return
  }
  p.done.push('tier2')
  place('smith',10,7)
  if(objective==='muster'){
    fill(21,0,3,22,4)
    fill(15,11,30,4,1)
    fill(...sites[0],7,7,1)
    garrison(38,9)
    army(['guard',15,12],['guard',15,14],['sword',34,12,1],['archer',36,14,1])
    return
  }
  if(objective==='escort'){
    fill(17,5,37,12,4)
    fill(15,9,40,5,1)
    fill(30,13,4,20,1)
    fill(50,7,9,9,0)
    fill(...sites[0],7,7,1)
    garrison(26,9)
    garrison(43,12)
    army(['guard',33,10,1],['guard',35,12,1],['stable',5,15],['knight',15,10],['knight',15,12],['knight',15,14])
    place('mage',13,9,0,'escort').order={type:'hold'}
    p.done.push('spell','storm')
    return
  }
  place('works',5,15)
  if(objective==='halls'){
    fill(15,10,42,4,1)
    fill(10,16,4,23,1)
    fill(11,34,51,5,1)
    fill(57,14,4,41,1)
    for(const rival of s.players.slice(1)){
      get(s,rival.home).landmark='destroy'
      garrison(54,rival.start.y,rival.id)
      garrison(62,rival.start.y+(rival.id===1?-5:5),rival.id)
    }
    army(['siege',15,11],['siege',14,16],['guard',15,12],['guard',15,15])
    return
  }

  p.done.push('tier3')
  if(objective==='brood'){
    fill(15,10,20,4,1)
    fill(22,6,3,4,4)
    fill(22,14,3,9,4)
    place('spire',18,11,0,'protect')
    army(['archer',17,12],['archer',20,12],['guard',20,10])
    return
  }
  if(objective==='vigil'){
    fill(15,9,39,5,1)
    fill(19,10,5,27,1)
    fill(21,32,34,5,1)
    fill(50,35,5,12,1)
    place('spire',19,11,0,'protect')
    army(['tower',23,9],['tower',19,16],['temple',5,19],['mage',17,12],['mage',17,14])
    p.done.push('spell','storm')
    return
  }
  if(objective==='aeries'){
    fill(16,10,40,4,1)
    fill(10,17,4,40,1)
    fill(36,34,25,4,1)
    fill(57,33,4,21,1)
    place('roost',9,17,0,'protect')
    army(['spire',14,9],['drake',13,14],['drake',15,13],['archer',9,16],['archer',12,18])
    for(const [owner,x,y] of [[1,48,48],[2,48,10],[3,10,48]]){
      fill(x-5,y-5,12,12,4)
      fill(x-3,y-3,8,8,0)
      fill(x-6,y,6,3,1)
      fill(x,y-6,3,6,1)
      place('roost',x,y,owner,'destroy')
      garrison(x-3,y-3,owner)
      place('drake',x+2,y-2,owner)
    }
    return
  }
  army(['spire',14,9],['roost',9,17],['scout',13,9])
  if(objective==='beacons'){
    place('drake',14,13,0,'escort').order={type:'hold'}
    s.lit=sites.map(()=>false)
    for(const [x,y] of sites){
      fill(x-2,y-2,11,11,4)
      fill(x,y,7,7,1)
      for(const [i,j] of [[0,5],[5,0]])place('archer',x+i,y+j,1).order={type:'hold'}
      paint(s,x+3,y+3,5)
    }
    return
  }
  if(objective==='survey'){
    for(const [x,y] of sites){
      fill(x,y,7,7,1)
      for(const [i,j] of [[1,1],[5,1],[1,5],[5,5]])paint(s,x+i,y+j,5)
      place('tower',x+6,y+3,1)
    }
  }else if(objective==='totems'){
    fill(16,10,46,3,1)
    fill(10,20,3,43,1)
    fill(10,60,40,3,1)
    for(const [x,y] of [[49,11],[11,46],[46,60]]){
      fill(x-5,y-5,12,12,4)
      fill(x-3,y-3,8,8,1)
      if(x===11)fill(x-1,y-6,3,14,1)
      else fill(x-6,y-1,14,3,1)
      place('spire',x,y,1,'destroy')
      garrison(x-3,y-3)
      garrison(x+2,y+2)
      place('drake',x+1,y-2,1)
    }
    army(['drake',14,12],['drake',15,14],['mage',13,16],['siege',10,16])
    p.done.push('spell','storm')
  }
}
