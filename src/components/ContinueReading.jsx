import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import {read,save,useShelf} from './Library'
﻿import {Cover,mediaFor} from './ReadingCover'
import {Ellipsis,Play} from 'lucide-react'

function identity(item){
  return mediaFor(item)?.id || item.nav?.seriesId || item.nav?.mangaId || item.id
}
export function useProgress(){
  const key=useShelf()
  const [,refresh]=useState(0)
  const history=read(key,[])
  const seen=new Set()
  const active=history.filter(item=>{
    const id=identity(item)
    if(seen.has(id))return false
    seen.add(id)
    return !item.completed
  })
  function replace(items){
    save(key,items)
    refresh(n=>n+1)
  }
  return {key,active,history,replace}
}

export function ContinueReading({progress}){
  const {active,history,replace}=progress
  const [undo,setUndo]=useState(null)
  const [menu,setMenu]=useState(null)
  const [expanded,setExpanded]=useState(false)
  useEffect(()=>{
    if(!undo)return
    const timer=setTimeout(()=>setUndo(null),10000)
    return ()=>clearTimeout(timer)
  },[undo])
  useEffect(()=>{
    if(!menu)return
    const close=e=>{
      if(e.key==='Escape'||(e.type==='pointerdown'&&!e.target.closest('.reading-options')))setMenu(null)
    }
    document.addEventListener('pointerdown',close)
    document.addEventListener('keydown',close)
    return ()=>{
      document.removeEventListener('pointerdown',close)
      document.removeEventListener('keydown',close)
    }
  },[menu])
  function change(items,message){
    setMenu(null)
    setUndo({history,message})
    replace(items)
  }
  function remove(items){
    const ids=new Set(items.map(identity))
    change(history.filter(x=>!ids.has(identity(x))),items.length===1?'Removed from Continue Reading':'Continue Reading cleared')
  }
  return <>
    {active.length>0&&<section className="shelf reading">
      <div className="reading-head"><h2>Continue Reading</h2>
        {active.length>3&&<button aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'Show Less':'View All'}</button>}
        <button onClick={()=>{if(window.confirm('Clear reading progress for all active series on this device? Your favorites and bookmarks will stay saved.'))remove(active)}}>Clear All</button>
      </div>
      <div className="resume-grid">{active.slice(0,expanded?active.length:3).map(item=>{
        const {id,title,page,count,nav,label}=item
        const percent=Math.round((page+1)*100/count)
        return <article key={id} className="resume-card">
          <Cover media={mediaFor(item)} src={nav?.cover}/>
          <div className="resume-info">
            <strong>{title}</strong>
            <div className="reading-options" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setMenu(null)}}>
              <button aria-label={'Options for '+title} aria-expanded={menu===id} onClick={()=>setMenu(menu===id?null:id)}><Ellipsis/></button>
              {menu===id&&<div>
                <Link to={'/read/'+id+'?page=0'} state={nav}>Restart Chapter</Link>
                <button onClick={()=>change(history.map(x=>x.id===id?{...x,completed:true,page:count-1}:x),'Chapter marked as completed')}>Mark as Completed</button>
                <button onClick={()=>remove([item])}>Remove from Continue Reading</button>
              </div>}
            </div>
            <small>{label} · Page {page+1} of {count} · {percent}%</small>
            <progress aria-label={title+' progress'} max={count} value={page+1}/>
            <Link className="read-action" to={'/read/'+id+'?page='+page} state={nav}><Play size={14} fill="currentColor"/> Resume Reading</Link>
          </div>
        </article>
      })}</div>
    </section>}
    {undo&&<div role="status" className="reading-toast">{undo.message}<button onClick={()=>{replace(undo.history);setUndo(null)}}>Undo</button></div>}
  </>
}
