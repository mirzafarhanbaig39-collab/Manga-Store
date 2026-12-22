import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
export function Updates({excluded}){
  const [rows,set]=useState([])
  useEffect(()=>{
    const controller=new AbortController()
    fetch('/api/mangadex/chapter?translatedLanguage[]=en&order[readableAt]=desc&includes[]=manga&contentRating[]=safe&includeUnavailable=0&includeFutureUpdates=0&limit=24',{signal:controller.signal})
      .then(r=>r.json()).then(data=>{
        const found=new Map()
        for(const c of data.data||[]){
          const manga=c.relationships?.find(x=>x.type==='manga')
          const a=c.attributes
          if(!manga?.attributes?.title||!a.pages||a.externalUrl||a.isUnavailable||found.has(manga.id))continue
          found.set(manga.id,{mangaId:manga.id,id:c.id,title:manga.attributes.title.en||Object.values(manga.attributes.title)[0],number:a.chapter,date:a.readableAt})
        }
        set([...found.values()])
      }).catch(()=>{})
    return ()=>controller.abort()
  },[])
  const visible=rows.filter(row=>!excluded?.has(row.mangaId)).slice(0,6)
  if(!visible.length)return null
  return <section className="shelf"><p className="eyebrow">MANGADEX / ENGLISH</p><h2>Latest chapter updates</h2><div className="shelfGrid">{visible.map(r=><Link key={r.id} to={'/read/'+r.id} state={{title:r.title,mangaId:r.mangaId,language:'en'}}><b>{r.title}</b><span>Chapter {r.number||'Special'} · {new Date(r.date).toLocaleDateString()}</span></Link>)}</div></section>
}
