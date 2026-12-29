// Ported from Ironvale's render.js. The battlefield draws through the Canvas
// 2D adapter into an SkPicture. Changes from the browser version: the view is
// a plain object sized by the game screen, static terrain is cached in 8x8
// tile chunks, as is the soft edge of explored ground, harvest targeting uses tiles instead of sprite masks, and the
// minimap lives in minimap.js.
import {PixelRatio} from 'react-native'
import {Skia} from '@shopify/react-native-skia'
import {TILE,colors,defs,MINE_STEPS,DOOR_STEPS,TICK,CHOP_HIT,FALLEN,RUBBLE} from '../core/data.js'
import {area,get,index,squares,allied} from '../core/grid.js'
import {visible,knownTerrain,selected} from '../core/world.js'
import {ground,feature,sprite,puppet,canvas,chopping} from './art.js'
import {placement,obstacle} from '../core/economy.js'
import {Context2D} from './canvas2d.js'
// World pixels visible on screen. The screen is view size times zoom points.
export const view={width:0,height:0,zoom:1}
let g
export function resize(width,height,zoom,s,anchor={x:.5,y:.5}){
  const w=view.width,h=view.height
  view.zoom=zoom;view.width=width/zoom;view.height=height/zoom
  if(s&&w){
    // Keep the same world point under the fingers (or viewport center).
    s.camera.x+=(w-view.width)*anchor.x
    s.camera.y+=(h-view.height)*anchor.y
    clamp(s)
  }
}
export function clamp(s){
  const c=s.camera
  c.x=Math.max(0,Math.min(s.n*TILE-view.width,c.x))
  c.y=Math.max(0,Math.min(s.n*TILE-view.height,c.y))
}
export function center(s,e){
  s.camera={x:(e.x+area(e)/2)*TILE-view.width/2,y:(e.y+area(e)/2)*TILE-view.height/2};clamp(s)
}
function rect(color,x,y,w,h){g.fillStyle=color;g.fillRect(Math.floor(x),Math.floor(y),w,h)}
function frame(color,x,y,w,h){g.strokeStyle=color;g.strokeRect(Math.floor(x)+.5,Math.floor(y)+.5,w-1,h-1)}
function bar(x,y,w,q,color){
  rect('#120f0a',x,y,w,5);rect(color,x+1,y+1,Math.ceil((w-2)*q),3)
}
const ring=(s,e)=>!e.owner?'#54ff5a':allied(s,0,e.owner)?'#ffe45e':'#ff6f45'
function renderMiner(s,e,time,alpha){
  const m=e.mine,outer=m.leaving?e:e.prev
  const depth=(m.ticks+(m.leaving?-alpha:alpha))/MINE_STEPS
  const x=m.x*TILE+16,y=m.y*TILE
  if(depth>=1){
    // A pair of pick strikes lights up the tunnel while the miner is inside.
    const t=m.ticks-MINE_STEPS+alpha
    const pulse=t<5?t:t-5
    if(!m.leaving&&pulse<3){
      g.save()
      g.globalAlpha=1-pulse/3
      rect('#ff990044',x-5,y+11,11,10)
      for(let j=-1;j<=1;j++)rect('#ffdb7b',x+j*(2+pulse),y+16-2*pulse+j*j*2,2,2)
      g.restore()
    }
    return
  }
  // Line up with the rails first, then pass behind the posts and lintel.
  const dx=outer.x-m.x,dy=outer.y-m.y
  const approach=(dx||dy!==1)?Math.max(0,1-depth/.48):0
  const px=x+Math.round(dx*TILE*approach)
  const py=y+Math.round(48-48*depth+(dy-1)*TILE*approach)
  const scale=1-.6*depth
  const dir=approach>0?(dx>0?4:dx<0?0:2):6
  g.save()
  if(depth<.55){
    g.globalAlpha=1-depth/.55
    rect('#10121365',px-13,py+6,28,8)
    if(s.selected.includes(e.id)){
      frame(ring(s,e),px-16,py-16,32,32)
      bar(px-16,py-22,32,e.hp/defs.worker.hp,e.hp>defs.worker.hp*.4?'#57d94b':'#e44929')
    }
  }
  g.globalAlpha=Math.min(1,(1-depth)*2.5)
  if(depth>.55){
    g.beginPath()
    g.rect(x-6,y+7,13,17)
    g.rect(x-20,y+24,40,40)
    g.clip()
  }
  g.translate(px,py);g.scale(scale,scale)
  puppet(g,{...e,dir:m.leaving?(dir+4)%8:dir,walk:1,swing:0},s.players[e.owner].faction,time)
  g.restore()
}
function renderDelivery(s,e,time,alpha){
  const d=e.delivery,outer=d.leaving?e:e.prev,p=s.players[e.owner]
  const depth=(d.ticks+(d.leaving?-alpha:alpha))/DOOR_STEPS
  const size=area(d),mill=d.kind==='mill',castle=p.done.includes('tier2')
  const bottom=(d.y+size)*TILE
  const front=outer.y===d.y+size
  const gate=d.x*TILE+(mill?(p.faction?39:26):49)
  const sill=bottom-(mill?8:castle?7:p.faction?9:13)
  const ox=outer.x*TILE+16,oy=outer.y*TILE+16
  // If the approach is blocked, let the nearest wall occlude the worker.
  const tx=front?gate:Math.max(d.x*TILE+16,Math.min(ox,(d.x+size)*TILE-16))
  const ty=front?sill-9:Math.max(d.y*TILE+16,Math.min(oy,bottom-16))
  const px=Math.round(ox+(tx-ox)*depth),py=Math.round(oy+(ty-oy)*depth)
  const dir=Math.round(Math.atan2(ty-oy,tx-ox)*4/Math.PI)
  g.save()
  if(front&&get(s,d.id)){
    const width=mill?5:castle||p.faction?7:5
    const h=mill?10:castle||p.faction?15:11
    rect('#241512',gate-width,sill-h+2,width*2,h-2)
    rect('#100e14',gate-width+2,sill-h,width*2-4,h)
    rect('#b97734',gate-width,sill,width*2,1)
    g.beginPath()
    g.rect(gate-width,sill-h,width*2,h)
    g.rect(gate-96,sill,192,64)
    g.clip()
  }else{
    g.beginPath()
    g.rect(ox-48,oy-48,96,96)
    g.rect(d.x*TILE,d.y*TILE,size*TILE,size*TILE)
    g.clip('evenodd')
  }
  if(depth<1){
    g.globalAlpha=Math.min(1,(1-depth)*2)
    rect('#10121365',px-11,py+7,22,6)
    if(s.selected.includes(e.id))frame(ring(s,e),px-16,py-16,32,32)
    g.translate(px,py);g.scale(1-.45*depth,1-.45*depth)
    puppet(g,{...e,dir:(dir+(d.leaving?4:8))%8,walk:1,swing:0},p.faction,time)
  }
  g.restore()
}
function renderEntity(s,e,time,alpha,targets){
  if(e.mine)return renderMiner(s,e,time,alpha)
  if(e.delivery)return renderDelivery(s,e,time,alpha)
  const f=s.players[e.owner].faction,d=defs[e.kind],w=d.size*32
  let x=e.x*32,y=e.y*32
  if(e.walk){
    const a=(e.walk-alpha)/e.duration
    x+=Math.round((e.prev.x-e.x)*32*a);y+=Math.round((e.prev.y-e.y)*32*a)
  }
  // The simulation reserves a destination tile before the sprite reaches it.
  targets.push({e,x,y,w})
  const active=s.selected.includes(e.id),col=colors[e.owner]
  rect('#10121365',x+3,y+w*.70,w-4,Math.round(w*.25))
  if(active)frame(ring(s,e),x,y,w,w)
  g.save()
  if(e.flash>s.time)g.filter='brightness(2)'
  if(d.building){
    const k=e.kind==='hall'&&s.players[e.owner].done.includes('tier2')?'castle':e.kind
    const a=e.build?1-e.build/(d.time*12):1
    if(e.build){
      rect('#795337',x+3,y+5,w-6,w-9)
      for(let j=6;j<w;j+=12){rect('#473025',x+j,y+6,4,w-12);rect('#d7a15a',x+j,y+6,2,w-12)}
      g.beginPath();g.rect(x,y+w*(1-a),w,w*a);g.clip()
    }
    g.drawImage(sprite(k,f,e.owner),x-2,y-5,w+4,w+6)
    if(!e.build){
      rect('#43241d',x+6,y+2,2,17)
      for(let j=0;j<12;j++){
        const yy=y+3+Math.round(Math.sin(time*.45+j*.48))
        rect(col,x+7+j,yy,1,7);rect('#ffffff8c',x+7+j,yy,1,1)
      }
      if(['works','smith','foundry','refinery','mill'].includes(k))for(let j=0;j<3;j++){
        const t=(time+j*8)%24;rect('#c0bfada0',x+w*.7+t/4,y+9-t,3+t/4,3+t/4)
      }
      if(e.hp<d.hp*.45)for(let j=0;j<9;j++)rect(j%2?'#ffc621':'#ed5334',x+9+j*3,y+w*.6,3,-5-9*Math.sin(time+j)**2)
    }
  }else{
    g.translate(x+16,y+16)
    puppet(g,e,f,time)
    for(const [status,color] of [['burn','#ff763d'],['slow','#9ffaff'],['ward','#72ebff'],['fury','#ff2454']])
      if(e[status]>s.time)for(let j=0;j<6;j++)rect(color,12*Math.cos(j+time*.15),11*Math.sin(j+time*.15),2,3)
  }
  g.restore()
  if(active||e.hp<d.hp||e.build)bar(x,y-(chopping(e)?20:6),w,e.hp/d.hp,e.hp>d.hp*.4?'#57d94b':'#e44929')
  if(e.build)bar(x,y+w,w,1-e.build/(d.time*12),'#f5b641')
  if(active&&e.rally){rect('#302119',e.rally.x*32+12,e.rally.y*32,2,26);rect(col,e.rally.x*32+14,e.rally.y*32,14,9)}
}
function effects(s,alpha){
  for(const a of s.shots){
    const t=1-(a.left-alpha)/a.duration
    const x=a.from.x+(a.to.x-a.from.x)*t,y=a.from.y+(a.to.y-a.from.y)*t
    if(s.players[0].vision[index(s,x|0,y|0)]!==2)continue
    const dx=a.to.x-a.from.x,dy=a.to.y-a.from.y
    // Heavy shot flies in an arc over a shadow. Arrows point where they fly.
    const lift=(a.blast?9:2)*Math.hypot(dx,dy)*Math.sin(Math.PI*t)
    if(a.blast)rect('#0008',x*32-3,y*32,7,4)
    g.save();g.translate(x*32,y*32-lift)
    if(a.blast){
      for(let j=3;j>0;j--)rect(['','#ffb02e','#ff6a1fbb','#7a4a3a77'][j],-dx*j*.9-3,-dy*j*.9-3+j,7-j,7-j)
      rect('#2b1a16',-4,-4,9,9);rect('#ff8a24',-3,-3,7,7);rect('#ffe58a',-2,-2,3,3)
    }else if(a.kind==='mage'){
      rect('#3a7dff66',-5,-5,11,11);rect('#61ecff',-3,-3,7,7);rect('#f0ffff',-1,-1,3,3)
    }else{
      g.rotate(Math.atan2(dy,dx))
      rect('#2b1a12',-8,-1,14,3);rect('#c58d4b',-7,0,11,1);rect('#eef2f7',4,-1,4,3);rect('#e9e2d0',-9,-1,3,1);rect('#e9e2d0',-9,1,3,1)
    }
    g.restore()
  }
  for(const a of s.effects){
    if(a.type==='rubble'||a.type==='death'&&defs[a.kind].domain==='land'||s.players[0].vision[index(s,a.x,a.y)]!==2)continue
    const x=(a.x+area(a)/2)*32,y=(a.y+area(a)/2)*32,t=12-a.life
    if(a.type==='income'){
      g.font='bold 12px monospace'
      g.fillStyle='#372013';g.fillText('+'+a.n,x-11,y-t*2-10)
      g.fillStyle='#fff289';g.fillText('+'+a.n,x-12,y-t*2-11)
    }else if(a.type==='death'){
      g.save();g.translate(x,y+7);g.rotate(t*.15);g.globalAlpha=a.life/12;puppet(g,a,s.players[a.owner].faction,s.time);g.restore()
    }else for(let j=0;j<33;j++){
      const r=t*(j%7+1),color=({bless:'#53ff8a',ice:'#92faff',ruin:'#b09c86'})[a.type]
      rect(color||(j%2?'#ff4417':'#ffdf35'),x+r*Math.cos(j),y+r*Math.sin(j),a.life/2+1,a.life/2+1)
    }
  }
}
// A fingertip covers about a tile. Prefer the tapped tile, then the nearest
// known tree or gold mine within one tile of it, else the tapped ground.
export function harvestTarget(s,ui,pos){
  const p=s.players[0]
  const at=(x,y)=>knownTerrain(s,p,index(s,x,y))
  if(at(pos.x,pos.y)===3||at(pos.x,pos.y)===6)return pos
  let best,r=Infinity
  for(let y=pos.y-1;y<=pos.y+1;y++)for(let x=pos.x-1;x<=pos.x+1;x++){
    const t=at(x,y)
    if(t!==3&&t!==6)continue
    const d=pos.px===undefined?Math.hypot(x-pos.x,y-pos.y):Math.hypot((x+.5)*TILE-pos.px,(y+.5)*TILE-pos.py)
    if(d<r){r=d;best={x,y}}
  }
  return best||pos
}
// Tiles and their shoreline edges only change when terrain is explored,
// harvested or painted, so each 8x8 chunk is recorded once into a picture.
const CHUNK=8,chunks=new Map(),pivotX=24,pivotY=45
let chunkGame
function terrainChunk(s,terrain,cx,cy){
  let hash=s.opts.theme+1
  for(let y=cy*CHUNK-1;y<=cy*CHUNK+CHUNK;y++)for(let x=cx*CHUNK-1;x<=cx*CHUNK+CHUNK;x++){
    const t=terrain(index(s,x,y))
    hash=Math.imul(hash,31)+(t===undefined?11:t)|0
  }
  const key=cx+','+cy,hit=chunks.get(key)
  if(hit?.hash===hash)return hit.picture
  const recorder=Skia.PictureRecorder()
  const size=CHUNK*TILE
  const c=new Context2D(recorder.beginRecording({x:cx*size-8,y:cy*size-8,width:size+16,height:size+16}))
  paintTiles(s,c,terrain,cx*CHUNK,cy*CHUNK,Math.min(s.n,cx*CHUNK+CHUNK),Math.min(s.n,cy*CHUNK+CHUNK))
  const picture=recorder.finishRecordingAsPicture()
  chunks.set(key,{hash,picture})
  return picture
}
// Bit mask of the grassy sides of a dirt or water tile.
function banks(s,terrain,x,y,base){
  let sides=0
  if(base)for(const [dx,dy,bit] of [[0,-1,1],[1,0,2],[0,1,4],[-1,0,8]]){
    const u=terrain(index(s,x+dx,y+dy))
    if(u!==undefined&&u!==base&&u!==7&&!(base===1&&u===2))sides|=bit
  }
  return sides
}
const baseOf=t=>t===1?1:t===2||t===7?2:0
function paintTiles(s,c,terrain,left,top,right,bottom){
  const theme=s.opts.theme
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
    const i=y*s.n+x,t=terrain(i),v=(i*71+x*y*19)%11
    if(t===undefined){
      // Extend the last known ground under the soft edge. Nothing real shows.
      for(const [dx,dy] of [[0,1],[0,-1],[1,0],[-1,0],[1,1],[-1,1],[1,-1],[-1,-1]]){
        const u=terrain(index(s,x+dx,y+dy))
        if(u===undefined)continue
        c.drawImage(ground(theme,baseOf(u),v,0),x*32,y*32)
        break
      }
      continue
    }
    const base=baseOf(t)
    c.drawImage(ground(theme,base,v,banks(s,terrain,x,y,base)),x*32,y*32)
  }
}
// Feather the edge of explored ground in chunky steps that match the artwork.
// Like the terrain, each chunk is only redrawn when something in it is revealed.
const veils=new Map()
let veil,soft
function veilChunk(p,n,cx,cy){
  let hash=7,dark=0,k=3
  const pixels=new Uint8Array(4*(CHUNK+2)**2)
  for(let y=cy*CHUNK-1;y<=cy*CHUNK+CHUNK;y++)for(let x=cx*CHUNK-1;x<=cx*CHUNK+CHUNK;x++){
    // Outside the map, repeat the border tile.
    const hidden=!p.vision[Math.max(0,Math.min(n-1,y))*n+Math.max(0,Math.min(n-1,x))]
    hash=Math.imul(hash,31)+(hidden?1:2)|0
    if(hidden){dark++;pixels[k]=255}
    k+=4
  }
  if(!dark||dark===(CHUNK+2)**2)return dark
  const key=cx+','+cy,hit=veils.get(key)
  if(hit?.hash===hash)return hit.image
  veil??=canvas(CHUNK+2);soft??=canvas(CHUNK*8)
  veil.getContext('2d').putImageData({width:CHUNK+2,height:CHUNK+2,data:pixels},0,0)
  const c=soft.getContext('2d')
  c.clearRect(0,0,CHUNK*8,CHUNK*8);c.imageSmoothingEnabled=true
  c.drawImage(veil,-8,-8,(CHUNK+2)*8,(CHUNK+2)*8)
  const image=soft.snapshot()
  veils.set(key,{hash,image})
  return image
}
function shroud(p,n,left,right,top,bottom){
  const size=CHUNK*TILE
  for(let y=Math.floor(top/CHUNK);y*CHUNK<bottom;y++)for(let x=Math.floor(left/CHUNK);x*CHUNK<right;x++){
    const image=veilChunk(p,n,x,y)
    if(typeof image!=='number')g.drawImage(image,x*size,y*size,size,size)
    else if(image)rect('#000',x*size,y*size,size,size)
  }
}
// Fallen soldiers and rubble lie under everything that still moves.
function remains(s,alpha){
  for(const a of s.effects){
    if(a.type!=='rubble'&&(a.type!=='death'||defs[a.kind].domain!=='land')||s.players[0].vision[index(s,a.x,a.y)]!==2)continue
    const w=area(a)*TILE,x=a.x*TILE,y=a.y*TILE
    g.save()
    if(a.type==='rubble'){
      g.globalAlpha=Math.min(1,a.life/60)
      rect('#1b1512aa',x+4,y+6,w-8,w-10)
      const seed=a.x*31+a.y*17
      for(let j=0;j<w/2;j++){
        const u=(seed+j*37)%(w-16),v=(seed*3+j*53)%(w-18),r=2+(j*7+seed)%5
        rect(['#3a302b','#6b6058','#8c8072','#4a2d1c'][j%4],x+7+u,y+8+v,r+2,r)
        if(j%4===1)rect('#b3a694',x+7+u,y+8+v,r,1)
      }
      const t=s.time+alpha
      if(a.life>RUBBLE*.6)for(let j=0;j<3;j++)rect('#7d777066',x+w*(.3+j*.2)+2*Math.sin(t/7+j),y+w*.5-(t+j*9)%26,4,4)
    }else{
      const t=Math.max(0,FALLEN-a.life+alpha),fall=Math.min(1,t/5)
      g.globalAlpha=Math.min(1,a.life/40)
      if(t>4){
        rect('#5c0f0fcc',x+8,y+20,17,6);rect('#7a1614cc',x+11,y+18,9,9)
      }
      g.translate(x+16,y+17+3*fall);g.rotate((a.dir>2&&a.dir<6?-1:1)*fall*Math.PI/2)
      puppet(g,a,s.players[a.owner].faction,0)
    }
    g.restore()
  }
}
// Queued orders of the selected units.
function waypoints(s){
  for(const e of selected(s))if(!e.owner&&e.plan?.length)for(const o of [e.order,...e.plan]){
    if(!o||o.x===undefined)continue
    const x=o.x*TILE+13,y=o.y*TILE+4
    rect('#1c120b',x-1,y-1,4,24);rect('#caa062',x,y,2,22);rect('#1c120b',x+2,y-1,12,9);rect('#66ff5e',x+2,y,11,7)
  }
}
export function draw(ctx,s,ui,alpha){
  g=ctx
  clamp(s)
  // Slow scrolling glides by whole screen pixels instead of larger art pixels.
  const dots=view.zoom*PixelRatio.get(),snap=v=>Math.round(v*dots)/dots
  const cx=snap(s.camera.x),cy=snap(s.camera.y),p=s.players[0],theme=s.opts.theme
  const left=Math.max(0,(cx>>5)-2),right=Math.min(s.n,Math.ceil((cx+view.width)/32)+2)
  const top=Math.max(0,(cy>>5)-2),bottom=Math.min(s.n,Math.ceil((cy+view.height)/32)+2)
  const time=s.time+alpha
  rect('#000',0,0,view.width,view.height)
  g.save();g.translate(-cx,-cy)
  const terrain=i=>knownTerrain(s,p,i)
  if(chunkGame!==s){chunks.clear();veils.clear();chunkGame=s}
  for(let y=Math.floor(top/CHUNK);y*CHUNK<bottom;y++)for(let x=Math.floor(left/CHUNK);x*CHUNK<right;x++)
    g.sk.drawPicture(terrainChunk(s,terrain,x,y))
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
    const i=y*s.n+x,t=terrain(i)
    if(t!==2&&t!==7||banks(s,terrain,x,y,2))continue
    const v=(i*71+x*y*19)%11
    for(let j=0;j<3;j++)rect('#9ce7ff66',x*32+5+j*8+3*Math.sin(time*.12+v+j),y*32+(v*3+8*j)%31,5,1)
  }
  const ents=s.entities.filter(e=>e.x<right&&e.x+area(e)>=left&&e.y<bottom&&e.y+area(e)>=top&&visible(s,0,e))
  const recoil=new Map()
  for(const e of ents)if(chopping(e)){
    const age=e.work%TICK+alpha-CHOP_HIT
    const {x,y}=e.order
    if(age>=0)recoil.set(index(s,x,y),(x-e.x||1)*Math.cos(age*2.5)*(4-age)*.024)
  }
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
    const i=y*s.n+x,t=terrain(i)
    if(t===undefined||t<3)continue
    const img=feature(theme,t,(i*53+y*7)%8)
    const angle=t===3&&recoil.get(i),left=x*TILE-8,top=y*TILE-20
    if(angle){
      g.save();g.translate(left+pivotX,top+pivotY);g.rotate(angle)
      g.drawImage(img,-pivotX,-pivotY);g.restore()
    }else g.drawImage(img,left,top)
  }
  remains(s,alpha)
  const baseline=e=>e.delivery?e.delivery.y+area(e.delivery)+1:e.y+area(e)
  ents.sort((a,b)=>baseline(a)-baseline(b))
  ui.targets=[]
  for(const e of ents)renderEntity(s,e,time,alpha,ui.targets)
  effects(s,alpha)
  shroud(p,s.n,left,right,top,bottom)
  waypoints(s)
  if(ui.pointer){
    const harvest=ui.action==='gather'&&selected(s)[0]?.kind==='worker'
    const {x,y}=harvest?harvestTarget(s,ui,ui.pointer):ui.pointer,k=ui.build
    if(k){
      const w=defs[k].size*32,builder=selected(s).find(e=>e.kind==='worker'||e.kind==='tanker'),err=placement(s,p,k,x,y,builder)
      g.globalAlpha=.66;g.drawImage(sprite(k,p.faction,0),x*32,y*32,w,w);g.restore();g.save();g.translate(-cx,-cy)
      // Color each tile, so it is clear which corner is in the way.
      const marks=[]
      squares(s,{x,y,kind:k},i=>marks.push(!!obstacle(s,p,k,i,builder)))
      const blocked=marks.includes(true),n=defs[k].size
      marks.forEach((bad,j)=>rect(bad||err&&!blocked?'#ff331f70':'#51ff3850',(x+j%n)*32+1,(y+Math.floor(j/n))*32+1,30,30))
      frame(err?'red':'lime',x*32,y*32,w,w)
      // A check mark on the footprint says that tapping it builds here.
      if(!err)for(const [color,grow] of [['#0a140a',2],['#8dff7a',0]])
        for(const [i,j] of [[-4,0],[-3,1],[-2,2],[-1,1],[0,0],[1,-1],[2,-2],[3,-3]])
          rect(color,x*32+w/2+i*3-grow,y*32+w/2+j*3-grow,3+grow*2,6+grow*2)
    }else if(ui.action)frame('#fff598',x*32,y*32,32,32)
    if(ui.drag){
      const a=ui.drag
      frame('#50ff4f',a.px,a.py,ui.pointer.px-a.px,ui.pointer.py-a.py)
    }
  }
  if(ui.ping?.end>s.time){
    const left=ui.ping.end-time,foe=ui.ping.id&&get(s,ui.ping.id)
    if(foe){
      if(Math.floor(left/2)%2===0)frame('#ff4a37',foe.x*TILE-1,foe.y*TILE-1,area(foe)*TILE+2,area(foe)*TILE+2)
    }else if(left<=13){
      // Four arrowheads close in on the destination.
      const x=ui.ping.x*TILE+16,y=ui.ping.y*TILE+16,r=5+Math.max(0,left-3)
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]])for(let j=0;j<4;j++){
        const u=x+dx*(r+j),v=y+dy*(r+j)
        rect(j===3?'#1d5b1f':'#66ff5e',u-(dy?j:0),v-(dx?j:0),dy?2*j+1:1,dx?2*j+1:1)
      }
    }
  }
  g.restore()
}
