// Which command sits in which cell of the command grid, as rows from the
// bottom up. Rows are right-aligned, so the last cell of a row is the corner
// under the thumb. A command keeps its cell for as long as the selection
// lasts: an unavailable one leaves a gap (null), its neighbours never move.
import {defs,tech,buildings} from '../core/data.js'

export const COLUMNS=5
const PER_PAGE=8
// Moving, harvesting, repairing and attacking a visible target are all plain
// taps on the battlefield, so only commands a tap cannot express get a cell.
// Queue is the touch version of holding Shift. It sits farthest from the thumb.
const TROOPS=['queue','patrol','hold','stop','attack'],CREW=['queue','stop','build','platform'],MAGIC=['spell','storm']

export function slots(kind,{done=[],queue=0,page=0,list=buildings}={}){
  if(page){
    const cells=list.slice((page-1)*PER_PAGE,page*PER_PAGE)
    while(cells.length<PER_PAGE)cells.push(null)
    // Back takes the corner cell that Build had, so a double tap on Build
    // closes the page again instead of picking a building.
    return [[...cells.slice(0,4),'cancel'],[...cells.slice(4),'more']]
  }
  const d=defs[kind]
  if(!d.building){
    const crew=kind==='worker'||kind==='tanker'
    return [crew?CREW:TROOPS,MAGIC].map(row=>row.filter(k=>k==='queue'||d.commands.includes(k))).filter(row=>row.length)
  }
  if(!d.commands.length)return []
  const cells=d.commands
    .filter(k=>k!=='tier3')
    .map(k=>k==='tier2'&&done.includes(k)?'tier3':k)
    .map(k=>tech[k]&&done.includes(k)?null:k)
  if(d.commands.some(k=>defs[k]))cells.push('rally')
  cells.push(queue?'cancel':null)
  return cells.some(Boolean)?[cells]:[]
}
