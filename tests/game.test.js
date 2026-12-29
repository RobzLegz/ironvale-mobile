import test from 'node:test'
import assert from 'node:assert/strict'
import {missions,TICK,defs,tech,DOOR_STEPS,BABY} from '../src/core/data.js'
import {index,get,grid,distance,path,point,pass,squares} from '../src/core/grid.js'
import {create,spawn,remove,paint,visible,reveal,knownTerrain} from '../src/core/world.js'
import {construct,order,placement,food,check,enqueue,cancel,gather,deposit} from '../src/core/economy.js'
import {stats,rollDamage,cast} from '../src/core/combat.js'
import {decode,encode,write} from '../src/core/storage.js'
import {tick,outcome} from '../src/core/sim.js'

function match(opts={}){
  const s=create({seed:236,fog:false,...opts})
  s.players[1].ai.next=100000
  return s
}
const run=(s,n)=>{for(let i=0;i<n;i++)tick(s)}
const worker=s=>s.entities[1]
const clear=(s,x,y,w,h)=>{for(let a=x;a<x+w;a++)for(let b=y;b<y+h;b++)paint(s,a,b,0)}
test('unit records have valid production links and complete statistics',()=>{
  for(const [k,d] of Object.entries(defs)){
    if(d.building)continue
    for(const prop of ['hp','damage','armor','speed','cooldown','sight','range','time','food'])assert.ok(Number.isFinite(d[prop]),k+' '+prop)
    assert.ok(defs[d.from].commands.includes(k))
    assert.ok(d.req.every(c=>defs[c]||tech[c]))
  }
})
test('purchase and cancellation reserve and refund resources and food atomically',()=>{
  const s=match(),p=s.players[0],hall=s.entities[0]
  assert.equal(enqueue(s,hall,'worker'),'')
  assert.deepEqual(p.bank,[785,450,0]);assert.deepEqual(food(s,p),[6,12])
  cancel(hall,p);assert.deepEqual(p.bank,[850,450,0])
  p.bank[0]=0
  assert.match(enqueue(s,hall,'worker'),/gold/)
  assert.equal(hall.queue.length,0)
  p.bank[0]=500
  for(let i=0;i<7;i++)spawn(s,0,'worker',i,1)
  assert.match(enqueue(s,hall,'worker'),/farm/)
})
test('a worker sent into dense woods harvests the reachable forest edge',()=>{
  const s=match(),e=worker(s)
  clear(s,3,10,6,7)
  for(let y=12;y<=14;y++)for(let x=5;x<=7;x++)paint(s,x,y,3)
  gather(s,e,{x:6,y:13})
  run(s,120)
  assert.ok(s.players[0].bank[1]>450)
  assert.equal(s.stock[index(s,6,13)],180)
  assert.ok(s.stock[index(s,7,13)]<180)
})
test('a worker cuts the near side of a grove instead of circling the campaign lake',()=>{
  const s=match({mission:0}),e=s.entities[3],tree={x:17,y:8}
  assert.ok(path(s,e,tree,1).length>50)
  gather(s,e,tree)
  run(s,30)
  assert.equal(e.order.t,3)
  assert.equal(e.order.x,15)
  assert.ok(e.work>0)
})
test('finite mine pays only when cargo physically reaches a store',()=>{
  const s=match(),e=worker(s),p=s.players[0]
  const pos=deposit(s,e,6),i=index(s,pos.x,pos.y)
  s.stock[i]=43
  assert.equal(gather(s,e,pos),'')
  for(let n=0;n<100&&!e.cargo;n++)tick(s)
  assert.equal(e.cargo.n,43);assert.equal(p.bank[0],850)
  assert.equal(s.map[i],9);assert.equal(s.stock[i],0)
  for(let n=0;n<50&&!e.delivery;n++)tick(s)
  assert.equal(e.delivery.ticks,0);assert.equal(p.bank[0],850)
  run(s,DOOR_STEPS);assert.equal(p.bank[0],893)
})
test('lumber harvest repeats, changes terrain and stops when ordered',()=>{
  const s=match(),e=worker(s),pos=deposit(s,e,3)
  gather(s,e,pos);run(s,420)
  assert.equal(s.map[index(s,pos.x,pos.y)],8)
  assert.ok(s.players[0].bank[1]>=630)
  order(e,null);const v=s.players[0].bank[1];run(s,90)
  assert.equal(s.players[0].bank[1],v)
})
test('builder enforces footprints, invalid terrain, prerequisites and timed completion',()=>{
  const s=match(),p=s.players[0],e=worker(s)
  assert.ok(placement(s,p,'farm',11,11))
  assert.ok(placement(s,p,'farm',-1,0))
  assert.ok(placement(s,p,'farm',32,32))
  assert.ok(placement(s,p,'dock',6,8))
  assert.ok(construct(s,e,'stable',6,8))
  assert.deepEqual(p.bank,[850,450,0])
  assert.equal(construct(s,e,'farm',6,8),'')
  const farm=s.entities.at(-1)
  assert.equal(food(s,p)[1],12);assert.equal(farm.hp,10)
  assert.equal(pass(s,index(s,7,9),'land'),false)
  run(s,200);assert.equal(farm.build,0);assert.equal(food(s,p)[1],20)
  farm.hp-=20;order(e,{type:'repair',id:farm.id});run(s,16)
  assert.equal(farm.hp,defs.farm.hp);assert.equal(p.bank[1],403)
})
test('A* goes around solid cells, prevents diagonal shortcuts and replans for a moving obstruction',()=>{
  const s=match(),e=worker(s),to={x:4,y:16}
  clear(s,3,11,6,8)
  paint(s,8,13,4);paint(s,9,14,3)
  const r=path(s,e,to)
  assert.ok(r.length>0);assert.notEqual(r[0],index(s,8,14))
  assert.deepEqual(point(s,r.at(-1)),to)
  order(e,{type:'move',...to});tick(s)
  const j=e.route[0],b=spawn(s,0,'worker',j%s.n,Math.floor(j/s.n))
  for(let i=0;i<100;i++){tick(s);assert.notEqual(distance(b,e),0)}
  assert.equal(distance(e,to),0);assert.equal(grid(s).land[j],b)
})
test('naval, air and ground movement obey independent collision layers',()=>{
  const s=match(),i=index(s,32,32)
  assert.equal(pass(s,i,'land'),false);assert.ok(pass(s,i,'sea'))
  spawn(s,0,'tanker',32,32)
  assert.ok(pass(s,i,'air'));assert.equal(pass(s,i,'sea'),false)
  spawn(s,1,'drake',32,32);assert.equal(pass(s,i,'air'),false)
  assert.ok(!pass(s,index(s,10,10),'sea'))
})
test('a tanker constructs a rig on a deposit and carries oil to a shipyard',()=>{
  const s=match(),p=s.players[0]
  spawn(s,0,'dock',26,29)
  const t=spawn(s,0,'tanker',30,30)
  assert.ok(construct(s,t,'platform',31,30))
  paint(s,32,30,7)
  assert.equal(construct(s,t,'platform',32,30),'')
  run(s,210);assert.ok(p.bank[2]>=60)
  assert.ok(s.stock[index(s,32,30)]<12000)
})
test('armor mitigates randomized damage and attacks launch real projectiles',()=>{
  const s=match(),copy=match()
  assert.equal(rollDamage(s,15,1)-rollDamage(copy,15,5),4)
  assert.equal(rollDamage(s,1,50),1)
  const shooter=spawn(s,0,'archer',6,7),enemy=spawn(s,1,'worker',10,7)
  order(shooter,{type:'attack',id:enemy.id});tick(s)
  assert.equal(s.shots.length,1);assert.equal(enemy.hp,52)
  run(s,7);assert.ok(enemy.hp<52);run(s,120);assert.equal(get(s,enemy.id),undefined)
})
test('technology prerequisites, duplicate prevention and retroactive bonuses',()=>{
  const s=match(),p=s.players[0],hall=s.entities[0],sword=s.entities[4]
  assert.match(check(s,p,'tier2'),/Barracks/)
  const barracks=spawn(s,0,'barracks',5,7)
  spawn(s,0,'mill',13,7)
  const smith=spawn(s,0,'smith',8,7)
  assert.equal(enqueue(s,hall,'tier2'),'')
  assert.ok(enqueue(s,hall,'tier2'))
  assert.match(enqueue(s,barracks,'guard'),/Keep/)
  assert.equal(enqueue(s,smith,'blade'),'');run(s,TICK*22)
  assert.equal(stats(s,sword).damage,16)
  assert.equal(stats(s,spawn(s,0,'sword',5,10)).damage,16)
  assert.equal(enqueue(s,barracks,'guard'),'')
})
test('spell research, cooldown, mana and status effects differ between factions',()=>{
  for(const faction of [0,1]){
    const s=match({faction}),e=spawn(s,0,'mage',9,7)
    assert.ok(cast(s,e,'spell',e,()=>{}))
    s.players[0].done.push('spell','storm')
    assert.equal(cast(s,e,'spell',e,()=>{}),'')
    assert.equal(e.mana,45);assert.ok(e[faction?'fury':'ward'])
    assert.ok(cast(s,e,'spell',e,()=>{}))
    run(s,100)
    const t=spawn(s,1,'worker',7,7)
    assert.equal(cast(s,e,'storm',t,()=>{}),'')
    assert.ok(t[faction?'burn':'slow'])
  }
})
test('explored terrain and new enemies stay live after the scout leaves',()=>{
  const s=match({fog:true}),[p,rival]=s.players,i=index(s,32,32)
  assert.equal(knownTerrain(s,p,i),undefined)
  const scout=spawn(s,0,'scout',32,32)
  reveal(s)
  assert.equal(knownTerrain(s,p,i),2)
  assert.equal(knownTerrain(s,rival,i),undefined)
  remove(s,scout)
  run(s,12)
  assert.equal(p.vision[i],2)
  paint(s,32,32,0)
  assert.equal(knownTerrain(s,p,i),0)
  assert.equal(knownTerrain(s,rival,i),undefined)
  const enemy=spawn(s,1,'worker',32,32)
  assert.ok(visible(s,0,enemy))
  const building=spawn(s,1,'farm',33,32)
  run(s,12)
  assert.ok(visible(s,0,building))
  assert.ok(!visible(s,0,get(s,rival.home)))
  const copy=decode(encode(s))
  assert.ok(visible(copy,0,get(copy,enemy.id)))
  assert.equal(knownTerrain(copy,copy.players[0],i),0)
})
test('legacy saves restore dimmed tiles using live terrain and leave unknown tiles hidden',()=>{
  const s=match({fog:true}),i=index(s,32,32)
  for(const p of s.players)p.memory=Array(s.map.length).fill(0)
  s.players[0].vision[i]=1
  const copy=decode(encode(s)),[p,rival]=copy.players
  assert.equal(p.vision[i],2)
  assert.equal(knownTerrain(copy,p,i),2)
  assert.equal(knownTerrain(copy,rival,i),undefined)
  assert.ok(visible(copy,0,spawn(copy,1,'scout',32,32)))
})
test('saved and uninterrupted games remain identical with active AI, construction, orders and research',()=>{
  const s=create({seed:534,difficulty:2})
  gather(s,worker(s),deposit(s,worker(s),6))
  construct(s,s.entities[2],'farm',6,8)
  const mill=spawn(s,0,'mill',13,7);enqueue(s,mill,'bow')
  s.camera.x=42;s.groups[3]=[2,3]
  run(s,77)
  const copy=decode(encode(s))
  assert.equal(encode(s),encode(copy))
  run(s,1300);run(copy,1300);assert.ok(encode(copy)===encode(s))
})
test('invalid or corrupt saves are rejected, and storage failures are reported',()=>{
  assert.throws(()=>decode('bad'))
  assert.throws(()=>decode('{"version":99}'))
  const s=match();s.entities[1].kind='missing'
  assert.throws(()=>decode(encode(s)))
  const storage=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{setItem(){throw Error('Quota exceeded')}}})
  try{assert.equal(write('slot',s),false)}finally{
    if(storage)Object.defineProperty(globalThis,'localStorage',storage)
    else delete globalThis.localStorage
  }
})
for(const [name,difficulty,delay] of [['Normal',1,1.5],['Easy',0,2],['Baby',BABY,5]]){
  test(name+' slows only computer production, research and harvests',()=>{
    const s=match({difficulty})
    for(const p of s.players){
      const hall=get(s,p.home),w=s.entities.find(e=>e.owner===p.id&&e.kind==='worker')
      assert.equal(enqueue(s,hall,'worker'),'')
      assert.equal(enqueue(s,spawn(s,p.id,'smith',hall.x-4,hall.y),'blade'),'')
      assert.equal(gather(s,w,deposit(s,w,6)),'')
    }
    run(s,defs.worker.time*TICK)
    const [player,enemy]=s.players
    assert.equal(get(s,player.home).queue.length,0)
    assert.equal(get(s,enemy.home).queue[0].left,defs.worker.time*TICK-Math.floor(s.time/delay))
    run(s,tech.blade.time*TICK-s.time)
    assert.deepEqual(player.done,['blade'])
    assert.deepEqual(enemy.done,[])
    const income=p=>p.bank[0]-(850-defs.worker.cost[0]-tech.blade.cost[0])
    assert.ok(income(player)>=60)
    assert.ok(income(enemy)>0)
    assert.equal(income(enemy),income(player)/delay)
    run(s,tech.blade.time*TICK*delay-s.time)
    assert.deepEqual(enemy.done,['blade'])
  })
}
for(const [name,difficulty,first,interval] of [['Normal',1,180,120],['Easy',0,300,180]]){
  test(name+' waits '+first+' seconds to scout or raid and spaces raids '+interval+' seconds apart',()=>{
    const s=create({difficulty,seed:8392})
    const ai=s.players[1].ai
    run(s,first*TICK-1)
    assert.equal(ai.scout,0)
    assert.equal(ai.raid,0)
    for(let i=0;i<6*TICK&&!ai.raid;i++)tick(s)
    assert.ok(ai.scout>s.time)
    assert.equal(ai.raid,s.time+interval*TICK)
  })
}
test('Baby rivals build slowly, resume from saves and delay their first raid',()=>{
  const s=create({difficulty:BABY,opponents:2,size:48})
  run(s,60*TICK)
  for(const p of s.players.slice(1)){
    const barracks=s.entities.find(e=>e.owner===p.id&&e.kind==='barracks')
    assert.ok(barracks.build>0&&barracks.build<defs.barracks.time*TICK)
  }
  const copy=decode(encode(s))
  run(s,30*TICK);run(copy,30*TICK)
  assert.ok(encode(s)===encode(copy))
  assert.ok(s.entities.filter(e=>e.kind==='barracks').every(b=>!b.build))
  run(s,(900-90)*TICK-1)
  for(const p of s.players.slice(1)){
    assert.equal(p.ai.raid,0)
    assert.equal(p.ai.scout,0)
  }
  run(s,15*TICK)
  for(const p of s.players.slice(1))assert.ok(p.ai.raid>s.time)
})
test('Baby leaves one late raid in the six-minute survival mission',()=>{
  const s=create({mission:1,difficulty:BABY})
  run(s,300*TICK-1)
  assert.equal(s.players[1].ai.raid,0)
  run(s,15*TICK)
  assert.ok(s.players[1].ai.raid>360*TICK)
})
test('eight players can develop independently on the largest map',()=>{
  const s=create({size:128,opponents:7,seed:8392})
  run(s,120*TICK)
  for(const p of s.players.slice(1)){
    const own=s.entities.filter(e=>e.owner===p.id)
    assert.ok(own.some(e=>e.kind==='barracks'&&!e.build))
    assert.ok(own.filter(e=>e.kind==='worker').length>3)
    assert.ok(p.bank.every(n=>n>=0))
    assert.ok(p.done.length)
  }
  decode(encode(s))
})
test('campaign goals differ and the original winter hall is irreplaceable',()=>{
  const a=create({mission:0})
  spawn(a,0,'farm',3,3);spawn(a,0,'farm',6,3);spawn(a,0,'barracks',12,3)
  assert.equal(outcome(a),'Victory')
  const b=create({mission:1});b.time=TICK*360;assert.equal(outcome(b),'Victory')
  spawn(b,0,'hall',4,5);remove(b,b.entities[0]);assert.equal(outcome(b),'Defeat')
  const c=create({mission:2})
  assert.equal(c.players.length,3);assert.equal(c.players[0].faction,1)
})
test('underground save restores the worker, exit reservation and exactly one first load',()=>{
  const s=match(),e=worker(s),pos=deposit(s,e,6)
  gather(s,e,pos)
  for(let i=0;i<100&&!e.mine;i++)tick(s)
  assert.ok(e.mine&&!e.mine.leaving)
  const copy=decode(encode(s))
  assert.equal(grid(copy).land[index(s,pos.x,pos.y)],undefined)
  for(let i=0;i<100&&s.players[0].bank[0]===850;i++){tick(s);tick(copy)}
  assert.equal(copy.players[0].bank[0],910)
  assert.ok(encode(s)===encode(copy))
})
test('every campaign and spawn layout starts with distinct, walkable footprints',()=>{
  const presets=missions.map(({id})=>({mission:id}))
  for(const size of [48,64,96,128])for(const seed of [0,100,1345,98767])presets.push({size,seed,opponents:7})
  for(const options of presets){
    const s=create(options)
    decode(encode(s))
    for(const e of s.entities){
      const d=defs[e.kind],tiles=[]
      squares(s,e,i=>tiles.push(s.map[i]))
      if(d.coast)assert.ok(tiles.includes(2)&&tiles.some(t=>t<=1))
      else if(d.domain!=='air')assert.ok(tiles.every(t=>d.domain==='sea'?t===2||t===7:t<=1))
    }
  }
})
