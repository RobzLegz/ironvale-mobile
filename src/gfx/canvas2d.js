// A small subset of the HTML Canvas 2D API on top of React Native Skia.
// It covers what Ironvale's art and renderer call, so that code ports with
// only minor edits: fillRect, strokeRect, clearRect, drawImage, paths for
// clipping, transforms, globalAlpha, a brightness filter and fillText.
import {Platform} from 'react-native'
import {
  Skia,FilterMode,MipmapMode,ClipOp,FillType,BlendMode,PaintStyle,AlphaType,ColorType,matchFont
} from '@shopify/react-native-skia'

const named={red:'#ff0000',lime:'#00ff00',black:'#000000',white:'#ffffff'}
const parsed=new Map()
// Returns [r,g,b,a] in 0..1. Accepts #rgb, #rrggbb, #rrggbbaa, rgb() and a few names.
export function parseColor(input){
  let c=parsed.get(input)
  if(c)return c
  let s=named[input]||input
  if(s.startsWith('rgb')){
    const v=s.match(/[\d.]+/g).map(Number)
    c=[v[0]/255,v[1]/255,v[2]/255,v[3]??1]
  }else{
    s=s.slice(1)
    if(s.length<=4)s=[...s].map(ch=>ch+ch).join('')
    const n=i=>parseInt(s.slice(i,i+2),16)/255
    c=[n(0),n(2),n(4),s.length>=8?n(6):1]
  }
  parsed.set(input,c)
  return c
}

const fonts=new Map()
function font(spec){
  let f=fonts.get(spec)
  if(!f){
    const size=Number(spec.match(/(\d+)px/)?.[1]||12)
    f=matchFont({fontFamily:Platform.select({ios:'Menlo',default:'monospace'}),fontSize:size,fontWeight:spec.includes('bold')?'bold':'normal'})
    fonts.set(spec,f)
  }
  return f
}

let bright
function brightness(){
  bright??=Skia.ColorFilter.MakeMatrix([2,0,0,0,0, 0,2,0,0,0, 0,0,2,0,0, 0,0,0,1,0])
  return bright
}

// Wraps any drawable: an offscreen Canvas below, or a decoded bitmap.
export function imageOf(src){
  if(src instanceof Canvas)return src.snapshot()
  return src.image||src
}

export class Context2D{
  constructor(sk,onDraw=null){
    this.sk=sk;this.onDraw=onDraw
    this.fillStyle='#000';this.strokeStyle='#000';this.lineWidth=1
    this.globalAlpha=1;this.filter='none';this.font='12px monospace'
    this.imageSmoothingEnabled=false
    this.stack=[];this.path=null
    this.fill=Skia.Paint();this.fill.setAntiAlias(false)
    this.stroke=Skia.Paint();this.stroke.setAntiAlias(false);this.stroke.setStyle(PaintStyle.Stroke)
    this.blit=Skia.Paint()
    this.eraser=Skia.Paint();this.eraser.setBlendMode(BlendMode.Clear)
    this.copy=Skia.Paint();this.copy.setBlendMode(BlendMode.Src)
  }
  dirty(){if(this.onDraw)this.onDraw()}
  color(p,style){
    const c=parseColor(style),a=this.globalAlpha
    p.setColor(Float32Array.of(c[0],c[1],c[2],c[3]*a))
    p.setColorFilter(this.filter==='brightness(2)'?brightness():null)
    return p
  }
  save(){
    this.stack.push([this.fillStyle,this.strokeStyle,this.lineWidth,this.globalAlpha,this.filter,this.font])
    this.sk.save()
  }
  restore(){
    const st=this.stack.pop()
    if(st)[this.fillStyle,this.strokeStyle,this.lineWidth,this.globalAlpha,this.filter,this.font]=st
    this.sk.restore()
  }
  translate(x,y){this.sk.translate(x,y)}
  scale(x,y){this.sk.scale(x,y)}
  rotate(a){if(a)this.sk.rotate(a*180/Math.PI,0,0)}
  fillRect(x,y,w,h){
    if(w<0){x+=w;w=-w}
    if(h<0){y+=h;h=-h}
    if(!w||!h)return
    this.sk.drawRect({x,y,width:w,height:h},this.color(this.fill,this.fillStyle))
    this.dirty()
  }
  strokeRect(x,y,w,h){
    if(w<0){x+=w;w=-w}
    if(h<0){y+=h;h=-h}
    const p=this.color(this.stroke,this.strokeStyle)
    p.setStrokeWidth(this.lineWidth)
    this.sk.drawRect({x,y,width:w,height:h},p)
    this.dirty()
  }
  clearRect(x,y,w,h){
    this.sk.drawRect({x,y,width:w,height:h},this.eraser)
    this.dirty()
  }
  drawImage(src,a,b,c,d,e,f,g,h){
    const img=imageOf(src)
    if(!img)return
    let sx=0,sy=0,sw=img.width(),sh=img.height(),dx=a,dy=b,dw=sw,dh=sh
    if(e!==undefined){sx=a;sy=b;sw=c;sh=d;dx=e;dy=f;dw=g;dh=h}
    else if(c!==undefined){dw=c;dh=d}
    const p=this.blit
    p.setAlphaf(this.globalAlpha)
    p.setColorFilter(this.filter==='brightness(2)'?brightness():null)
    this.sk.drawImageRectOptions(img,{x:sx,y:sy,width:sw,height:sh},{x:dx,y:dy,width:dw,height:dh},
      this.imageSmoothingEnabled?FilterMode.Linear:FilterMode.Nearest,MipmapMode.None,p)
    this.dirty()
  }
  beginPath(){this.path=Skia.PathBuilder.Make()}
  rect(x,y,w,h){this.path.addRect({x,y,width:w,height:h})}
  clip(rule){
    if(rule==='evenodd')this.path.setFillType(FillType.EvenOdd)
    this.sk.clipPath(this.path.detach(),ClipOp.Intersect,false)
  }
  fillText(text,x,y){
    this.sk.drawText(String(text),x,y,this.color(this.fill,this.fillStyle),font(this.font))
    this.dirty()
  }
}

const info=(w,h)=>({width:w,height:h,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Unpremul})
// An offscreen bitmap, like document.createElement('canvas'). It uses a CPU
// raster surface so that getImageData can read the pixels back synchronously.
export class Canvas{
  constructor(w,h=w){
    this.width=w;this.height=h
    this.surface=Skia.Surface.Make(w,h)
    this.image=null
    const ctx=this.ctx=new Context2D(this.surface.getCanvas(),()=>{this.image=null})
    ctx.getImageData=(x,y,iw,ih)=>({width:iw,height:ih,data:this.snapshot().readPixels(x,y,info(iw,ih))})
    ctx.putImageData=(pixels,x,y)=>{
      const img=Skia.Image.MakeImage(info(pixels.width,pixels.height),Skia.Data.fromBytes(pixels.data),pixels.width*4)
      ctx.sk.drawImage(img,x,y,ctx.copy)
      this.image=null
    }
  }
  getContext(){return this.ctx}
  snapshot(){
    this.image??=this.surface.makeImageSnapshot()
    return this.image
  }
}

// Records one frame into an SkPicture for a SkiaPictureView.
const recorder=Skia.PictureRecorder()
export function record(width,height,paint){
  const sk=recorder.beginRecording({x:0,y:0,width,height})
  paint(new Context2D(sk))
  return recorder.finishRecordingAsPicture()
}

// A bitmap decoded from a bundled PNG, shaped like an HTMLImageElement.
export function bitmap(image){
  return {image,width:image.width(),height:image.height()}
}
