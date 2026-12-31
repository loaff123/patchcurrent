export {parse} from './parse.mjs'
import {fieldCase} from './cases.mjs'

export const credit='© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. https://doi.org/10.5281/zenodo.7254221 · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ · Clipped, reprojected, aggregated and reclassified to hypothetical costs.'
function matchesClip(grid){
  if(grid.length!==14||grid[0].length!==18)return false
  const grass=grid[0][5],built=grid[0][6]
  return fieldCase.grid.every((row,i)=>row.every((t,j)=>grid[i][j]===(t===9?grass:t===90?built:t)))
}

function check(d){
  if(!d||Object.getPrototypeOf(d)!==Object.prototype||
     Object.keys(d).length!==4||Object.keys(d).sort().join(',')!=='allowed,grid,sink,source')throw Error('Expected grid, source, sink and allowed')
  const {grid,source,sink,allowed}=d
  const row=a=>Array.isArray(a)&&a.length>=2&&a.length<=20
  if(!row(grid)||!row(grid[0])||Array.from(grid).some(r=>!row(r)||r.length!==grid[0].length||
    Array.from(r).some(x=>!Number.isInteger(x)||x<0||x>100)))throw Error('Use a rectangular 2–20 by 2–20 grid of integers from 0 to 100')
  const z=grid.flat(),w=grid[0].length
  const valid=i=>Number.isInteger(i)&&z[i]>0
  if(!valid(source)||!valid(sink)||source===sink)throw Error('Choose two different open terminals')
  if(!Array.isArray(allowed)||allowed.length>200||new Set(allowed).size!==allowed.length||
    Array.from(allowed).some(i=>!valid(i)||z[i]<=1||i===source||i===sink))
    throw Error('Choose up to 200 distinct non-terminal cells with cost above 1')
  const seen=new Set([source])
  for(const i of seen){
    for(const j of [i-w,i+w,i%w?i-1:-1,(i+1)%w?i+1:-1])if(z[j]>0)seen.add(j)
  }
  if(seen.size!==z.filter(Boolean).length)throw Error('All open cells must be connected by sides')
  return {z,w}
}

// Keep row-major indices. Blocked nodes and the grounded sink have identity
// rows, and sink entries of every right-hand side are zero.
function circuit(d,ids){
  const {z,w}=check(d),n=z.length,g=d.sink
  if(!Array.isArray(ids)||ids.length>2||new Set(ids).size!==ids.length||
     Array.from(ids).some(x=>!d.allowed.includes(x)))throw Error('Choose at most two eligible cells')
  for(const id of ids)z[id]=1
  const l=new Float64Array(n*n),edges=[],incident=Array.from(z,()=>[])
  function edge(i,j){
    if(!z[j])return
    const c=2/(z[i]+z[j]),e={i,j,c}
    edges.push(e);incident[i].push(e);incident[j].push(e)
    if(i!==g)l[i*n+i]+=c
    if(j!==g)l[j*n+j]+=c
    if(i!==g&&j!==g)l[i*n+j]=-c
  }
  for(let i=0;i<n;i++){
    if(!z[i]||i===g)l[i*n+i]=1
    if(!z[i])continue
    if(i>=w)edge(i,i-w)
    if(i%w)edge(i,i-1)
  }
  // Grounded Laplacian is positive definite, half-bandwidth at most w.
  for(let i=0;i<n;i++){
    const start=Math.max(0,i-w)
    for(let j=start;j<=i;j++){
      let a=l[i*n+j]
      for(let k=start;k<j;k++)a-=l[i*n+k]*l[j*n+k]
      if(i===j&&!(a>0))throw Error('Nonpositive circuit pivot')
      l[i*n+j]=i===j?Math.sqrt(a):a/l[j*n+j]
    }
  }
  function column(id){
    const x=new Float64Array(n)
    if(id===g||!z[id])return x
    x[id]=1
    for(let i=id;i<n;i++){
      for(let j=Math.max(id,i-w);j<i;j++)x[i]-=l[i*n+j]*x[j]
      x[i]/=l[i*n+i]
    }
    for(let i=n-1;i>=0;i--){
      for(let j=i+1;j<=Math.min(n-1,i+w);j++)x[i]-=l[j*n+i]*x[j]
      x[i]/=l[i*n+i]
    }
    return x
  }
  return {z,edges,incident,column,v:column(d.source)}
}

export function field(input,ids=[]){
  const {v,edges}=circuit(input,ids)
  const current=Array(v.length).fill(0)
  for(const {i,j,c} of edges){
    const half=Math.abs(v[i]-v[j])*c/2
    current[i]+=half;current[j]+=half
  }
  current[input.source]=current[input.sink]=1
  return {r:v[input.source],potential:Array.from(v),current}
}

export function solve(input){
  const {z,incident,column,v}=circuit(input,[])
  const base=v[input.source],eps=1e-10*Math.max(1,base)
  const cells=input.allowed.toSorted((a,b)=>a-b)
  const inverse=[],block=new Float64Array(64),y=new Float64Array(8),work=[]
  for(const a of cells)for(const e of incident[a]){
    inverse[e.i]??=column(e.i)
    inverse[e.j]??=column(e.j)
  }
  // Woodbury correction on the union of affected edges. A shared edge is
  // included once with BOTH endpoint costs replaced.
  function score(ids){
    const [a,b]=ids
    let m=0
    for(const e of incident[a])work[m++]=e
    if(b!==undefined)for(const e of incident[b])if(e.i!==a&&e.j!==a)work[m++]=e
    let gain=0
    for(let k=0;k<m;k++){
      const {i,j,c}=work[k],u=inverse[i],w=inverse[j]
      const delta=2/((i===a||i===b?1:z[i])+(j===a||j===b?1:z[j]))-c
      let t=v[i]-v[j]
      for(let h=0;h<=k;h++){
        const f=work[h]
        let s=u[f.i]-u[f.j]-w[f.i]+w[f.j]
        if(k===h)s+=1/delta
        for(let p=0;p<h;p++)s-=block[k*8+p]*block[h*8+p]
        const x=k===h?Math.sqrt(s):s/block[h*9]
        block[k*8+h]=x
        if(h<k)t-=x*y[h]
      }
      y[k]=t/block[k*9]
      gain+=y[k]*y[k]
    }
    if(!Number.isFinite(gain)||gain>=base)throw Error('Invalid resistance update')
    return {ids,r:base-gain}
  }
  function pick(list){
    let min=Infinity
    for(const x of list)min=Math.min(x.r,min)
    return list.find(x=>x.r<=min+eps)??null
  }
  const singles=cells.map(i=>score([i])),pairs=[]
  for(let i=0;i<cells.length;i++)for(let j=i+1;j<cells.length;j++)pairs.push(score([cells[i],cells[j]]))
  const best=pick(pairs.length?pairs:singles)
  let greedy=best,standalone=best
  if(pairs.length){
    const first=pick(singles).ids[0],second=pick(singles.filter(s=>s.ids[0]!==first)).ids[0]
    const withFirst=pairs.filter(p=>p.ids.includes(first))
    greedy=pick(withFirst)
    standalone=withFirst.find(x=>x.ids.includes(second))
  }
  const report={input:structuredClone(input),base,singles,pairs,best,greedy,standalone}
  if(matchesClip(input.grid))report.credit=credit
  return report
}

export function csv({base,singles,pairs}){
  const out=['first_id,second_id,resistance,reduction',',,'+base+',0']
  for(const {ids:[a,b],r} of [...singles,...pairs])out.push([a,b,r,base-r].join(','))
  return out.join('\n')+'\n'
}
