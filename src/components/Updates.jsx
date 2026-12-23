import {useEffect,useState} from 'react'
import {updateCovers,coverUrl} from '../services/updateCovers'
import {DeferredImage} from './DeferredImage'
import {mediaFor} from './ReadingCover'
import {getLocalCover} from '../data/seriesArt'
import {Link} from 'react-router-dom'
import {BookOpen,ChevronRight} from 'lucide-react'
import {ArrowDownWideNarrow} from 'lucide-react'
import mapping from '../data/dex.json'

let cache
const endpoint='/api/mangadex/chapter?translatedLanguage[]=en&order[readableAt]=desc&includes[]=manga&contentRating[]=safe&includeUnavailable=0&includeFutureUpdates=0&limit=100'
const seriesByDexId=new Map(Object.entries(mapping).map(([id,item])=>[item.id,Number(id)]))
async function latest(signal,offset=0){
  const key=String(offset)
  if(cache?.[key]?.expires>Date.now())return cache[key].rows
  const response=await fetch(endpoint+'&offset='+offset,{signal})
  if(!response.ok)throw Error()
  const result=await response.json()
  const data=result.data||[]
  const found=[]
  const ids=new Set()
  for(const c of data){
    const manga=c.relationships?.find(x=>x.type==='manga')
    const a=c.attributes
    if(!manga?.id||!manga.attributes?.title||!c.id||ids.has(c.id)||!a?.pages||a.externalUrl||a.isUnavailable||!(Date.parse(a.readableAt)<=Date.now()))continue
    ids.add(c.id)
    found.push({mangaId:manga.id,seriesId:seriesByDexId.get(manga.id),id:c.id,title:manga.attributes.title.en||Object.values(manga.attributes.title)[0],number:a.chapter,date:a.readableAt,chapterSort:/^\d+(?:\.\d+)?$/.test(a.chapter)?Number(a.chapter):Infinity})
  }
  cache??={}
  cache[key]={rows:found,total:result.total||0,expires:Date.now()+90000}
  return cache[key]
}

function ReleaseCover({base,media}){
  const [attempt,setAttempt]=useState(0)
  const sources=base?[coverUrl(base),coverUrl(base,512)]:[]
  if(media)sources.push(getLocalCover(media)||media.coverUrl||media.coverImage?.large||media.coverImage?.medium)
  const src=sources[attempt]
  return <div className="release-cover" aria-hidden="true" data-fallback={!src}>
    {!src&&<span className="release-cover-fallback"><BookOpen size={17}/><b>{media?.displayTitle?.slice(0,1)||'M'}</b></span>}
    {src&&<DeferredImage key={src} src={src} alt=""
      onLoad={e=>e.currentTarget.classList.add('ready')}
      onError={()=>setAttempt(n=>n+1)}/>}
  </div>
}

