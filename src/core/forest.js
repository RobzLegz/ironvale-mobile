// Landlocked maps: unbroken woodland cut by winding roads and mining glades.
// Everything is drawn from the match seed, so a seed always grows the same wood.
export function plantForest(s,{rand,paint}){
  const n=s.n
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)paint(s,x,y,3)
  // Outcrops break up the canopy and cannot be cut through.
  for(let k=0;k<n*n/170;k++){
    const x=Math.floor(rand(s)*n),y=Math.floor(rand(s)*n),t=rand(s)<.6?4:5
    for(let j=0,m=2+Math.floor(rand(s)*6);j<m;j++)
      paint(s,Math.min(n-1,x+Math.floor(rand(s)*3)),Math.min(n-1,y+Math.floor(rand(s)*3)),t)
  }
}
export function carveRoads(s,{rand,paint}){
  const n=s.n,edge=2
  const inside=(x,y)=>x>=edge&&y>=edge&&x<n-edge&&y<n-edge
  // Clear woods to grass, or lay a road. Mines and existing roads stay put.
  function clear(cx,cy,r,road=0){
    for(let y=Math.floor(cy-r-1);y<=cy+r+1;y++)for(let x=Math.floor(cx-r-1);x<=cx+r+1;x++){
      if(!inside(x,y))continue
      const d=Math.hypot(x-cx,y-cy),t=s.map[y*n+x]
      if(t===6||d>r)continue
      if(d<road)paint(s,x,y,1)
      else if(t>2)paint(s,x,y,0)
    }
  }
  const sites=s.players.map(p=>({x:p.start.x+1,y:p.start.y+1,r:0}))
  const bases=sites.length
  // Glades keep their distance from each other and from every hall.
  const wanted=Math.max(4,Math.round(n*n/420)),gap=Math.max(9,n/7)
  for(let tries=0;tries<900&&sites.length<bases+wanted;tries++){
    const x=6+Math.floor(rand(s)*(n-12)),y=6+Math.floor(rand(s)*(n-12))
    if(sites.some((a,i)=>Math.hypot(a.x-x,a.y-y)<gap+(i<bases?3:0)))continue
    sites.push({x,y,r:3+rand(s)*2.2})
  }
  // A trail wanders sideways, but always arrives.
  function trail(a,b){
    const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)
    const bend=(rand(s)-.5)*Math.min(12,len*.45),wave=(rand(s)-.5)*3.5,turns=2+Math.floor(rand(s)*3)
    const width=1.7+rand(s)*.9
    for(let j=0;j<=len*2;j++){
      const t=j/(len*2),side=bend*Math.sin(Math.PI*t)+wave*Math.sin(Math.PI*turns*t)
      const x=Math.max(4,Math.min(n-5,a.x+dx*t-dy/len*side)),y=Math.max(4,Math.min(n-5,a.y+dy*t+dx/len*side))
      clear(x,y,width+rand(s)*.7,1.2)
    }
  }
  for(const {x,y,r} of sites.slice(bases)){
    for(let j=0;j<4;j++)clear(x+(rand(s)-.5)*r,y+(rand(s)-.5)*r,r*(.7+rand(s)*.4))
  }
  // A spanning tree reaches every clearing. The extra links open flanking routes.
  const links=new Set(),far=(a,b)=>Math.hypot(sites[a].x-sites[b].x,sites[a].y-sites[b].y)
  const link=(a,b)=>{
    const key=Math.min(a,b)+'-'+Math.max(a,b)
    if(a===b||links.has(key))return
    links.add(key);trail(sites[a],sites[b])
  }
  const joined=[0]
  while(joined.length<sites.length){
    let best
    for(const a of joined)for(let b=0;b<sites.length;b++)
      if(!joined.includes(b)&&(!best||far(a,b)<best.d))best={a,b,d:far(a,b)}
    link(best.a,best.b);joined.push(best.b)
  }
  for(let a=0;a<sites.length;a++){
    const order=sites.map((_,b)=>b).filter(b=>b!==a).sort((b,c)=>far(a,b)-far(a,c))
    // Two ways out of each base. About half of the glades become crossroads.
    if(a<bases||rand(s)<.5)for(const b of order.slice(0,2))link(a,b)
  }
  sites.slice(bases).forEach(({x,y},i)=>{
    // Every glade near a base holds gold, and most of the others do.
    if(i>=bases&&rand(s)<.3)return
    const mx=x+(rand(s)<.5?-2:2),my=y-1
    clear(mx,my,2.3);paint(s,mx,my,6)
  })
  // Felled stumps and dirt patches soften the edges of the grass.
  for(let i=0;i<n*n;i++){
    if(s.map[i]!==0)continue
    const v=rand(s)
    if(v<.012)paint(s,i%n,Math.floor(i/n),8)
    else if(v<.03)for(const [x,y] of [[0,0],[1,0],[0,1],[1,1]])
      if(s.map[i+x+y*n]===0)paint(s,i%n+x,Math.floor(i/n)+y,1)
  }
}
