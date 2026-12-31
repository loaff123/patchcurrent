import {solve,field,parse,csv} from './engine.mjs'
import {scenario,study,grassCosts,builtCosts} from './study.mjs'
import * as cases from './cases.mjs'

const $=id=>document.getElementById(id)
const text=(id,str)=>{$(id).textContent=str}
const words=[...document.querySelectorAll('[data-zh]')].map(el=>[el,el.textContent])
let zh=false, report, data, costs, allowed, singles, plans, original, updated
let sensitivity
let picked=[], cursor=0, version=0
const t=(en,cn)=>zh?cn:en
const fmt=(n,digits=5)=>String(+n.toPrecision(digits))
const fraction=g=>fmt(100*g/report.base,4)+'%'
const ids=a=>a.slice().sort((a,b)=>a-b)
const list=a=>ids(a).join(', ')||'—'
const gain=p=>Math.max(0,report.base-p.r)
const colors={
  cost:['#125b4e','#659758','#d0d77a','#f1c27b','#c96844'],
  current:['#114042','#117169','#58ab83','#cddc78','#ffdf72'],
  gain:['#e6efe1','#a2d2bb','#4bab9d','#237885','#073d53']
}
function translate(){
  document.documentElement.lang=t('en','zh-CN')
  document.title='Patchcurrent · '+t('Landscape connectivity','景观连通性')
  for(const [el,en] of words)el.textContent=t(en,el.dataset.zh)
  $('lang').lang=t('zh-CN','en')
  text('lang',t('简中','EN'))
  $('layer').setAttribute('aria-label',t('Map layer','地图图层'))
  $('map').setAttribute('aria-label',t('Patch map','地块图'))
  const help=[
    [t('What does R measure?','阻力 R 是什么？'),t(
      'Inject one unit of current at A and ground B. The voltage difference gives dimensionless effective resistance R. A lower value means greater connectivity under these assumptions. Zero-cost codes are blocked. Each open cell connects to its four direct neighbours using the mean of the two costs as edge resistance.',
      '从 A 注入单位电流，B 接地。两端的电位差为无量纲的等效阻力 R，越低表示模型中的连通性越强。编码 0 表示阻隔。只连接上下左右相邻的可通行地块，连边阻值为两端成本的平均值。')],
    [t('Read the map','读图'),t(
      'The colour ramp uses a square-root scale. A dot marks a candidate. A gold diamond marks a selected cell. Original cost always shows the unmodified landscape. Current layers use the same scale before and after. Each cell shows half the total absolute flow along its edges, with A and B fixed at 1. Single gain is the decrease in R from changing one cell alone. Grey-green background cells on this layer are unavailable.',
      '色阶按平方根缩放。圆点表示候选，金色菱形表示已选。原始阻力图始终显示改造前的地表。前后电流图共用色标。每块地的电流为相邻边电流绝对值之和的一半，A 和 B 记为 1。单块收益指只改变这一块时 R 的减少量，该图层灰绿色背景表示不可选。')],
    [t('Compare equal budgets','同一预算下比较'),t(
      'Each choice reduces the cell cost to 1. Joint search considers every pair. Greedy fixes the best single cell and then looks for its best partner. Independent picks the two largest standalone gains. With fewer than two candidates, all available cells are used. Interaction is joint gain minus the sum of the two single gains. Positive values indicate complementarity and negative values indicate overlap.',
      '每次选择将该块阻力降至 1。联合搜索比较所有地块对。逐步贪心先固定单块收益最高的地块，再寻找最合适的搭档。独立排名直接取单块收益最高的两块。不足两块时全部选取。交互收益为联合收益减去两项单块收益之和，正数表示互补，负数表示收益重叠。')],
    [t('Bring your own grid','自定义网格'),t(
      'Use a rectangular grid with 2–20 rows and columns and integer costs 0–100. All open cells must connect. Source and sink are distinct open cells. List up to 200 distinct candidate IDs in allowed. They must cost more than 1 and exclude both terminals. Cell 0 is the top-left corner. Count across each row. Loading a report recomputes from its inputs only. Displayed results are rounded.',
      '矩形网格行列数均为 2–20，成本取 0–100 的整数。可通行区域须连通。source 与 sink 是两个不同的可通行端点。allowed 列出至多 200 个不同候选编号，须成本大于 1 且不能为端点。左上角编号为 0，按行从左到右编号。载入报告时只取输入重新计算。显示值经过舍入。')]
  ]
  $('help').replaceChildren()
  for(const [h,p] of help){
    const title=document.createElement('h3'),line=document.createElement('p')
    title.textContent=h;line.textContent=p
    $('help').append(title,line)
  }
  text('notice','')
  if(report)render()
}

