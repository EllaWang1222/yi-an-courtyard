import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import { createServer,preview } from 'vite'

const offline=process.argv.includes('--offline')
const production=process.argv.includes('--production')
const server=offline||production?null:await createServer({server:{host:'127.0.0.1',port:5189,strictPort:true}})
await server?.listen()
const release=production?await preview({base:'/YiAn-Courtyard/',preview:{host:'127.0.0.1',port:5189,strictPort:true}}):null
const browser=await chromium.launch({executablePath:process.env.YIAN_CHROME??'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless:true,args:['--enable-unsafe-swiftshader','--no-proxy-server']})
const page=await browser.newPage({viewport:{width:1100,height:720}})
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
  const url=offline?pathToFileURL(resolve('index.html')).href:'http://127.0.0.1:5189/'+(production?'YiAn-Courtyard/':'')
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await page.locator('#stage[data-loaded=true]').waitFor({timeout:240000})
  await page.locator('#enter').click()
  await (await import('./enter-yard.mjs')).enterYard(page)
  await page.locator('#walk[aria-pressed=true]').waitFor()
  await page.locator('#orbit').click()
  checks.startupMs=Math.round(performance.now()-start)
  checks.nodes=Number(await page.locator('#stage').getAttribute('data-nodes'))
  assert.equal(checks.nodes,7917)
  assert.match(await page.locator('#hint-budget').innerText(),/2 次/)
  await page.locator('#guide-toggle').click()
  assert.ok(await page.locator('#guide-body').isHidden())
  await page.locator('#guide-toggle').click()
  await page.locator('#poetry-progress').click()
  assert.match(await dialog.innerText(),/01\s+待解锁/)
  await dialog.getByRole('button',{name:'存疑集',exact:true}).click()
  assert.match(await dialog.innerText(),/01\s+待解锁/)
  await page.locator('#close').click()
  checks.guideAndLockedCollection=true
  if(offline||production){
    await openByGuide('望月寻景')
    await page.waitForTimeout(1500)
    await page.mouse.move(520,360)
    await page.mouse.down()
    await page.mouse.move(585,306,{steps:4})
    await page.mouse.up()
    await page.keyboard.press('e')
    await page.locator('#close').click()
    assert.match(await page.locator('#hint').innerText(),/晴空天际/)
    await page.locator('#weather').click()
    await dialog.getByRole('button',{name:'黄昏',exact:true}).click()
    await dialog.getByRole('button',{name:'应用环境',exact:true}).click()
    await page.waitForTimeout(1450)
    await page.keyboard.press('e')
    await dialog.waitFor()
    assert.match(await dialog.innerText(),/晴空天际/)
    await dialog.getByText('恢复默认').click()
    await page.locator('#room').selectOption('front_center_wine_tea_room_01')
    await page.keyboard.press('e')
    assert.ok(await page.locator('#viewfinder').isHidden())
    assert.ok(await page.locator('#deck-tools').isHidden())
    assert.ok(await dialog.isHidden())
    checks.dragAndObserve=checks.rejectWrongTime=checks.leaveDeck=true
  }
  if(!offline&&!production){
    const data=JSON.parse(await readFile('../asset_data/poetry.json','utf8'))
    assert.equal(data.verses.find(v=>v.source_row_id===9).original_text,'极目犹龙骄马，流水轻车。')
    checks.render=await page.evaluate(()=>({...window.testGarden.renderer.info.render}))
    await page.screenshot({path:'../Renders/Web/hd-courtyard.png'})
    await page.locator('#walk').click()
    const footBefore=await page.evaluate(()=>window.testGarden.player.toArray())
    await page.keyboard.press('w',{delay:15})
    const footAfter=await page.evaluate(()=>window.testGarden.player.toArray())
    const tapDistance=Math.hypot(...footAfter.map((value,index)=>value-footBefore[index]))
    assert.ok(tapDistance>.02 && tapDistance<.29,tapDistance)
    checks.shortTapMeters=tapDistance
    await page.locator('#room').selectOption('front_center_wine_tea_room_01')
    assert.match(await prompt.innerText(),/酒席寻杯/)
    await prompt.getByRole('button',{name:'稍后',exact:true}).click()
    assert.ok(await prompt.isHidden())
    await openByGuide('酒席寻杯')
    assert.equal(await dialog.locator('#panel-body button').count(),1)
    await dialog.getByRole('button',{name:'请选择茶杯/酒杯',exact:true}).click()
    assert.ok(await dialog.isHidden())
    await select('tea_bowl_01')
    assert.match(await dialog.innerText(),/罚时 2 秒/)
    await dialog.locator('.portrait').screenshot({path:'../Renders/Web/cup-card.png'})
    await button('重新选杯').click()
    await select('wine_cup_01')
    assert.ok(await dialog.isHidden())
    await page.waitForTimeout(2040)
    await page.evaluate(()=>window.testGarden.face('wine_cup_01'))
    await page.mouse.click(550,360)
    assert.match(await dialog.innerText(),/酒是李清照灵感的催化剂/)
    await page.waitForTimeout(2180)
    assert.match(await dialog.innerText(),/第 2/)
    for(const cup of ['tea_bowl_01','wine_cup_01','tea_bowl_01','tea_bowl_01']){
      await dialog.getByRole('button',{name:'请选择茶杯/酒杯',exact:true}).click()
      await select(cup)
      await page.waitForTimeout(2180)
    }
    assert.match(await dialog.innerText(),/场景词集/)
    assert.match(await page.locator('#hint-budget').innerText(),/3 次/)
    checks.winePickPenaltyAndReward=true
    await page.locator('#close').click()

    await openByGuide('残笺拼词')
    await dialog.getByRole('button',{name:'提示',exact:true}).click()
    assert.match(await dialog.innerText(),/天海相接/)
    await dialog.getByRole('button',{name:'《渔家傲（天接云涛）》',exact:true}).click()
    await dialog.getByRole('button',{name:'提示',exact:true}).click()
    assert.match(await page.locator('.study-clue').innerText(),/意象排列/)
    assert.match(await page.locator('#hint-budget').innerText(),/1 次/)
    await dialog.getByRole('button',{name:'提示',exact:true}).click()
    assert.match(await page.locator('#hint-budget').innerText(),/1 次/)
    await page.locator('#close').click()
    checks.studyHintOnce=true

    await openByGuide('妆奁寻物')
    assert.ok(await page.evaluate(()=>{
      const g=window.testGarden
      for(let d=-.91;d<.92;d+=.012)if(g.footing.height(3.12+d,13.855+d*.82,.451)===null)return false
      return true
    }),'stool route')
    checks.stools=true
    await moveNear('incense_burner_04','rear_center_boudoir_01')
    await prompt.getByRole('button',{name:'拾取词笺',exact:true}).click()
    assert.match(await prompt.innerText(),/凉生枕簟/)
    await select('incense_burner_04')
    assert.match(await dialog.innerText(),/另一件物品/)
    await page.locator('#close').click()
    await prompt.getByRole('button',{name:'提示'}).click()
    assert.match(await dialog.innerText(),/凉席/)
    await page.locator('#close').click()
    await moveNear('canopy_bed_01','rear_center_boudoir_01')
    await select('canopy_bed_01')
    assert.match(await dialog.innerText(),/词笺已归位/)
    await dialog.waitFor({state:'hidden'})
    await select('quilt_01')
    assert.match(await dialog.innerText(),/架子床/)
    await dialog.locator('.portrait').screenshot({path:'../Renders/Web/bed-card.png'})
    await page.locator('#close').click()
    await select('bronze_ding_02')
    assert.match(await dialog.innerText(),/金石录后记/)
    await page.locator('#close').click()
    checks.boudoirPhysicalClue=true
    await moveNear('lidded_box_10','rear_center_boudoir_01')
    await select('lidded_box_10')
    assert.match(await dialog.innerText(),/梳妆镜匣/)
    await dialog.locator('.portrait').screenshot({path:'../Renders/Web/vanity-box.png'})
    await page.locator('#close').click()

    await button('泛舟采莲').click()
    await prompt.getByRole('button',{name:'登舟',exact:true}).click()
    assert.match(await dialog.innerText(),/已登舟/)
    await dialog.locator('.portrait').screenshot({path:'../Renders/Web/boat-card.png'})
    await button('开始泛舟').click()
    checks.boatFootprint=await page.evaluate(()=>{
      const g=window.testGarden
      return {samples:g.boatCollision.samples.length,safe:g.canSail(g.berth.x,g.berth.z),pavilion:g.canSail(-17.86,-3.33),bridge:g.canSail(-12.5,-5.9),bank:g.canSail(-23.23,2)}
    })
    assert.ok(checks.boatFootprint.samples>50 && checks.boatFootprint.safe && !checks.boatFootprint.pavilion && !checks.boatFootprint.bridge && !checks.boatFootprint.bank,JSON.stringify(checks.boatFootprint))
    const answer=async(kind,material,index)=>{
      await page.evaluate(({kind,material,index})=>{
        const g=window.testGarden
        const item=[...g.items.values()].filter(i=>i.action==='collect_lotus'&&i.imagery_tags.includes(kind))
          .sort((a,b)=>a.asset_id.localeCompare(b.asset_id,'en',{numeric:true})).filter(i=>kind!=='荷花'||Boolean(i.red_lotus)===Boolean(index))[kind==='荷花'?0:index]
        const object=g.nodes.get(item.asset_id)[0]
        g.player.copy(object.getWorldPosition(g.player.clone()))
        g.onSelect(item,material)
      },{kind,material,index})
    }
    for(let i=0;i<2;i++){
      await answer('荷花','ShuYu_Petal0',0)
      await dialog.getByText(/误入梅花/).click()
      await page.waitForTimeout(1000)
    }
    assert.ok(await page.evaluate(()=>window.testGarden.player.distanceTo(window.testGarden.berth)<.01))
    checks.boatReset=true
    checks.waterRoutes=await page.evaluate(()=>{
      const g=window.testGarden
      const dx=.31
      const queue=[[0,0]],visited=new Set(['0,0'])
      for(const [x,z] of queue){
        for(const [a,b] of [[x+1,z],[x-1,z],[x,z+1],[x,z-1]]){
          const key=a+','+b
          if(visited.has(key))continue
          visited.add(key)
          if(g.canSail(g.berth.x+a*dx,g.berth.z+b*dx))queue.push([a,b])
        }
      }
      const targets=[...g.items.values()].filter(i=>i.action==='collect_lotus' && queue.some(([x,z])=>{
        const p=g.nodes.get(i.asset_id)[0].getWorldPosition(g.player.clone())
        return Math.hypot(p.x-g.berth.x-x*dx,p.z-g.berth.z-z*dx)<2.65
      }))
      return {cells:queue.length,red:targets.some(i=>i.red_lotus),light:targets.some(i=>i.imagery_tags.includes('荷花')&&!i.red_lotus),pods:targets.filter(i=>i.imagery_tags.includes('莲蓬')).map(i=>i.asset_id)}
    })
    assert.ok(checks.waterRoutes.cells>100 && checks.waterRoutes.red && checks.waterRoutes.light && checks.waterRoutes.pods.length>=2,JSON.stringify(checks.waterRoutes))
    for(const [kind,material,rows] of [['荷花','ShuYu_Petal0',[18,47]],['荷叶','ShuYu_Foliage1',[2,217]],['莲蓬','ShuYu_Foliage4',[2,217]]]){
      for(const [i,row] of rows.entries()){
        await answer(kind,material,i)
        const card=dialog.locator('.portrait')
        const colors=await card.evaluate(canvas=>{
          const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data
          const seen=new Set()
          for(let j=0;j<pixels.length;j+=32)seen.add(pixels[j]+256*pixels[j+1]+65536*pixels[j+2])
          return seen.size
        })
        assert.ok(colors>20,kind+' portrait is blank')
        await card.screenshot({path:'../Renders/Web/lotus-'+kind+'.png'})
        await dialog.getByRole('button',{name:kind==='莲蓬'?(row===2?'莲蓬':'莲子'):data.verses.find(v=>v.source_row_id===row).original_text,exact:true}).click()
        if(!i)await dialog.waitFor({state:'hidden'})
      }
      await dialog.locator('.verse').first().waitFor()
      assert.match(await dialog.innerText(),/已采集/)
      await button('继续泛舟').click()
    }
    await page.evaluate(()=>{const g=window.testGarden;g.player.copy(g.berth);g.onPosition()})
    await button('上岸').click()
    checks.lotusPerSpeciesAndComplete=true
    await page.evaluate(()=>{const g=window.testGarden;g.visit('rear_left_gazebo_01');g.onPosition()})
    await prompt.getByRole('button',{name:'开始',exact:true}).click()
    assert.match(await dialog.innerText(),/采花插瓶/)
    await page.locator('#close').click()
    checks.rearGardenPrompt=true
    const flowerTypes=['梅花','梨花','海棠','菊花']
    for(const kind of flowerTypes){
      const [tree,vase]=await page.evaluate(kind=>{
        const g=window.testGarden
        g.visit('rear_left_gazebo_01')
        const plants=[...g.items.values()].filter(i=>i.flower_species===kind&&i.action==='shake_plant')
        return [
          plants.sort((a,b)=>g.distanceTo(a.asset_id)-g.distanceTo(b.asset_id))[0].asset_id,
          [...g.items.values()].find(i=>i.flower_species===kind&&i.action==='place_flower').asset_id
        ]
      },kind)
      await moveNear(tree,'rear_left_gazebo_01')
      await select(tree)
      await page.waitForFunction(kind=>window.testGarden.props.drops.has(kind)&&!window.testGarden.props.falling,kind)
      await prompt.getByRole('button',{name:'拾取'+kind,exact:true}).click()
      await moveNear(vase,'corridor_01')
      await select(vase)
      assert.ok(await dialog.locator('.verse').count()>0)
      if(kind!=='菊花')await page.locator('#close').click()
      assert.equal(await page.evaluate(kind=>window.testGarden.props.planted.has(kind),kind),true)
    }
    assert.match(await dialog.innerText(),/插花完成/)
    await page.locator('#close').click()
    await page.screenshot({path:'../Renders/Web/flower-in-vase.png'})
    checks.fourPhysicalFlowerTypes=true
    await button('酒席寻杯').click()
    await page.locator('#restart-dialog').click()
    assert.match(await prompt.innerText(),/酒席寻杯/)
    const saved=JSON.parse(await page.evaluate(()=>localStorage.getItem('yian.courtyard.progress.v1')))
    assert.ok(saved.games.includes('lotus_boat_game') && saved.games.includes('flower_collection_game'))
    assert.ok(!saved.games.includes('wine_tea_game') && !('wine_tea_game' in saved.stages))
    checks.sceneOnlyReset=true
    await page.locator('#poetry-progress').click()
    assert.match(await dialog.innerText(),/《/)
    await page.locator('#close').click()
    await page.locator('#restart').click()
    assert.equal(await page.locator('#poetry-count').innerText(),'0 / 56')
    assert.match(await page.locator('#hint-budget').innerText(),/2 次/)
    assert.equal(await page.evaluate(()=>window.testGarden.props.planted.size),0)
    checks.reset=true
    await openByGuide('望月寻景')
    const tasks=JSON.parse(await readFile('src/observation.json','utf8'))
    for(const {id,time,weather} of tasks){
      const change=await page.evaluate(([time,weather])=>{
        const e=window.testGarden.observatory
        return e.time!==time||e.weather!==weather
      },[time,weather])
      if(change){
        await page.locator('#weather').click()
        for(const name of [time,weather,'应用环境'])await dialog.getByRole('button',{name,exact:true}).click()
      }
      await page.evaluate(async id=>{
        const {targets}=await import('/src/observatory.ts')
        const c=targets[id].center
        window.testGarden.setAim([c.x,-c.z,c.y])
        document.getElementById('stage').focus()
      },id)
      await page.waitForFunction(()=>window.testGarden.observatory.ready)
      await page.keyboard.press('e')
      assert.match(await dialog.innerText(),/观测成功/)
      if(id!=='snow')await page.locator('#close').click()
    }
    assert.match(await dialog.innerText(),/场景词集/)
    checks.observation=true
    const unlocked=JSON.parse(await page.evaluate(()=>localStorage.getItem('yian.courtyard.progress.v1'))).verses
    const expected=[...new Set(data.verses.map(v=>v.poem_id))].filter(id=>data.verses.filter(v=>v.poem_id===id).every(v=>unlocked.includes(v.verse_id))).length
    assert.equal(await page.locator('#poetry-count').innerText(),expected+' / 56')
    checks.wholePoems=expected
    await page.locator('#restart-dialog').click()
    assert.ok((await page.locator('#approach').innerText()).includes('望月寻景'))
  }
  assert.deepEqual(errors,[])
}finally{
  await writeFile('../Renders/Web/'+(offline?'hd-offline.json':production?'hd-production.json':'quest-regression.json'),JSON.stringify({checks,errors},null,2))
  await browser.close()
  await server?.close()
  if(release)await new Promise(resolve=>release.httpServer.close(resolve))
}

