// The minimap is one pixel per tile. It is rebuilt as a bitmap once per
// simulation tick, then scaled up with nearest-neighbor sampling.
import {Skia,AlphaType,ColorType,FilterMode,MipmapMode} from '@shopify/react-native-skia'
import {TILE,colors} from '../core/data.js'
import {area} from '../core/grid.js'
import {visible} from '../core/world.js'
import {palettes} from './art.js'
import {parseColor} from './canvas2d.js'
import {view} from './render.js'

const rgb=c=>parseColor(c).slice(0,3).map(v=>Math.round(v*255))
let cached={s:null,time:-1,image:null}
function bitmap(s){
  if(cached.s===s&&cached.time===s.time)return cached.image
  const n=s.n,p=s.players[0],bytes=new Uint8Array(n*n*4),pal=palettes[s.opts.theme].map(rgb)
  const put=(i,c)=>{bytes[i*4]=c[0];bytes[i*4+1]=c[1];bytes[i*4+2]=c[2];bytes[i*4+3]=255}
  for(let i=0;i<n*n;i++)put(i,p.vision[i]?pal[s.map[i]]:[0,0,0])
  const team=colors.map(rgb)
  for(const e of s.entities)if(visible(s,0,e)){
    // Blink the site of a recent attack.
    const a=area(e),color=s.alarm>s.time&&!e.owner&&e.flash>s.time?[255,255,255]:team[e.owner]
    for(let y=e.y;y<e.y+a;y++)for(let x=e.x;x<e.x+a;x++)if(x<n&&y<n)put(y*n+x,color)
  }
  const info={width:n,height:n,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Unpremul}
  cached={s,time:s.time,image:Skia.Image.MakeImage(info,Skia.Data.fromBytes(bytes),n*4)}
  return cached.image
}
export function drawMinimap(ctx,s,size){
  const img=bitmap(s),sk=ctx.sk
  sk.drawImageRectOptions(img,{x:0,y:0,width:s.n,height:s.n},{x:0,y:0,width:size,height:size},FilterMode.Nearest,MipmapMode.None,ctx.blit)
  const scale=size/(s.n*TILE)
  const w=Math.min(size,view.width*scale),h=Math.min(size,view.height*scale)
  const x=Math.floor(s.camera.x*scale)+.5,y=Math.floor(s.camera.y*scale)+.5
  ctx.lineWidth=3;ctx.strokeStyle='#080910bb';ctx.strokeRect(x,y,w-1,h-1)
  ctx.lineWidth=1;ctx.strokeStyle='#ffffff';ctx.strokeRect(x,y,w-1,h-1)
}
