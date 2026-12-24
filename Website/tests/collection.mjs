import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {createServer} from 'vite'
const json=async n=>JSON.parse(await readFile('dist/data/'+n+'.json','utf8'))
const {games,items}=await json('interaction_manifest')
const {verses}=await json('poetry')
const readings=id=>items.find(i=>i.asset_id===id).verse_ids
for(const item of items.filter(i=>['铜镜','梳妆镜匣'].includes(i.display_name_zh))){
 const pattern=item.display_name_zh==='铜镜'?/妆/:/香|宝奁/
 assert.ok(item.verse_ids.length && item.verse_ids.every(id=>pattern.test(verses.find(v=>v.verse_id===id).original_text)))
}
const vanity=['bronze_mirror_02','lidded_box_09','lidded_box_10','hairpins_01','comb_01','comb_02','scent_01','powder_01','huadian_01']
assert.deepEqual(new Set(readings('dressing_table_01')),new Set(vanity.flatMap(readings)))
for(const n of [37,39,40,56,81,112,161,195,229,234,266,273]){
 assert.ok(readings('dressing_table_01').includes(verses.find(v=>v.source_row_id===n).verse_id))
}
const count=ids=>new Set(verses.filter(v=>ids.includes(v.verse_id)&&verses.every(w=>w.poem_id!==v.poem_id||ids.includes(w.verse_id))).map(v=>v.poem_id)).size
const key='yian.courtyard.progress.v1'
const missing=[11,26,31,32,41,42,43,46,61,64,66,69,71,88,133,134,151,153,154,155,160,162,165,166,172,191,224,227,260,262,263,268,272,275,282,287]
const old=verses.filter(v=>!missing.includes(v.source_row_id)).map(v=>v.verse_id)
assert.equal(count(old),38)
const groups=games.map(g=>g.interaction_group_id)
const server=await createServer({server:{middlewareMode:true,hmr:false}})
try{
 globalThis.document={currentScript:null}
 const {Progress}=await server.ssrLoadModule('/src/data.ts')
 let saved
 globalThis.localStorage={getItem:()=>saved,setItem:(_,value)=>saved=value}
 const permutations=a=>a.length?a.flatMap(x=>permutations(a.filter(y=>x!==y)).map(t=>[x,...t])):[[]]
 for(const order of permutations(games)){
   saved=undefined
   const p=new Progress()
   const red=verses.find(v=>v.source_row_id===47).verse_id
   p.requireVerse(red,'lotus_boat_game','荷花'+red)
   for(const g of order)p.finish(g)
   const ids=JSON.parse(saved).verses
   assert.equal(ids.length,287)
   assert.ok(verses.every(v=>ids.includes(v.verse_id)))
   p.restart(order[0].interaction_group_id)
   assert.ok(JSON.parse(saved).verses.length<287)
   p.finish(order[0])
   assert.equal(JSON.parse(saved).verses.length,287)
 }
 console.log('720 orders OK')
}finally{await server.close()}
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage()
 await page.addInitScript(({key,groups,old})=>localStorage.setItem(key,JSON.stringify({games:groups,verses:old,hints:4,stages:{landscape_observation_game:{observed:['moon']}},sources:{}})),{key,groups,old})
 await page.goto(pathToFileURL(resolve('index.html')).href)
 await page.locator('#stage[data-loaded=true]').waitFor({timeout:180000})
 await page.locator('#enter').click()
 await (await import('./enter-yard.mjs')).enterYard(page)
 await page.locator('#walk[aria-pressed=true]').waitFor()
 await page.locator('#finale[open]').waitFor()
 assert.equal(await page.locator('#finale-title').innerText(),'词韵已全 · 漱玉成章')
 assert.equal(await page.locator('#finale-copy p').count(),2)
 await page.screenshot({path:'../Renders/Web/finale.png'})
 await page.locator('#finale button').click()
 await page.locator('#orbit').click()
 assert.equal(await page.locator('#finale').isVisible(),false)
 assert.equal(await page.locator('#poetry-count').innerText(),'56 / 56')
 const save=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)
 assert.equal(save.stages.finale,true)
 assert.equal(save.hints,4)
 assert.equal(save.verses.length,287)
 assert.equal(count(save.verses),56)
 console.log('offline 38 -> 56, 287/287, hints preserved')
}finally{await browser.close()}

