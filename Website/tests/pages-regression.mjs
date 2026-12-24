import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {readFileSync,createReadStream,existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {expected} from '../tools/verify-hd-model.mjs'

const mode=process.argv[2]??'pages'
assert.ok(['dev','offline','pages'].includes(mode))
const prefix='/yi-an-courtyard/'
const host='127.0.0.1'
const manifest=JSON.parse(readFileSync('dist/data/interaction_manifest.json','utf8'))
let url,stop,browser
const errors=[],requests=[]
try{
  if(mode==='pages'){
    const mime={js:'text/javascript',css:'text/css',json:'application/json',png:'image/png',html:'text/html'}
    const server=createServer((req,res)=>{
      const path=new URL(req.url,'http://localhost').pathname
      const rel=path.slice(prefix.length)||'index.html'
      const file=resolve('dist',rel)
      if(!path.startsWith(prefix)||!/^[a-zA-Z0-9_./-]+$/.test(rel)||rel.includes('..')||!existsSync(file)){
        res.writeHead(404).end();return
      }
      res.writeHead(200,{'Content-Type':(mime[rel.split('.').pop()]??'application/octet-stream')})
      createReadStream(file).on('error',()=>res.destroy()).pipe(res)
    })
    await new Promise((ok,fail)=>server.once('error',fail).listen(0,host,ok))
    stop=()=>server.close()
    url='http://'+host+':'+server.address().port+prefix
  }else if(mode==='dev'){
    const {createServer}=await import('vite')
    const server=await createServer({server:{host,port:5198,strictPort:true}})
    await server.listen()
    stop=()=>server.close()
    url=server.resolvedUrls.local[0]
  }else url=pathToFileURL(resolve('index.html')).href
  const chrome='C:/Program Files/Google/Chrome/Application/chrome.exe'
  browser=await chromium.launch({executablePath:process.env.YIAN_CHROME??(existsSync(chrome)?chrome:undefined),
    args:['--enable-unsafe-swiftshader','--no-proxy-server']})
  const page=await browser.newPage({viewport:{width:1200,height:760}})
  page.setDefaultTimeout(30000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
  page.on('requestfailed',r=>errors.push(r.url().slice(0,150)))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
  page.on('request',r=>{
    const u=r.url()
    if(!/^(file|https?):/.test(u))return
    if(mode==='pages'&&!u.startsWith(url))errors.push('outside Pages: '+u)
    requests.push(new URL(u).pathname)
  })
  // Observe the actual decompressor output in a disposable browser context only.
  await page.addInitScript(()=>{
    const Native=window.DecompressionStream
    window.DecompressionStream=class extends Native {
      constructor(format){
        super(format)
        if(format!=='gzip')return
        const [main,probe]=this.readable.tee()
        Object.defineProperty(this,'readable',{value:main})
        window.glbHash=new Response(probe).arrayBuffer().then(async bytes=>{
          const hash=await crypto.subtle.digest('SHA-256',bytes)
          return {size:bytes.byteLength,hash:Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')}
        })
      }
    }
  })
  await page.goto(url,{waitUntil:'domcontentloaded'})
  const stage=page.locator('#stage[data-loaded=true]')
  await stage.waitFor({timeout:240000})
  const actual=await page.evaluate(()=>window.glbHash)
  assert.deepEqual(actual,{size:expected.bytes,hash:expected.glb})
  const nodes=Number(await stage.getAttribute('data-nodes'))
  // The runtime registers two additional cloud relief IDs on the replacement burners.
  assert.equal(nodes,7917+2)
  assert.equal(Number(await stage.getAttribute('data-interactions')),manifest.items.length)
  await page.locator('.vista').evaluate(i=>i.decode())
  assert.ok(await page.evaluate(()=>document.styleSheets.length>0))
  const once=suffix=>assert.equal(requests.filter(p=>p.endsWith('/'+suffix)).length,1,suffix)
  if(mode==='dev')once('scene/courtyard-hd.bin')
  else{
    for(const file of ['courtyard.js','courtyard.css','cover.png'])once(file)
    const scene=requests.filter(p=>p.includes('/scene/')).map(p=>p.split('/').pop())
    assert.equal(scene.shift(),'archive.js')
    const parts=Array.from({length:Math.ceil(expected.compressed/expected.chunk)},(_,i)=>'hd-'+i+'.js')
    // Concurrent cache lookups may reorder requests. Check every part once;
    // the GLB digest above verifies the actual order of reconstructed bytes.
    assert.deepEqual(mode==='pages'?scene.sort():scene,mode==='pages'?parts.sort():parts)
  }
  if(mode==='offline')once('offline-data.js')
  else{
    assert.ok(!requests.some(p=>p.endsWith('/offline-data.js')))
    for(const name of ['poetry','interaction_manifest','rooms'])once('data/'+name+'.json')
  }
  if(mode==='pages'){
    for(const file of ['data/asset_inventory.json','offline-data.js']){
      const result=await page.request.get(url+file)
      assert.ok(result.ok(),file)
      assert.ok((await result.body()).equals(readFileSync('dist/'+file)))
    }
  }
  await page.locator('#enter').click()
  await (await import('./enter-yard.mjs')).enterYard(page)
  await page.locator('#walk[aria-pressed=true]').waitFor()
  await page.locator('#orbit').click()
  await page.locator('#orbit[aria-pressed=true]').waitFor()
  const progress=page.locator('#poetry-progress')
  // The scrollable sidebar can clip a button that still has a visible CSS box.
  const progressState=()=>progress.evaluate(button=>{
    const sidebar=button.closest('#sidebar')
    const rect=button.getBoundingClientRect()
    const style=getComputedStyle(button)
    const hit=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)
    return {
      box:rect.toJSON(),disabled:button.disabled,display:style.display,
      visibility:style.visibility,opacity:style.opacity,pointerEvents:style.pointerEvents,
      scrollTop:sidebar.scrollTop,clientHeight:sidebar.clientHeight,scrollHeight:sidebar.scrollHeight,
      hit:hit?.id||hit?.tagName,centerOnButton:button.contains(hit)
    }
  })
  const clickTimeout=90000
  await progress.waitFor({state:'visible',timeout:clickTimeout})
  console.log('Collection before scroll',await progressState())
  await progress.evaluate(async button=>{
    button.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))
  },undefined,{timeout:clickTimeout})
  console.log('Collection after scroll',await progressState())
  // Keep Playwright's stability, enabled and pointer hit checks on slow CI renderers.
  await progress.click({timeout:clickTimeout})
  const panel=page.locator('#panel[open]')
  await panel.locator('.poetry-book > summary').first().waitFor({state:'visible'})
  assert.match(await panel.innerText(),/待解锁/)
  // Check the actual sticky header hit target independently of WebGL frame timing.
  const close=panel.locator('#close')
  await page.waitForFunction(()=>{
    const button=document.querySelector('#panel[open] #close')
    if(!button||button.disabled)return false
    const rect=button.getBoundingClientRect()
    const hit=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)
    return button.contains(hit)
  },undefined,{polling:100})
  // Retain Playwright's normal stability checks with the same budget as opening.
  console.log('Collection close before click',await close.boundingBox())
  await close.click({timeout:clickTimeout})
  await page.locator('#panel').waitFor({state:'hidden'})
  assert.equal(await page.locator('#panel').evaluate(dialog=>dialog.open),false)
  await page.getByRole('button',{name:'望月寻景',exact:true}).click()
  await page.locator('#approach').getByRole('button',{name:'开始',exact:true}).click()
  await page.locator('#viewfinder').waitFor()
  assert.ok(await page.evaluate(()=>[...document.querySelectorAll('canvas')].some(c=>{
    const gl=c.getContext('webgl2')
    return gl&&!gl.isContextLost()&&gl.getError()===gl.NO_ERROR
  })))
  assert.deepEqual(errors,[])
  console.log({mode,nodes,interactions:manifest.items.length,actual,requests:requests.length,errors})
}finally{
  if(errors.length)console.error(errors.slice(0,8))
  await browser?.close()
  await stop?.()
}
