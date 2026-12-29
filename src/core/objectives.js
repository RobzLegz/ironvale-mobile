import {defs,missions,TICK,BABY} from './data.js'
import {area,index,get,vacant} from './grid.js'
import {spawn,paint,message} from './world.js'

function inside([x,y],e){
  return e.x>=x&&e.y>=y&&e.x+area(e)<=x+7&&e.y+area(e)<=y+7
}
function holds(s,site,kind){
  return s.entities.some(e=>!e.owner&&e.kind===kind&&!e.build&&inside(site,e))
}
const firstBell=s=>(s.opts.difficulty===BABY?300:60)*TICK
const waves=[
  ['sword','sword','archer'],
  ['guard','sword','archer','archer'],
  ['knight','guard','archer','sword','siege']
]
function ringBell(s){
  const elapsed=s.time-firstBell(s)
  if(elapsed<0||elapsed%(60*TICK))return
  const n=elapsed/(60*TICK),temple=s.entities.find(e=>e.landmark==='protect')
  if(!waves[n]||!temple)return
  const troops=s.opts.difficulty===BABY?waves[n].slice(0,-1):waves[n]
  troops.forEach((kind,i)=>{
    const east=n===0||n===2&&i%2===0
    const pos=vacant(s,east?{x:38,y:12}:{x:12,y:38},'land',12)
    if(!pos)return
    const raider=spawn(s,1,kind,pos.x,pos.y)
    raider.landmark='destroy'
    raider.order={type:'march',x:temple.x,y:temple.y}
  })
  message(s,['First bell · Raiders from the east','Second bell · Raiders from the south','Final bell · Both roads under attack'][n])
}

// Only the simulation advances objectives that remember previous ticks.
export function advanceObjective(s){
  const mission=missions[s.opts.mission]
  if(!mission)return
  if(mission.objective==='bells')ringBell(s)
  else if(mission.objective==='lock'){
    if(s.map[index(s,32,26)]===4&&!s.entities.some(e=>e.landmark==='destroy')){
      for(let x=32;x<36;x++)for(let y=26;y<31;y++)paint(s,x,y,2)
      message(s,'The lock is open · Sail two Longships east')
    }
  }else if(mission.objective==='ransom'&&!s.ransomed&&s.players[0].bank[0]>=1200){
    const rider=s.entities.find(e=>!e.owner&&e.kind==='knight'&&inside(mission.sites[0],e))
    const pos=rider&&vacant(s,rider,'land')
    if(pos){
      s.players[0].bank[0]-=1200
      s.ransomed=true
      const mage=spawn(s,0,'mage',pos.x,pos.y)
      mage.landmark='escort'
      mage.order={type:'hold'}
      message(s,'Ransom paid · Bring the Runekeeper home')
    }
  }else if(mission.objective==='fords'){
    s.fortified=mission.sites.every(site=>holds(s,site,'tower'))?s.fortified+1:0
  }else if(mission.objective==='beacons'){
    const wyrm=s.entities.find(e=>e.landmark==='escort')
    if(wyrm)mission.sites.forEach((site,i)=>{if(inside(site,wyrm))s.lit[i]=true})
  }
}

