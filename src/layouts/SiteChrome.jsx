import {useEffect,useState,useRef} from 'react'
import {Link,NavLink,useLocation} from 'react-router-dom'
import {Menu,X,Sun,UserRound,ChevronDown,Library} from 'lucide-react'
import {useAuth} from '../context/AuthContext'
import {read,save} from '../components/Library'
import {TitleSearch} from '../components/TitleSearch'

function Brand(){
  return <Link to="/" className="brand" aria-label="M. MANGAVERSE home"><span className="brand-mark">M.</span><span>MANGA<span className="brand-light">VERSE</span></span></Link>
}

export function Header({catalog}){
  const {user}=useAuth()
  const [theme,setTheme]=useState(()=>read('mv-theme','dark'))
  const [menu,toggle]=useState(false)
  const [discover,show]=useState(false)
  const location=useLocation()
  const root=useRef()
  function close(){toggle(false);show(false)}
  useEffect(()=>{document.documentElement.dataset.theme=theme;save('mv-theme',theme)},[theme])
  useEffect(()=>{close()},[location])
  useEffect(()=>{
    const outside=e=>{if(!root.current?.contains(e.target))close()}
    document.addEventListener('pointerdown',outside)
    return ()=>document.removeEventListener('pointerdown',outside)
  },[])
  return <header className="mast" ref={root} onKeyDown={e=>{if(e.key==='Escape')close()}} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))close()}}>
    <div className="wrap mast-inner">
      <button className="menu-toggle" aria-label={menu?'Close menu':'Open menu'} aria-expanded={menu} onClick={()=>toggle(!menu)}>{menu?<X/>:<Menu/>}</button>
      <Brand/>
      <nav aria-label="Main navigation" className={menu?'expanded':''}>
        <NavLink to="/">Home</NavLink>
        <div className="discover-menu"><button aria-expanded={discover} onClick={()=>show(!discover)}>Discover <ChevronDown size={14}/></button>
          {discover&&<div><Link to="/#genres">Genres</Link><Link to="/#popular-manga">Collections</Link><Link to="/#ranked">Top ranked</Link><Link to="/#picks">For you</Link></div>}
        </div>
        <NavLink to="/manga">Manga</NavLink><NavLink to="/anime">Anime</NavLink>
        <NavLink to="/updates">Latest Updates</NavLink><NavLink to="/library"><Library size={16}/> My Library</NavLink>
      </nav>
      <TitleSearch catalog={catalog} close={close}/>
      <div className="mast-tools">
        <button aria-label={'Theme '+theme+'. Switch theme'} onClick={()=>setTheme(({dark:'light',light:'amoled',amoled:'dark'})[theme]||'dark')}><Sun size={18}/></button>
        <Link aria-label={user?'My account':'Sign in'} to={user?'/account':'/login'}><UserRound size={19}/><span>{user?'Account':'Sign in'}</span></Link>
      </div>
    </div>
  </header>
}

export function Footer(){
  const {user}=useAuth()
  return <footer className="endcap"><div className="wrap">
    <nav aria-label="Manga by initial"><strong>Manga A–Z</strong>{[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(letter=>
      <Link key={letter} to={'/manga?sort=title&letter='+letter}>{letter}</Link>)}</nav>
    <div><Brand/><Link to="/library">My Library</Link><Link to="/privacy">Privacy</Link>
      {!user&&<Link to="/signup">Create your free account</Link>}<a href="#top">Back to top ↑</a></div>
    <p>© 2026 MangaVerse · Catalogue by AniList · Chapter listings from MangaDex. Publisher and regional restrictions apply.</p>
  </div></footer>
}
