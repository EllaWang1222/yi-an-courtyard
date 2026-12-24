import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server=await createServer({server:{host:'127.0.0.1',port:5189,strictPort:true}})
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
await page.goto('http://127.0.0.1:5189/')
await page.locator('#stage[data-loaded=true]').waitFor({timeout:240000})
await page.locator('.vista').evaluate(img=>img.decode())
await page.screenshot({path:'../Renders/Web/cover-test.png'})
await page.locator('#enter').click()
await (await import('./enter-yard.mjs')).enterYard(page)
await page.waitForTimeout(1800)
assert.equal(await page.locator('#walk').getAttribute('aria-pressed'),'true')
await page.evaluate(()=>{
  const g=window.testGarden
  g.visit('rear_center_boudoir_01')
  const c=g.assetBox('clothes_rack_01').getCenter(g.player.clone())
  g.player.set(c.x,.46,c.z+1.5)
  g.setAim([c.x,-c.z,1.48])
})
await page.waitForTimeout(900)
await page.screenshot({path:'../Renders/Web/rack-test.png'})
await page.mouse.click(600,355)
await page.locator('.costume').waitFor({timeout:7000})
await page.locator('.costume').evaluate(img=>img.decode())
await page.screenshot({path:'../Renders/Web/card-test.png'})
assert.deepEqual(errors,[])
}finally{await browser.close();await server.close()}
