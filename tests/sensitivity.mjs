// Independent enumeration of the policy criterion, with fresh
// factorisation at each pair instead of reusing the original grid.
import assert from 'node:assert/strict'
import {field} from '../engine.mjs'
import {fieldCase} from '../cases.mjs'
import {study} from '../study.mjs'

const result=study()
assert.equal(result.plans.length,903)
assert.equal(result.scenarios.length,16)
const gaps=new Map()
const winners=new Set()
let count=0
for(const grass of [3,6,9,18])for(const built of [30,60,90,100]){
  const d=structuredClone(fieldCase)
  for(const row of d.grid)for(let i=0;i<row.length;i++){
    if(row[i]===9)row[i]=grass
    else if(row[i]===90)row[i]=built
  }
  const base=field(d).r
  const percent=new Map()
  for(const a of d.allowed)for(const b of d.allowed)if(a<b){
    percent.set(a+','+b,100*(1-field(d,[a,b]).r/base))
    count++
  }
  const highest=Math.max(...percent.values())
  const row=result.scenarios.find(s=>s.grass===grass&&s.built===built)
  const winner=row.best.ids.join()
  winners.add(winner)
  assert(Math.abs(row.base-base)<1e-8)
  assert(Math.abs(percent.get(winner)-highest)<1e-8)
  for(const [k,v] of percent)gaps.set(k,Math.max(gaps.get(k)??0,highest-v))
}
for(const p of result.plans)assert(Math.abs(p.maxGap-gaps.get(p.ids.join()))<1e-8)
const min=Math.min(...gaps.values())
assert(Math.abs(min-gaps.get(result.robust.ids.join()))<1e-8)
assert.deepEqual(result.robust.ids,[163,181])
assert.equal(winners.size,5)
console.log(JSON.stringify({count,winners:[...winners],robust:result.robust,
  defaultPair:result.plans.find(p=>p.ids.join()==='180,217')}))
