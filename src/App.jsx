import {useEffect} from 'react'
import {useLocation,NavLink} from 'react-router-dom'
import {Shelf} from './components/Library'
import {Home,BookOpen,Library} from 'lucide-react'

import { Navigate, Link, Route, Routes } from "react-router-dom";
import { ArrowRight, Search, UserRound } from "lucide-react";
import { DiscoveryRoutes } from "./components/DiscoveryPlatform.jsx";
import { useAniListCatalog } from "./hooks/useAniListCatalog.js";
import { AuthProvider, useAuth } from "./context/AuthContext.jsx";
import { AuthPage } from "./components/AuthPage.jsx";
import {lazy,Suspense} from 'react'
const MangaReader=lazy(()=>import('./components/MangaReader').then(m=>({default:m.MangaReader})))
import "./reader.css";

import {Header,Footer} from './layouts/SiteChrome'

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
  useEffect(()=>{if(!reading){if(hash)document.getElementById(hash.slice(1))?.scrollIntoView?.();else document.documentElement.scrollTop=0}},[pathname,hash])
  const { catalog, loading, error, usingCache, usingFallback, savedAt, refresh } = useAniListCatalog();
  const discoveryProps = { catalog, loading, error, usingCache, usingFallback, savedAt, refresh };
  return <div id="top" className="min-h-screen bg-ink text-paper">{!reading&&<Header catalog={catalog}/>}<Routes>
    <Route path="/library" element={<main className="wrap discovery-listing"><h1>My Library</h1><Link className="button button-outline" to="/favorites">Favorites</Link><Shelf full/></main>}/>
    <Route path="/" element={<><DiscoveryRoutes {...discoveryProps} /></>} />
    <Route path="/anime" element={<DiscoveryRoutes {...discoveryProps} />} />
    <Route path="/manga" element={<DiscoveryRoutes {...discoveryProps} />} />
    <Route path="/search" element={<DiscoveryRoutes {...discoveryProps} />} />
    <Route path="/updates" element={<DiscoveryRoutes {...discoveryProps} />} />
    <Route path="/favorites" element={<DiscoveryRoutes {...discoveryProps} />} />
    <Route path="/admin" element={<DiscoveryRoutes {...discoveryProps} />} />
    <Route path="/manage" element={<DiscoveryRoutes {...discoveryProps} />} />
    <Route path="/series/:id" element={<DiscoveryRoutes {...discoveryProps} />} />
    <Route path="/read/:chapterId" element={<Suspense fallback={<main className="reader-message" role="status">Opening reader…</main>}><MangaReader /></Suspense>} />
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
