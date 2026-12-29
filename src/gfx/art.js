// Ported from Ironvale's art.js. Only the canvas factory and image loading
// differ: sprites are color-keyed and team-tinted exactly as in the browser.
import {Asset} from 'expo-asset'
import {Skia} from '@shopify/react-native-skia'
import {buildings,defs,colors,TICK,CHOP_HIT} from '../core/data.js'
import {Canvas,bitmap} from './canvas2d.js'
export function canvas(w,h=w){return new Canvas(w,h)}
const modules={
  vale:require('../../assets/art/vale.png'),clans:require('../../assets/art/clans.png'),
  portraits:require('../../assets/art/portraits.png'),icons:require('../../assets/art/icons.png'),
  wilds:require('../../assets/art/wilds.png'),soldiers:require('../../assets/art/soldiers.png'),
  raiders:require('../../assets/art/raiders.png'),fleet:require('../../assets/art/fleet.png')
}
const sheets={},cache=new Map()
let loading
export function loadArt(){
  loading??=Promise.all(Object.entries(modules).map(async([k,m])=>{
    const [asset]=await Asset.loadAsync(m)
    const data=await Skia.Data.fromURI(asset.localUri||asset.uri)
    sheets[k]=bitmap(Skia.Image.MakeImageFromEncoded(data))
  }))
  return loading
}
const units=Object.keys(defs).filter(k=>!defs[k].building)
const icons=['gold','wood','oil','food','map','move','stop','hold','patrol','attack','march','gather','repair','build','more','blade','mail','bow','payload','navy','spell','storm','cancel','tier2','rally']
export function sprite(k,f=0,owner=f){
  const key=[k,f,owner].join()
  if(cache.has(key))return cache.get(key)
  const unit=units.indexOf(k),structure=buildings.concat('platform','castle').indexOf(k)
  let c
  if(structure!==-1){
    const im=f?sheets.clans:sheets.vale
    const x=[0,315,625,935,1254],y=[0,306,612,921,1254],a=structure%4,b=structure>>2
    c=canvas(112);const g=c.getContext('2d')
    g.drawImage(im,x[a],y[b],x[a+1]-x[a],y[b+1]-y[b],0,0,112,112)
    const pixels=g.getImageData(0,0,112,112),v=pixels.data
    const color=colors[owner].slice(1).match(/../g).map(n=>parseInt(n,16))
    for(let i=0;i<v.length;i+=4){
      const r=v[i],green=v[i+1],blue=v[i+2]
      if(Math.max(r,green,blue)<24)v[i+3]=0
      else if(owner!==f&&(f?r>green*2.15&&r>blue*2:blue>r*1.65&&blue>green*1.15)){
        const power=(f?r:blue)/230
        for(let j=0;j<3;j++)v[i+j]=color[j]*power
      }
    }
    g.putImageData(pixels,0,0)
  }else{
    const im=unit>=0?sheets.portraits:sheets.icons,cols=unit>=0?6:5
    const i=unit>=0?unit+f*12:Math.max(0,icons.indexOf(k==='tier3'?'tier2':k))
    c=canvas(64)
    const w=im.width/cols,h=im.height/(unit>=0?4:5)
    c.getContext('2d').drawImage(im,(i%cols)*w+3,Math.floor(i/cols)*h+3,w-6,h-6,0,0,64,64)
  }
  cache.set(key,c);return c
}
export const palettes=[
 ['#608837','#a68751','#195483','#1e5129','#858276','#827b68','#f6ca41','#251933','#64863a','#795737','#a0b841','#224729','#3e772e','#72a538'],
 ['#c5d8e3','#99847a','#345d88','#53808a','#788696','#7e8794','#ffd341','#18152c','#c0d6e4','#605f68','#fafbff','#244158','#669297','#d5f1ff'],
 ['#a5693f','#805038','#286579','#704125','#7e5353','#884641','#ffe541','#251933','#a96e43','#573828','#d3984a','#412528','#983e21','#ef792b'],
 ['#667436','#736040','#205958','#16463a','#635f5b','#685e55','#ffcf41','#251933','#626838','#574536','#859550','#123534','#275c40','#6d8d3c']
]
function brush(g){
  return (color,x,y,w=1,h=1)=>{g.fillStyle=color;g.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))}
}
function noise(seed){
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
}
export function tile(theme,t,v){
  const key='t'+theme+'-'+t+'-'+v
  if(cache.has(key))return cache.get(key)
  const c=canvas(32),g=c.getContext('2d'),b=brush(g),p=palettes[theme],rng=noise(v*56779+theme*193)
  b(p[t],0,0,32,32)
  for(let i=0;i<115;i++){
    const x=rng()*32,y=rng()*32
    b(i%2?'#081a1d18':'#fff89716',x,y,1+rng()*4,1+rng()*2)
    if(t===0&&i%11===0){
      b('#20341550',x,y,3,1);b(p[10],x,y-1,1,2);b(p[10],x+2,y-2)
      if(v===5)b(i%3?'#feda66':'#efefe8',x,y-2,2)
    }
  }
  cache.set(key,c);return c
}
// Dirt and water meet the grass along a wavy, rounded bank. Sides is a bit mask
// (north 1, east 2, south 4, west 8) of the neighbors that are grass.
export function ground(theme,base,v,sides){
  if(!sides)return tile(theme,base,v)
  const key='g'+[theme,base,v,sides]
  if(cache.has(key))return cache.get(key)
  const c=canvas(32),g=c.getContext('2d'),rng=noise(v*977+sides)
  const grab=t=>tile(theme,t,v).getContext('2d').getImageData(0,0,32,32)
  const out=grab(base),grass=grab(0).data,px=out.data,R=13
  // Every wave returns to the same depth at tile corners, so banks join up.
  const wave=a=>4+(1.2+v%3*.5)*Math.sin(a*Math.PI/16*(1+v%3))
  const mix=(i,color,k)=>{for(let j=0;j<3;j++)px[i+j]=px[i+j]*(1-k)+color[j]*k}
  for(let i=0;i<px.length;i+=4){
    const x=i/4%32,y=i>>7
    const n=sides&1?y-wave(x):99,e=sides&2?31-x-wave(y):99,s=sides&4?31-y-wave(x):99,w=sides&8?x-wave(y):99
    let d=Math.min(n,e,s,w)
    for(const [a,b] of [[n,w],[n,e],[s,w],[s,e]])if(a<R&&b<R)d=Math.min(d,R-Math.hypot(R-a,R-b))
    const grain=rng()
    if(base===1){
      if(d<0||d<3&&grain<.22)for(let j=0;j<3;j++)px[i+j]=grass[i+j]
      else if(d<1.5)mix(i,[48,34,20],.42)
      if(d<0&&d>-1.5)mix(i,[20,40,16],.28)
    }else if(d<0)for(let j=0;j<3;j++)px[i+j]=grass[i+j]
    else if(d<2)mix(i,[86,66,38],.95)
    else if(d<4.5)mix(i,[224,178,109],.92)
    else if(d<6)mix(i,[170,226,226],.8)
    else if(d<8)mix(i,[121,214,222],grain<.5?.45:.2)
  }
  g.putImageData(out,0,0)
  cache.set(key,c);return c
}
// Cache color-keyed sprites at their native battlefield pixel resolution.
function cell(sheet,cols,rows,column,row,w,f=-1,owner=f){
  const key=[sheet,column,row,w,owner].join('/')
  if(cache.has(key))return cache.get(key)
  const src=sheets[sheet],sw=src.width/cols,sh=src.height/rows
  const c=canvas(w),g=c.getContext('2d')
  const sy=rows===5?[0,220,445,665,887][row]:sh*row
  g.drawImage(src,column*sw,sy,sw,rows===5?220:sh,0,0,w,w)
  const pixels=g.getImageData(0,0,w,w),a=pixels.data
  const team=owner!==f&&colors[owner].slice(1).match(/../g).map(n=>parseInt(n,16))
  for(let i=0;i<a.length;i+=4){
    const r=a[i],green=a[i+1],b=a[i+2]
    if(Math.max(r,green,b)<16)a[i+3]=0
    else if(team&&(f?r>green*2.6&&r>b*2:b>r*1.6&&b>green*1.3)){
      for(let j=0;j<3;j++)a[i+j]=team[j]*(f?r:b)/240
    }
  }
  g.putImageData(pixels,0,0)
  cache.set(key,c);return c
}
export function feature(theme,t,v){
  const key='f'+theme+'-'+t+'-'+v
  if(cache.has(key))return cache.get(key)
  const c=canvas(48,56),g=c.getContext('2d')
  const trees=[[0,1,2,3,0,3,1,3],[4,5],[6,7,6],[3,6,3,0]]
  const choices=trees[theme]
  const id=t===3?choices[v%choices.length]:({4:10,5:v%2?8:9,6:12,9:13,7:15,8:14})[t]
  const w=t===3?43+v%6:t===8?25:t===5?36:46
  const x=(48-w)>>1,y=52-w
  g.fillStyle='#15122066'
  g.fillRect(9,40,31,9);g.fillRect(13,38,23,13)
  // The color key also removes the black of the tunnel behind the timber.
  if(t===6||t===9){g.fillStyle='#120e15';g.fillRect(17,24,15,19)}
  g.drawImage(cell('wilds',4,4,id%4,id>>2,w),x,y)
  cache.set(key,c);return c
}
// The idle hatchet is baked into each facing. Mask it and the lowered
// forearm once, leaving the shoulder and boots for the articulated pose.
function chopper(img,f,owner,row){
  const key='chopper/'+[f,owner,row]
  if(cache.has(key))return cache.get(key)
  const c=canvas(40),g=c.getContext('2d')
  g.drawImage(img,0,0)
  if(row===2){
    g.clearRect(14,25,8,6)
    g.clearRect(21,29,8,7)
    const b=brush(g)
    b('#301c16',17,26,9,10);b('#59331e',18,30,6,5)
    b('#925229',18,31,3,3);b('#301c16',18,35,9,2)
    b(colors[owner],17,26,8,4);b('#18121b77',17,26,8,4)
    b('#47261a',17,27,9,2);b('#e7a23a',24,27,2,2)
  }else if(row<2){
    const edge=row===1?18:15
    g.clearRect(0,25,edge,14)
    g.clearRect(edge,30,2,4)
    g.clearRect(30,25,8,10)
  }else{
    g.clearRect(row===3?25:28,25,12,7)
    g.clearRect(28,31,10,5)
  }
  cache.set(key,c)
  return c
}
function axe(){
  if(cache.has('axe'))return cache.get('axe')
  const c=canvas(22,14),b=brush(c.getContext('2d'))
  b('#2e1914',0,3,20,4);b('#99512c',1,4,18,2);b('#ffc276',2,4,15)
  b('#211d26',13,1,7,8);b('#211d26',12,8,9,3);b('#211d26',13,11,7)
  b('#666679',14,2,5,7);b('#b5bec8',14,2,2,6);b('#e8e7e1',14,2,5)
  b('#adb8c0',13,8,7,2);b('#fff9dc',13,9,7);b('#e4ecff',14,10,5)
  b('#443638',16,4,2,2)
  cache.set('axe',c)
  return c
}
const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
export function chopping(e){
  return e.kind==='worker'&&e.work&&e.order?.type==='gather'&&e.order.t===3&&!e.walk
}
function chop(g,img,f,dx,dy,t){
  // Lift slowly, hold above the shoulder, then accelerate into the cut.
  const lift=ease((t-1)/4),cut=ease((t-5.5)/(CHOP_HIT-5.5)),recover=ease((t-9)/3)
  const pose=(rest,high,hit)=>rest+(high-rest)*lift+(hit-high)*cut+(rest-hit)*recover
  const reach=pose(0,-2,3),dip=pose(0,-1,2+dy)
  const handX=pose(dx?7:9,dx?5:11,dx?13:3)
  const handY=pose(4,-10,dy*12+1)
  const up=!dx&&dy<0
  const angle=pose(up?-.95:.46,up?-.12:-2.32,up?-1.88:Math.atan2(dy,dx)-.18)
  const b=brush(g)
  g.drawImage(img,0,27,40,13,-20,5,40,13)
  g.save()
  g.translate(dx*reach*.6,8+dip)
  g.rotate(dx*reach*.055)
  g.drawImage(img,0,0,40,30,-20,-30,40,31)
  g.restore()
  const arm=(sx,sy,x,y)=>{
    const n=Math.ceil(Math.hypot(x-sx,y-sy))||1
    for(let layer=0;layer<2;layer++)for(let i=0;i<=n;i++){
      const a=sx+(x-sx)*i/n,h=sy+(y-sy)*i/n
      if(!layer){b('#38231d',a-2,h-2,5,5);continue}
      b(i<n*.4?(f?'#819437':'#c1bdc3'):(f?'#607b23':'#c47845'),a-1,h-1,3,3)
      b(f?'#b4bb4a':'#ffc282',a-1,h-1,2)
    }
  }
  const vx=Math.cos(angle),vy=Math.sin(angle)
  if(dy>0)arm(-5+reach*dx,dip,handX-4*vx,handY-4*vy)
  arm((dx?1:7)+reach*dx,dip,handX,handY)
  // Short glints trace the cutting edge only on the fast downswing.
  if(t>6&&t<CHOP_HIT+.35)for(let i=0;i<8;i++){
    const a=angle+(up?-1:1)*(.18-i*.12)
    b(i<4?'#fff7cbba':'#ffde8e77',handX+16*Math.cos(a),handY+16*Math.sin(a),2,2)
  }
  g.save();g.translate(Math.round(handX),Math.round(handY));g.rotate(angle)
  g.drawImage(axe(),-4,-5);g.restore()
  b('#462619',handX-2,handY-2,5,5)
  b(f?'#8fa137':'#e89053',handX-1,handY-1,3,3)
  b(f?'#c2ce4c':'#ffe1a1',handX-1,handY-1,3)
  if(t>=CHOP_HIT){
    const age=t-CHOP_HIT,hx=dx?25:2,hy=dy*21+4
    for(let j=0;j<6;j++){
      const x=hx+((j%3-1)*3.5-dx*1.6)*age
      const y=hy-(j+4)*age+age*age*1.7
      b('#67391e',x,y,4,3);b(j%2?'#efac56':'#ffe29b',x,y,3,2)
    }
  }
}
function packLoad(g,wood,rise){
  g.save()
  g.translate(-10,rise)
  const b=brush(g)
  if(wood){
    g.rotate(-.45)
    for(const [x,y] of [[-7,0],[-5,-4],[-8,-7]]){
      b('#321e18',x,y,15,5);b('#975027',x+1,y+1,13,3)
      b('#db9240',x+2,y+1,11);b('#ffce77',x,y+1,3,3)
      b('#6d351e',x+1,y+2)
    }
    b('#462b20',0,-7,3,12);b('#e1b971',1,-7,1,11)
  }else{
    b('#432113',-4,-6,9,11);b('#432113',-6,-3,13,6)
    b('#b56819',-3,-5,7,9);b('#db9218',-5,-2,11,5)
    b('#ffce42',-3,-4,6,6);b('#fff3a0',-3,-3,3,3)
    b('#4b2712',-3,-8,7,3);b('#ffd559',-2,-9,5,2)
  }
  g.restore()
}
const foot=['worker','sword','archer','guard','knight','mage']
const mounted=['siege','scout','drake','tanker','ship','galley']
export function puppet(g,e,f,time){
  const dir=e.dir,col=foot.indexOf(e.kind),phase=Math.floor(time/2+(e.id||0))%4
  const swing=e.swing||e.work&&e.work%10<5
  const dx=[1,1,0,1,1,1,0,1][dir],dy=[0,1,1,1,0,-1,-1,-1][dir]
  g.save()
  if(dir>2&&dir<6)g.scale(-1,1)
  if(col>=0){
    const w=col===4?44:40
    const row=[2,1,0,1,2,3,4,3][dir]
    const img=cell(f?'raiders':'soldiers',6,5,col,row,w,f,e.owner)
    if(chopping(e)){
      chop(g,chopper(img,f,e.owner,row),f,dx,dy,e.work%TICK+time%1)
      g.restore()
      return
    }
    const step=e.walk?[0,2,0,-2][phase]:0
    const x=-w/2,y=18-w
    const rise=step?-1:Math.floor((time+(e.id||0))/12)%2
    const lean=swing?2:0
    const split=w-10
    // Separate footfalls and torso motion keep the feet planted between steps.
    for(let side=0;side<2;side++){
      const shift=side?step:-step
      g.drawImage(img,side*w/2,split,w/2,10,x+side*w/2+shift,y+split-Math.max(0,shift),w/2,10)
    }
    g.drawImage(img,0,0,w,split,x+lean*dx,y+rise+lean*dy,w,split+1-rise-lean*dy)
    if(swing){
      const b=brush(g)
      for(let j=-4;j<=4;j++){
        const r=16-Math.floor(j*j/5)
        b(j%2?'#ffdf81':'#fff9cc',r*dx-j*dy,r*dy+j*dx,2,2)
      }
    }
    if(e.cargo)packLoad(g,e.cargo.type===1,rise)
  }else{
    const i=mounted.indexOf(e.kind),air=i===1||i===2
    const frame=i===0?Number(!!swing):air?phase>>1:Number(!!e.walk)
    const w=i===1?36:i===2||i===5?50:42
    const img=cell('fleet',6,4,i,2*f+frame,w,f,e.owner)
    g.translate(0,air?-10+phase:phase%2)
    if(air)g.rotate(dy*(dx?.38:.68))
    g.drawImage(img,-w/2,-w/2)
    if(e.cargo)g.drawImage(sprite('oil'),-14,-8,11,11)
  }
  g.restore()
}