export function Updates({excluded,catalog={},favorites=[]}){
  const [rows,set]=useState(null)
  const [offset,setOffset]=useState(0)
  const [total,setTotal]=useState(0)
  const [filter,setFilter]=useState('all')
  const [sort,setSort]=useState('newest')
  const [limit,setLimit]=useState(20)
  const [retry,refresh]=useState(0)
  const [error,setError]=useState(false)
  useEffect(()=>{
    const controller=new AbortController()
    set(null);setError(false)
    latest(controller.signal,0).then(result=>{set(result.rows);setTotal(result.total)}).catch(()=>{if(!controller.signal.aborted){set([]);setError(true)}})
    return ()=>controller.abort()
  },[retry])
  const follows=new Set(favorites.map(m=>m.id))
  const allMedia=[...catalog.popularManga||[],...catalog.curatedManga||[],...catalog.trendingManga||[]]
  const mediaById=new Map(allMedia.map(m=>[m.id,m]))
  const normalizeTitle=value=>(value||'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
  const mediaForRow=row=>mediaById.get(row.seriesId)||allMedia.find(media=>[
    media.displayTitle,media.title?.english,media.title?.romaji,media.title?.native
  ].some(title=>normalizeTitle(title)===normalizeTitle(row.title)))
  const recentAt=Date.now()-7*86400000
  const filtered=rows?.filter(row=>!excluded?.has(row.mangaId)&&
    (filter==='recent'?Date.parse(row.date)>=recentAt:filter==='popular'?Boolean(mediaForRow(row)):filter==='following'?follows.has(row.seriesId):true))
  const visible=filtered?[...filtered].sort((a,b)=>sort==='title'?a.title.localeCompare(b.title):filter==='popular'?(mediaForRow(b)?.popularity||0)-(mediaForRow(a)?.popularity||0):Date.parse(b.date)-Date.parse(a.date)):null
  const displayed=visible?.slice(0,limit)
  const [covers,setCovers]=useState({})
  const ids=visible?.map(row=>row.mangaId).join(',')
  useEffect(()=>{
    if(!ids)return
    const controller=new AbortController()
    updateCovers(ids.split(','),controller.signal)
      .then(result=>{if(!controller.signal.aborted)setCovers(result)})
      .catch(()=>{if(!controller.signal.aborted)setCovers({})})
    return ()=>controller.abort()
  },[ids])
  return <section className="releases">
    <div className="section-title"><h2>Latest Chapter Updates</h2><small>EN · MangaDex</small></div>
      <div className="update-controls" role="group" aria-label="Filter chapter updates">
        {[['all','All Updates'],['recent','Recently Updated'],['popular','Popular Manga'],['following','Following']].map(([id,label])=><button key={id} aria-pressed={filter===id} onClick={()=>{setFilter(id);setLimit(20)}}>{label}</button>)}
        <label><ArrowDownWideNarrow size={16}/><select aria-label="Sort updates" value={sort} onChange={e=>{setSort(e.target.value);setLimit(20)}}><option value="newest">Newest first</option><option value="title">Manga title</option></select></label>
      </div>
      {!visible?<div className="loading-list" role="status" aria-label="Loading chapter updates"/>:
      !visible.length?<div className="update-empty"><BookOpen/><h3>{error?'Updates are temporarily unavailable':filter==='following'?'No updates from followed manga':filter==='recent'?'No manga updated in the last seven days':filter==='popular'?'No popular manga updates available':'No chapter updates available'}</h3><p>{error?'Check your connection and retry the MangaDex feed.':'Try another filter or check back later.'}</p><button className="text-link" onClick={()=>refresh(retry+1)}>Refresh updates</button></div>:
      displayed.map(r=>{
        const base=covers[r.mangaId]
        const media=mediaForRow(r)||mediaFor({nav:{mangaId:r.mangaId},id:r.id})
        return <Link key={r.id} title={r.title} aria-label={`${r.title}, chapter ${r.number||'Special'}, MangaDex in-app reader`} to={'/read/'+r.id} state={{title:r.title,cover:base?coverUrl(base):media?.coverUrl,mangaId:r.mangaId,language:'en',chapters:[{id:r.id,attributes:{chapter:r.number}}]}}>
        <ReleaseCover key={base||r.mangaId} base={base} media={media}/><span><strong title={r.title}>{r.title}</strong><small>Chapter {r.number||'Special'} · MangaDex in-app reader</small></span>
        <time dateTime={r.date} title={new Date(r.date).toLocaleString()}>{new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(r.date))}</time><ChevronRight size={16}/>
      </Link>})}
      {visible?.length>0&&limit<visible.length&&<button className="button button-outline updates-more" onClick={()=>setLimit(n=>n+20)}>Load more updates</button>}
      {visible?.length>0&&limit>=visible.length&&rows?.length<total&&<button className="button button-outline updates-more" onClick={()=>{const next=offset+100;setOffset(next);latest(new AbortController().signal,next).then(result=>{set(rows=>[...new Map([...rows,...result.rows].map(row=>[row.id,row])).values()]);setTotal(result.total);setLimit(n=>n+20)}).catch(()=>setError(true))}}>Load more updates</button>}
  </section>
}
