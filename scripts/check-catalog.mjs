import fs from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
const {catalog}=JSON.parse(fs.readFileSync('src/data/catalogSnapshot.json'))
const out={}
const base='http://127.0.0.1:5173/api/'
async function get(path){
 await wait(300)
 const r=await fetch(base+'mangadex/'+path,{signal:AbortSignal.timeout(15000)})
 if(r.status===429){await wait(15000);throw Error('rate limit')}
 if(!r.ok)throw Error(String(r.status))
 return r.json()
}
for(const m of new Map([...catalog.curatedManga,...catalog.popularManga,...catalog.trendingManga,...catalog.updatedManga,...catalog.newManga].map(x=>[x.id,x])).values()){
 try{
 let hit
 for(const title of new Set([m.displayTitle,m.title.romaji].filter(Boolean))){
 const list=await get('manga?limit=40&title='+encodeURIComponent(title))
 hit=list.data.find(x=>String(x.attributes.links?.al)===String(m.id))
 if(hit)break
 }
 if(!hit){console.log(m.displayTitle,'unmatched');continue}
 const {availableTranslatedLanguages:langs,links}=hit.attributes
 const entry=out[m.id]={title:m.displayTitle,id:hit.id,langs,official:links.engtl||links.raw}
 console.log(m.displayTitle,hit.id,langs.includes('en'),entry.official)
 fs.writeFileSync('src/data/dex.json',JSON.stringify(out,null,2))
 if(!langs.includes('en'))continue
 const feed=await get('manga/'+hit.id+'/feed?translatedLanguage[]=en&order[chapter]=asc&limit=100&includeUnavailable=0&includeFutureUpdates=0')
 for(const c of feed.data.filter(x=>!x.attributes.externalUrl&&x.attributes.pages&&!x.attributes.isUnavailable).slice(0,2)){
 try{
 const manifest=await get('at-home/server/'+c.id)
 const mode=manifest.chapter.dataSaver.length?'data-saver':'data'
 const r=await fetch(base+'reader-page/'+c.id+'/'+mode+'/0')
 if(!r.ok||!r.headers.get('content-type')?.startsWith('image/'))continue
 await r.arrayBuffer()
 entry.chapter=c.id;entry.number=c.attributes.chapter
 console.log('VERIFIED',m.displayTitle,c.id)
 fs.writeFileSync('src/data/dex.json',JSON.stringify(out,null,2))
 break
 }catch(e){console.log('chapter',e.message)}
 }
 if(Object.values(out).filter(x=>x.chapter).length>=12&&Object.keys(out).length>=22)break
 }catch(e){console.log(m.displayTitle,e.message);if(e.cause?.code==='ECONNREFUSED')break}
}
