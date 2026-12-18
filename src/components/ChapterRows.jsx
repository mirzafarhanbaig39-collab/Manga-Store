import {Fragment} from 'react'
import {gapBetween} from '../services/chapterIndex'
import {read,useShelf} from './Library'

function publisher(url){
  try{
    const host=new URL(url).hostname.replace(/^www\./,'')
    return {'mangaplus.shueisha.co.jp':'MANGA Plus','viz.com':'VIZ','webtoons.com':'WEBTOON','comick.io':'Comick','tapas.io':'Tapas','manga-up.com':'Manga UP!'}[host]||host
  }catch{return 'Publisher'}
}
export function ChapterRows({rows,offset,checks,openChapter,reveal,language,search}){
  const history=read(useShelf(),[])
  function release(c){
    const a=c.attributes
    const name='Chapter '+(a.chapter||'Special')+(reveal&&a.title?' · '+a.title:'')
    const group=c.relationships?.find(r=>r.type==='scanlation_group')?.attributes?.name
    const saved=history.find(x=>x.id===c.id)
    const check=checks[c.id]
    const status=saved?(saved.page+1>=saved.count?'Read':'Page '+(saved.page+1)+' of '+saved.count):'Unread'
    if(a.externalUrl){
      if(!/^https:\/\//i.test(a.externalUrl))return <p>{name} · Publisher link unavailable</p>
      return <a href={a.externalUrl} target="_blank" rel="noreferrer"><span>{name}<small>{publisher(a.externalUrl)} · External</small></span><span>Read on publisher ↗</span></a>
    }
    return <div className="chapter-row">
      <button type="button" onClick={()=>openChapter(c)} disabled={check?.loading}>
        <span>{name}<small>{group||'MangaVerse reader'} · {status}</small></span>
        <span>{check?.loading?'Checking…':check?.error?'Retry':saved?'Resume':'Read here'}</span>
      </button>
      {check?.error&&<p role="alert" className="chapter-unavailable">{check.error}</p>}
    </div>
  }
  return <div key={offset+":"+rows[0]?.id} className="chapter-list mv-releases">{rows.slice(offset,offset+100).map((c,i)=>{
    const gap=!search&&gapBetween(rows[offset+i-1],c)
    return <Fragment key={c.id}>
      {gap&&<p className="mv-gap">{gap} unavailable in the {language} feed</p>}
      <div className="mv-release">{release(c)}
        {!!c.alternatives.length&&<details><summary>Other releases ({c.alternatives.length})</summary>
          {c.alternatives.map(item=><div key={item.id}>{release(item)}</div>)}
        </details>}
      </div>
    </Fragment>
  })}</div>
}
