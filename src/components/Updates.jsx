import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import {BookOpen,ChevronRight} from 'lucide-react'

let cache
const endpoint='/api/mangadex/chapter?translatedLanguage[]=en&order[readableAt]=desc&includes[]=manga&contentRating[]=safe&includeUnavailable=0&includeFutureUpdates=0&limit=16'
async function latest(signal){
  if(cache?.expires>Date.now())return cache.rows
  const response=await fetch(endpoint,{signal})
  if(!response.ok)throw Error()
  const {data}=await response.json()
  const found=new Map()
  for(const c of data){
    const manga=c.relationships?.find(x=>x.type==='manga')
    const a=c.attributes
    if(!manga?.attributes?.title||!a.pages||a.externalUrl||a.isUnavailable||found.has(manga.id)||!(Date.parse(a.readableAt)<=Date.now()))continue
    found.set(manga.id,{mangaId:manga.id,id:c.id,title:manga.attributes.title.en||Object.values(manga.attributes.title)[0],number:a.chapter,date:a.readableAt})
  }
  cache={rows:[...found.values()],expires:Date.now()+90000}
  return cache.rows
}

export function Updates({excluded}){
  const [rows,set]=useState(null)
  const [retry,refresh]=useState(0)
  useEffect(()=>{
    const controller=new AbortController()
    set(null)
    latest(controller.signal).then(set).catch(()=>{if(!controller.signal.aborted)set([])})
    return ()=>controller.abort()
  },[retry])
  const visible=rows?.filter(row=>!excluded?.has(row.mangaId)).slice(0,6)
  return <section className="releases">
    <div className="section-title"><h2>Latest Chapter Updates</h2><small>EN · MangaDex</small></div>
    {!visible?<div className="loading-list" role="status" aria-label="Loading chapter updates"/>:
      !visible.length?<p>No current English releases to show. <button className="text-link" onClick={()=>refresh(retry+1)}>Retry feed</button></p>:
      visible.map(r=><Link key={r.id} to={'/read/'+r.id} state={{title:r.title,mangaId:r.mangaId,language:'en',chapters:[{id:r.id,attributes:{chapter:r.number}}]}}>
        <BookOpen size={20}/><span><strong>{r.title}</strong><small>Chapter {r.number||'Special'} · In-app reader</small></span>
        <time dateTime={r.date}>{new Date(r.date).toLocaleDateString(undefined,{month:'short',day:'numeric'})}</time><ChevronRight size={16}/>
      </Link>)}
  </section>
}
