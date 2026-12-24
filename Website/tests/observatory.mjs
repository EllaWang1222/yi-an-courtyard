import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import { createServer,preview } from 'vite'

const offline=process.argv.includes('--offline')
const production=process.argv.includes('--production')
const server=offline||production?null:await createServer({server:{host:'127.0.0.1',port:5194,strictPort:true}})
await server?.listen()
const release=production?await preview({base:'/YiAn-Courtyard/',preview:{host:'127.0.0.1',port:5194,strictPort:true}}):null
const browser=await chromium.launch({executablePath:process.env.YIAN_CHROME??'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless:true,args:['--enable-unsafe-swiftshader','--no-proxy-server']})
const page=await browser.newPage({viewport:{width:1440,height:900}})
const errors=[]
const checks={}
page.on('pageerror',e=>errors.push(e.message))
page.on('crash',()=>errors.push('Chromium renderer crashed'))
page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,1000))})
page.setDefaultTimeout(60000)
if(!offline&&!production)await page.route('**/src/garden.ts',async route=>{
  const response=await route.fetch()
  await route.fulfill({response,body:await response.text()+`
    const loadForTest=Garden.prototype.load;
    Garden.prototype.load=function(...args){window.testGarden=this;return loadForTest.apply(this,args)};
  `})
})
const dialog=page.locator('#panel')
const prompt=page.locator('#approach')
const button=(name)=>page.getByRole('button',{name,exact:true})
const openByGuide=async name=>{await button(name).click();await prompt.getByRole('button',{name:'开始',exact:true}).click()}
const moveNear=(id,room)=>page.evaluate(({id,room})=>{
  const g=window.testGarden
  if(room)g.visit(room)
  const box=g.assetBox(id)
  const center=box.getCenter(g.player.clone())
  const height=g.player.y
  const start=g.footing.nearest([center.x,-center.z,height],1.6)
  if(!start)throw new Error('No safe point by '+id)
  g.placePlayer(start)
  g.face(id)
  g.onPosition()
}, {id,room})
const select=id=>page.evaluate(id=>{
  const g=window.testGarden
  g.select(g.items.get(id))
},id)
try {
  const start=performance.now()
  const url=offline?pathToFileURL(resolve('index.html')).href:'http://127.0.0.1:5194/'+(production?'YiAn-Courtyard/':'')
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await page.locator('#stage[data-loaded=true]').waitFor({timeout:240000})
  await page.locator('#enter').click()
  await (await import('./enter-yard.mjs')).enterYard(page)
  await page.locator('#walk[aria-pressed=true]').waitFor()
  await page.locator('#orbit').click()
  checks.startupMs=Math.round(performance.now()-start)
  checks.nodes=Number(await page.locator('#stage').getAttribute('data-nodes'))
  await openByGuide('望月寻景')
  const survey=await page.evaluate(async()=>{
    const {targets,tasks}=await import('/src/observatory.ts')
    const g=window.testGarden
    const results=[]
    for(const [x,y] of [[-4.58,11.5],[-3.565,13.775],[-6,14.45],[-4.58,14.55],[-3.15,14.6],[-6,13.14],[-6.15,14.55],[-5.85,14.45],[-5.45,14.1]]){
      const h=g.footing.height(x,y)
      if(!h)continue
      g.placePlayer([x,y,h])
      g.updateRoom()
      const scores={}
      for(const task of tasks){
        const {center:c}=targets[task.id]
        g.setAim([c.x,-c.z,c.y])
        const test=g.observatory.check(task.id,g.camera,document.getElementById('viewfinder'),g.renderer.domElement)
        scores[task.id]=[test.framed,test.clear]
      }
      results.push({eye:g.camera.position.toArray(),room:g.currentRoom,scores})
    }
    return {results,targets,tasks}
  })
  console.log(survey.results.map(r=>[r.eye,Object.values(r.scores).map(v=>v[1]).join(',')]),errors)
  await writeFile('../Renders/Web/survey.json',JSON.stringify(survey,null,2))
  await page.evaluate(()=>{
    const g=window.testGarden
    g.placePlayer([-3.04,14.7,1.961]);g.updateRoom();g.onPosition()
  })
  assert.ok(await page.locator('#weather').isHidden())
  await page.evaluate(async()=>{
    const g=window.testGarden,c=(await import('/src/observatory.ts')).targets.peaks.center
    g.setAim([c.x,-c.z,c.y])
  })
  await page.waitForFunction(()=>window.testGarden.observatory.ready)
  await page.keyboard.press('e')
  assert.match(await page.locator('#toast').innerText(),/受挡/)
  checks.blocked=true
  await page.locator('#aim-help').click()
  await page.locator('#guide-toggle').click()
  const aim=id=>page.evaluate(async id=>{
    const {targets}=await import('/src/observatory.ts')
    const g=window.testGarden,c=targets[id].center
    g.setAim([c.x,-c.z,c.y])
    document.getElementById('stage').focus()
  },id)
  const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('yian.courtyard.progress.v1')))
  const path='../Renders/Web/observatory-'
  const group='landscape_observation_game'
  const data=JSON.parse(await readFile('../asset_data/poetry.json','utf8'))
  await page.waitForFunction(()=>window.testGarden.observatory.ready)
  await page.evaluate(()=>window.testGarden.setAim([-4.58,13.15,2.73]))
  await page.keyboard.press('e')
  await dialog.getByText('恢复默认').click()
  checks.desk=true
  for(const task of survey.tasks){
    const {id,time,weather}=task
    if(await page.evaluate(({time,weather})=>{
      const e=window.testGarden.observatory
      return e.time!==time||e.weather!==weather
    },task)){
      await page.keyboard.press('e')
      await dialog.getByRole('button',{name:time,exact:true}).click()
      await dialog.getByRole('button',{name:weather,exact:true}).click()
      await dialog.getByRole('button',{name:'应用环境'}).click()
    }
    if(id==='snow'){
      await page.locator('#hint-budget').click()
      await page.locator('#target-guide').waitFor()
    }
    if(id==='rain'){
      await page.locator('#orbit').click()
      await page.waitForTimeout(1800)
      await page.screenshot({path:path+'orbit.png'})
      assert.equal(await page.evaluate(()=>window.testGarden.observatory.weather),'雨')
      await page.locator('#walk').click()
      assert.equal(await page.evaluate(()=>window.testGarden.observatory.weather),'雨')
      checks.orbit=true
    }
    await aim(id)
    await page.waitForFunction(()=>window.testGarden.observatory.ready&&document.getElementById('toast').hidden)
    await page.waitForTimeout(250)
    if(!process.argv.includes('--fast'))await page.screenshot({path:path+id+'.png'})
    await page.keyboard.press('e')
    assert.match(await dialog.innerText(),/观测成功/)
    assert.equal(await dialog.locator('.verse').count(),task.rows.length)
    if(id!=='snow')await page.locator('#close').click()
    const saved=await state()
    assert.ok(saved.stages[group].observed.includes(id),id)
    assert.ok(data.verses.filter(v=>task.rows.includes(v.source_row_id)).every(v=>saved.sources[group].includes(v.verse_id)))
    checks[id]=saved.sources[group].length
    console.log(id,checks[id])
  }
  assert.equal(checks.snow,117)
  assert.doesNotMatch(await dialog.innerText(),/李清照 · /)
  await page.locator('#close').click()
  const [x,y]=await page.evaluate(()=>{
    const g=window.testGarden,c=g.observatory.book.position
    g.setAim([c.x,-c.z,c.y])
    return [innerWidth/2,innerHeight/2]
  })
  await page.mouse.click(x,y)
  await dialog.waitFor()
  assert.match(await dialog.innerText(),/117/)
  await page.locator('#close').click()
  await page.locator('#guide-toggle').click()
  await button('坐上秋千').click()
  await page.waitForTimeout(800)
  await page.screenshot({path:path+'swing.png'})
  assert.ok(await page.locator('#viewfinder').isHidden())
  assert.equal(await page.evaluate(()=>window.testGarden.observatory.active),false)
  checks.swing=true
  await dialog.waitFor()
  await page.locator('#close').click()
  checks.sky=await page.evaluate(()=>{
    const g=window.testGarden
    const dome=g.observatory.group.children[0]
    const rooms=Object.keys(g.locations.rooms)
    for(const room of rooms){
      g.visit(room)
      g.setAim([g.player.x,-g.player.z+6,g.player.y+14])
      g.draw()
      if(!dome.visible||dome.frustumCulled||!g.observatory.group.visible||g.observatory.weather!=='雪'||g.renderer.getContext().getError())throw Error(room)
    }
    return rooms
  })
  assert.deepEqual(errors,[])
}finally{
  console.log(errors)
  await writeFile('../Renders/Web/observatory-results.json',JSON.stringify({checks,errors},null,2))
  await browser.close();await server?.close()
}