// Objectives are evaluated from live entities, terrain exploration and the clock.
// An original target keeps its landmark flag across saves. Replacements never get it.
export function objectiveStatus(s){
  const mission=missions[s.opts.mission]
  if(!mission?.objective)return
  const {objective,sites}=mission,p=s.players[0],markers=[]
  const result=(hint,won,lost=false)=>({hint,markers,result:lost?'Defeat':won?'Victory':''})
  const show=e=>markers.push({x:e.x,y:e.y,size:area(e),friendly:e.landmark!=='destroy'})
  const zone=([x,y])=>markers.push({x,y,size:7})
  if(mission.frontier){
    const count=(kind,site)=>s.entities.filter(e=>!e.owner&&e.kind===kind&&!e.build&&(!site||inside(site,e))).length
    const targets=s.entities.filter(e=>e.landmark==='destroy')
    const left=targets.length
    targets.forEach(show)
    const ally=s.entities.find(e=>e.landmark==='escort'||e.landmark==='protect')
    if(ally)show(ally)
    switch(objective){
      case 'lumber':{
        const needed=sites.filter(site=>!holds(s,site,'mill'))
        needed.forEach(zone)
        return result('Sawmills '+(2-needed.length)+'/2 · Lumber '+p.bank[1]+'/900',!needed.length&&p.bank[1]>=900)
      }
      case 'pines':{
        const trees=mission.trees.filter(([x,y])=>s.map[index(s,x,y)]===3)
        for(const [x,y] of trees)markers.push({x,y,size:1})
        if(!trees.length)zone(sites[0])
        return result(trees.length?'Fell the marked pines · '+trees.length+' left':'Bring a Steward to the clearing',!trees.length&&holds(s,sites[0],'worker'))
      }
      case 'bows':{
        const guards=sites.map(site=>count('archer',site)),ready=p.done.includes('bow')
        sites.forEach(zone)
        return result('Longbows · East '+guards[0]+'/2 · South '+guards[1]+'/2 · '+(ready?'Bodkin tips ready':'Research Bodkin tips'),ready&&guards.every(n=>n>=2))
      }
      case 'oak':{
        const hall=holds(s,sites[0],'hall')
        if(!hall)zone(sites[0])
        return result('Timber Yards left '+left+' · '+(hall?'Island settled':'Build the island hall'),hall&&!left)
      }
      case 'springs':{
        const rigs=count('platform'),works=count('refinery')
        return result('Tar Rigs '+rigs+'/2 · '+(works?'Tar Works ready':'Build Tar Works')+' · Oil '+p.bank[2]+'/540',rigs>=2&&works&&p.bank[2]>=540)
      }
      case 'razeRigs':{
        const limit=(s.opts.difficulty===BABY?600:300)*TICK
        const seconds=Math.max(0,Math.ceil((limit-s.time)/TICK))
        return result('Oil Rigs left '+left+' · Convoy in '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'),!left,s.time>=limit)
      }
      case 'lock':{
        if(left)return result('Destroy the lock towers · '+left+' left',false)
        zone(sites[0])
        const ships=count('ship',sites[0])
        return result('Longships in the basin '+ships+'/2',ships>=2)
      }
      case 'flagship':
        return result('Foundries left '+left+' · Protect the Ravager',!left,!ally)
      case 'engines':
        return result('Skull Tossers left '+left+' · Protect the Town Hall',!left,!get(s,p.home))
      case 'ransom':
        if(!s.ransomed){
          zone(sites[0])
          return result('Bring a Lancer to the exchange · Gold '+p.bank[0]+'/1200',false)
        }
        zone(sites[1])
        return result('Escort the freed Runekeeper to camp',ally&&inside(sites[1],ally),!ally)
      case 'bells':{
        const elapsed=s.time-firstBell(s)
        const wave=Math.min(waves.length,Math.max(0,1+Math.floor(elapsed/(60*TICK))))
        const next=wave<waves.length?' · Next bell in '+Math.ceil((wave*60*TICK-elapsed)/TICK)+'s':''
        return result('Defend the Sanctuary · Waves '+wave+'/3 · Raiders '+left+next,wave===waves.length&&!left,!ally)
      }
      case 'highgate':
        zone(sites[0])
        return result('Camps and halls left '+left+' · Escort the Runekeeper to Highgate',!left&&ally&&inside(sites[0],ally),!ally)
    }
  }
  if(['restore','brood','barges'].includes(objective)){
    const allies=s.entities.filter(e=>e.landmark==='protect')
    allies.forEach(show)
    if(objective==='restore'){
      const hp=allies.reduce((n,e)=>n+e.hp,0),full=2*defs.smith.hp
      return result('Repair both Forges · '+Math.floor(hp)+' / '+full+' HP',hp>=full,allies.length<2)
    }
    if(objective==='barges'){
      zone(sites[0])
      const safe=allies.filter(e=>inside(sites[0],e)).length
      return result('Bring both Oil Barges home · '+safe+'/2 in the bay',safe===2,allies.length<2)
    }
    const nest=s.entities.some(e=>!e.owner&&e.kind==='roost'&&!e.build)
    const count=s.entities.filter(e=>!e.owner&&e.kind==='drake').length
    return result('Protect the Totem · '+(nest?'Nest ready':'Build a Nest')+' · Fire Wyrms '+count+'/2',nest&&count>=2,!allies.length)
  }
  if(objective==='muster'){
    zone(sites[0])
    const count=s.entities.filter(e=>!e.owner&&e.kind==='guard'&&inside(sites[0],e)).length
    const tech=['blade','mail'].filter(k=>p.done.includes(k)).length
    return result('Ironhides in square '+count+'/4 · Forge upgrades '+tech+'/2',count>=4&&tech===2)
  }
  if(objective==='fords'){
    sites.forEach(zone)
    const count=sites.filter(site=>holds(s,site,'tower')).length
    return result('Fords fortified '+count+'/2 · Hold both for '+(60-Math.floor(s.fortified/TICK))+'s',s.fortified>=60*TICK)
  }
  if(objective==='beacons'){
    const wyrm=s.entities.find(e=>e.landmark==='escort')
    if(wyrm)show(wyrm)
    sites.forEach((site,i)=>{if(!s.lit[i])zone(site)})
    const count=s.lit.filter(Boolean).length
    return result('Fly the blue Fire Wyrm to the fires · '+count+'/'+sites.length+' lit',count===sites.length,!wyrm)
  }
  if(objective==='fleet'){
    const ships=s.entities.filter(e=>!e.owner&&e.kind==='ship').length
    return result('Corsairs '+ships+'/2 · Oil reserve '+p.bank[2]+'/480',ships>=2&&p.bank[2]>=480)
  }
  if(sites){
    const escort=s.entities.find(e=>e.landmark==='escort')
    let done=0
    for(const site of sites){
      const [x,y]=site
      const complete=objective==='survey'?p.vision[index(s,x+3,y+3)]:
        objective==='escort'?escort&&inside(site,escort):holds(s,site,'hall')
      if(complete)done++
      else zone(site)
    }
    if(objective==='escort'){
      if(escort)show(escort)
      return result('Escort the Hexbinder to the northeast square',done===1,!escort)
    }
    if(objective==='survey'){
      const magic=p.done.includes('storm')
      return result('Rings charted '+done+'/'+sites.length+' · Frostfall '+(magic?'ready':'needed'),done===sites.length&&magic)
    }
    return result('Clan Halls inside gold squares '+done+'/'+sites.length,done===sites.length)
  }
  let protectedBuilding=0,remaining=0
  for(const e of s.entities)if(e.landmark){
    if(e.landmark==='protect')protectedBuilding++
    else remaining++
    show(e)
  }
  if(objective==='vigil'){
    const seconds=Math.max(0,420-Math.floor(s.time/TICK))
    return result('Defend the Astral Spire · '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')+' left',!seconds,!protectedBuilding)
  }
  const target={batteries:'Island towers',ports:'Wharves',halls:'Town Halls',totems:'Spirit Totems',
    works:'Workshops',admirals:'Wharves and Ravagers',aeries:'Aeries'}[objective]
  const protect={ports:'your shipyard',works:'both Forges',aeries:'your Wyrm Nest'}[objective]
  const lost=protect&&protectedBuilding<(objective==='works'?2:1)
  return result(target+' left '+remaining+(protect?' · Protect '+protect:''),!remaining,lost)
}
