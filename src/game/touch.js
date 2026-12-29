// Battlefield gestures:
//   tap               select, or give the context order to selected troops
//   double tap        select every visible unit of that type
//   one-finger drag   pan the camera, or move the building footprint under it
//   tap a footprint   build there; a tap elsewhere brings the footprint over
//   hold, then drag   draw a selection box
//   pinch             zoom around the fingers, two-finger drag pans
import {TILE} from '../core/data.js'
import {clamp,resize,view} from '../gfx/render.js'
import {tap,boxSelect,onFootprint} from './commands.js'

const HOLD_MS=320,SLOP=10,DOUBLE_MS=300,MIN_ZOOM=.75,MAX_ZOOM=3
const mid=t=>({x:(t[0].x+t[1].x)/2,y:(t[0].y+t[1].y)/2})
const spread=t=>Math.hypot(t[0].x-t[1].x,t[0].y-t[1].y)

export function createTouch(game,{onHold}={}){
  let mode='none',start=null,last=null,timer=null,pinch=null,grip=null,lastTap=null
  const world=p=>{
    const px=game.s.camera.x+p.x/view.zoom,py=game.s.camera.y+p.y/view.zoom
    return {px,py,x:Math.floor(px/TILE),y:Math.floor(py/TILE)}
  }
  function clear(){if(timer){clearTimeout(timer);timer=null}}
  function begin(touches){
    const ui=game.ui
    if(touches.length>=2){
      clear();mode='pinch';ui.drag=null;ui.pointer=ui.build?ui.pointer:null
      const c=mid(touches)
      pinch={d:spread(touches),zoom:view.zoom,anchor:{x:game.s.camera.x+c.x/view.zoom,y:game.s.camera.y+c.y/view.zoom}}
      return
    }
    if(mode!=='none')return
    mode='pending';start=last=touches[0]
    timer=setTimeout(()=>{
      timer=null
      if(mode!=='pending'||game.ui.build)return
      mode='box'
      ui.drag=world(start);ui.pointer=world(start)
      onHold?.()
    },HOLD_MS)
  }
  function move(touches){
    const s=game.s,ui=game.ui
    if(mode==='pinch'&&touches.length>=2){
      const c=mid(touches),w=view.width*view.zoom,h=view.height*view.zoom
      const zoom=Math.min(MAX_ZOOM,Math.max(MIN_ZOOM,pinch.zoom*spread(touches)/pinch.d))
      resize(w,h,zoom)
      ui.zoom=zoom
      s.camera.x=pinch.anchor.x-c.x/zoom
      s.camera.y=pinch.anchor.y-c.y/zoom
      clamp(s)
      return
    }
    if(touches.length!==1)return
    const t=touches[0]
    if(mode==='pending'&&Math.hypot(t.x-start.x,t.y-start.y)>SLOP){
      clear()
      const from=world(start)
      mode=onFootprint(ui,from)?'place':'pan'
      if(mode==='place')grip={dx:from.px-ui.pointer.x*TILE,dy:from.py-ui.pointer.y*TILE}
    }
    if(mode==='pan'){
      s.camera.x-=(t.x-last.x)/view.zoom
      s.camera.y-=(t.y-last.y)/view.zoom
      clamp(s)
    }else if(mode==='place'&&ui.build){
      const p=world(t)
      ui.pointer={x:Math.round((p.px-grip.dx)/TILE),y:Math.round((p.py-grip.dy)/TILE)}
    }
    else if(mode==='box')ui.pointer=world(t)
    last=t
  }
  function end(touches,now=Date.now()){
    const s=game.s,ui=game.ui
    if(touches.length)return
    clear()
    if(mode==='pending'){
      const double=!ui.build&&!ui.action&&lastTap&&now-lastTap.t<DOUBLE_MS&&Math.hypot(last.x-lastTap.x,last.y-lastTap.y)<30
      tap(s,ui,world(last),double)
      lastTap=double?null:{t:now,x:last.x,y:last.y}
    }else if(mode==='box'){
      boxSelect(s,ui,ui.drag,world(last))
    }
    if(mode==='box'){ui.drag=null;ui.pointer=null}
    mode='none'
  }
  function cancel(){
    clear()
    if(mode==='box'){game.ui.drag=null;game.ui.pointer=null}
    mode='none'
  }
  return {begin,move,end,cancel}
}
