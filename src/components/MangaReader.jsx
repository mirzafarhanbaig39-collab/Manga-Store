import {ChapterRows} from './ChapterRows'
import {loadIndex,hosted} from '../services/chapterIndex'
import {Available,verified,editions} from './Available'
import {useRef} from 'react'
const names=new Intl.DisplayNames(['en'],{type:'language'})
function label(code){try{return names.of(code)||code}catch{return code}}
import {useAuth} from '../context/AuthContext'
import {Viewer} from './Library'
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { resolveManga, chapterFeed, chapterPages, chapterContext } from "../services/mangadex.js";

export function ChapterList({ media }) {
  const [state, setState] = useState({ loading: true, chapters: [] });
  const navigate = useNavigate();
  const [checks, setChecks] = useState({});
  const location = useLocation()
  const [search, setSearch]=useState('')
  const [descending,setDescending]=useState(false)
  const preferred=new URLSearchParams(location.search).get('lang')||'en'
  const [language,setLanguage]=useState(preferred)
  const [languages,setLanguages]=useState([])
  const [manga,setManga]=useState(null)
  const pending=useRef()
  const discovered=useRef(new Map())
  useEffect(()=>()=>pending.current?.abort(),[language])
  const [reveal,show]=useState(false)
  useEffect(()=>{if(location.hash==='#chapters')document.getElementById('chapters')?.scrollIntoView?.()},[location.key])
  const [offset, setOffset] = useState(()=>Math.max(0,Number(new URLSearchParams(location.search).get('offset'))||0));
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState({ loading: true, chapters: [] });
    resolveManga(media, controller.signal).then(async (manga) => {
      if (!manga) return { chapters: [], total: 0, unmatched:true };
      setManga(manga)
      const declared=(manga.attributes?.availableTranslatedLanguages||[]).filter(Boolean)
      const choices=new Set(discovered.current.get(manga.id)??declared)
      const selected=language
      const feed=await loadIndex(manga.id,selected,controller.signal)
      if(!feed.total && manga.attributes){
        const sample=await chapterFeed(manga.id,0,controller.signal,null)
        if(controller.signal.aborted)return
        if(sample.received>=sample.total)choices.clear()
        choices.delete(selected)
        for(const c of sample.chapters)if(c.attributes.translatedLanguage)choices.add(c.attributes.translatedLanguage)
        discovered.current.set(manga.id,[...choices])
        if(choices.size){
          const next=choices.has('en')?'en':sample.chapters[0]?.attributes.translatedLanguage
          if(next && next!==selected){
            setLanguages([...choices])
            setLanguage(next)
            return {loading:true,chapters:[]}
          }
        }
      }
      if(feed.total)choices.add(selected)
      if(!controller.signal.aborted)setLanguages([...choices].sort((a,b)=>a==='en'?-1:b==='en'?1:label(a).localeCompare(label(b))))
      const cover = manga.relationships?.find((r) => r.type === "cover_art")?.attributes?.fileName;
      return { ...feed, manga, cover: cover ? `https://uploads.mangadex.org/covers/${manga.id}/${cover}.256.jpg` : null };
    }).then((result) => { if (!controller.signal.aborted) setState(result); }).catch((error) => {
      if (!controller.signal.aborted) setState({ chapters: [], error: error.message });
    });
    return () => controller.abort();
  }, [media.id, retry, language]);
  async function openChapter(chapter) {
    setChecks((current) => ({ ...current, [chapter.id]: { loading: true } }));
    try {
      pending.current?.abort()
      const controller=pending.current=new AbortController()
      const result=await chapterPages(chapter.id,'dataSaver',controller.signal)
      if(result?.proxyPages?.length){
        const image=new Image()
        image.src=result.proxyPages[0]
        try{await image.decode()}catch{throw new Error('The first page could not load. Retry or choose another release.')}
      }
      if(controller.signal.aborted)return
      setChecks({})
      navigate(`/read/${chapter.id}`, { state: { chapters: hosted(state.chapters,chapter.id), seriesId: media.id, cover: media.coverUrl || media.coverImage?.large, language, offset, complete:true, mangaId:state.manga.id, total:state.total, title: media.displayTitle || media.title?.english } });
    } catch (error) { setChecks((current) => ({ ...current, [chapter.id]: { error: error.message } })); }
  }
  const query=search.trim().toLowerCase()
  const rows=state.chapters.filter(({attributes:a})=>
    !query||String(a.chapter||'Special').toLowerCase().includes(query)||(reveal&&a.title?.toLowerCase().includes(query)))
  if(descending)rows.reverse()
  const edition=editions.find(x=>x.media.id===media.id)
  const first=Number(state.chapters[0]?.attributes.chapter)
  const internal=state.chapters.filter(c=>[c,...c.alternatives||[]].some(x=>!x.attributes.externalUrl)).length
  const start=offset<rows.length?offset:0
  return <section className="chapter-section"  id="chapters" aria-label="Read chapters">
    <div className="chapter-heading"><div><p className="eyebrow">MANGADEX · CHAPTER GUIDE</p><h2>Chapter availability</h2><p>In-app chapters are checked with MangaDex before opening. External editions may require a subscription or be region restricted.</p></div>{state.cover && <img className="latest-cover" src={`/api/cover?url=${encodeURIComponent(state.cover)}`} alt={`${media.displayTitle || media.title?.english} current MangaDex cover`} onError={(e) => { e.currentTarget.hidden = true; }} />}</div>
    {edition&&<a className="button button-outline" target="_blank" rel="noreferrer" href={edition.url}>Chapter {edition.number} on VIZ ↗</a>}
    {first>1&&<p className="mv-gap">First listed release is chapter {first}. Earlier chapters are missing from this language feed.</p>}
    {languages.length>0&&<label className="chapter-language">Chapter language <select value={language} onChange={(event) => { setLanguage(event.target.value); setSearch(""); setOffset(0); setChecks({}); }}>{languages.map(code=><option key={code} value={code}>{label(code)}</option>)}</select></label>}
    {language!==preferred&&<p>Showing {label(language)} chapters.</p>}
    {['engtl','raw'].map(k=>{const url=safeExternal(manga?.attributes?.links?.[k]);return url&&!/twitter\.com|x\.com\//.test(url)&&<a key={k} className="text-link" style={{marginRight:20}} href={url} target="_blank" rel="noreferrer">{k==='engtl'?'Official English edition':'Original publisher'} ↗</a>})}
    {state.chapters.find(c=>verified.some(x=>x.chapter===c.id))&&<button className="button button-red" onClick={()=>openChapter(state.chapters.find(c=>verified.some(x=>x.chapter===c.id)))}>Read verified chapter</button>}
    <label><input type="checkbox" checked={reveal} onChange={e=>show(e.target.checked)}/> Show chapter titles</label>
    {state.loading ? <p role="status">Finding available chapters…</p> : state.error ? <div role="alert"><p>{state.error}</p><button className="button button-outline" onClick={() => setRetry((n) => n + 1)}>Try again</button></div> : <>
      {!state.chapters.length && <p className="media-empty">{state.unmatched?"No chapters are available here because the catalog match is unconfirmed.":state.total?"No readable releases on this page. Try another page or language.":"No chapters are available in this language on MangaDex."}</p>}
      {!!state.chapters.length&&<>
        <div className="mv-tools">
          <input type="search" placeholder="Find chapter number" aria-label="Search chapters" value={search} onChange={e=>{setSearch(e.target.value);setOffset(0)}}/>
          <select aria-label="Chapter order" value={descending?'desc':'asc'} onChange={e=>{setDescending(e.target.value==='desc');setOffset(0)}}>
            <option value="asc">Oldest First</option><option value="desc">Newest First</option>
          </select>
        </div>
        <p className="mv-count" role="status">{state.total} listed · {internal} in-app listings · {state.total-internal} publisher only{query?' · '+rows.length+' matches':''}</p>
        {!internal&&<p>These chapters open on the publisher's site. Access may vary by region or subscription.</p>}
        {!rows.length&&<p>No matching chapters in this language.</p>}
        <ChapterRows rows={rows} offset={start} checks={checks} openChapter={openChapter} reveal={reveal} language={label(language)} search={query}/>
        {rows.length>100&&<div className="reader-controls">
          <button disabled={!start} onClick={()=>setOffset(start-100)}>Previous chapters</button>
          <span>{start+1}–{Math.min(start+100,rows.length)} of {rows.length}</span>
          <button disabled={start+100>=rows.length} onClick={()=>setOffset(start+100)}>More chapters</button>
        </div>}
      </>}
      {state.manga && <a className="text-link" href={`https://mangadex.org/title/${state.manga.id}`} target="_blank" rel="noreferrer">Source & translation credits: MangaDex ↗</a>}
    </>}
    {!state.loading&&!state.chapters.some(c=>!c.attributes.externalUrl&&!checks[c.id]?.error)&&<Available similar={media}/>}
  </section>;
}
function safeExternal(url) { try { const parsed = new URL(url); return parsed.protocol === "https:" ? parsed.href : undefined; } catch { return undefined; } }

export function MangaReader(){
  const {chapterId}=useParams()
  return <ChapterView key={chapterId}/>
}
function ChapterView() {
  const navigate=useNavigate()
  const auth=useAuth();
  const { chapterId } = useParams();
  const location = useLocation();
  const [context,setContext]=useState(null)
  const navigation = context||location.state
  useEffect(()=>{
    if(location.state?.complete)return
    const entry=verified.find(x=>x.chapter===chapterId)
    const controller=new AbortController()
    async function restore(){
      const source=location.state?.mangaId?location.state:entry?
        {mangaId:entry.id,title:entry.title,seriesId:entry.seriesId,language:'en'}:
        await chapterContext(chapterId,controller.signal)
      if(!source)return
      const feed=await loadIndex(source.mangaId,source.language||'en',controller.signal)
      if(!controller.signal.aborted)setContext({...source,complete:true,chapters:hosted(feed.chapters,chapterId)})
    }
    restore().catch(()=>{}) // Keep reading available if only navigation metadata fails.
    return ()=>controller.abort()
  },[chapterId,location.key])
  const position = navigation?.chapters?.findIndex((chapter) => chapter.id === chapterId) ?? -1;
  const previous = position > 0 ? navigation.chapters[position - 1] : null;
  const next = position >= 0 ? navigation.chapters[position + 1] : null;
  const chapterNavigation = <div className="reader-controls wrap mv-jump">
    {previous&&<Link to={'/read/'+previous.id} state={navigation}>Previous chapter</Link>}
    {position>=0&&<select value={chapterId} aria-label="Select chapter" onChange={e=>navigate('/read/'+e.target.value,{state:navigation})}>
      {navigation.chapters.map(c=><option key={c.id} value={c.id}>Chapter {c.attributes.chapter||'Special'}</option>)}
    </select>}
    {navigation?.seriesId&&<Link to={'/series/'+navigation.seriesId+'?lang='+(navigation.language||'en')+'#chapters'}>All chapters</Link>}
    {next&&<Link to={'/read/'+next.id} state={navigation}>Next chapter</Link>}
  </div>
  const [state, setState] = useState({ loading: true });
  const [quality, setQuality] = useState("dataSaver");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState({ loading: true });
    chapterPages(chapterId, quality, controller.signal).then((result) => { if (!controller.signal.aborted) setState(result); }).catch((error) => { if (!controller.signal.aborted) setState({ error: error.message }); });
    window.scrollTo?.(0, 0);
    return () => controller.abort();
  }, [chapterId, quality, retry]);
  return <main className="manga-reader"><div className="reader-toolbar wrap"><Link to="/manga">← Manga library</Link><strong>{navigation?.title || state.title || "Manga reader"}</strong><Link to="/library">My library</Link></div>
    {state.loading||auth?.loading ? <p className="reader-message" role="status">Loading your chapter…</p> : state.error ? <div className="reader-message" role="alert">{chapterNavigation}<h1>Chapter unavailable</h1><p>{state.error}</p><a className="text-link" href={`https://mangadex.org/chapter/${chapterId}`} target="_blank" rel="noreferrer">Check chapter on MangaDex</a><br /><button className="button button-red" onClick={() => setRetry((n) => n + 1)}>Reload chapter</button></div> : <>
      <Viewer key={chapterId} id={chapterId} nav={navigation} Page={ReaderPage} links={chapterNavigation} quality={quality} setQuality={setQuality} images={state.proxyPages||state.pages}/>
      <div className="reader-message"><h2>More to explore</h2><Link className="button button-red" to="/manga">Explore more manga</Link><p>Pages and translation credits provided by MangaDex.</p></div>
    </>}
  </main>;
}
function ReaderPage({ url, proxyUrl, index }) {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  return failed ? <div className="reader-message"><p>Page {index + 1} could not load.</p><button onClick={() => { setFailed(false); setAttempt((n) => n + 1); }}>Retry page</button></div> : <img key={attempt} src={attempt?url+"?retry="+attempt:proxyUrl||url} alt={`Manga page ${index + 1}`} loading={index < 2 ? "eager" : "lazy"} decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
}
