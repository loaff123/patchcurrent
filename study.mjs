import {solve,credit} from './engine.mjs'
import {fieldCase} from './cases.mjs'

// Finite set of assumptions only. The classification, eligibility mask,
// interventions and terminal locations are held fixed across all 16 cases.
export const grassCosts=[3,6,9,18], builtCosts=[30,60,90,100]
export function scenario(grass,built){
  if(!grassCosts.includes(grass)||!builtCosts.includes(built))throw Error('Unknown scenario')
  return {...fieldCase,grid:fieldCase.grid.map(row=>row.map(x=>x===9?grass:x===90?built:x))}
}
export function study(){
  const scenarios=[],plans=[]
  for(const grass of grassCosts)for(const built of builtCosts){
    const {base,best,pairs}=solve(scenario(grass,built))
    const min=Math.min(...pairs.map(p=>p.r))
    scenarios.push({grass,built,base,best})
    for(const [j,pair] of pairs.entries()){
      const gap=100*(pair.r-min)/base
      const record=plans[j]??={ids:pair.ids,maxGap:-1,worst:null}
      if(gap>record.maxGap){
        record.maxGap=gap
        record.worst={grass,built}
      }
    }
  }
  const minimum=Math.min(...plans.map(p=>p.maxGap))
  const robust=plans.find(p=>p.maxGap<=minimum+1e-8)
  return {credit,input:structuredClone(fieldCase),scenarios,plans,robust}
}
