import {useMemo,useState} from 'react'
import {useNavigate} from 'react-router-dom'
import {Search} from 'lucide-react'

export function TitleSearch({catalog,close}){
  const [query,setQuery]=useState('')
  const [open,setOpen]=useState(false)
  const [index,select]=useState(-1)
  const navigate=useNavigate()
  const titles=useMemo(()=>[...new Map(Object.values(catalog).flat().map(m=>[m.id,m])).values()],[catalog])
  const term=query.trim().toLowerCase()
  const matches=term?titles.filter(m=>[m.displayTitle,...m.genres||[]].some(t=>t?.toLowerCase().includes(term))).slice(0,6):[]
  const visible=open&&!!matches.length
  function dismiss(){setOpen(false);select(-1)}
  function go(item){
    navigate(item?'/series/'+item.id:'/search?q='+encodeURIComponent(query.trim()))
    dismiss()
    close()
    setQuery('')
  }
  function keyDown(e){
    if(e.key==='Escape')dismiss()
    if(!matches.length||!['ArrowDown','ArrowUp'].includes(e.key))return
    e.preventDefault()
    setOpen(true)
    const next=e.key==='ArrowDown'?(index+1)%matches.length:index<=0?matches.length-1:index-1
    select(next)
    requestAnimationFrame(()=>document.getElementById('choice-'+next)?.scrollIntoView?.({block:'nearest'}))
  }
  return <form className="title-search" role="search" onSubmit={e=>{e.preventDefault();go(visible?matches[index]:null)}} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))dismiss()}}>
    <Search size={18}/>
    <input type="text" aria-label="Search anime, manga and genres" role="combobox" aria-autocomplete="list" aria-expanded={visible}
      aria-controls={visible?'title-options':undefined} aria-activedescendant={visible&&matches[index]?'choice-'+index:undefined}
      placeholder="Search manga, anime or genres" value={query} onFocus={()=>setOpen(true)} onKeyDown={keyDown}
      onChange={e=>{setQuery(e.target.value);select(-1);setOpen(true)}}/>
    <button aria-label="Submit search">↵</button>
    {visible&&<div id="title-options" role="listbox" aria-label="Matching series">{matches.map((m,i)=>
      <button role="option" type="button" tabIndex={-1} id={'choice-'+i} key={m.id} aria-selected={i===index}
        onMouseDown={e=>e.preventDefault()} onClick={()=>go(m)}>{m.displayTitle}<small>{m.type}</small></button>)}</div>}
  </form>
}
