import assert from 'node:assert/strict'

async function entryState(page){
  return page.evaluate(()=>{
    const cover=document.querySelector('#cover')
    const style=cover && getComputedStyle(cover)
    return {
      url:location.href, loaded:document.querySelector('#stage')?.dataset.loaded,
      cover:cover && {innerText:cover.innerText,visibility:style.visibility,
        display:style.display,class:cover.className,hidden:cover.hidden},
      gateHidden:document.querySelector('#open-gate')?.hidden,
      panelOpen:document.querySelector('#panel')?.open,
      title:document.querySelector('#panel-title')?.innerText,
      graphicsError:document.querySelector('#graphics-message')?.textContent
    }
  })
}

export async function enterYard(page){
  const timeout=120_000
  console.log('After entry request',await entryState(page))
  try{
    await visit(page,timeout)
  }catch(error){
    console.error('Entry failure',await entryState(page).catch(()=>page.url()))
    throw error
  }
}

async function visit(page,timeout){
  // A faded cover still has a layout box until the cleanup timer fires.
  // Poll independently of WebGL frames and require the real overview controls.
  await page.waitForFunction(()=>{
    const cover=document.querySelector('#cover')
    const yard=document.querySelector('#enter-yard')
    if(!cover || !yard || yard.disabled || yard.closest('[inert]') ||
      !yard.getClientRects().length || !document.querySelector('#orbit[aria-pressed=true]'))return false
    const style=getComputedStyle(cover)
    return cover.hidden || (cover.inert && style.pointerEvents==='none' && style.opacity==='0')
  },undefined,{polling:250,timeout})
  await page.locator('#enter-yard').click({timeout})
  // The DOM button and a successful 3D hit run the same gate handler.
  const gate=page.locator('#open-gate')
  await gate.click({timeout})
  await page.locator('#open-gate[hidden]').waitFor({state:'attached'})
  const welcome=page.locator('#panel[open]')
  await welcome.waitFor({state:'visible',timeout})
  assert.equal(await welcome.locator('#panel-title').innerText(),'欢迎来到易安庭院。')
  assert.ok(await welcome.locator('#panel-body p').count()>0)
  await welcome.getByRole('button',{name:'开始游览',exact:true}).click({timeout})
  await page.locator('#panel').waitFor({state:'hidden'})
  // Keep the cleanup assertion: a permanently transparent cover must still fail.
  await page.locator('#cover[hidden]').waitFor({state:'attached',timeout})
  await page.locator('#cover').waitFor({state:'hidden',timeout})
}
