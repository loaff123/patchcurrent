import {chromium} from "playwright"
import {createServer} from "node:http"
import {mkdirSync,readFileSync} from "node:fs"
import {resolve} from "node:path"
import {createRequire} from "node:module"
import {execFileSync} from "node:child_process"
import assert from "node:assert/strict"
import {demo,fieldCase,bottleneck,sparse} from "../cases.mjs"

const dir=resolve(process.env.CAPTURE||"dist/shots")
mkdirSync(dir,{recursive:true})
const root=resolve(process.env.STATIC_ROOT||".")
const files=["index.html","style.css","app.mjs","engine.mjs","cases.mjs","parse.mjs","study.mjs","LICENSE"]
const disk=f=>readFileSync(resolve(root,f))
const prefix="/patchcurrent/"
let url=process.argv[2], server
if(!url){
  server=createServer((req,res)=>{
    const f=req.url.slice(prefix.length)||"index.html"
    if(!req.url.startsWith(prefix)||!files.includes(f))return res.writeHead(404).end()
    const mime=f.endsWith(".json")?"application/json":f.endsWith(".mjs")?"text/javascript":f==="LICENSE"?"text/plain":f.endsWith(".css")?"text/css":"text/html"
    res.writeHead(200,{"Content-Type":mime+";charset=utf-8"}).end(disk(f))
  })
  await new Promise(done=>server.listen(0,"127.0.0.1",done))
  url="http://127.0.0.1:"+server.address().port+prefix
}
assert.equal(new URL(url).pathname,prefix)
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||"/usr/bin/chromium"})
console.log("Chromium", browser.version(),process.argv[2]||prefix)
try{
 await Promise.all([1280,390,320].map(async width=>{
  const page=await browser.newPage({viewport:{width,height:width>500?950:844},isMobile:width<500,hasTouch:width<500})
  const errors=[],seen=new Set(), checks=[]
  page.setDefaultTimeout(45000)
  page.on("pageerror",e=>errors.push(e.message))
  page.on("console",m=>{if(["error","warning"].includes(m.type()))errors.push(m.text())})
  page.on("requestfailed",r=>errors.push(r.url()))
  page.on("response",r=>{
    if(r.url().startsWith("blob:"+new URL(url).origin+"/"))return
    const name=r.url().slice(url.length)||"index.html"
    if(!r.ok()||!r.url().startsWith(url)||!files.includes(name))errors.push(r.url())
    else{
      seen.add(name)
      checks.push(r.body().then(b=>b.equals(disk(name))||name).catch(e=>e.message))
    }
  })
  const get=id=>page.locator("#"+id)
  const shot=async label=>page.screenshot({path:resolve(dir,width+"-"+label+".png"),fullPage:true})
  let scans=0,replays=0
  async function audit(){
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    const violations=await page.evaluate(async()=>(await axe.run()).violations.map(v=>[v.id,v.impact,v.nodes.map(n=>n.target)]))
    assert.deepEqual(violations,[])
    scans++
  }
  async function save(id){
    const [dl]=await Promise.all([page.waitForEvent("download"),get(id).click()])
    return dl
  }
  async function download(label,expected){
    const file=resolve(dir,width+"-"+label+".json")
    await (await save("json")).saveAs(file)
    const data=JSON.parse(readFileSync(file))
    assert.deepEqual(data.input,expected)
    assert.equal(execFileSync(process.execPath,["cli.mjs","--verify",file],{encoding:"utf8"}).trim(),"Verified")
    replays++
    return data
  }
  const value=id=>get(id).textContent()
  const cell=i=>page.locator('#map button[data-id="'+i+'"]')
  async function ready(){
    await page.locator("#picked",{hasText:"37, 38"}).waitFor()
    await page.addScriptTag({path:createRequire(import.meta.url).resolve("axe-core/axe.min.js")})
    assert.equal(await page.locator("html").getAttribute("lang"),"en")
    assert.equal(await value("pairCount"),"2850 pairs")
  }
  await page.goto(url)
  await ready();await audit();await shot("demo")
  const report=await download("demo",demo)
  const dl=await save("csv")
  assert(readFileSync(await dl.path()).equals(execFileSync(process.execPath,["cli.mjs","--csv","-"],{input:JSON.stringify(report)})))
  await get("method").press("Enter");await get("guide").waitFor()
  await audit();await page.keyboard.press("Escape")
  for(const [key,expected] of [['greedy','101, 102'],['standalone','38, 102'],['best','37, 38']]){
    await get(key).click();assert.equal(await value("picked"),expected)
  }
  await get("clear").click()
  await cell(37).click()
  await cell(37).press("ArrowRight")
  assert(await cell(38).evaluate(e=>document.activeElement===e))
  await page.keyboard.press("Space")
  assert.equal(await value("picked"),"37, 38")
  await cell(38).click()
  await get("partner").click()
  assert.equal(await value("picked"),"37, 38")
  for(const name of ['before','after','gain']){
    await get("layer").selectOption(name)
    await audit()
    if(name==='after')await shot(name)
  }
  for(const [name,d] of Object.entries({bottleneck,sparse,fieldCase})){
    await get("example").selectOption(name)
    const r=await download(name,d)
    assert.equal(await value('picked'),r.best.ids.join(', '))
    await audit();await shot(name)
    if(name==="sparse")assert.equal(r.pairs.length,0)
    if(name==="fieldCase"){
      assert.match(r.credit,/WorldCover/)
      assert.equal(await value('picked'),'180, 217')
      assert.match(await value('regret'),/2.575/)
      await get("robust").click()
      assert.equal(await value('picked'),'163, 181')
      assert.match(await value('regret'),/1.324/)
      const data=readFileSync(await (await save("studyFile")).path())
      assert(data.equals(execFileSync(process.execPath,["cli.mjs","--study"])))
      await get('grass').selectOption('3');await get('built').selectOption('30')
      assert.equal(await value("picked"),"56, 226")
      await get("lang").click()
      assert.equal(await page.locator("html").getAttribute("lang"),"zh-CN")
      assert.equal(await value("picked"),"56, 226")
      await audit();await shot("zh")
      await get("edit").click();await audit();await page.keyboard.press("Escape")
      await get("lang").click()
    }
  }
  await get("edit").click()
  await get("source").fill('{"grid":[],"grid":[]}')
  await get("apply").click();await get("invalid").waitFor()
  assert.match(await value("invalid"),/Duplicate/)
  const empty={grid:[[1,1],[1,1]],source:0,sink:3,allowed:[]}
  await get("source").fill(JSON.stringify(empty))
  await get("apply").click()
  assert(await get("best").isDisabled())
  assert.equal(await value("base"),"1")
  await audit();await download("empty",empty)
  await get("import").setInputFiles({name:"bad.json",mimeType:"application/json",buffer:Buffer.from("{}")})
  await get("notice").waitFor()
  assert.equal(await value("base"),"1")
  await get("import").setInputFiles(resolve(dir,width+"-demo.json"))
  await page.locator("#picked",{hasText:"37, 38"}).waitFor()
  const wide={grid:Array.from({length:20},()=>Array(20).fill(100)),source:0,sink:399,
    allowed:Array.from({length:200},(_,i)=>i+1)}
  await get('import').setInputFiles({name:'wide.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(wide))})
  await page.locator("#pairCount",{hasText:"19900 pairs"}).waitFor()
  await cell(1).press("End")
  assert(await cell(399).evaluate(e=>document.activeElement===e))
  if(width<500)assert(await page.locator(".viewport").evaluate(e=>e.scrollLeft>0))
  await audit()
  const wideFile=await (await save('json')).path()
  assert(readFileSync(wideFile).length<2**23)
  assert.equal(execFileSync(process.execPath,['cli.mjs','--verify',wideFile],{encoding:'utf8'}).trim(),'Verified')
  replays++
  await get('example').selectOption('demo')
  await get('import').setInputFiles(wideFile)
  await page.locator("#pairCount",{hasText:"19900 pairs"}).waitFor()
  await page.reload()
  await ready()
  const license=await page.locator('a[download="LICENSE.txt"]').evaluate(async a=>{
    const response=await fetch(a.href)
    return response.ok ? Array.from(new Uint8Array(await response.arrayBuffer())) : []
  })
  assert(Buffer.from(license).equals(disk("LICENSE")))
  assert.deepEqual(seen,new Set(files))
  assert.deepEqual((await Promise.all(checks)).filter(x=>x!==true),[])
  assert.deepEqual(errors,[])
  console.log({width,scans,replays,files:files.length,errors})
  await page.close()
 }))
} finally {await browser.close();server?.close()}