function run(input,name='custom'){
  const r=solve(input)
  const selected=r.best?.ids.slice()??[]
  const before=field(input),after=field(input,selected)
  version++
  report=r;data=input;original=before;updated=after;picked=selected
  costs=data.grid.flat()
  allowed=new Set(data.allowed)
  singles=new Map(report.singles.map(p=>[p.ids[0],p]))
  plans=new Map(report.pairs.map(p=>[p.ids.join(),p]))
  $('example').value=name
  $('uncertainty').hidden=name!=='fieldCase'
  if(name==='fieldCase'){
    sensitivity??=study()
    if(input===cases.fieldCase){$('grass').value='9';$('built').value='90'}
  }
  $('layer').value='cost'
  text('notice','')
  cursor=picked[0]??data.source
  const map=$('map'),w=data.grid[0].length
  map.style.setProperty('--cols',w)
  map.style.setProperty('--limit',Math.round(w*Math.min(76,575/data.grid.length))+'px')
  map.replaceChildren(...costs.map((_,id)=>{
    const b=document.createElement('button')
    b.dataset.id=id
    if(!allowed.has(id))b.setAttribute('aria-disabled','true')
    if(id===data.source||id===data.sink){
      const marker=document.createElement('span')
      marker.textContent=id===data.source?'A':'B'
      b.append(marker)
    }
    b.onfocus=()=>{move(id);inspect(id)}
    b.onmouseenter=()=>inspect(id)
    b.onclick=()=>{
      move(id)
      if(!allowed.has(id)){inspect(id);return}
      choose(picked.includes(id)?picked.filter(n=>n!==id):[...picked.slice(-1),id])
    }
    return b
  }))
  $('map').parentElement.scrollTo(0,0)
  render()
}
function choose(next){
  const state=field(data,ids(next))
  picked=next.slice();updated=state
  render()
}
function move(id){
  const buttons=$('map').children
  buttons[cursor].tabIndex=-1
  cursor=id
  buttons[cursor].tabIndex=0
}
$('map').onkeydown=e=>{
  const w=data.grid[0].length
  const next={
    ArrowRight:cursor%w<w-1?cursor+1:cursor,
    ArrowLeft:cursor%w?cursor-1:cursor,
    ArrowDown:cursor+w,
    ArrowUp:cursor-w,
    Home:0,End:costs.length-1
  }[e.key]
  if(!Number.isInteger(next))return
  e.preventDefault()
  if(next>=0&&next<costs.length)$('map').children[next].focus()
}
$('map').onmouseleave=()=>inspect(cursor)

