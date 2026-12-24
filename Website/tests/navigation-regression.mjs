import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { createServer, preview } from 'vite'

const chromiumPath=process.env.YIAN_CHROME??'C:/Program Files/Google/Chrome/Application/chrome.exe'
const output='../Renders/Web'
const nav=JSON.parse(await readFile('../Documentation/Web_Walk_Check.json','utf8'))
assert.equal(nav.rooms_with_safe_spawn,9)
assert.equal(nav.reachable_rooms.length,9)
assert.ok(nav.gates.every(gate=>gate.central_route.every(Boolean)))

const server=await createServer({server:{host:'127.0.0.1',port:5187,strictPort:true}})
await server.listen()
const release=await preview({base:'/YiAn-Courtyard/',preview:{host:'127.0.0.1',port:5188,strictPort:true}})
const browser=await chromium.launch({executablePath:chromiumPath,headless:true,
  args:['--enable-unsafe-swiftshader','--no-proxy-server']})
const checks={nav}
const errors=[]
const makePage=async()=>{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(20000)
  page.on('crash',()=>errors.push('Chromium page crashed'))
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text().slice(0,800))})
  return page
}
async function startup(page,url) {
  const start=performance.now()
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await page.locator('#stage[data-loaded=true]').waitFor({timeout:65000})
  await page.locator('#enter').click()
  await (await import('./enter-yard.mjs')).enterYard(page)
  await page.locator('#walk[aria-pressed=true]').waitFor()
  await page.locator('#orbit').click()
  assert.equal(await page.locator('#stage').getAttribute('data-nodes'),'7917')
  assert.equal(await page.locator('#stage').getAttribute('data-interactions'),'368')
  return Math.round(performance.now()-start)
}
try {
  const local=await makePage()
  checks.fileStartupMs=await startup(local,pathToFileURL(resolve('index.html')).href)
  assert.equal(await local.locator('h1').evaluate(h1=>getComputedStyle(h1).fontSize),'28px')
  await local.getByRole('button',{name:'酒席寻杯',exact:true}).click()
  await local.locator('#approach').getByRole('button',{name:'开始',exact:true}).click()
  assert.match(await local.locator('#panel').innerText(),/第 1/)
  await local.locator('#restart-dialog').click()
  await local.getByRole('button',{name:'酒席寻杯',exact:true}).click()
  await local.locator('#approach').getByRole('button',{name:'开始',exact:true}).click()
  assert.match(await local.locator('#panel').innerText(),/第 1/)
  await local.reload({waitUntil:'domcontentloaded'})
  await local.locator('#stage[data-loaded=true]').waitFor({timeout:65000})
  await local.locator('#enter').click()
  await (await import('./enter-yard.mjs')).enterYard(local)
  await local.locator('#walk[aria-pressed=true]').waitFor()
  await local.locator('#orbit').click()
  await local.getByRole('button',{name:'酒席寻杯',exact:true}).click()
  await local.locator('#approach').getByRole('button',{name:'开始',exact:true}).click()
  assert.match(await local.locator('#panel').innerText(),/第 1/)
  checks.localFileFullFlow=true
  await local.close()

  const production=await makePage()
  checks.httpStartupMs=await startup(production,'http://127.0.0.1:5188/YiAn-Courtyard/')
  checks.projectSubpath=true
  await production.screenshot({path:output+'/courtyard-runtime-overview.png'})
  await production.close()

  const page=await makePage()
  await page.route('**/src/garden.ts',async route=>{
    const response=await route.fetch()
    await route.fulfill({response,body:await response.text()+`
      const originalLoad=Garden.prototype.load;
      Garden.prototype.load=function(...args){window.testGarden=this;return originalLoad.apply(this,args)};
    `})
  })
  checks.devStartupMs=await startup(page,'http://127.0.0.1:5187/')
  checks.overviewRender=await page.evaluate(()=>({...window.testGarden.renderer.info.render}))
  const initialCamera=()=>page.evaluate(()=>window.testGarden.camera.position.toArray())
  const walk=page.getByRole('button',{name:'步行',exact:true})
  await walk.click()
  const start=await initialCamera()
  const view=page.locator('#stage canvas')
  const bounds=await view.boundingBox()
  assert.ok(bounds)
  for(let i=0;i<5;i++){
    await page.mouse.move(610,170)
    await page.mouse.down()
    await page.mouse.move(610,675,{steps:3})
    await page.mouse.up()
    assert.deepEqual(await initialCamera(),start)
  }
  checks.verticalDrag='camera position fixed throughout five large drags'
  await page.evaluate(()=>{const g=window.testGarden;g.setAim([g.player.x,-g.player.z+10,g.camera.position.y])})
  const before=await initialCamera()
  await page.keyboard.down('w')
  await page.waitForTimeout(480)
  await page.keyboard.up('w')
  const after=await initialCamera()
  assert.ok(before[2]-after[2]>.55)
  checks.keyboardDistance=before[2]-after[2]

  const joystick=page.locator('#joystick')
  const stick=await joystick.boundingBox()
  assert.ok(stick)
  const heading=await page.evaluate(()=>window.testGarden.yaw)
  await page.mouse.move(stick.x+stick.width*.76,stick.y+stick.height*.23)
  await page.mouse.down()
  await page.waitForTimeout(400)
  await page.mouse.up()
  const [headingAfter,stickX,stickY]=await page.evaluate(()=>{
    const g=window.testGarden
    return [g.yaw,g.stickX,g.stickY]
  })
  assert.ok(headingAfter-heading>.14)
  assert.deepEqual([stickX,stickY],[0,0])
  checks.joystick='moves and turns, then releases input'

  const room=page.locator('#room')
  for(const id of nav.reachable_rooms) {
    await room.selectOption(id)
    assert.equal(await page.evaluate(()=>{
      const g=window.testGarden
      return g.footing.height(g.player.x,-g.player.z) !== null && Math.abs(g.camera.position.y-g.player.y-1.64)<1e-7
    }),true,id)
  }
  checks.safeArrivals=nav.reachable_rooms.length
  for(let lap=0;lap<2;lap++)for(const id of nav.reachable_rooms)await room.selectOption(id)
  checks.stressRoomChanges=nav.reachable_rooms.length*3

  for(const gate of nav.gates) {
    const crossed=await page.evaluate(({center:[x,y],axis:[dx,dy]})=>{
      const g=window.testGarden
      const a=g.footing.height(x-dx*.52,y-dy*.52)
      if(a===null)return false
      g.placePlayer([x-dx*.52,y-dy*.52,a])
      g.setAim([x+dx*3,y+dy*3,g.camera.position.y])
      g.keys.add('w')
      for(let step=0;step<8;step++)g.move(.03)
      g.keys.clear()
      return (g.player.x-x)*dx+(-g.player.z-y)*dy>.33 &&
        Math.abs(g.camera.position.y-g.player.y-1.64)<1e-7
    },gate)
    assert.equal(crossed,true,gate.asset_id)
  }
  checks.moonGatePassages=3

  await room.selectOption('rear_center_boudoir_01')
  const obstruction=await page.evaluate(()=>{
    const g=window.testGarden
    const origin=g.player.clone()
    g.setAim([-3,-origin.z,g.camera.position.y])
    g.keys.add('w')
    for(let step=0;step<70;step++)g.move(.04)
    g.keys.clear()
    return {x:g.player.x, grounded:g.footing.height(g.player.x,-g.player.z)!==null}
  })
  assert.ok(obstruction.x>.35 && obstruction.grounded)
  checks.boudoirWall=obstruction
  await page.getByRole('button',{name:'望月寻景',exact:true}).click()
  await page.locator('#approach').getByRole('button',{name:'开始',exact:true}).click()
  assert.ok(await page.locator('#viewfinder').isVisible())
  await room.selectOption('rear_center_boudoir_01')
  assert.ok(await page.locator('#viewfinder').isHidden())
  const hint=await page.locator('#hint').textContent()
  await page.keyboard.press('e')
  assert.equal(await page.locator('#hint').textContent(),hint)
  assert.ok(await page.locator('#viewfinder').isHidden())
  assert.ok(await page.locator('#toast').isHidden())
  checks.observationScope=true

  await page.getByRole('button',{name:'望月寻景',exact:true}).click()
  await page.locator('#approach').getByRole('button',{name:'开始',exact:true}).click()
  await page.evaluate(()=>{const g=window.testGarden;g.setNight(false);g.setAim([-23,41,3.8])})
  await page.keyboard.press('e')
  await page.locator('#panel').getByRole('button',{name:'我报路长嗟日暮，学诗谩有惊人句。',exact:true}).click()
  await page.locator('#time').click()
  await page.evaluate(()=>window.testGarden.setAim([-6,39,22]))
  await page.keyboard.press('e')
  await page.locator('#panel').getByRole('button',{name:'云中谁寄锦书来？雁字回时，月满西楼。',exact:true}).click()
  assert.match(await page.locator('#panel').innerText(),/场景词集/)
  checks.observationCompletion=true
  await page.locator('#close').click()
  await page.locator('#restart').click()
  assert.ok(await joystick.isHidden())
  const cleared=await page.evaluate(()=>JSON.parse(localStorage.getItem('yian.courtyard.progress.v1')))
  assert.deepEqual(cleared,{games:[],verses:[],stages:{},hints:2})

  const hasBox=await page.evaluate(()=>{
    const g=window.testGarden
    return g.scene.getObjectsByProperty('type','Box3Helper').length
  })
  assert.equal(hasBox,0)
  checks.selectionBoxRemoved=true

  const contextSupported=await page.evaluate(()=>{
    const canvas=window.testGarden.renderer
    window.testLoss=canvas.getContext().getExtension('WEBGL_lose_context')
    window.testLoss?.loseContext()
    return Boolean(window.testLoss)
  })
  if(contextSupported){
    await page.locator('#graphics').waitFor({state:'visible'})
    await page.waitForTimeout(250)
    await page.evaluate(()=>window.testLoss.restoreContext())
    await page.locator('#graphics').waitFor({state:'hidden'})
    await page.screenshot({path:output+'/courtyard-runtime-restored.png'})
    checks.contextRecovery=true
  }
  assert.deepEqual(errors,[])
}finally{
  await writeFile(output+'/navigation-regression.json',JSON.stringify({checks,errors},null,2))
  await browser.close()
  await server.close()
  await new Promise(resolve=>release.httpServer.close(resolve))
}

