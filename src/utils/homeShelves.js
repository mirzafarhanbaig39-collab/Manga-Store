import {editions,verified} from '../components/Available'
import {mediaFor} from '../components/ReadingCover'

export function homeShelves(catalog,progress,favorites,showAll){
  const active=progress.active.map(mediaFor).filter(Boolean)
  const seen=new Set([...active.map(m=>m.id),...progress.active.map(x=>x.nav?.seriesId)])
  const starts=editions.filter(x=>!seen.has(x.media.id))
  starts.slice(0,showAll?starts.length:5).forEach(x=>seen.add(x.media.id))
  function take(items,limit){
    const result=[]
    for(const item of items){
      if(seen.has(item.id))continue
      seen.add(item.id)
      result.push(item)
      if(result.length===limit)break
    }
    return result
  }
  const pool=[...catalog.popularManga,...catalog.curatedManga,...catalog.trendingManga,...catalog.updatedManga,...catalog.newManga]
  const trending=take(catalog.trendingManga,6)
  const popular=take([...catalog.popularManga,...catalog.curatedManga],8)
  const recent=take(catalog.newManga,8)
  const ranked=take(pool.filter(m=>m.averageScore).sort((a,b)=>b.averageScore-a.averageScore),6)
  const signals=[...favorites,...progress.history.map(mediaFor).filter(Boolean)]
  const known=new Set(signals.map(m=>m.id))
  const genres=new Set(signals.flatMap(m=>m.genres||[]))
  const score=m=>m.genres?.filter(g=>genres.has(g)).length||0
  const candidates=pool.filter(m=>!known.has(m.id)).sort((a,b)=>score(b)-score(a)||(b.averageScore||0)-(a.averageScore||0))
  const picks=take(candidates,6)
  const personalized=picks.some(score)
  const excluded=new Set([...progress.active.map(x=>x.nav?.mangaId),...verified.filter(x=>seen.has(x.seriesId)).map(x=>x.id)])
  return {starts,trending,popular,recent,ranked,picks,personalized,excluded}
}
