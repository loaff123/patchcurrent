import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import os from 'node:os'
import {solve,field} from '../engine.mjs'
import {demo,fieldCase} from '../cases.mjs'

const seed=204801
let state=seed
function draw(n){
  state=(Math.imul(1664525,state)+1013904223)>>>0
  return Math.floor(n*state/2**32)
}
function design(w,h,k){
  const z=Array.from({length:w*h},()=>[1,2,4,9,30,60,100][draw(7)])
  const source=w*draw(h),sink=w*draw(h)+w-1
  const pool=z.flatMap((v,i)=>i!==source&&i!==sink&&v>1?[i]:[])
  const allowed=[]
  while(allowed.length<k&&pool.length)allowed.push(pool.splice(draw(pool.length),1)[0])
  assert.equal(allowed.length,k)
  return {grid:Array.from({length:h},(_,i)=>z.slice(i*w,i*w+w)),source,sink,allowed}
}
const inputs=Array.from({length:220},()=>design(7+draw(4),6+draw(4),10+draw(9)))
const save=(n,d)=>writeFileSync('dist/'+n+'.json',JSON.stringify(d,null,2)+'\n')
const names=['standalone','greedy','current']
const stats={seed,cases:inputs.length,comparisons:0,methods:{}}
for(const name of names)stats.methods[name]={losses:0,tied:0,failures:[]}
const times=[],losses=[],errors=[]
function fromScratch(input){
  const cells=input.allowed.toSorted((a,b)=>a-b)
  const r=[field(input).r]
  for(const i of cells)r.push(field(input,[i]).r)
  for(const i of cells)for(const j of cells)if(i<j)r.push(field(input,[i,j]).r)
  return r
}
function trial(input,i){
  const timing={}
  let r,full
  for(const fresh of [i%2,1-i%2]){
    const t=performance.now()
    if(fresh)full=fromScratch(input)
    else r=solve(input)
    timing[fresh?'rebuild':'joint']=performance.now()-t
  }
  const list=[r.base,...r.singles.map(x=>x.r),...r.pairs.map(x=>x.r)]
  assert.equal(list.length,full.length)
  const err=Math.max(...list.map((v,j)=>Math.abs(v-full[j])/Math.max(1,full[j])))
  assert(err<=1e-8)
  errors.push(err)
  const eps=1e-8*Math.max(1,r.base)
  assert(r.best.r<=Math.min(...full)+eps)
  const flow=field(input).current
  const hot=input.allowed.toSorted((a,b)=>flow[b]-flow[a]||a-b).slice(0,2).sort((a,b)=>a-b)
  const current=r.pairs.find(p=>String(p.ids)===String(hot))
  const results={base:r.base,best:r.best,current,greedy:r.greedy,standalone:r.standalone}
  if(i>=inputs.length){
    stats[i===inputs.length?'demo':'fieldCase']=results
    return timing
  }
  times.push(timing)
  stats.comparisons+=full.length
  const gaps={}
  for(const name of names){
    const metric=stats.methods[name],delta=results[name].r-r.best.r
    assert(delta>=-eps)
    gaps[name]=delta
    if(delta>eps){
      metric.losses++
      if(metric.failures.length<2)metric.failures.push({i,input,...results})
    }else metric.tied++
  }
  losses.push(gaps)
}
inputs.forEach(trial)
const demoMs=trial(demo,inputs.length),fieldMs=trial(fieldCase,inputs.length+1)
assert(stats.methods.greedy.losses>0&&stats.demo.greedy.r>stats.demo.best.r)
const suiteMs=Object.fromEntries(['joint','rebuild'].map(k=>[k,times.reduce((s,t)=>s+t[k],0)]))
save('baseline',{...stats,losses})
const ms=[]
for(let i=0;i<12;i++){
  const input=design(20,20,200)
  const t=performance.now(),r=solve(input)
  ms.push(performance.now()-t)
  assert.equal(r.pairs.length,19900)
  for(const row of [r.best,r.greedy,r.standalone,r.pairs[10000]]){
    const direct=field(input,row.ids).r
    assert(Math.abs(direct-row.r)<1e-8*Math.max(1,direct))
  }
}
const p95=ms.toSorted((a,b)=>a-b)[Math.ceil(ms.length*.95)-1]
const peakMiB=process.resourceUsage().maxRSS/1024
const env={node:process.version,cpu:os.cpus()[0].model,arch:os.arch(),os:os.type()+' '+os.release()}
const maxScaledError=Math.max(...errors)
save('bench',{env,suiteMs,demoMs,fieldMs,ms,p95,peakMiB,maxScaledError,times,errors})
console.log({suiteMs,demoMs,fieldMs,p95,peakMiB,maxScaledError,comparisons:stats.comparisons,
  losses:names.map(k=>stats.methods[k].losses)})
assert(p95<2000&&peakMiB<400)
