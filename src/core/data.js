export const TICK=12, TILE=32
export const MINE_STEPS=8
export const DOOR_STEPS=6
export const UNLOAD_PAUSE=3
export const CHOP_HIT=8
// Ticks that corpses and ruins remain visible.
export const FALLEN=150
export const RUBBLE=360
export const colors=['#4285ff','#ed4436','#44c97b','#c174f0','#ffab29','#30d4db','#f357a0','#eee4ca']
export const factions=['Vale Kingdom','Ashen Clans']
export const tiles=['Meadow','Dirt','Water','Forest','Cliff','Rock','Gold mine','Oil field','Stump','Spent mine']
export const themes=['Summer','Winter','Wasteland','Swamp']
export const resources=['Gold','Lumber','Oil']
export const layouts=['Great lake','Deep forest · no water']
export const SQUAD=12
export const TEAMS=4
// Read a team list with one entry per player. A match needs somebody to fight,
// so a list that puts everyone on one side counts as every side for itself.
export function lineup(teams,opponents){
  if(!Array.isArray(teams))return null
  const list=Array.from({length:opponents+1},(_,i)=>Number.isInteger(teams[i])&&teams[i]>0&&teams[i]<=TEAMS?teams[i]:0)
  return !list.some(Boolean)||list[0]&&list.every(t=>t===list[0])?null:list
}
// Opening conditions, chosen separately for the player and the computers.
export const halls=['None','Town hall','Keep','Citadel']
export const armies=[
  ['None',{}],
  ['Patrol · 2',{sword:2}],
  ['Squad · 6',{sword:3,archer:2,knight:1}],
  ['Company · 12',{sword:5,archer:4,knight:2,siege:1}],
  ['Warband · 20',{sword:7,archer:6,knight:4,siege:2,mage:1}]
]
export const startBuildings=['farm','barracks','mill','smith','tower','stable','works','spire','temple','roost']
export const openings=[
  ['Lone worker',{hall:0,workers:1,army:0,buildings:[]}],
  ['Standard',{hall:1,workers:3,army:1,buildings:[]}],
  ['Village',{hall:1,workers:5,army:2,buildings:['farm','barracks','mill']}],
  ['Stronghold',{hall:2,workers:8,army:3,buildings:['farm','barracks','mill','smith','tower','stable']}]
]
export const STANDARD=openings[1][1]
// Difficulty indices are part of the save format. Decision intervals are in
// ticks, raid times in game seconds.
export const difficulties=[
  {name:'Easy',  delay:2,think:64, troops:8, firstRaid:300,raidInterval:180,waitToScout:true},
  {name:'Normal',delay:1.5,think:42,troops:12,firstRaid:180,raidInterval:120,waitToScout:true},
  {name:'Hard',  delay:1,think:12, troops:26,firstRaid:65, raidInterval:44},
  {name:'Baby',  delay:5,think:160,troops:6, firstRaid:900,raidInterval:490,waitToScout:true}
]
export const BABY=3
export const defs={},tech={}
function unit(id,name,from,cost,hp,armor,damage,range,speed,cooldown,sight,time,food,req=[],domain='land',extra={}){
  const commands=['move','stop','hold','patrol']
  if(damage)commands.push('attack','march')
  if(id==='worker')commands.push('gather','repair','build')
  if(id==='tanker')commands.push('gather','platform')
  if(id==='mage')commands.push('spell','storm')
  defs[id]={name,from,cost,hp,armor,damage,range,speed,cooldown,sight,time,food,req,domain,commands,size:1,...extra}
}
unit('worker',['Steward','Drudge'],'hall',[65],52,0,5,1,2.6,1,6,6,1)
unit('sword',['Swordsman','Raider'],'barracks',[85,10],94,2,12,1,2.6,1,6,7,1)
unit('archer',['Longbow','Spearhunter'],'barracks',[85,40],65,0,11,5,2.5,1.2,8,8,1,['mill'],'land',{antiAir:true})
unit('guard',['Royal Guard','Ironhide'],'barracks',[135,40],155,5,17,1,2.2,1,7,11,2,['tier2','smith'])
unit('knight',['Lancer','Wolf Rider'],'stable',[165,45],175,4,20,1,3.8,1,8,13,2,['smith'])
unit('siege',['Trebuchet','Skull Tosser'],'works',[190,110],125,1,44,7,1.5,2.9,8,16,2,['smith'],'land',{blast:1.6})
unit('mage',['Runekeeper','Hexbinder'],'temple',[175,60],76,1,14,5,2.5,1.3,8,14,2,['spire'],'land',{antiAir:true})
unit('scout',['Sky Kite','Nightwing'],'roost',[70,75],68,1,0,0,4.8,0,12,8,1,[],'air')
unit('drake',['Sun Drake','Fire Wyrm'],'roost',[245,135],180,3,24,4,3.2,1.5,9,19,3,['spire'],'air',{antiAir:true})
unit('tanker',['Oil Barge','Tar Hauler'],'dock',[95,70],135,2,0,0,2.5,0,7,9,1,[],'sea')
unit('ship',['Corsair','Longship'],'dock',[125,100,40],170,3,22,6,3,1.6,9,12,2,['foundry'],'sea',{antiAir:true})
unit('galley',['Dreadnought','Ravager'],'dock',[240,130,110],285,6,48,9,2.2,2.5,10,18,3,['tier3','foundry'],'sea',{blast:1.5})

