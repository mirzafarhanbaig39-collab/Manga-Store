import {Link} from 'react-router-dom'
import {Star,ArrowUpRight} from 'lucide-react'
import {MediaImage,titleOf} from './MediaCard'

export function RankingList({items,trending=false}){
  if(!items.length)return null
  const heading=trending?'Trending Now':'Top Ranked Manga'
  return <section className={trending?'trends':'ranks'} id={trending?'trending':'ranked'} aria-label={heading}>
    <div className="section-title"><h2>{heading}</h2>
      <Link to={trending?'/manga':'/manga?sort=score'}>{trending?'Browse manga':'By score'} <ArrowUpRight size={16}/></Link>
    </div>
    <ol>{items.map((m,i)=><li key={m.id}>
      <Link to={'/series/'+m.id}>
        <b>{String(i+1).padStart(2,'0')}</b><MediaImage media={m}/>
        <span><strong>{titleOf(m)}</strong>{!trending&&<small>{m.genres?.slice(0,2).join(' · ')}</small>}</span>
        {m.averageScore>0&&<em><Star size={12} fill="currentColor"/> {(m.averageScore/10).toFixed(1)}</em>}
      </Link>
    </li>)}</ol>
  </section>
}
