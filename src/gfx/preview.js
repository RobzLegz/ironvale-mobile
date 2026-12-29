// The survey map in the match setup. It shows geography and your starting
// hall, never where the computers settle.
import {Skia,AlphaType,ColorType} from '@shopify/react-native-skia'
import {palettes,canvas} from './art.js'
import {parseColor} from './canvas2d.js'

export function surveyMap(s){
  const n=s.n,scale=Math.max(3,Math.round(384/n)),bytes=new Uint8Array(n*n*4)
  const shades=palettes[s.opts.theme].map(c=>parseColor(c).map(v=>Math.round(v*255)))
  s.map.forEach((t,i)=>bytes.set(shades[t],i*4))
  const info={width:n,height:n,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Unpremul}
  const chart={image:Skia.Image.MakeImage(info,Skia.Data.fromBytes(bytes),n*4)}
  const c=canvas(n*scale),g=c.getContext('2d')
  g.drawImage(chart,0,0,n*scale,n*scale)
  const {x,y}=s.players[0].start
  for(const [width,color] of [[scale*1.4,'#1e130b'],[scale*.8,'#fcfcff']]){
    g.lineWidth=width;g.strokeStyle=color;g.strokeRect(x*scale,y*scale,3*scale,3*scale)
  }
  return 'data:image/png;base64,'+c.snapshot().encodeToBase64()
}
