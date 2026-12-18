import {Available,verified} from './Available'
import {useRef} from 'react'
const names=new Intl.DisplayNames(['en'],{type:'language'})
function label(code){try{return names.of(code)||code}catch{return code}}
import {useAuth} from '../context/AuthContext'
import {Viewer} from './Library'
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { resolveManga, chapterFeed, chapterPages } from "../services/mangadex.js";

export function ChapterList({ media }) {
  const [state, setState] = useState({ loading: true, chapters: [] });
  const navigate = useNavigate();
  const [checks, setChecks] = useState({});
  const location = useLocation()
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
      let feed=await chapterFeed(manga.id,offset,controller.signal,selected)
      if(!feed.total && !offset && manga.attributes){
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
  }, [media.id, offset, retry, language]);
  async function openChapter(chapter) {
    setChecks((current) => ({ ...current, [chapter.id]: { loading: true } }));
    try {
      pending.current?.abort()
      const controller=pending.current=new AbortController()
      const result=await chapterPages(chapter.id,'dataSaver',controller.signal)
      if(result?.proxyPages){
        const image=new Image()
        image.src=result.proxyPages[0]
        try{await image.decode()}catch{throw new Error('The first page could not load. Retry or choose another release.')}
      }
      if(controller.signal.aborted)return
      setChecks({})
      navigate(`/read/${chapter.id}`, { state: { chapters: state.chapters.filter((c) => !c.attributes.externalUrl), seriesId: media.id, language, offset, mangaId:state.manga.id, total:state.total, title: media.displayTitle || media.title?.english } });
    } catch (error) { setChecks((current) => ({ ...current, [chapter.id]: { error: error.message } })); }
  }
  return <section className="chapter-section" id="chapters" aria-label="Read chapters">
    <div className="chapter-heading"><div><p className="eyebrow">FREE TO READ · NO ACCOUNT REQUIRED</p><h2>Your next chapter starts here.</h2><p>Chapters from MangaDex. Availability depends on the series and translation.</p></div>{state.cover && <img className="latest-cover" src={`/api/cover?url=${encodeURIComponent(state.cover)}`} alt={`${media.displayTitle || media.title?.english} current MangaDex cover`} onError={(e) => { e.currentTarget.hidden = true; }} />}</div>
    {languages.length>0&&<label className="chapter-language">Chapter language <select value={language} onChange={(event) => { setLanguage(event.target.value); setOffset(0); setChecks({}); }}>{languages.map(code=><option key={code} value={code}>{label(code)}</option>)}</select></label>}
    {language!==preferred&&<p>Showing {label(language)} chapters.</p>}
    {['engtl','raw'].map(k=>{const url=safeExternal(manga?.attributes?.links?.[k]);return url&&!/twitter\.com|x\.com\//.test(url)&&<a key={k} className="text-link" style={{marginRight:20}} href={url} target="_blank" rel="noreferrer">{k==='engtl'?'Official English edition':'Original publisher'} ↗</a>})}
    {state.chapters.find(c=>verified.some(x=>x.chapter===c.id))&&<button className="button button-red" onClick={()=>openChapter(state.chapters.find(c=>verified.some(x=>x.chapter===c.id)))}>Read verified chapter</button>}
    <label><input type="checkbox" checked={reveal} onChange={e=>show(e.target.checked)}/> Show chapter titles</label>
    {state.loading ? <p role="status">Finding available chapters…</p> : state.error ? <div role="alert"><p>{state.error}</p><button className="button button-outline" onClick={() => setRetry((n) => n + 1)}>Try again</button></div> : <>
      {!state.chapters.length && <p className="media-empty">{state.unmatched?"No chapters are available here because the catalog match is unconfirmed.":state.total?"No readable releases on this page. Try another page or language.":"No chapters are available in this language on MangaDex."}</p>}
      <div className="chapter-list">{state.chapters.map((chapter) => { const a = chapter.attributes; const label = `Chapter ${a.chapter || "Special"}${reveal && a.title ? ` · ${a.title}` : ""}`; const group = chapter.relationships?.find((r) => r.type === "scanlation_group")?.attributes?.name; return a.externalUrl ? <a key={chapter.id} href={safeExternal(a.externalUrl)} target="_blank" rel="noreferrer"><span>{label}<small>{group || "Official release"}</small></span><span>Read on publisher ↗</span></a> : <div className="chapter-row" key={chapter.id}><button type="button" onClick={() => openChapter(chapter)} disabled={checks[chapter.id]?.loading}><span>{label}<small>{group || "Community translation"}</small></span><span>{checks[chapter.id]?.loading ? "Checking pages..." : checks[chapter.id]?.error ? "Retry availability" : "Check & read"}</span></button>{checks[chapter.id]?.error && <p className="chapter-unavailable" role="alert">{checks[chapter.id].error} <a href={`https://mangadex.org/chapter/${chapter.id}`} target="_blank" rel="noreferrer">Check source</a></p>}</div>; })}</div>
      {state.total > 100 && <div className="reader-controls"><button disabled={!offset} onClick={() => setOffset(Math.max(0, offset - 100))}>Previous chapters</button><span>{offset + 1}–{Math.min(offset + 100, state.total)} of {state.total}</span><button disabled={offset + 100 >= state.total} onClick={() => setOffset(offset + 100)}>More chapters</button></div>}
      {state.manga && <a className="text-link" href={`https://mangadex.org/title/${state.manga.id}`} target="_blank" rel="noreferrer">Source & translation credits: MangaDex ↗</a>}
    </>}
    {!state.loading&&!state.chapters.some(c=>!c.attributes.externalUrl&&!checks[c.id]?.error)&&<Available similar={media}/>}
  </section>;
}
function safeExternal(url) { try { const parsed = new URL(url); return parsed.protocol === "https:" ? parsed.href : undefined; } catch { return undefined; } }

export function MangaReader() {
  const auth=useAuth();
  const { chapterId } = useParams();
  const location = useLocation();
  const [context,setContext]=useState(null)
  const navigation = location.state?.chapters?location.state:context
  useEffect(()=>{
    if(location.state?.chapters)return
    const entry=verified.find(x=>x.chapter===chapterId)
    if(!entry)return
    const controller=new AbortController()
    chapterFeed(entry.id,0,controller.signal).then(feed=>setContext({title:entry.title,seriesId:entry.seriesId,mangaId:entry.id,total:feed.total,offset:0,language:'en',chapters:feed.chapters.filter(c=>!c.attributes.externalUrl)})).catch(()=>{})
    return ()=>controller.abort()
  },[chapterId,location.key])
  const position = navigation?.chapters?.findIndex((chapter) => chapter.id === chapterId) ?? -1;
  const previous = position > 0 ? navigation.chapters[position - 1] : null;
  const next = position >= 0 ? navigation.chapters[position + 1] : null;
  const [adjacent,setAdjacent]=useState([])
  useEffect(()=>{
    setAdjacent([])
    if(!navigation?.mangaId||position<0)return
    const offset=navigation.offset||0
    const target=!next&&offset+100<navigation.total?offset+100:!previous&&offset>0?offset-100:null
    if(target===null)return
    const controller=new AbortController()
    chapterFeed(navigation.mangaId,target,controller.signal,navigation.language).then(feed=>{
      const chapters=feed.chapters.filter(c=>!c.attributes.externalUrl)
      if(chapters.length)setAdjacent([target<offset?chapters.at(-1):chapters[0],{...navigation,offset:target,chapters}])
    }).catch(()=>{})
    return ()=>controller.abort()
  },[chapterId,navigation,position])
  const chapterNavigation = <div className="reader-controls wrap">{adjacent.length>0&&<Link to={"/read/"+adjacent[0].id} state={adjacent[1]}>{adjacent[1].offset<navigation.offset?"Previous chapter":"Next chapter"}</Link>}{previous ? <Link to={`/read/${previous.id}`} state={navigation}>Previous chapter</Link> : <span />}{navigation?.seriesId && <Link to={`/series/${navigation.seriesId}?lang=${navigation.language||"en"}&offset=${navigation.offset||0}#chapters`}>All chapters</Link>}{next ? <Link to={`/read/${next.id}`} state={navigation}>Next chapter</Link> : <span />}</div>;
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
    {state.loading||auth?.loading ? <p className="reader-message" role="status">Loading your chapter…</p> : state.error ? <div className="reader-message" role="alert"><h1>Chapter unavailable</h1><p>{state.error}</p><a className="text-link" href={`https://mangadex.org/chapter/${chapterId}`} target="_blank" rel="noreferrer">Check chapter on MangaDex</a><br /><button className="button button-red" onClick={() => setRetry((n) => n + 1)}>Reload chapter</button></div> : <>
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
