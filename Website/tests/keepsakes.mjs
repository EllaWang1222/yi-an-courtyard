import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server=await createServer({server:{host:'127.0.0.1',port:5195,strictPort:true}})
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
await page.goto('http://127.0.0.1:5195/')
await page.locator('#stage[data-loaded=true]').waitFor({timeout:240000})

await page.locator('#enter').click()
await (await import('./enter-yard.mjs')).enterYard(page)
for(const [name,pose] of [
  ['silk',[11.49,1.49,-12.29,11.16,1.086,-12.84]],
  ['rubbing',[13.87,1.16,-5.007,14.52,1.14,-5.007]]
]){
  await page.evaluate(([x,y,z,a,b,c])=>{
    const g=window.testGarden
    if(x<12)g.visit("rear_center_boudoir_01")
    g.player.set(x,y-g.eyeHeight,z)
    g.setAim([a,-c,b]);g.invalidate()
  },pose)
  await page.waitForTimeout(1100)
  await page.screenshot({path:'../Renders/Web/'+name+'-model.png'})
  await page.mouse.click(600,380)
  const img=page.locator('#panel[open] img').first()
  await page.waitForTimeout(900)
  await img.waitFor({timeout:6000})
  assert.equal(await img.evaluate(i=>i.naturalWidth),name==='silk'?1536:1080)
  if(name==='rubbing')assert.match(await page.locator('#panel').innerText(),/得书画彝鼎/)
  await page.screenshot({path:'../Renders/Web/'+name+'-card.png'})
  await page.keyboard.press('Escape')
}
assert.deepEqual(errors,[])
}finally{await browser.close();await server.close()}
