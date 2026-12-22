import {Link} from 'react-router-dom'

import {ArrowUpRight,Star} from 'lucide-react'
import entries from '../data/dex.json'
import {Cover,mediaFor} from './ReadingCover'

export const verified=Object.entries(entries).filter(([,e])=>e.chapter).map(([id,e])=>({
  ...e,seriesId:Number(id),genres:mediaFor({id:e.chapter})?.genres||[]
})).sort((a,b)=>Number(a.number)-Number(b.number))

// Official English reader links checked against VIZ chapter listings on 2026-12-22.
// Keep publisher editions separate from MangaDex chapter IDs and reader state.
export const editions = [
  [105778,'chainsaw-man',1,17489], [108556,'spy-x-family',1,19255],
  [30026,'hunter-x-hunter',1,4653], [30012,'bleach',1,5829],
  [85486,'my-hero-academia',1,4737], [30011,'naruto',1,3529],
  [101517,'jujutsu-kaisen',1,6664], [87216,'demon-slayer-kimetsu-no-yaiba',1,15253],
  [30013,'one-piece',1,5090]
].map(([seriesId,slug,number,id])=>({
  media:mediaFor({nav:{seriesId}}),number,
  url:'https://www.viz.com/shonenjump/'+slug+'-chapter-'+number+'/chapter/'+id+'?action=read'
})).sort((a,b)=>a.number-b.number)

export function Available({similar,items=editions,expanded,setExpanded}){

  if(similar){
    const score=x=>x.genres.filter(g=>similar.genres?.includes(g)).length
    const related=verified.filter(x=>x.seriesId!==similar.id).sort((a,b)=>score(b)-score(a)).slice(0,3)
    return <section className="shelf"><h2>More to read</h2><div className="shelfGrid">{related.map(x=>
      <Link key={x.id} to={'/series/'+x.seriesId+'?lang=en#chapters'}><b>{x.title}</b><span>Chapter {x.number||'Special'} · View chapters →</span></Link>
    )}</div></section>
  }
  if(!items.length)return null
  return <section className="shelf reading" id="available">
    <div className="reading-head"><h2>Start Reading</h2>
      {items.length>5&&<button aria-expanded={expanded} aria-controls="edition-grid" onClick={()=>setExpanded(!expanded)}>{expanded?'Show Less':'View All'}</button>}
    </div>
    <p>Official English chapters on VIZ · Availability varies by region. Progress stays on VIZ.</p>
    <div className="edition-grid" id="edition-grid">{items.slice(0,expanded?items.length:5).map(({media,number,url})=>
      <article className="edition" key={media.id}>
        <Link to={'/series/'+media.id}><Cover media={media}/><span className="reading-score"><Star size={13} fill="currentColor"/> {media.averageScore/10}</span>
          <strong>{media.displayTitle}</strong></Link>
        <small>{media.genres.slice(0,2).join(' · ')}</small>
        <span className="availability">Ch. {number} available{number>1?' · Earlier chapters unavailable':''}</span>
        <a className="read-action" href={url} target="_blank" rel="noopener noreferrer">Read Now <ArrowUpRight size={16}/></a>
      </article>)}</div>
  </section>
}
