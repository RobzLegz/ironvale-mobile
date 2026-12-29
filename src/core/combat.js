import {defs,TICK} from './data.js'
import {get,near,distance,area,allied} from './grid.js'
import {rand,visible} from './world.js'
import {walk,face,order} from './economy.js'
export function stats(s,e){
  const d=defs[e.kind],u=s.players[e.owner].done
  let damage=d.damage,armor=d.armor
  if(d.domain==='land'&&u.includes('mail'))armor+=2
  if(d.range===1&&u.includes('blade'))damage+=4
  if(e.kind==='archer'&&u.includes('bow'))damage+=5
  if(e.kind==='siege'&&u.includes('payload'))damage+=18
  if(d.domain==='sea'&&damage&&u.includes('navy'))damage+=10
  if(e.ward>s.time)armor+=7
  if(e.fury>s.time)damage+=10
  return {damage,armor}
}
export const rollDamage=(s,power,armor)=>Math.max(1,power+Math.floor(rand(s)*5)-2-armor)
export function hit(s,e,power,emit,magic=false){
  if(e.hp<=0)return
  e.hp-=magic?power:rollDamage(s,power,stats(s,e).armor)
  e.flash=s.time+2
  if(e.owner===0&&s.time>=(s.alarm||0)){
    emit(e,'alarm','Under attack!  Space to locate')
    s.alarm=s.time+TICK*12;s.alert={x:e.x,y:e.y}
  }
}
export function cast(s,e,k,pos,emit){
  const p=s.players[e.owner]
  if(e.kind!=='mage'||!p.done.includes(k))return 'Research this spell first'
  const buff=k==='spell',cost=buff?35:55
  if(e.cast)return 'Spell cooling down'
  if(e.mana<cost)return 'Not enough mana'
  if(distance(e,pos)>7)return 'Cast within seven tiles'
  e.mana-=cost;e.cast=8*TICK;e.swing=6;face(e,pos)
  near(s,pos,2,b=>{
    if(defs[b.kind].building)return
    if(buff&&allied(s,b.owner,e.owner))b[p.faction?'fury':'ward']=s.time+18*TICK
    if(!buff&&!allied(s,b.owner,e.owner)){
      hit(s,b,p.faction?32:46,emit,true)
      b[p.faction?'burn':'slow']=s.time+6*TICK
    }
  })
  emit(e,'magic')
  s.effects.push({x:pos.x,y:pos.y,type:buff?'bless':p.faction?'fire':'ice',life:12})
  return ''
}
const canHit=(d,t)=>defs[t.kind].domain!=='air'||d.antiAir
function acquire(s,e,d){
  let best,score=Infinity
  const radius=d.building||e.order?.type==='hold'?d.range:d.sight
  near(s,e,radius,t=>{
    if(allied(s,t.owner,e.owner)||t.hp<=0||!canHit(d,t)||!visible(s,e.owner,t))return
    const v=distance(e,t)+(defs[t.kind].damage?0:3)
    if(v<score){score=v;best=t}
  })
  return best
}
const middle=e=>({x:e.x+area(e)/2,y:e.y+area(e)/2})
export function engage(s,e,emit){
  const d=defs[e.kind],o=e.order
  if(!d.damage||e.kind==='worker'&&!['attack','hold','march','patrol'].includes(o?.type))return false
  let t=get(s,o?.type==='attack'?o.id:e.target)
  if(t&&(t.hp<=0||!canHit(d,t)||!visible(s,e.owner,t)||o?.type!=='attack'&&distance(e,t)>d.sight))t=null
  if(o?.type==='attack'&&!t){order(e,null);return false}
  if(!t&&(s.time+e.id)%5===0)t=acquire(s,e,d)
  if(!t){e.target=0;return false}
  // Idle troops remember their post, chase a little way and then walk back.
  if(!o&&!d.building){
    e.post??={x:e.x,y:e.y}
    if(distance(e.post,t)>d.sight+d.range+1){e.target=0;return false}
  }
  e.target=t.id
  if(distance(e,t)>d.range){
    if(d.building||o?.type==='hold'){e.target=0;return false}
    walk(s,e,t,d.range)
  }else if(!e.cool){
    face(e,t);e.swing=5;e.cool=Math.round(d.cooldown*TICK)
    const damage=stats(s,e).damage
    if(d.range===1){hit(s,t,damage,emit);emit(e,'strike')}
    else{
      const duration=Math.ceil(distance(e,t)*1.4)
      s.shots.push({from:middle(e),to:middle(t),id:t.id,owner:e.owner,damage,blast:d.blast||0,kind:e.kind,left:duration,duration})
      emit(e,'bow')
    }
  }
  return true
}
export function missiles(s,emit){
  s.shots=s.shots.filter(a=>{
    if(--a.left>0)return true
    const t=get(s,a.id)
    if(a.blast){
      const pos={x:Math.floor(a.to.x),y:Math.floor(a.to.y)}
      near(s,pos,Math.floor(a.blast),b=>{
        if(!allied(s,b.owner,a.owner)&&defs[b.kind].domain!=='air')hit(s,b,b===t?a.damage:Math.floor(a.damage/2),emit)
      })
      s.effects.push({...pos,type:'boom',life:9})
    }else if(t)hit(s,t,a.damage,emit)
    return false
  })
}
