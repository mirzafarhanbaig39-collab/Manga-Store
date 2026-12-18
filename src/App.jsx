import {useEffect} from 'react'
import {useLocation,NavLink} from 'react-router-dom'
import {Shelf,read} from './components/Library'
import {Home,BookOpen,Library,Sun} from 'lucide-react'
import { useState } from "react";
import { Navigate, Link, Route, Routes, useNavigate } from "react-router-dom";
import { ArrowRight, Heart, Menu, Search, UserRound, X } from "lucide-react";
import { DiscoveryRoutes } from "./components/DiscoveryPlatform.jsx";
import { useAniListCatalog } from "./hooks/useAniListCatalog.js";
import { AuthProvider, useAuth } from "./context/AuthContext.jsx";
import { AuthPage } from "./components/AuthPage.jsx";
import { MangaReader } from "./components/MangaReader.jsx";
import "./reader.css";

function Brand({ compact = false }) {
  return <Link to="/" className="brand" aria-label="M. MANGAVERSE home">
    <span className="brand-mark">M.</span><span className={compact ? "sr-only" : ""}>MANGA<span className="brand-light">VERSE</span></span>
  </Link>;
}


function Header({catalog}) {
  const [theme,themeSet]=useState(()=>read('mv-theme','dark'))
  useEffect(()=>{document.documentElement.dataset.theme=theme;try{localStorage.setItem('mv-theme',JSON.stringify(theme))}catch{}},[theme])
  const [focus,setFocus]=useState(false)
  const { user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [search, setSearch] = useState("");
  const navigate = useNavigate();
  const submit = (event) => {
    event.preventDefault();
    setFocus(false);navigate(`/search${search ? `?q=${encodeURIComponent(search)}` : ""}`);
    setMenuOpen(false);
  };
  return <>
    <div className="announcement"><span>DISCOVER STORIES</span><span className="announcement-divider">✳</span><span>READ FOR FREE</span><span className="announcement-divider">✳</span><span>EXPLORE EVERY UNIVERSE</span></div>
    <header className="site-header">
      <div className="header-main wrap">
        <button className="icon-button mobile-menu" aria-label={menuOpen ? "Close menu" : "Open menu"} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</button>
        <Brand />
        <form onFocus={()=>setFocus(true)} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setFocus(false)}} onKeyDown={e=>{if(e.key==="Escape")setFocus(false)}} className="search-box" onSubmit={submit}>
          <Search size={17} aria-hidden="true" />
          <input aria-label="Search anime, manga and genres" placeholder="Search stories and genres..." value={search} onChange={(e) => setSearch(e.target.value)} />
          <kbd>↵</kbd>
          {focus&&search.trim()&&<div className="suggest">{[...new Map(Object.values(catalog).flat().map(m=>[m.id,m])).values()].filter(m=>m.displayTitle?.toLowerCase().includes(search.trim().toLowerCase())).slice(0,6).map(m=><Link key={m.id} to={'/series/'+m.id} onClick={()=>{setSearch('');setFocus(false)}}>{m.displayTitle} <small>{m.type}</small></Link>)}</div>}
        </form>
        <div className="header-actions">
          <button className="header-link" aria-label={'Theme '+theme+'. Switch theme'} title={theme} onClick={()=>themeSet(({dark:'light',light:'amoled',amoled:'dark'})[theme])}><Sun/></button>
          <Link className="header-link" to="/favorites" aria-label="Your saved favorites"><Heart /><span className="action-label">Favorites</span></Link>
          <Link aria-label={user?"My account":"Sign in"} className="header-link account-link" to={user ? "/account" : "/login"}><UserRound size={19} /><span>{user ? "My account" : "Sign in"}</span></Link>
        </div>
      </div>
      <nav className={`main-nav ${menuOpen ? "nav-open" : ""}`} aria-label="Main navigation">
        <div className="wrap nav-inner">
          <Link to="/" onClick={() => setMenuOpen(false)}>Home</Link>
          <Link to="/anime" onClick={() => setMenuOpen(false)}>Anime</Link>
          <Link to="/manga" onClick={() => setMenuOpen(false)}>Manga</Link>
          <Link to="/updates" onClick={() => setMenuOpen(false)}>Latest updates</Link>
          <a href="/#genres" onClick={() => setMenuOpen(false)}>Genres</a>
          <a href="/#popular-manga" onClick={() => setMenuOpen(false)}>Collections</a>
          <Link to="/favorites" onClick={() => setMenuOpen(false)}>Favorites</Link>
          <Link to="/library">My library</Link><Link to="/manage" onClick={() => setMenuOpen(false)}>Manage series</Link>
        </div>
      </nav>
    </header>
  </>;
}


function Newsletter() {
  return <section className="newsletter"><div className="wrap newsletter-inner"><div><p className="eyebrow">A PLACE FOR YOUR NEXT STORY</p><h2>Read freely.<br /><em>Feel at home.</em></h2><p>Explore the collection, keep your favorites close and create your reader account.</p></div><div><Link className="button button-red" to="/signup">Create your free account <ArrowRight size={16} /></Link><p>Already a member? <Link className="text-link" to="/login">Sign in</Link></p><small>You can read without signing up.</small></div></div></section>;
}


