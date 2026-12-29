// Touch orders take longer than a mouse and hotkeys, so on mobile computer
// opponents work, grow and raid more slowly than on desktop. The table is
// indexed like difficulties in the shared core, which itself stays unchanged.
// Delays must divide 60 and 90 evenly: loads and banks are whole numbers.
import {difficulties} from '../core/data.js'

const paces=[
  {delay:3,  think:96, troops:6, firstRaid:480, raidInterval:270},
  {delay:2.5,think:64, troops:9, firstRaid:330, raidInterval:200},
  {delay:1.5,think:24, troops:18,firstRaid:150, raidInterval:80},
  {delay:6,  think:200,troops:5, firstRaid:1200,raidInterval:600}
]
// The app no longer offers missions, but older saves of the survival mission
// still load. It lasts six minutes and must still see a raid.
const SURVIVAL=1,LATEST=300

export function applyPace(s){
  difficulties.forEach((level,i)=>{
    Object.assign(level,paces[i])
    if(s.opts.mission===SURVIVAL)level.firstRaid=Math.min(level.firstRaid,LATEST)
  })
}