function point(id){
  const type=id===data.source?'A':id===data.sink?'B':t('ID','编号')
  if(!costs[id])return [type+' '+id,t('Blocked','阻隔')]
  const cost=costs[id]+(picked.includes(id)?' → 1':'')
  const flow=[original,updated].map(x=>fmt(x.current[id],3)).join(' → ')
  return [type+' '+id,t('Cost ','阻力 ')+cost,t('Current ','电流 ')+flow,
    allowed.has(id)?t('Single gain ','单块收益 ')+fmt(gain(singles.get(id)),4):t('Fixed','固定')]
}
function inspect(id){
  $('inspect').replaceChildren(...point(id).map((s,i)=>{
    const el=document.createElement(i?'span':'b')
    el.textContent=s
    return el
  }))
}
function paint(){
  const layer=$('layer').value
  const palette=colors[layer]??colors.current
  const single=layer==='gain',cost=layer==='cost'
  const values=single?costs.map((_,i)=>allowed.has(i)?gain(singles.get(i)):0):
    cost?costs:layer==='before'?original.current:updated.current
  const high=cost||single?Math.max(...values):1
  const low=cost?Math.min(...values.filter(Boolean)):0
  // A square-root ramp gives small currents more visible separation.
  text('min',fmt(low,4));text('max',fmt(high,4))
  $('scale').style.background='linear-gradient(to right,'+palette.join(',')+')'
  $('scale').title=t('Square-root colour scale','平方根色阶')
  for(const [id,x] of values.entries()){
    const b=$('map').children[id],can=allowed.has(id),selected=picked.includes(id)
    b.className='cell'+(can?' candidate':'')+(selected?' selected':'')+(!costs[id]?' blocked':'')
    b.tabIndex=id===cursor?0:-1
    if(can)b.setAttribute('aria-pressed',String(selected))
    b.setAttribute('aria-label',point(id).join(' · '))
    if(!costs[id])continue
    const f=high>low?4*Math.sqrt(Math.min(1,Math.max(0,(x-low)/(high-low)))):0
    const i=Math.min(3,Math.floor(f))
    b.style.setProperty('--cell',single&&!can?'#c6d1cb':
      'color-mix(in srgb,'+palette[i]+' '+100*(1-f+i)+'%,'+palette[i+1]+')')
  }
  inspect(cursor)
}
function render(){
  const isField=$('example').value==='fieldCase'
  text('origin',isField?t(
    'Melbourne, Australia · ESA WorldCover 2021 · 100 m cells. Tree 1, crop 25, bare 32. Only grass, crop and bare cells are eligible. Terminals and costs are hypothetical. This exercise does not assess the value of grasslands.',
    '澳大利亚墨尔本 · ESA WorldCover 2021 · 每格 100 米。林地 1、农田 25、裸地 32。仅可选草地、农田和裸地。端点与阻力值均为假设，本练习不评估草地的生态价值。'):'')
  if(isField){
    const chosen=sensitivity.plans.find(p=>list(p.ids)===list(picked))
    const robust=sensitivity.robust
    text('regret',chosen?t('Selected pair · maximum loss '+fmt(chosen.maxGap,4)+' pp','所选方案最多损失 '+fmt(chosen.maxGap,4)+' 个百分点'):t('Select two cells for comparison.','选择两块地进行比较。'))
    text('robust',t('Minimise loss · ','最小化损失 · ')+list(robust.ids)+' ('+fmt(robust.maxGap,4)+t(' pp)',' 个百分点)'))
  }
  const plan=picked.length===2?plans.get(ids(picked).join()):picked.length?singles.get(picked[0]):{r:report.base}
  text('base',fmt(report.base))
  text('result',fmt(plan.r))
  text('saving',fraction(gain(plan)))
  text('picked',list(picked))
  $('clear').disabled=!picked.length
  const delta=gain(plan)-picked.reduce((sum,id)=>sum+gain(singles.get(id)),0)
  const tiny=1e-10*Math.max(1,report.base)
  let message=t('Choose a dotted cell to see its effect.','选择带圆点的地块查看效果。')
  if(!allowed.size)message=t('No candidates. Edit the input to allow a change.','暂无候选，请编辑输入。')
  if(picked.length===1)message=t('This patch alone reduces R by ','仅选这一块使 R 减少 ')+fmt(gain(plan))
  if(picked.length===2){
    message=Math.abs(delta)<=tiny?t('The two individual gains add up within numerical tolerance.','在数值容差内，联合收益等于两块独立收益之和。'):
      t('Together these cells reduce R by '+fmt(Math.abs(delta),4)+(delta>0?' more':' less')+' than the sum of their single gains.',
        '两块的联合收益比各自单独改造的收益之和'+(delta>0?'多 ':'少 ')+fmt(Math.abs(delta),4)+'。')
  }
  text('interaction',message)
  $('partner').hidden=picked.length!==1||allowed.size<2
  if(!$('partner').hidden){
    const fixed=picked[0],pairs=report.pairs.filter(p=>p.ids.includes(fixed))
    const minimum=Math.min(...pairs.map(p=>p.r))
    const other=pairs.find(p=>p.r<=minimum+tiny).ids.find(id=>id!==fixed)
    text('partner',t('Add best partner · ID ','添加最佳搭档 · 编号 ')+other)
    $('partner').onclick=()=>choose([fixed,other])
  }
  text('pairCount',report.pairs.length+t(' pairs',' 对'))
  const labels=[['best',t('Joint search','联合搜索')],['greedy',t('Greedy','逐步贪心')],['standalone',t('Independent','独立排名')]]
  for(const [key,name] of labels){
    const b=$(key),p=report[key]
    b.disabled=!p
    b.setAttribute('aria-pressed',String(Boolean(p)&&list(p.ids)===list(picked)))
    const title=document.createElement('span'),value=document.createElement('b')
    value.textContent=p?fraction(gain(p)):'—'
    title.append(name,value)
    const bar=document.createElement('i'),fill=document.createElement('em')
    fill.style.width=(p&&gain(report.best)>tiny?Math.min(100,100*gain(p)/gain(report.best)):0)+'%'
    bar.append(fill)
    const info=document.createElement('small')
    info.textContent=p?t('ID ','编号 ')+list(p.ids)+' · R '+fmt(p.r):t('No candidates','无候选')
    b.replaceChildren(title,bar,info)
    b.onclick=()=>choose(p.ids)
  }
  const gap=report.best?report.greedy.r-report.best.r:0
  text('difference',!report.pairs.length?t('Fewer than two cells are available.','可选地块少于两块。'):gap>tiny?
    t('Joint search reduces R by '+fmt(gap,4)+' more than greedy.','联合搜索比逐步贪心多降低 '+fmt(gap,4)+' 的阻力。'):
    t('Greedy matches the joint result within tolerance.','在容差内，逐步贪心达到联合搜索的精度。'))
  paint()
}
function error(e){
  if(e instanceof SyntaxError)return t('Check JSON syntax.','请检查 JSON 语法。')
  if(!zh)return e.message
  return {
    'Expected grid, source, sink and allowed':'输入必须包含 grid、source、sink 和 allowed。',
    'Use a rectangular 2–20 by 2–20 grid of integers from 0 to 100':'请使用矩形网格，行列均为 2–20，整数取值为 0–100。',
    'Choose two different open terminals':'请选择两个不同的可通行端点。',
    'Choose up to 200 distinct non-terminal cells with cost above 1':'候选地块至多 200 个，须成本大于 1，不能重复或包含端点。',
    'All open cells must be connected by sides':'所有可通行地块须通过共边相连。',
    'Duplicate key':'不能使用重复字段。',
    'Use finite values and plain integers':'请输入有限数值，整数请使用普通十进制形式。'
  }[e.message]||e.message
}
function fromText(s){
  if(new TextEncoder().encode(s).length>2**23)throw Error(t('Limit 8 MiB.','文件上限为 8 MiB。'))
  const value=parse(s)
  run(value?.input&&Array.isArray(value.pairs)?value.input:value)
}
$('lang').onclick=()=>{zh=!zh;translate()}
$('method').onclick=()=>$('guide').showModal()
$('example').onchange=e=>run(cases[e.target.value],e.target.value)
$('layer').onchange=paint
$('clear').onclick=()=>choose([])
$('edit').onclick=()=>{
  version++
  text('invalid','')
  $('source').value=JSON.stringify(data,null,2).replace(/\[\s+([0-9,\s]+)\s+\]/g,(_,s)=>'['+s.replace(/\s+/g,'')+']')
  $('editor').showModal()
}
$('apply').onclick=()=>{
  try{fromText($('source').value);$('editor').close()}
  catch(e){text('invalid',error(e))}
}
$('load').onclick=()=>$('import').click()
$('import').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  const seq=++version
  e.target.value=''
  try{
    if(file.size>2**23)throw Error(t('Limit 8 MiB.','文件上限为 8 MiB。'))
    const buffer=await file.arrayBuffer()
    if(seq!==version)return
    fromText(new TextDecoder('utf-8',{fatal:true}).decode(buffer))
    text('notice',t('Inputs loaded and recomputed.','已导入输入并重新计算。'))
  }catch(err){if(seq===version)text('notice',error(err))}
}
function save(ext,type,s){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([s],{type}))
  a.download='patchcurrent.'+ext
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
$('json').onclick=()=>save('json','application/json',JSON.stringify(report,null,2)+'\n')
$('csv').onclick=()=>save('csv','text/csv',csv(report))
for(const [id,choices] of [['grass',grassCosts],['built',builtCosts]]){
  for(const c of choices)$(id).add(new Option(String(c),String(c)))
  $(id).onchange=()=>run(scenario(+$('grass').value,+$('built').value),'fieldCase')
}
$('robust').onclick=()=>choose(sensitivity.robust.ids)
$('studyFile').onclick=()=>save('study.json','application/json',JSON.stringify(sensitivity)+'\n')
translate()
run(cases.demo,'demo')
