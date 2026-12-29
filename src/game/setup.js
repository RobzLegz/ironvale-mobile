// Match setups, ported from the desktop menu code in main.js without the DOM:
// the last custom game, saved game modes, teams and starting conditions.
import {factions,themes,difficulties,BABY,layouts,halls,armies,openings,lineup,TEAMS} from '../core/data.js'
import {create,defaults,opening} from '../core/world.js'
import {read,write} from '../core/storage.js'

export const speeds=[[.5,'Slow'],[1,'Normal'],[1.5,'Fast'],[2,'Very fast']]
// Every row of the Custom Game screen: label, option, choices.
export const setup=[
  ['Your faction','faction',factions.map((n,i)=>[i,n])],
  ['Opponents','opponents',Array.from({length:7},(_,i)=>[i+1,String(i+1)])],
  ['Enemies','rival',[...factions,'Mixed'].map((n,i)=>[i,n])],
  ['Difficulty','difficulty',[BABY,0,1,2].map(i=>[i,difficulties[i].name])],
  ['Map type','layout',layouts.map((n,i)=>[i,n.split(' · ')[0]])],
  ['Season','theme',themes.map((n,i)=>[i,n])],
  ['Map size','size',[[48,'Small'],[64,'Medium'],[96,'Large'],[128,'Huge']]],
  ['Resources','wealth',[[0,'Low'],[1,'Standard'],[2,'Abundant']]],
  ['Game speed','speed',speeds],
  ['Fog of war','fog',[[true,'On'],[false,'Off']]]
]
export const alliances=[
  ['Every side for itself',[0,0,0,0,0,0,0,0]],
  ['You against everyone',[1,2,2,2,2,2,2,2]],
  ['Two teams',[1,2,1,2,1,2,1,2]]
]
export const allianceOf=o=>alliances.findIndex(([,t])=>t.slice(0,o.opponents+1).join()===o.teams.slice(0,o.opponents+1).join())
// The next team for one player. Skip any that would leave nobody to fight.
export function nextTeam(o,i){
  const n=o.opponents+1
  for(let step=1;step<=TEAMS;step++){
    const teams=o.teams.map((t,j)=>j===i?(t+step)%(TEAMS+1):t)
    if(!(teams[0]&&teams.slice(0,n).every(t=>t===teams[0])))return teams
  }
  return o.teams
}
// For example: You + Computer 2 vs Computers 1, 3
export function sides(o){
  const teams=lineup(o.teams,o.opponents)
  if(!teams||!teams.some((t,i)=>t&&teams.indexOf(t)!==i))return alliances[0][0]
  const groups=new Map()
  teams.forEach((t,i)=>{const k=t||'solo'+i;groups.set(k,[...groups.get(k)||[],i])})
  return [...groups.values()].map(list=>{
    const bots=list.filter(Boolean)
    return [...list[0]===0?['You']:[],...bots.length?['Computer'+(bots.length>1?'s ':' ')+bots.join(', ')]:[]].join(' + ')
  }).join(' vs ')
}
export const randomSeed=()=>Math.floor(Math.random()*100000)
// Reopen with the last match's choices. Unknown values fall back to the defaults.
export function restoreSetup(saved){
  const from=saved&&typeof saved==='object'?saved:{}
  const o={...defaults,size:48,rival:2,seed:randomSeed()}
  for(const [,k,choices] of setup)if(choices.some(([v])=>v===from[k]))o[k]=from[k]
  o.teams=Array.from({length:8},(_,i)=>{const t=from.teams?.[i];return Number.isInteger(t)&&t>=0&&t<=TEAMS?t:0})
  o.start=[opening(from.start?.[0]),opening(from.start?.[1])]
  return o
}
export const lastSetup=()=>restoreSetup(read('custom',{}))
export const rememberSetup=o=>write('custom',o)
export const presetOf=plan=>openings.findIndex(([,a])=>JSON.stringify(opening(a))===JSON.stringify(plan))
const plural=(n,name)=>n+' '+name+(n===1?'':'s')
export function summary(plan){
  const preset=openings[presetOf(plan)]
  if(preset)return String(preset[0])
  return [plan.hall?halls[plan.hall]:'No hall',plural(plan.workers,'worker'),plan.army?armies[plan.army][0].split(' · ')[0]:'no army',
    ...plan.buildings.length?[plural(plan.buildings.length,'extra building')]:[]].join(', ')
}
// Named setups. Skip anything unreadable, so one bad entry never hides the rest.
export function savedModes(){
  const list=read('modes',[])
  return Array.isArray(list)?list.filter(m=>m&&typeof m.name==='string'&&m.name&&m.setup&&typeof m.setup==='object'):[]
}
export function modeSetup(mode){
  const o=restoreSetup(mode.setup)
  if(!mode.fresh&&Number.isInteger(mode.setup.seed))o.seed=mode.setup.seed>>>0
  return o
}
export function modeLines(mode,o){
  return [
    [plural(o.opponents,'computer'),difficulties[o.difficulty].name,layouts[o.layout].split(' · ')[0],o.size+' × '+o.size,mode.fresh?'New map each time':'Map '+o.seed].join(' · '),
    'You: '+summary(o.start[0])+' · Computers: '+summary(o.start[1])+(o.opponents>1?' · '+sides(o):'')
  ]
}
// Returns an error to show, or an empty string. With `replace` the entry of
// that name is updated in place, otherwise a new one is added.
export function storeMode(name,fresh,o,replace=''){
  const title=name.trim(),list=savedModes()
  if(!title)return 'Enter a name for this mode.'
  const at=replace?list.findIndex(m=>m.name===replace):-1
  if(list.some((m,i)=>i!==at&&m.name.toLowerCase()===title.toLowerCase()))return 'A mode with this name already exists.'
  const entry={name:title,fresh,setup:o}
  if(at<0)list.push(entry);else list[at]=entry
  return write('modes',list)?'':'Storage is unavailable or full.'
}
export const deleteMode=name=>write('modes',savedModes().filter(m=>m.name!==name))
// Build the match. Only plain copies go in, so a running game never edits a setup.
export function begin(o,title){
  return create({...o,title,start:JSON.parse(JSON.stringify(o.start))})
}
