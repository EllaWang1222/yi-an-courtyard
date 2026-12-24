export async function enterYard(page){
  const timeout=120_000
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
  await page.locator('#open-gate').waitFor({state:'visible',timeout})
  await page.locator('#stage canvas').first().evaluate(()=>new Promise(resolve=>
    requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
  const {width,height}=page.viewportSize()
  await page.mouse.click(width/2-height*.08,height/2)
  await page.getByText('欢迎来到易安庭院。',{exact:true}).waitFor({timeout})
  await page.getByRole('button',{name:'开始游览',exact:true}).click({timeout})
  // Keep the cleanup assertion: a permanently transparent cover must still fail.
  await page.locator('#cover[hidden]').waitFor({state:'attached',timeout})
  await page.locator('#cover').waitFor({state:'hidden',timeout})
}