function Footer() {
  return <footer className="footer"><div className="wrap">  <div className="footer-main"><div className="footer-brand"><Brand /><p>A home for manga discovery, thoughtful collections and the stories that stay with you.</p><span className="footer-socials"><a href="https://instagram.com" target="_blank" rel="noreferrer" aria-label="MangaVerse on Instagram">IG</a><a href="https://youtube.com" target="_blank" rel="noreferrer" aria-label="MangaVerse on YouTube">YT</a><a href="https://pinterest.com" target="_blank" rel="noreferrer" aria-label="MangaVerse on Pinterest">PIN</a></span></div><div><h3>EXPLORE</h3><Link to="/manga">Manga collection</Link><Link to="/anime">Anime</Link><Link to="/updates">Latest updates</Link><a href="/#genres">Popular genres</a><a href="/#popular-manga">Collections</a></div><div><h3>ABOUT</h3><p className="footer-about">MangaVerse brings readers closer to new worlds through a live catalogue and locally saved favorites.</p><a href="mailto:hello@mangaverse.example">Contact</a><Link to="/privacy">Privacy policy</Link></div><div><h3>YOUR ACCOUNT</h3><Link to="/favorites">Saved favorites</Link><Link to="/manga">Read free manga</Link><Link to="/manage">Manage series</Link></div></div>
    <div className="footer-bottom"><span>© 2026 MANGAVERSE. MADE FOR STORY LOVERS.</span><span>AN INDEPENDENT MANGA DISCOVERY DEMO <span className="footer-red">✳</span> NOT AFFILIATED WITH ANY PUBLISHER.</span><a href="#top">BACK TO TOP ↑</a></div></div></footer>;
}


function PrivacyPage() {
  return <main className="wrap discovery-listing privacy-page">
    <p className="eyebrow">MANGAVERSE · PRIVACY</p><h1>Your reading list stays <em>yours.</em></h1>
    <p>Favorites and catalogue cache are stored in this browser using local storage. Accounts are stored on this server. Passwords are hashed, and sign-in uses an HTTP-only session cookie. Favorites stay on this browser and are not sent to AniList. Email verification, password recovery and a newsletter backend are not available.</p>
    <Link className="text-link" to="/">Back to discovery <ArrowRight size={15} /></Link>
  </main>;
}


function AppContent() {
  const {pathname,hash}=useLocation()
  const reading=pathname.startsWith('/read/')
  useEffect(()=>{if(!hash&&!reading)document.documentElement.scrollTop=0},[pathname,hash])
  const { catalog, loading, error, usingCache, usingFallback, savedAt, refresh } = useAniListCatalog();
  const discoveryProps = { catalog, loading, error, usingCache, usingFallback, savedAt, refresh };
  return <div id="top" className="min-h-screen bg-ink text-paper">{!reading&&<Header catalog={catalog}/>}<Routes>
    <Route path="/library" element={<main className="wrap discovery-listing"><h1>My library</h1><Shelf full/></main>}/>
    <Route path="/" element={<><DiscoveryRoutes {...discoveryProps} /><Newsletter /></>} />
    <Route path="/anime" element={<DiscoveryRoutes {...discoveryProps} />} />
    <Route path="/manga" element={<DiscoveryRoutes {...discoveryProps} />} />
    <Route path="/search" element={<DiscoveryRoutes {...discoveryProps} />} />
    <Route path="/updates" element={<DiscoveryRoutes {...discoveryProps} />} />
    <Route path="/favorites" element={<DiscoveryRoutes {...discoveryProps} />} />
    <Route path="/manage" element={<DiscoveryRoutes {...discoveryProps} />} />
    <Route path="/series/:id" element={<DiscoveryRoutes {...discoveryProps} />} />
    <Route path="/read/:chapterId" element={<MangaReader />} />
    <Route path="/manga/:id" element={<Navigate to="/manga" replace />} />
    <Route path="/wishlist" element={<Navigate to="/favorites" replace />} />
    <Route path="/login" element={<AuthPage key="login" />} />
    <Route path="/signup" element={<AuthPage key="signup" signup />} />
    <Route path="/account" element={<AuthPage key="account" />} />
    <Route path="/privacy" element={<PrivacyPage />} />
    <Route path="/cart" element={<Navigate to="/manga" replace />} />
    <Route path="/checkout" element={<Navigate to="/manga" replace />} />
    <Route path="*" element={<DiscoveryRoutes {...discoveryProps} />} />
  </Routes>{!reading&&<><Footer/><nav className="dock" aria-label="Quick access">{[['/',Home,'Home'],['/manga',BookOpen,'Browse'],['/search',Search,'Search'],['/library',Library,'Library'],['/account',UserRound,'Profile']].map(([path,Icon,name])=><NavLink key={path} to={path}><Icon size={19}/>{name}</NavLink>)}</nav></>}</div>;
}


function App() { return <AuthProvider><AppContent /></AuthProvider>; }


export default App;
