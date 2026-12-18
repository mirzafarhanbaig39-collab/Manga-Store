const {test,expect}=require('@playwright/test')
const mapping=require('../src/data/dex.json')
test.use({channel:'chrome',baseURL:process.env.TEST_ORIGIN||'http://127.0.0.1:5173'})
test.setTimeout(65000)
for(const [id,item] of Object.entries(mapping).filter(([,x])=>x.chapter)){
 test(item.title, async({page})=>{
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto('/series/'+id+'?lang=en#chapters',{waitUntil:'domcontentloaded'})
  const open=page.getByRole('button',{name:'Read verified chapter'})
  await open.click({timeout:25000})
  await page.waitForURL('**/read/'+item.chapter,{timeout:20000})
  const first=page.getByAltText('Manga page 1',{exact:true})
  await expect.poll(()=>first.evaluate(img=>img.naturalWidth),{timeout:15000}).toBeGreaterThan(0)
  await page.getByLabel('Reading mode').selectOption('Single')
  const next=page.getByLabel('Next page',{exact:true})
  if(await next.isEnabled()){
   await next.click()
   await expect.poll(()=>page.getByAltText('Manga page 2',{exact:true}).evaluate(img=>img.naturalWidth),{timeout:15000}).toBeGreaterThan(0)
   await page.reload({waitUntil:'domcontentloaded'})
   await expect(page.getByAltText('Manga page 2',{exact:true})).toBeVisible({timeout:12000})
  }
  expect(errors).toEqual([])
 })
}
test('Vinland Saga chooses a populated language',async({page})=>{
 await page.goto('/series/30642#chapters')
 await expect(page.locator('.chapter-list').first()).not.toBeEmpty({timeout:20000})
 await expect(page.getByLabel('Chapter language')).not.toHaveValue('en')
 await expect(page.locator('#chapters option[value="en"]')).toHaveCount(0)
})
test('One Piece provides the publisher edition',async({page})=>{
 await page.goto('/series/30013#chapters')
 await expect(page.locator('#chapters a[href="https://mangaplus.shueisha.co.jp/titles/100020"]')).toBeVisible({timeout:20000})
})
test('Berserk feed pages go forward and back',async({page})=>{
 await page.goto('/series/30002#chapters')
 await page.getByRole('button',{name:'More chapters'}).click({timeout:20000})
 await expect(page.locator('#chapters .reader-controls')).toContainText('101',{timeout:15000})
 await page.getByRole('button',{name:'Previous chapters'}).click()
 await expect(page.getByRole('button',{name:'Read verified chapter'})).toBeVisible({timeout:15000})
})

test('mobile home, updates, search and navigation',async({page})=>{
 await page.setViewportSize({width:390,height:844})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto('/',{waitUntil:'domcontentloaded'})
 await expect(page.locator('#available').first()).toBeVisible({timeout:20000})
 await expect(page.getByRole('heading',{name:'Latest chapter updates'}).first()).toBeVisible({timeout:20000})
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
 await page.goto('/manga',{waitUntil:'domcontentloaded'})
 await page.getByLabel('Search titles').fill('Berserk')
 const result=page.locator('a[href="/series/30002"]').first()
 await result.click({timeout:20000})
 await expect(page.getByLabel('Chapter language')).toBeVisible({timeout:20000})
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
 expect(errors).toEqual([])
})
