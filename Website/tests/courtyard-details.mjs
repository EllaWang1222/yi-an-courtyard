import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server=await createServer({server:{host:'127.0.0.1',port:5197,strictPort:true}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.YIAN_CHROME??'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless:true,args:['--enable-unsafe-swiftshader','--no-proxy-server']})
const page=await browser.newPage({viewport:{width:1200,height:760}})
const errors=[]

page.on('pageerror',e=>errors.push(e.message))
page.on('crash',()=>errors.push('Chromium renderer crashed'))
page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,1000))})
page.setDefaultTimeout(60000)
await page.route('**/src/garden.ts',async route=>{
  const response=await route.fetch()
  await route.fulfill({response,body:await response.text()+`
    const loadForTest=Garden.prototype.load;
    Garden.prototype.load=function(...args){window.testGarden=this;return loadForTest.apply(this,args)};
  `})
})
try {
await page.goto('http://127.0.0.1:5197/')
await page.locator('#stage[data-loaded=true]').waitFor({timeout:240000})

await page.locator('#enter').click()
await (await import('./enter-yard.mjs')).enterYard(page)

const inspect=async(name,pose)=>{
  await page.evaluate(([x,y,z,a,b,c])=>{
    const g=window.testGarden
    g.player.set(x,y-g.eyeHeight,z)
    g.setAim([a,-c,b]);g.invalidate()
  },pose)
  await page.waitForTimeout(850)
  await page.screenshot({path:'../Renders/Web/'+name+'.png'})
}
const models=await page.evaluate(()=>{
  const g=window.testGarden
  return ['tiered_courtyard_terrain_with_pond_basin_01','west_lotus_basin_and_swing_glade_01',...Array.from({length:5},(_,i)=>'incense_burner_0'+(i+1))].map(id=>{
    const list=[]
    g.scene.getObjectByName(id)?.traverse(m=>{if(m.isMesh)list.push(m.material.name)})
    return [id,list,g.hitTargets.filter(m=>g.ownerOf(m)===id).length]
  })
})
for(const [,materials] of models.slice(0,2))assert.equal(materials[0],materials[1])
for(const [,materials,hits] of models.slice(2)){
  assert.deepEqual(materials,models[5][1])
  assert.equal(hits,3)
}
await inspect('north-plinth',[-7,1.1,-24,-7,.63,-16.62])
await inspect('meadow',[7.1,1.65,12,10.2,0,13.2])
for(const [num,pose] of [
  [1,[13.26,1.7,8.546,14.089,1.39,8.546]],
  [2,[-4.76,1.6,-4.27,-5.627,1.26,-4.27]],
  [3,[14.4,1.5,-9.938,15.185,1.2,-9.938]]
]){
  await inspect('burner-'+num,pose)
  await page.mouse.click(600,380)
  await page.locator('#panel[open]').waitFor({timeout:5000})
  assert.equal(await page.locator('#panel-title').innerText(),'香炉')
  await page.locator('#close').click()
}
assert.deepEqual(errors,[])
}finally{await browser.close();await server.close()}
