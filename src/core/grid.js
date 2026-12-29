import {defs} from './data.js'
const caches=new WeakMap()
export const index=(s,x,y)=>x<0||x>=s.n||y<0||y>=s.n?-1:y*s.n+x
export const point=(s,i)=>({x:i%s.n,y:Math.floor(i/s.n)})
export const area=e=>defs[e.kind]?.size||1
export function distance(a,b){
  const dx=Math.max(0,a.x-b.x-area(b)+1,b.x-a.x-area(a)+1)
  const dy=Math.max(0,a.y-b.y-area(b)+1,b.y-a.y-area(a)+1)
  return Math.max(dx,dy)
}
export function squares(s,e,fn){
  for(let y=e.y;y<e.y+area(e);y++) for(let x=e.x;x<e.x+area(e);x++)fn(index(s,x,y))
}
export function grid(s){
  let g=caches.get(s)
  if(!g){
    g={land:[],air:[],byId:new Map()}
    caches.set(s,g)
    for(const e of s.entities)occupy(s,e)
  }
  return g
}
// Team zero means no team. Everyone else sides with players of the same number.
export const allied=(s,a,b)=>a===b||!!s.opts.teams?.[a]&&s.opts.teams[a]===s.opts.teams[b]
export const get=(s,id)=>grid(s).byId.get(id)
export function occupy(s,e,remove=false){
  const g=grid(s),layer=defs[e.kind].domain==='air'?g.air:g.land
  // Workers inside share the building tile. Only reserve land on the way out.
  const visit=e.mine||e.delivery
  if(!visit||visit.leaving)squares(s,e,i=>layer[i]=remove?undefined:e)
  if(remove)g.byId.delete(e.id)
  else g.byId.set(e.id,e)
  if(defs[e.kind].building)g.regions=null
}
// Forget connected areas after the ground changes underneath them.
export function reshape(s){
  const g=caches.get(s)
  if(g)g.regions=null
}
export function near(s,c,r,fn){
  const g=grid(s),seen=new Set()
  for(let y=Math.max(0,c.y-r);y<=Math.min(s.n-1,c.y+r+area(c)-1);y++)
  for(let x=Math.max(0,c.x-r);x<=Math.min(s.n-1,c.x+r+area(c)-1);x++){
    const i=y*s.n+x
    const a=g.land[i],b=g.air[i]
    if(a&&!seen.has(a)){seen.add(a);fn(a)}
    if(b)fn(b)
  }
}
export function pass(s,i,domain,ignoreUnits=false){
  if(i<0||i>=s.n*s.n)return false
  const g=grid(s),e=domain==='air'?g.air[i]:g.land[i]
  if(e&&(!ignoreUnits||defs[e.kind].building))return false
  if(domain==='air')return true
  const t=s.map[i]
  return domain==='sea'?t===2||t===7:t===0||t===1||t===8||t===9
}
export function vacant(s,target,domain,radius=6){
  for(let r=1;r<=radius;r++)for(let y=target.y-r;y<target.y+area(target)+r;y++)
  for(let x=target.x-r;x<target.x+area(target)+r;x++)
    if(distance({x,y},target)===r&&pass(s,index(s,x,y),domain))return {x,y}
}
export function stepLegal(s,from,to,domain,ignore=false){
  const dx=to.x-from.x,dy=to.y-from.y
  return pass(s,index(s,to.x,to.y),domain,ignore)&&(!dx||!dy||domain==='air'||
    pass(s,index(s,from.x,to.y),domain,true)&&pass(s,index(s,to.x,from.y),domain,true))
}
// Label every connected area of open ground (or water). Diagonal steps need both
// neighboring sides open, so four-way flooding gives exact reachability.
function regions(s,domain){
  const g=grid(s),n=s.n
  g.regions??={}
  if(g.regions[domain])return g.regions[domain]
  const label=g.regions[domain]=new Int32Array(n*n),queue=new Int32Array(n*n)
  let id=0
  for(let i=0;i<label.length;i++){
    if(label[i]||!pass(s,i,domain,true))continue
    let head=0,tail=1
    queue[0]=i;label[i]=++id
    while(head<tail){
      const a=queue[head++],x=a%n
      for(const b of [x?a-1:-1,x<n-1?a+1:-1,a-n,a+n])
        if(b>=0&&!label[b]&&pass(s,b,domain,true)){label[b]=id;queue[tail++]=b}
    }
  }
  return label
}
// The smallest range at which this unit can stand near a target, ignoring other
// units. Larger than the requested range when terrain or walls seal it off.
export function approach(s,e,t,range=0){
  const domain=defs[e.kind].domain,n=s.n,w=area(t)
  if(domain==='air')return range
  const label=regions(s,domain),home=label[index(s,e.x,e.y)]
  if(!home)return range
  for(let r=range;r<n;r++){
    const x1=t.x-r,x2=t.x+w-1+r,y1=t.y-r,y2=t.y+w-1+r
    for(let y=Math.max(0,y1);y<=Math.min(n-1,y2);y++){
      const whole=r===range||y===y1||y===y2
      for(let x=x1;x<=x2;x+=whole?1:Math.max(1,x2-x1))
        if(x>=0&&x<n&&label[y*n+x]===home)return r
    }
  }
  return n
}
export const reachable=(s,e,t,range=0)=>approach(s,e,t,range)===range
// Units that will clear the way by themselves within a few steps.
const underway=u=>u.walk||u.mine||u.delivery||u.route.length>0&&!(u.wait>3)
export const idle=u=>!u.order&&!u.target&&!u.walk&&!u.mine&&!u.delivery&&!defs[u.kind].building