function building(id,name,size,cost,hp,time,req=[],description='',extra={}){
  defs[id]={building:true,name,size,cost,hp,time,req,description,armor:3,range:0,damage:0,sight:7,food:0,commands:[],...extra}
}
building('hall',['Town Hall','Clan Hall'],3,[360,220],1100,24,[],'Stores gold and lumber. Provides 12 food.',{supply:12,sight:11})
building('farm',['Farm','Boar Pen'],2,[70,45],350,9,[],'Provides 8 food.',{supply:8})
building('barracks',['Barracks','War Camp'],3,[165,85],710,14,['hall'],'Trains infantry and ranged troops.')
building('mill',['Sawmill','Timber Yard'],2,[115,65],460,11,['hall'],'Stores lumber and improves ranged weapons.')
building('smith',['Smithy','Forge'],2,[135,80],530,12,['barracks'],'Improves weapons and armor.')
building('tower',['Watchtower','Spike Tower'],2,[135,85],540,13,['mill'],'Fires at ground, sea and air targets.',{range:6,damage:19,cooldown:1.1,antiAir:true,sight:9})
building('dock',['Shipyard','Wharf'],3,[170,120],650,16,['mill'],'Straddles land and water. Stores oil.',{coast:true})
building('stable',['Stables','Wolf Den'],3,[175,135],640,16,['tier2','barracks'],'Trains mounted warriors.')
building('works',['Workshop','Siege Yard'],3,[180,120],600,14,['tier2','smith'],'Builds siege engines.')
building('foundry',['Foundry','Ironworks'],2,[135,100],540,12,['dock','tier2'],'Unlocks warships and naval weapons.')
building('refinery',['Refinery','Tar Works'],2,[120,95],490,12,['dock'],'Coastal storage. Increases oil loads by half.',{coast:true})
building('spire',['Astral Spire','Spirit Totem'],2,[200,155],500,15,['tier3'],'Researches spellcraft.')
building('temple',['Sanctuary','Hex Lodge'],3,[195,115],550,14,['spire'],'Trains spellcasters.')
building('roost',['Aerie','Wyrm Nest'],3,[225,150],610,16,['tier3','works'],'Trains scouts and flying beasts.')
building('platform',['Oil Rig','Tar Rig'],1,[95,55],420,8,['dock'],'Build directly on an oil field.',{sea:true})
function upgrade(id,name,from,cost,time,req,description){tech[id]={name,from,cost,time,req,description,research:true}}
upgrade('tier2',['Keep','Stronghold'],'hall',[300,180],22,['barracks','mill'],'Unlocks advanced buildings and guards.')
upgrade('tier3',['Citadel','Bastion'],'hall',[460,290],28,['tier2','smith','works'],'Unlocks magic, air and heavy warships.')
upgrade('blade','Steel blades','smith',[130,70],12,[],'Melee damage +4.')
upgrade('mail','Scale armor','smith',[155,80],14,[],'All land troops gain 2 armor.')
upgrade('bow','Bodkin tips','mill',[135,65],12,[],'Ranged infantry damage +5.')
upgrade('payload','Fire pots','works',[175,90],15,[],'Siege damage +18.')
upgrade('navy','Broadside','foundry',[160,70,75],14,[],'Warship damage +10.')
upgrade('spell',['Ward of dawn','Blood fury'],'spire',[160,95],15,[],'Allies gain armor or attack power for 18 seconds.')
upgrade('storm',['Frostfall','Ash rain'],'spire',[235,110],18,['spell'],'Area damage with slow or lingering fire.')
for(const [key,d] of Object.entries({...defs,...tech}))if(d.from)defs[d.from].commands.push(key)
export const buildings=Object.keys(defs).filter(k=>defs[k].building&&k!=='platform')
// Harbor buildings are pointless on a map without water.
const harbor=['dock','foundry','refinery']
export const available=s=>s.opts.layout===1?buildings.filter(k=>!harbor.includes(k)):buildings
export function label(key,faction=0){
  const n=(defs[key]||tech[key])?.name
  return Array.isArray(n)?n[faction]:n||key
}
// Mission indices are save IDs. Keep the original three first.
export const campaigns=[
  {title:'War for Ironvale',icon:'sword',story:'Raise the first settlement, outlast the winter and see the war through the eyes of the Clans.',chapters:[
    {title:'The First Hearth',goal:'Complete two farms and a barracks. Stockpile 800 gold.',theme:0,size:48,seed:157,faction:0,
      brief:'The river crossing is ours. Raise a settlement before the clans send their first raiders. Send two stewards to the western mine and put the third to work building.'},
    {title:'Winterwatch',goal:'Keep your original hall standing for six minutes.',theme:1,size:56,seed:719,faction:0,
      brief:'Snow has closed the high pass. A relief column will reach your hall at dawn. Guard the gaps in the cliffs with towers and longbows.'},
    {title:'Embers of the Clans',goal:'As the Ashen Clans, destroy both rival settlements and all their buildings.',theme:2,size:64,seed:431,faction:1,opponents:2,
      brief:'Two rival lords have divided the valley. Take command of the Ashen Clans, secure the gold along the causeway and break both strongholds.'}
  ]},
  {title:'The Salt Road',icon:'galley',story:'The Kingdom’s grain ships lie stranded in the marsh. Launch a fleet and break the blockade.',chapters:[
    {title:'Blackwater Quay',objective:'fleet',theme:3,size:64,seed:2819,faction:0,
      goal:'Field two Corsairs and keep 480 oil in reserve.',
      brief:'The last barge is moored south of your hall. Select it and build an Oil Rig on the slick just east of the shipyard. Each Corsair costs 40 oil. A refinery on the shore will speed up deliveries.'},
    {title:'The Teeth',objective:'batteries',theme:0,size:64,seed:5103,faction:0,
      goal:'Destroy the three island towers marked in gold.',
      brief:'At low tide the grain captains counted three forts in the channel. Your Dreadnought can fire from beyond tower range. Keep Corsairs close to intercept the Longships.'},
    {title:'Two Harbours',objective:'ports',theme:1,size:64,seed:8912,faction:0,opponents:2,
      goal:'Destroy both marked wharves. Keep your original shipyard standing.',
      brief:'Ice has driven the raiders back to the eastern shore. Sink their wharves before the lake freezes. Leave a guard at the blue shipyard and send a barge for oil if you need reinforcements.'}
  ]},
  {title:'The Red Banner',icon:'knight',story:'Unite the scattered Ashen Clans. Open the old roads and carry the banner to the gates of the Vale.',chapters:[
    {title:'The Broken Roads',objective:'outposts',theme:2,size:64,seed:7411,faction:1,sites:[[29,7],[7,29]],
      goal:'Complete a Clan Hall inside each of the two gold squares.',
      brief:'Two mining families have pledged their riders if we rebuild their halls. Follow the dirt roads east and south. Scout ahead of your Drudges and fit each hall entirely inside its boundary.'},
    {title:'The Oathbearer',objective:'escort',theme:1,size:64,seed:3267,faction:1,sites:[[51,8]],
      goal:'Escort your original Hexbinder into the gold square in the northeast.',
      brief:'Only our Hexbinder knows the words that bind the families. Clear the northern pass with Wolf Riders before moving her out. She knows Blood Fury and Ash Rain. If she falls, the pact dies with her.'},
    {title:'Kingsfall',objective:'halls',theme:0,size:72,seed:1571,faction:1,opponents:2,
      goal:'Raze both marked Town Halls. Other buildings may stand.',
      brief:'The lords of the Vale have barred the eastern road. Move your Skull Tossers along the north bank or take the central causeway. Break the two seats of power and the families will ride under one banner.'}
  ]},
  {title:'The Hollow Crown',icon:'mage',story:'Trace the source of a bitter frost with the Kingdom’s Runekeepers and take the fight into the sky.',chapters:[
    {title:'Signs in the Mire',objective:'survey',theme:3,size:64,seed:8319,faction:0,sites:[[35,6],[7,38],[36,44]],
      goal:'Reveal the centre of each gold square and research Frostfall.',
      brief:'Three stone rings have surfaced in the marsh. Send your Sky Kite to chart them. At the Astral Spire, study Ward of Dawn first, then Frostfall. Your Aerie can replace a lost scout.'},
    {title:'Seven Minutes of Snow',objective:'vigil',theme:1,size:64,seed:5927,faction:0,opponents:2,
      goal:'Defend the original Astral Spire for seven minutes.',
      brief:'The rings point to a buried crown. Our scholars need seven minutes to free it from the ice. Fortify the two roads to the spire, keep a Steward nearby for repairs and use Frostfall against clustered raiders.'},
    {title:'Crown of Cinders',objective:'totems',theme:2,size:72,seed:9301,faction:0,
      goal:'Destroy all three marked Spirit Totems.',
      brief:'The crown is empty. The Clans drew its fire into three totems on the heights. Send Sun Drakes over the cliffs or bring siege engines through the passes. Draw the defenders away before striking the totems.'}
  ]},
  {title:'The Iron Pact',icon:'guard',story:'The mountain smiths will arm the Ashen Clans if you save their furnaces and drive the siege crews out of the pass.',chapters:[
    {title:'Cold Forges',objective:'restore',theme:1,size:64,seed:6302,faction:1,
      goal:'Repair both blue Forges to full health. Lose either one and the pact is broken.',
      brief:'The smiths fled when the pass fell. Send Drudges down the east and south roads and right-click the damaged Forges. Repairs cost lumber. Put a guard on each road before the raiders return.'},
    {title:'The Iron Muster',objective:'muster',theme:2,size:64,seed:2417,faction:1,sites:[[32,10]],
      goal:'Research Steel blades and Scale armor, then gather four Ironhides in the gold square.',
      brief:'The smiths have kept their word. Use the Forge to temper both weapons and armor. Train Ironhides at the War Camp and send them east together. Clear the muster ground before calling a halt.'},
    {title:'Hammerfall',objective:'works',theme:0,size:72,seed:4019,faction:1,opponents:2,
      goal:'Destroy both marked Workshops while keeping both blue Forges standing.',
      brief:'Two lords have dragged their engines onto the old trade roads. Our smiths are still working at the forks. Hold both roads with Spike Towers and send Skull Tossers to silence the Workshops.'}
  ]},
  {title:'The River Wardens',icon:'ship',story:'A flood has cut the Vale in two. Recover the stranded barges, secure the fords and hunt down the raider fleet.',chapters:[
    {title:'The Floodplain',objective:'barges',theme:3,size:64,seed:5389,faction:0,sites:[[13,21]],
      goal:'Bring both blue Oil Barges into the gold bay. Keep both alive.',
      brief:'The northern barge drifted east. The other lies downriver to the south. Send the Corsairs ahead to clear the bends, then sail both crews home to the bay below your shipyard.'},
    {title:'Stone and Timber',objective:'fords',theme:0,size:64,seed:7805,faction:0,sites:[[27,10],[10,27]],
      goal:'Build a Watchtower inside each gold square. Keep both sites fortified for 60 consecutive seconds.',
      brief:'The bridges have washed away. Our wagons can cross at two shallow fords if your towers cover them. Send troops ahead of the Stewards. If either ford loses its last tower, the wagons must start over.'},
    {title:'The Admirals',objective:'admirals',theme:1,size:64,seed:7417,faction:0,opponents:2,
      goal:'Sink both marked Ravagers and destroy both marked wharves.',
      brief:'The two admirals have anchored their flagships at opposite ends of the eastern shore. Draw fire with Corsairs and let your Dreadnoughts work from range. The Foundry can improve their guns.'}
  ]},
  {title:'Wings of Ash',icon:'drake',story:'Raise a brood of Fire Wyrms in the wastes and lead the Ashen Clans over the mountain wall into the Vale.',chapters:[
    {title:'The Hatchery',objective:'brood',theme:2,size:64,seed:6323,faction:1,
      goal:'Keep the blue Spirit Totem intact. Complete a Wyrm Nest and field two Fire Wyrms.',
      brief:'The brood needs shelter before the cold sets in. Your Bastion and Siege Yard are ready. Gather lumber, build a Wyrm Nest and train two Fire Wyrms. The Spirit Totem must survive until both take flight.'},
    {title:'A Trail of Sparks',objective:'beacons',theme:1,size:64,seed:1703,faction:1,sites:[[32,6],[43,31],[9,44]],
      goal:'Fly the blue Fire Wyrm into all three gold squares in any order. It must survive.',
      brief:'The old watch fires have gone out. Only the first wyrm carries a living coal. Send a Nightwing ahead to spot the Longbows. Once a fire is lit, its square disappears from the map.'},
    {title:'The Sky War',objective:'aeries',theme:0,size:72,seed:8207,faction:1,opponents:3,
      goal:'Destroy all three marked Aeries and protect your original Wyrm Nest.',
      brief:'Three Vale houses have taken to the air. Watch for their Sun Drakes at the passes. Leave Spearhunters near the nest and send your brood across the cliffs to strike each Aerie.'}
  ]},
  {title:'The Green March',frontier:true,icon:'archer',story:'Follow the royal foresters through a pine barrier and reclaim the woodland settlements before the last great oaks fall.',chapters:[
    {title:'The Timber Levy',objective:'lumber',theme:0,size:64,seed:9113,faction:0,sites:[[21,8],[8,21]],
      goal:'Build a Sawmill in each clearing and stockpile 900 lumber.',
      brief:'The foresters owe the crown enough boards for a bridge. Follow the east and south tracks to the gold squares. Build close to the trees so the Stewards can unload at the new mills.'},
    {title:'Through the Pines',objective:'pines',trees:[[26,11],[26,12],[26,13]],theme:1,size:64,seed:3331,faction:0,sites:[[40,9]],
      goal:'Fell all three marked pines, then bring a Steward to the eastern clearing.',
      brief:'Snow has buried the high road. Our only path runs between two cliff faces. Have your Stewards cut the three trees across the pass and send soldiers through the opening before the work crew.'},
    {title:'The Bow Line',objective:'bows',theme:3,size:64,seed:2709,faction:0,sites:[[30,9],[9,30]],
      goal:'Research Bodkin tips and station at least two Longbows in each gold square at once.',
      brief:'The marsh splits the road around a flooded grove. Spearhunters have claimed the high ground on both sides. Use your Swordsmen to draw fire, then order the Longbows to hold position.'},
    {title:'The Last Oak',objective:'oak',theme:0,size:72,seed:4792,faction:0,opponents:2,sites:[[32,32]],
      goal:'Raze the three marked Timber Yards and complete a Town Hall on the central island.',
      brief:'The logging camps are sending timber east to the Clans. Take the causeway to the island and stop the shipments. Save 360 gold and 220 lumber to give the foresters a permanent home.'}
  ]},
  {title:'The Black Tide',frontier:true,icon:'tanker',story:'Take command of the Clan fleet. Tap the tar springs, break the harbour gates and bring a stolen flagship back into battle.',chapters:[
    {title:'Twin Springs',objective:'springs',theme:3,size:64,seed:1252,faction:1,
      goal:'Complete two Tar Rigs and a Tar Works. Keep 540 oil in reserve.',
      brief:'Two dark slicks lie just beyond the Wharf. Send a Tar Hauler to build on each one. A Drudge can build the Tar Works across the shore to increase the size of each delivery.'},
    {title:'Race for the Sound',objective:'razeRigs',theme:0,size:64,seed:8095,faction:1,
      goal:'Destroy all three marked Oil Rigs before the convoy arrives.',
      brief:'The Vale has sent empty barges to the sound. Burn the rigs before they can load. You have five minutes on Normal or ten on Baby. A Ravager can hit a rig from beyond the range of a Watchtower.'},
    {title:'The Stone Lock',objective:'lock',theme:1,size:64,seed:4281,faction:1,sites:[[43,25]],
      goal:'Destroy both lock towers, then bring two Longships into the eastern basin.',
      brief:'A stone wall seals the canal. The sluice will open when both towers fall. Keep your Longships behind the Ravager until the water rushes through, then move them into the gold square.'},
    {title:'Flag of the Deep',objective:'flagship',theme:2,size:72,seed:5308,faction:1,opponents:2,
      goal:'Destroy three marked Foundries. Keep the original blue Ravager afloat.',
      brief:'The captured flagship still carries the old admiral’s pennant. Take the foundries along the far shore. Train more ships at the Wharf to screen the flagship from enemy fire.'}
  ]},
  {title:'The Bell Road',frontier:true,icon:'siege',story:'The bells of Highgate have fallen silent. Find the missing Runekeeper, defend her sanctuary and lead the relief column home.',chapters:[
    {title:'The Silent Road',objective:'engines',theme:2,size:64,seed:7016,faction:0,
      goal:'Destroy all three marked Skull Tossers without losing your original Town Hall.',
      brief:'The Clans have hidden engines along the old pilgrimage road. Ride down the siege crews with Lancers. Watch the gaps in the ridge for their guards.'},
    {title:'The Ransom',objective:'ransom',theme:3,size:64,seed:7739,faction:0,sites:[[43,10],[8,15]],
      goal:'Take a Lancer and 1,200 gold to the exchange. Escort the freed Runekeeper to the camp.',
      brief:'The captors wait east of the marsh. Payment is automatic when a Lancer reaches the gold square with enough gold in your treasury. Lead the Runekeeper back to the new square south of your hall. She must survive.'},
    {title:'Three Peals',objective:'bells',theme:1,size:64,seed:6351,faction:0,
      goal:'Protect the original Sanctuary and defeat all three marked waves.',
      brief:'Each peal calls another band of raiders down the roads. The first wave leaves after one minute on Normal or five on Baby. The next two follow one minute apart. Use Frostfall to slow the columns.'},
    {title:'Return to Highgate',objective:'highgate',theme:0,size:80,seed:9761,faction:0,opponents:2,sites:[[52,36]],
      goal:'Break both marked War Camps and the eastern Clan Hall. Bring the blue Runekeeper to Highgate alive.',
      brief:'The great bell hangs between the two roads. Bring Trebuchets to clear the approaches, then send the Runekeeper to ring it. Keep her out of the fighting until you have a safe path.'}
  ]}
]
export const missions=[]
for(const [campaign,book] of campaigns.entries()){
  for(const [chapter,m] of book.chapters.entries()){
    m.id=missions.length
    missions.push({...m,campaign,chapter,frontier:!!book.frontier})
  }
}
