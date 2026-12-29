// Authored maps for the three longer campaigns. Coordinates refer to the
// north-west corner of a footprint.
export function frontierMap(s,m,{fill,place,army,garrison,paint}){
  const {objective,sites}=m,p=s.players[0]
  const roads=(length=40)=>{
    fill(15,10,length,5,1)
    fill(10,16,5,length,1)
  }
  const clearings=()=>{
    for(const [x,y] of sites)fill(x,y,7,7,1)
  }
  function fleet(){
    fill(10,16,16,4,1)
    fill(12,18,15,12,2)
    fill(19,21,15,10,2)
    paint(s,14,24,7)
    army(['dock',14,17],['foundry',10,7],['tanker',17,20])
    p.done.push('tier2')
    if(objective==='springs'){
      paint(s,20,21,7)
      place('tanker',14,22)
      return
    }
    p.done.push('tier3')
    p.bank[2]=220
    place('galley',16,22,0,objective==='flagship'?'protect':null)
    army(['ship',18,23],['ship',19,19])
    if(objective==='razeRigs'){
      fill(22,20,22,24,2)
      for(const [x,y] of [[29,22],[24,39],[41,35]]){
        paint(s,x,y,7)
        place('platform',x,y,1,'destroy')
        fill(x+2,y-1,3,4,0)
        place('tower',x+2,y,1)
      }
      place('ship',39,30,1)
    }else if(objective==='lock'){
      fill(19,19,33,19,2)
      fill(32,0,4,s.n,4)
      for(const y of [21,34]){
        fill(30,y-1,4,4,1)
        place('tower',31,y,1,'destroy')
      }
      place('ship',44,28,1)
    }else{
      fill(19,20,34,33,2)
      for(const [owner,x,y] of [[2,41,18],[1,53,34],[1,41,53]]){
        fill(x,y,5,3,1)
        place('foundry',x,y,owner,'destroy')
        place('tower',x+3,y,owner)
        place('ship',x-3,y+(y===18?5:-3),owner)
      }
    }
    paint(s,20,21,7)
  }

  place('farm',7,9)
  if(objective==='lumber'){
    roads(19)
    fill(21,5,10,4,3)
    fill(5,21,4,10,3)
    clearings()
    army(['archer',15,12],['archer',12,16])
    return
  }
  place('mill',14,7)
  if(['springs','razeRigs','lock','flagship'].includes(objective))return fleet()

  place('barracks',6,6)
  if(objective==='pines'){
    fill(18,3,23,17,4)
    fill(15,11,34,3,1)
    for(const [x,y] of m.trees)paint(s,x,y,3)
    clearings()
    army(['mill',20,14],['archer',15,11],['archer',15,13],['sword',37,11,1],['sword',38,13,1])
    return
  }
  if(objective==='bows'){
    roads(30)
    fill(19,19,19,19,2)
    clearings()
    for(const [x,y] of sites){
      place('archer',x+5,y+4,1).order={type:'hold'}
      place('sword',x+3,y+3,1)
    }
    army(['archer',15,12],['archer',12,16])
    return
  }
  p.done.push('tier2')
  place('smith',10,7)
  if(objective==='engines'){
    roads(37)
    fill(12,31,28,5,1)
    fill(32,10,5,25,1)
    for(const [x,y] of [[34,11],[12,40],[34,33]]){
      fill(x-3,y-3,7,7,0)
      place('siege',x,y,1,'destroy').order={type:'hold'}
      place('sword',x-2,y-1,1)
      place('archer',x+1,y+1,1)
    }
    army(['stable',5,15],['knight',15,11],['knight',15,14],['knight',12,16])
    return
  }
  if(objective==='ransom'){
    fill(15,9,35,7,1)
    fill(18,16,26,5,2)
    clearings()
    army(['stable',5,15],['knight',15,11],['knight',15,14],['guard',14,16],['sword',31,11,1],['archer',34,13,1])
    s.ransomed=false
    return
  }
  place('works',5,15)
  if(objective==='oak'){
    fill(13,32,42,7,1)
    fill(32,13,7,42,1)
    fill(10,16,6,22,1)
    fill(15,10,23,6,1)
    fill(29,29,13,13,0)
    clearings()
    for(const [owner,x,y] of [[2,50,33],[1,34,51],[2,33,19]]){
      fill(x-3,y-3,8,8,1)
      place('mill',x,y,owner,'destroy')
      garrison(x-3,y-2,owner)
    }
    army(['siege',15,12],['guard',12,16],['archer',15,14])
    return
  }
  p.done.push('tier3','spell','storm')
  place('spire',14,9)
  if(objective==='bells'){
    roads(34)
    fill(15,14,23,5,1)
    fill(15,14,5,23,1)
    place('temple',16,15,0,'protect')
    army(['mage',15,13],['mage',13,16],['tower',21,13],['tower',13,21],['guard',20,16])
  }
  if(objective==='highgate'){
    fill(15,11,40,5,1)
    fill(11,16,5,23,1)
    fill(11,36,57,6,1)
    fill(53,11,5,56,1)
    fill(53,65,12,5,1)
    clearings()
    for(const [owner,y] of [[2,15],[1,55]]){
      fill(49,y-4,12,11,1)
      place('barracks',53,y,owner,'destroy')
      garrison(50,y-3,owner)
      garrison(56,y+4,owner)
    }
    s.entities.find(e=>e.id===s.players[1].home).landmark='destroy'
    place('mage',13,9,0,'escort').order={type:'hold'}
    army(['siege',15,12],['siege',13,16],['guard',15,14],['guard',12,16])
  }
}
