import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {solve,field,parse,csv} from '../engine.mjs'
import {demo,bottleneck,sparse,fieldCase} from '../cases.mjs'
const close=(x,y)=>assert(Math.abs(x-y)<1e-8*Math.max(1,Math.abs(y)))
const small={grid:[[1,100],[1,1]],source:0,sink:3,allowed:[1]}
const invalid=[null,{},[],{...small,extra:1},...[
  {grid:[[1,1],[0]]},{grid:[[1,0],[0,1]]},{grid:[[1,0,2],[1,0,2]]},
  {grid:[[1,-1],[1,1]]},{grid:[[1,101],[1,1]]},{grid:[[1,1.5],[1,1]]},
  {grid:[Array(21).fill(2),Array(21).fill(2)]},{grid:[null,[]]},
  {source:3},{sink:4},{sink:'3'},{allowed:null},{allowed:[0]},
  {allowed:[1,1]},{allowed:['1']},{allowed:[3]},{allowed:[2]},
  {allowed:Array(201).fill(1)}
].map(x=>({...small,...x}))]
for(const x of invalid)assert.throws(()=>solve(x))
for(const ids of [null,[1,1],[2],[1,2,3]])assert.throws(()=>field(small,ids))
for(const x of ['{"x":0,"\\u0078":1}','[1.0]','1e309','-0','1e-500','9007199254740992'])assert.throws(()=>parse(x))
for(const [args,input,re] of [
  [['--field'],JSON.stringify({input:small,id:[1]}),/Expected input and ids/],
  [['--field'],JSON.stringify({input:small,ids:[1],other:2}),/Expected input and ids/],
  [['--batch'],JSON.stringify(Array(101).fill(small)),/Batch limit/],
  [['-'],Buffer.from([255]),/encoded data/],
  [['-'],' '.repeat(2**24+1),/16 MiB/]
]){
  const x=spawnSync(process.execPath,['cli.mjs',...args],{input,encoding:'utf8'})
  assert.equal(x.status,1);assert.match(x.stderr,re)
}
close(field(small,[1]).r,1)
assert.equal(solve({...small,allowed:[]}).best,null)
assert.deepEqual(solve(sparse).best.ids,[8])
const r=solve(demo)
assert.deepEqual(r.best.ids,[37,38])
assert.deepEqual(r.greedy.ids,[101,102])
assert.deepEqual(r.standalone.ids,[38,102])
assert(r.best.r<r.greedy.r&&r.greedy.r<r.standalone.r)
for(const input of [demo,bottleneck,sparse,fieldCase]){
  const f=solve(input),b=solve({...input,source:input.sink,sink:input.source,allowed:input.allowed.toReversed()})
  assert.deepEqual(b.best.ids,f.best.ids)
  assert.equal(f.pairs.length,input.allowed.length*(input.allowed.length-1)/2)
  f.pairs.forEach((x,i)=>close(x.r,b.pairs[i].r))
  assert.deepEqual(parse(JSON.stringify(f)),f)
  const lines=csv(f).trim().split('\n')
  assert.equal(lines.length,2+f.pairs.length+f.singles.length)
  assert(lines.every(row=>row.split(',').length===4))
}
// 209 cells in series. All positive nodes lie on a single path.
const path=Array.from({length:20},(_,y)=>Array.from({length:20},(_,x)=>
  y%2===0||y<19&&x===(y%4===1?19:0)?100:0))
const allowed=path.flat().flatMap((v,i)=>v&&i!==0&&i!==360?[i]:[]).slice(0,200)
const snake={grid:path,allowed,source:0,sink:360}
const chain=solve(snake)
close(chain.base,20800)
assert.equal(chain.pairs.length,19900)
for(const option of chain.pairs)close(option.r,20800-198)
assert.deepEqual(chain.best.ids,[1,2])
const direct=field(snake,[1,2])
direct.current.forEach((v,i)=>close(v,+!!path.flat()[i]))
assert.throws(()=>solve({...snake,allowed:allowed.concat(379)}))
console.log(JSON.stringify({invalid:invalid.length,seriesPairs:chain.pairs.length,
  shared:chain.best.ids,demoPairs:r.pairs.length,greedy:r.greedy.ids,joint:r.best.ids}))
