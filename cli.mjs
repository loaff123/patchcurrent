import {openSync,readSync,closeSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {solve,csv,field,parse} from './engine.mjs'

function read(path){
  const fd=path&&path!=='-'?openSync(path,'r'):0
  try{
    const b=Buffer.alloc(2**24+1)
    let size=0
    while(size<b.length){
      const n=readSync(fd,b,size,b.length-size)
      if(!n)break
      size+=n
    }
    if(size===b.length)throw Error('Input exceeds 16 MiB')
    return parse(new TextDecoder('utf8',{fatal:true}).decode(b.subarray(0,size)))
  }finally{if(fd!==0)closeSync(fd)}
}

try{
  const [op,file,...extra]=process.argv.slice(2)
  if(extra.length||file!==undefined&&!['--csv','--verify','--example','--field'].includes(op))
    throw Error('See --help')
  const show=x=>console.log(JSON.stringify(x))
  if(op==='--help')console.log(`Patchcurrent · 景观连通性
node cli.mjs                  Demo / 示例
node cli.mjs --study          Melbourne sensitivity / 墨尔本敏感性
node cli.mjs --example [demo|fieldCase|bottleneck|sparse]   Input / 输入
node cli.mjs file.json        All scores / 全部组合
node cli.mjs --csv report.json   Export / 导出
node cli.mjs --verify report.json   Replay / 重算
node cli.mjs --field < choice.json   {input,ids} / 电位及电流
node cli.mjs --batch < list.json   Up to 100 inputs / 最多 100 组
Use - for stdin / 用 - 从标准输入读取`)
  else if(op==='--study')show((await import('./study.mjs')).study())
  else if(op==='--batch'){
    const list=read()
    if(!Array.isArray(list)||list.length>100||list.reduce((s,d)=>s+(d?.allowed?.length??0)**2,0)>300000)throw Error('Batch limit exceeded')
    show(list.map(d=>solve(d)))
  }else if(op==='--field'){
    const data=read(file)
    if(!data||Object.keys(data).length!==2||Object.keys(data).sort().join(",")!=="ids,input"||!Array.isArray(data.ids))throw Error("Expected input and ids")
    show(field(data.input,data.ids))
  }else if(['--verify','--csv'].includes(op)){
    const report=read(file)
    if(!isDeepStrictEqual(report,solve(report.input)))throw Error('Report differs from replay')
    if(op==='--verify')console.log('Verified')
    else process.stdout.write(csv(report))
  }else if(op==='--example'){
    const cases=await import('./cases.mjs')
    if(!Object.hasOwn(cases,file??'demo'))throw Error('Unknown example')
    show(cases[file??'demo'])
  }else if(op===undefined){
    const {fieldCase}=await import('./cases.mjs')
    const {base,best,greedy,standalone,pairs}=solve(fieldCase)
    show({example:'fieldCase',base,best,greedy,standalone,pairs:pairs.length})
  }else show(solve(read(op)))
}catch(e){console.error(e.message);process.exitCode=1}