// Eight-way A* with a binary heap. Terrain and buildings are solid. Units only
// matter close by, where they still will be by the time the traveler arrives:
// walk around fighters and harvesters, prefer a short detour past idle friends.
const NEAR=8
const stepX=[1,0,-1,0,1,1,-1,-1],stepY=[0,1,0,-1,1,-1,1,-1]
export function path(s,e,target,range=0,ignore=false){
  const n=s.n,start=index(s,e.x,e.y),domain=defs[e.kind].domain
  const cache=grid(s),layer=domain==='air'?cache.air:cache.land
  if(!range){
    // Stop at a neighboring cell for an occupied move target.
    const i=index(s,target.x,target.y),u=layer[i]
    if(!pass(s,i,domain,true)||!ignore&&u&&u!==e&&!underway(u))range=1
  }
  // Never flood the map for a sealed target. Head for the nearest open ground.
  range=approach(s,e,target,range)
  const k=cache.search??={cost:new Int32Array(n*n),parent:new Int32Array(n*n),
    dir:new Int8Array(n*n),seen:new Uint32Array(n*n),done:new Uint32Array(n*n),run:0}
  const {cost,parent,dir,seen,done}=k,run=++k.run
  const w=area(target)-1,tx=target.x,ty=target.y
  const keys=[],ids=[]
  let size=0
  function push(i,f){
    let c=size++
    while(c>0){
      const p=(c-1)>>1
      if(keys[p]<=f)break
      keys[c]=keys[p];ids[c]=ids[p];c=p
    }
    keys[c]=f;ids[c]=i
  }
  function pop(){
    const root=ids[0],f=keys[--size],i=ids[size]
    let c=0
    while(2*c+1<size){
      let child=2*c+1
      if(child+1<size&&keys[child+1]<keys[child])child++
      if(keys[child]>=f)break
      keys[c]=keys[child];ids[c]=ids[child];c=child
    }
    keys[c]=f;ids[c]=i
    return root
  }
  // Extra cost of entering a tile, or -1 when a unit makes it impassable.
  function toll(i,x,y){
    const u=layer[i]
    if(!u||u===e||ignore)return 0
    const close=Math.max(Math.abs(x-e.x),Math.abs(y-e.y))<=NEAR
    if(underway(u))return close?12:0
    if(idle(u)&&allied(s,u.owner,e.owner))return 45
    return close?-1:20
  }
  let best=start,closest=Infinity
  cost[start]=0;seen[start]=run;dir[start]=-1
  push(start,0)
  while(size){
    const i=pop()
    if(done[i]===run)continue
    done[i]=run
    const x=i%n,y=(i-x)/n
    const d=Math.max(0,tx-x,x-tx-w,ty-y,y-ty-w)
    if(d<closest){closest=d;best=i}
    if(d<=range)break
    for(let a=0;a<8;a++){
      const u=x+stepX[a],v=y+stepY[a]
      if(u<0||v<0||u>=n||v>=n)continue
      const j=v*n+u
      if(done[j]===run||!pass(s,j,domain,true))continue
      if(a>3&&domain!=='air'&&!(pass(s,y*n+u,domain,true)&&pass(s,v*n+x,domain,true)))continue
      const extra=toll(j,u,v)
      if(extra<0)continue
      // A small charge for each turn keeps marching lines straight.
      const g=cost[i]+(a>3?14:10)+extra+(dir[i]>=0&&dir[i]!==a?1:0)
      if(seen[j]===run&&g>=cost[j])continue
      cost[j]=g;parent[j]=i;dir[j]=a;seen[j]=run
      const hx=Math.max(0,tx-range-u,u-tx-w-range)
      const hy=Math.max(0,ty-range-v,v-ty-w-range)
      push(j,g+1.001*(10*Math.max(hx,hy)+4*Math.min(hx,hy)))
    }
  }
  const out=[]
  while(best!==start){out.push(best);best=parent[best]}
  return out.reverse()
}
