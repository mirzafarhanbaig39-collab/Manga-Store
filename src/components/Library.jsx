import {useState,useEffect,useRef} from 'react'
import {Link} from 'react-router-dom'
import {useAuth} from '../context/AuthContext'
import {Bookmark,Maximize,ChevronLeft,ChevronRight} from 'lucide-react'

export function read(key, fallback){
  try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}
}
export function save(key,data){try{localStorage.setItem(key,JSON.stringify(data))}catch{}}
export function useShelf(){
  const auth=useAuth()
  return 'mv-library-'+(auth?.user?.id||'guest')
}
export function Shelf({full=false}){
  const key=useShelf()
  const history=read(key,[])
  const marks=read(key+'-marks',[])
  const rows=(list)=> <div className="shelfGrid">{list.map(item=><Link key={item.id+'-'+item.page} to={'/read/'+item.id+'?page='+item.page} state={item.nav}>
    <b>{item.title}</b><span>{item.label}{item.completed?' · Completed':''} · Page {item.page+1} of {item.count}</span>
    <progress max={item.count} value={item.page+1}/>
  </Link>)}</div>
  if(!full&&!history.length)return null
  return <section className="shelf"><h2>{full?'Reading history':'Continue reading'}</h2>
    {history.length?rows(full?history:history.slice(0,3)):<p>Open a chapter to save your place on this device. <Link to="/manga">Find a series →</Link></p>}
    {full&&<><h2>Bookmarks</h2>{marks.length?rows(marks):<p>Use the bookmark icon in the reader to save a page.</p>}<Link className="button button-red" to="/favorites">View favorites</Link></>}
  </section>
}

export function Viewer({id,nav,images,quality,setQuality,links,Page}){
  const key=useShelf()
  const root=useRef(null), touch=useRef(null)
  const [prefs,update]=useState(()=>read('mv-view',{mode:'Scroll',rtl:false,zoom:100,animate:true}))
  const {mode,rtl,zoom,animate}=prefs
  const change=patch=>{const value={...prefs,...patch};update(value);save('mv-view',value)}
  const count=images.length
  const clamp=n=>Math.min(count-1,Math.max(0,n))
  const [page,setPage]=useState(()=>clamp(Number(new URLSearchParams(location.search).get('page')??read(key,[]).find(x=>x.id===id)?.page)||0))
  const [marks,setMarks]=useState(()=>read(key+'-marks',[]))
  const [notice,setNotice]=useState('')
  const size=mode==='Spread'?2:1
  const scroll=mode==='Scroll'
  const move=n=>{
    const dest=clamp(n)
    setPage(dest)
    if(scroll)root.current.querySelector('[data-page="'+dest+'"]')?.scrollIntoView({block:'start'})
  }
  useEffect(()=>{
    if(!scroll)return
    const frames=[...root.current.querySelectorAll('[data-page]')]
    if(page)frames[page]?.scrollIntoView?.({block:'start'})
    const track=()=>{
      const index=frames.findLastIndex(el=>el.getBoundingClientRect().top<window.innerHeight*.48)
      if(index>=0)setPage(index)
    }
    window.addEventListener('scroll',track,{passive:true})
    return ()=>window.removeEventListener('scroll',track)
  },[mode])
  const current=nav?.chapters?.find(c=>c.id===id)
  const entry={id,page,count,title:nav?.title||'Manga reader',label:current?.attributes?.chapter?'Ch. '+current.attributes.chapter:'Chapter',nav:nav&&{cover:nav.cover,title:nav.title,seriesId:nav.seriesId,mangaId:nav.mangaId,language:nav.language,chapters:current?[current]:[]}}
  useEffect(()=>{
    save(key,[entry,...read(key,[]).filter(x=>x.id!==id)].slice(0,40))
    if(!scroll&&images[page+size])new Image().src=images[page+size]
    const url=new URL(window.location.href)
    if(url.searchParams.has('page')){
      url.searchParams.set('page',String(page))
      window.history.replaceState(window.history.state,'',url)
    }
  },[page,key,mode,nav])
  useEffect(()=>{
    const arrows=e=>{
      if(!['ArrowLeft','ArrowRight'].includes(e.key)||e.target.closest('input,select,button'))return
      e.preventDefault();move(page+size*((e.key==='ArrowRight')!==rtl?1:-1))
    }
    window.addEventListener('keydown',arrows)
    return ()=>window.removeEventListener('keydown',arrows)
  })
  const match=x=>x.id===id&&x.page===page
  const marked=marks.some(match)
  const toggle=()=>{const list=marked?marks.filter(x=>!match(x)):[entry,...marks];setMarks(list);save(key+'-marks',list)}
  const indices=scroll?images.map((_,i)=>i):[page,...(size===2&&page+1<count?[page+1]:[])]
  return <section ref={root} className="viewer">
    <div className="tools">
      <select aria-label="Reading mode" value={mode} onChange={e=>change({mode:e.target.value})}><option>Scroll</option><option>Single</option><option>Spread</option></select>
      <select aria-label="Image quality" value={quality} onChange={e=>setQuality(e.target.value)}><option value="dataSaver">Data saver</option><option value="data">Original</option></select>
      <button aria-pressed={rtl} onClick={()=>change({rtl:!rtl})}>{rtl?'Right to left':'Left to right'}</button>
      <button aria-label="Zoom out" onClick={()=>change({zoom:Math.max(50,zoom-25)})}>−</button>{zoom}%
      <button aria-label="Zoom in" onClick={()=>change({zoom:Math.min(250,zoom+25)})}>+</button>
      <button aria-pressed={animate} onClick={()=>change({animate:!animate})}>Motion</button>
      <button aria-label="Bookmark page" aria-pressed={marked} onClick={toggle}><Bookmark size={18}/></button>
      <button aria-label="Toggle fullscreen" onClick={async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{setNotice('Fullscreen is unavailable in this browser.')}}}><Maximize size={18}/></button>
    </div>{notice}{links}
    <div className="viewport" onTouchStart={e=>touch.current=e.touches[0]} onTouchEnd={e=>{
      if(scroll||zoom>100||!touch.current)return
      const dx=touch.current.clientX-e.changedTouches[0].clientX
      if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(touch.current.clientY-e.changedTouches[0].clientY))move(page+Math.sign(dx)*size*(rtl?-1:1))
    }}>
      <div className={'sheets '+(scroll?'vertical':animate?'turn':'')} key={scroll?'scroll':page} style={{width:zoom+'%',maxWidth:(size*9*zoom)+'px',flexDirection:rtl?'row-reverse':'row'}}>
        {indices.map(i=><div data-page={i} key={i}><Page url={images[i]} index={i}/></div>)}
      </div>
    </div>
    <div className="tools pager" dir={rtl?'rtl':'ltr'}>
      <button aria-label="Previous page" disabled={!page} onClick={()=>move(page-size)}>{rtl?<ChevronRight/>:<ChevronLeft/>}</button>
      <input aria-label="Jump to page" type="range" min="0" max={count-1} value={page} onChange={e=>move(+e.target.value)}/>
      <span dir="ltr">{page+1} / {count}</span>
      <button aria-label="Next page" disabled={page+size>=count} onClick={()=>move(page+size)}>{rtl?<ChevronLeft/>:<ChevronRight/>}</button>
    </div>{links}
  </section>
}
