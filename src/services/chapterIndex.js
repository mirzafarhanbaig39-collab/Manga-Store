import {chapterFeed} from './mangadex.js'
import mappings from '../data/dex.json' with {type:'json'}

const preferred=new Set(Object.values(mappings).map(x=>x.chapter).filter(Boolean))
const cache=new Map()
const numeric=c=>/^\d+(?:\.\d+)?$/.test(c.attributes.chapter) ? Number(c.attributes.chapter) : Infinity

export function groupChapters(rows){
  const groups=new Map(), ids=new Set()
  for(const row of rows){
    if(ids.has(row.id))continue
    ids.add(row.id)
    const n=numeric(row)
    const key=Number.isFinite(n)?n:row.id
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(row)
  }
  const rank=c=>preferred.has(c.id)?0:c.attributes.externalUrl?2:1
  return [...groups.values()].map(group=>{
    const [first,...alternatives]=group.sort((a,b)=>rank(a)-rank(b))
    return {...first,alternatives}
  }).sort((a,b)=>numeric(a)-numeric(b))
}

export function gapBetween(a,b){
  if(!a||!b)return ''
  const low=Math.floor(Math.min(numeric(a),numeric(b)))+1
  const high=Math.ceil(Math.max(numeric(a),numeric(b)))-1
  if(!Number.isFinite(high)||low>high)return ''
  return low===high?'Chapter '+low:'Chapters '+low+'–'+high
}

export async function loadIndex(id,language,signal){
  const key=id+':'+language
  const old=cache.get(key)
  if(old?.until>Date.now())return old.index
  const rows=[]
  let offset=0
  while(true){
    signal.throwIfAborted()
    const page=await chapterFeed(id,offset,signal,language)
    rows.push(...page.chapters)
    const received=page.received??page.chapters.length
    offset+=received
    if(offset>=page.total)break
    if(!received||offset>=10000)throw new Error('The provider returned an incomplete chapter list. Please retry.')
    await new Promise(resolve=>setTimeout(resolve,280))
  }
  const chapters=groupChapters(rows)
  const index={chapters,total:chapters.length}
  if(cache.size>=12)cache.delete(cache.keys().next().value)
  if(id.length===36&&chapters.length)cache.set(key,{index,until:Date.now()+60000})
  return index
}

export function hosted(rows,selected){
  return rows.flatMap(c=>{
    const release=[c,...c.alternatives||[]].find(x=>x.id===selected) || c
    return release.attributes.externalUrl?[]:[{id:release.id,attributes:{chapter:release.attributes.chapter}}]
  })
}
