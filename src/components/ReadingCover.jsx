import {DeferredImage} from './DeferredImage'
﻿import {useState} from 'react'
import snapshot from '../data/catalogSnapshot.json'
import entries from '../data/dex.json'
import {getLocalCover} from '../data/seriesArt'
import {BookOpen} from 'lucide-react'
import './reading.css'

const catalog = Object.values(snapshot.catalog).flat()
export function mediaFor(item){
  const id = item.nav?.seriesId || Object.keys(entries).find(id=>entries[id].id===item.nav?.mangaId || entries[id].chapter===item.id)
  return catalog.find(m=>m.id===Number(id)) || catalog.find(m=>m.displayTitle===item.title && m.type==='MANGA')
}
export function Cover({media,src}){
  const [failed,setFailed]=useState(false)
  const url=getLocalCover(media||{}) || src || media?.coverUrl || media?.coverImage?.large
  return <div className="reading-art">{url&&!failed
    ? <DeferredImage src={url} alt="" loading="lazy" onLoad={e=>e.target.classList.add('ready')} onError={()=>setFailed(true)}/>
    : <BookOpen aria-hidden="true"/>}</div>
}
