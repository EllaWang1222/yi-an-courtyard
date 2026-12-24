import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server=await createServer({server:{host:'127.0.0.1',port:5199,strictPort:true}})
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
await page.goto('http://127.0.0.1:5199/')
await page.locator('#stage[data-loaded=true]').waitFor({timeout:240000})

await page.locator('#enter').click()
await (await import('./enter-yard.mjs')).enterYard(page)
await page.evaluate(()=>{
 const g=window.testGarden
 g.visit('rear_center_boudoir_01')
 const id='dressing_table_01'
 const center=g.assetBox(id).getCenter(g.player.clone())
 g.placePlayer(g.footing.nearest([center.x,-center.z,g.player.y],1.6))
 g.face(id)
 g.select(g.items.get(id))
})
assert.match(await page.locator('#panel').innerText(),/妆台[\s\S]*已解锁 50 \/ 50/)
assert.equal(await page.locator('#panel article').count(),50)
await page.locator('#close').click()
console.log(await page.evaluate(()=>{
 const g=window.testGarden
 g.board()
 const lanes=[]
 for(let x=-22.4;x<-20.5;x+=.05){
   let z=1
   for(;z>-10;z-=.035)if(!g.canSail(x,z))break
   if(z<-9.9)lanes.push(x.toFixed(2))
 }
 const h=g.boatCollision.hull
 const res={trimmed:g.stage.dataset.trimmedFaces,lanes,berth:g.berth.toArray(),width:[Math.min(...h.map(p=>p.x)),Math.max(...h.map(p=>p.x))],bridge:g.canSail(-12.5,-5.9),pavilion:g.canSail(-17.86,-3.33)}
 const start=g.player.clone()
 for(const sign of [-1,1])for(let i=0;i<280;i++)if(!g.tryStep(0,sign*.035))throw Error('blocked '+g.player.toArray())
 if(start.distanceTo(g.player)>.001)throw Error('return')
 if(res.bridge||res.pavilion||!Number(res.trimmed))throw Error(JSON.stringify(res))
 g.stopBoat()
 g.observatory.enable(true,false)
 g.setMode(false)
 if(g.observatory.ridges.filter(m=>m.visible).length!==1)throw Error('overview ridges')
 g.setMode(true)
 if(g.observatory.ridges.filter(m=>m.visible).length!==5)throw Error('walk ridges')
 g.setMode(false)
 g.slide=null
 return res
}))
await page.addStyleTag({content:'#experience > :not(#stage){display:none!important}'})
for(const [name,v] of Object.entries({overview:[-20,12,36,-4,3,0],steps:[7,.8,6.9,5.85,.22,5.56],seam:[-11,1.65,.1,-7.68,.74,-1.1],channel:[-21.6,3,1,-21.6,0,-3.6]})){
 await page.evaluate(v=>{let g=window.testGarden;g.orbitCamera.position.set(...v.slice(0,3));g.controls.target.set(...v.slice(3));g.controls.update();g.draw()},v)
 await page.waitForTimeout(450)
 await page.screenshot({path:'../Renders/Web/'+name+'-fix.png'})
}
assert.deepEqual(errors,[])
}finally{await browser.close();await server.close()}
