const {test,expect}=require('@playwright/test')
test.use({channel:'chrome',baseURL:process.env.TEST_ORIGIN||'http://127.0.0.1:5173'})

const release=(id,attrs={})=>({
  id:'chapter-'+id,
  attributes:{pages:10,chapter:'2',readableAt:new Date(Date.now()-({one:1000,two:2000,missing:3000}[id]||4000)).toISOString(),...attrs},
  relationships:[{type:'manga',id:id==='one'?'a1c7c817-4e59-43b7-9365-09675a149a6f':id,attributes:{title:{en:'Title '+id}}}]
})
const artwork=id=>({id,relationships:[{type:'cover_art',attributes:{fileName:id+'.jpg'}}]})
async function feed(page){
  await page.route('**/api/mangadex/chapter?*',route=>route.fulfill({json:{data:[
    release('one'),release('one'),release('two'),release('missing'),
    release('future',{readableAt:'2100-01-01T00:00:00Z'}),
    release('external',{externalUrl:'https://example.com'}),
    release('unavailable',{isUnavailable:true}),release('empty',{pages:0})
  ]}}))
}
for(const [path,width] of [['/',390],['/updates',1440]]){
  test('update covers load by series and retry broken thumbnails on '+path,async({page})=>{
    await page.setViewportSize({width,height:900})
    await feed(page)
    let lookups=0
    await page.route('**/api/mangadex/manga?*',route=>{
      lookups++
      return route.fulfill({json:{data:[artwork('two'),artwork('one')]}})
    })
    await page.route('**/api/cover?*',route=>{
      const url=new URL(route.request().url()).searchParams.get('url')
      if(!url.includes('/covers/'))return route.continue()
      if(url.includes('/two/')||url.endsWith('.256.jpg'))return route.fulfill({status:404})
      return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="42" height="58"/>'})
    })
    await page.goto(path,{waitUntil:'domcontentloaded'})
    const rows=page.locator('.releases>a')
    await expect(rows).toHaveCount(3)
    await rows.first().scrollIntoViewIfNeeded()
    await expect(rows.first().locator('img.ready')).toBeVisible()
    await expect(rows.nth(1).locator('img[src]')).toHaveCount(0)
    await expect(rows.nth(2).locator('.release-cover svg')).toBeVisible()
    await expect(rows.nth(1)).toHaveAttribute('href','/read/chapter-two')
    expect(lookups).toBe(1)
    expect(await page.locator('.releases').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
  })
}

test('failed artwork metadata leaves readable chapter links',async({page})=>{
  await feed(page)
  await page.route('**/api/mangadex/manga?*',route=>route.fulfill({status:503}))
  await page.goto('/updates',{waitUntil:'domcontentloaded'})
  await expect(page.locator('.releases>a')).toHaveCount(3)
  await expect(page.locator('.release-cover-fallback')).toHaveCount(2)
  await expect(page.locator('.releases>a[href="/read/chapter-one"]')).toHaveCount(1)
})

test('chapter update and ranking covers share consistent thumbnail dimensions',async({page})=>{
  await feed(page)
  await page.route('**/api/mangadex/manga?*',route=>route.fulfill({status:503}))
  await page.goto('/',{waitUntil:'domcontentloaded'})
  await page.locator('.split-list').scrollIntoViewIfNeeded()
  await expect(page.locator('.releases>a').first()).toBeVisible()
  await expect(page.locator('.ranks .media-image').first()).toBeVisible()
  const sizes=await page.evaluate(()=>{
    const update=document.querySelector('.release-cover')?.getBoundingClientRect()
    const ranked=document.querySelector('.ranks .media-image')?.getBoundingClientRect()
    return {update:update&&[update.width,update.height],ranked:ranked&&[ranked.width,ranked.height]}
  })
  expect(sizes.update).toEqual([44,62])
  expect(sizes.ranked).toEqual([44,62])
})

test('filters real feed results by date and followed manga and sorts by title',async({page})=>{
  await feed(page)
  await page.addInitScript(()=>localStorage.setItem('mangaverse-anilist-favorites-v1',JSON.stringify([{id:30013}])) )
  await page.route('**/api/mangadex/manga?*',route=>route.fulfill({json:{data:[]}}))
  await page.goto('/updates',{waitUntil:'domcontentloaded'})
  const rows=page.locator('.releases>a')
  await expect(rows).toHaveCount(3)
  await page.getByRole('button',{name:'Recently Updated'}).click()
  await expect(rows).toHaveCount(3)
  await page.getByRole('button',{name:'Following'}).click()
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('Title one')
  await page.getByRole('button',{name:'All Updates'}).click()
  await page.getByLabel('Sort updates').selectOption('title')
  await expect(rows.first()).toContainText('Title missing')
  await rows.first().click()
  await expect(page).toHaveURL('/read/chapter-missing')
})

test('loads additional real chapter pages and deduplicates repeated chapter ids',async({page})=>{
  await page.route('**/api/mangadex/chapter?*',route=>{
    const url=new URL(route.request().url())
    const offset=Number(url.searchParams.get('offset')||0)
    return route.fulfill({json:{total:101,data:offset?[
      release('series-next'),release('series-99'),release('series-0')
    ]:[...Array.from({length:100},(_,i)=>release('series-'+i,{chapter:String(i+1)})),release('series-0',{chapter:'1'})]}})
  })
  await page.route('**/api/mangadex/manga?*',route=>route.fulfill({json:{data:[]}}))
  await page.goto('/updates',{waitUntil:'domcontentloaded'})
  const rows=page.locator('.releases>a')
  await expect(rows).toHaveCount(20)
  await page.getByRole('button',{name:'Load more updates'}).click()
  await expect(rows).toHaveCount(40)
  while(await rows.count()<100)await page.getByRole('button',{name:'Load more updates'}).click()
  await expect(rows).toHaveCount(100)
  await page.getByRole('button',{name:'Load more updates'}).click()
  await expect(rows).toHaveCount(101)
  await expect(page.getByRole('button',{name:'Load more updates'})).toHaveCount(0)
})
