export async function enterYard(page){
  await page.locator('#cover').waitFor({state:'hidden'})
  await page.locator('#orbit[aria-pressed=true]').waitFor({state:'attached'})
  await page.locator('#enter-yard').click()
  await page.locator('#open-gate').waitFor()
  await page.locator('#stage canvas').first().evaluate(()=>new Promise(resolve=>
    requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
  const {width,height}=page.viewportSize()
  await page.mouse.click(width/2-height*.08,height/2)
  await page.getByText('欢迎来到易安庭院。',{exact:true}).waitFor()
  await page.getByRole('button',{name:'开始游览',exact:true}).click()
}
