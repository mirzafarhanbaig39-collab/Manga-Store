import {Link} from 'react-router-dom'
import entries from '../data/dex.json'
import snapshot from '../data/catalogSnapshot.json'
const catalog=Object.values(snapshot.catalog).flat()
export const verified=Object.entries(entries).filter(([,e])=>e.chapter).map(([id,e])=>({
  ...e,seriesId:Number(id),genres:catalog.find(m=>m.id===Number(id))?.genres||[]
})).sort((a,b)=>Number(a.number)-Number(b.number))

export function Available({similar}){
  const items=similar?verified.filter(x=>x.seriesId!==similar.id).sort((a,b)=>{
    const score=x=>x.genres.filter(g=>similar.genres?.includes(g)).length
    return score(b)-score(a)
  }).slice(0,3):verified
  return <section className="shelf" id="available">
    <p className="eyebrow">ENGLISH · FIRST PAGE CHECKED</p>
    <h2>{similar?'More to read':'Available to Read'}</h2>
    <div className="shelfGrid">{items.map(x=><Link key={x.id} to={'/series/'+x.seriesId+'?lang=en#chapters'}>
      <b>{x.title}</b><span>Chapter {x.number||'Special'} · View chapters →</span>
    </Link>)}</div>
  </section>
}
