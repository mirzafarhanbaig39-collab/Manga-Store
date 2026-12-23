import {Shelf} from './Library'
import {DeferredImage} from './DeferredImage'
import {RankingList} from './RankingList'
import {homeShelves} from '../utils/homeShelves'
import {useAuth} from '../context/AuthContext'
import {useSpotlight} from '../hooks/useSpotlight'
import {lazy,Suspense} from 'react'
const SeriesManagement=lazy(()=>import('../pages/AdminDashboard').then(m=>({default:m.SeriesManagement})))
import {titleOf,imageOf,cleanDescription,mediaHasGenre,MediaImage,FavoriteButton,ReadSeriesLink,MediaCard} from './MediaCard'
import {Available} from './Available'
import snapshot from '../data/catalogSnapshot.json'
import {ContinueReading,useProgress} from './ContinueReading'
import {Updates} from './Updates'
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, ArrowUpRight, Heart, RefreshCw, Search, Star } from "lucide-react";
import { fetchAniListMedia, searchAniList } from "../services/anilist.js";
import {seriesArt} from "../data/seriesArt.js";
const ChapterList=lazy(()=>import('./MangaReader').then(m=>({default:m.ChapterList})))

const FAVORITES_KEY = "mangaverse-anilist-favorites-v1";
const GENRES = [
  "Action", "Adventure", "Fantasy", "Romance", "Horror", "Mystery",
  "Thriller", "Comedy", "Supernatural", "Sci-Fi", "Sports", "Martial Arts",
];
const EMPTY_CATALOG = {
  popularManga: [], curatedManga: [], trendingManga: [], newManga: [],
  trendingAnime: [], updatedManga: [], updatedAnime: [],
};

function readLocal(key, fallback, isValid) {
  try {
    const stored = window.localStorage.getItem(key);
    if (!stored) return fallback;
    const parsed = JSON.parse(stored);
    if (!isValid(parsed)) throw new TypeError(`Invalid stored data for ${key}`);
    return parsed;
  } catch (error) {
    console.error(`Unable to restore ${key} from local storage.`, error);
    return fallback;
  }
}

function useFavorites() {
  const [favorites, setFavorites] = useState(() => readLocal(
    FAVORITES_KEY,
    [],
    (value) => Array.isArray(value) && value.every((item) => (Number.isInteger(item.id) || typeof item.id === "string")),
  ));
  useEffect(() => {
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
  }, [favorites]);
  function toggleFavorite(media) {
    setFavorites((current) => current.some((item) => item.id === media.id)
      ? current.filter((item) => item.id !== media.id)
      : [...current, media]);
  }
  return { favorites, toggleFavorite };
}

function MediaCarousel({ title, eyebrow, items = [], favorites, onToggle, updated = false, action, loading = false }) {
  const railRef = useRef(null);
  const pointer = useRef(null);
  const dragged = useRef(false);
  const scroll = (direction) => railRef.current?.scrollBy({ left: direction * railRef.current.clientWidth * 0.8, behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches?"instant":"smooth" });
  if(!items.length&&!loading)return null;
  return <section className="discovery-section" role="region" aria-label={`${title} carousel`}>
    <div className="discovery-heading">
      <div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2></div>
      <div className="discovery-heading-actions">
        {action && <Link className="text-link" to={action.to}>{action.label}<ArrowRight size={15} /></Link>}
        <button type="button" className="rail-arrow" aria-label={`Scroll ${title} left`} onClick={() => scroll(-1)}><ArrowLeft size={17} /></button>
        <button type="button" className="rail-arrow" aria-label={`Scroll ${title} right`} onClick={() => scroll(1)}><ArrowRight size={17} /></button>
      </div>
    </div>
    {items.length ? <div
      className="media-rail"
      ref={railRef}
      role="group"
      aria-label={`${title} carousel`}
      tabIndex={0}
      onPointerDown={(event) => {
        if (event.pointerType === "mouse" && !event.target.closest("button, a")) {
          pointer.current = {
            x: event.clientX,
            left: railRef.current.scrollLeft,
            pointerId: event.pointerId,
            captured: false,
          };
          dragged.current = false;
        }
      }}
      onPointerMove={(event) => {
        if (!pointer.current) return;
        const distance = event.clientX - pointer.current.x;
        if (Math.abs(distance) > 5) {
          dragged.current = true;
          if (!pointer.current.captured) {
            railRef.current.setPointerCapture?.(pointer.current.pointerId);
            pointer.current.captured = true;
          }
        }
        railRef.current.scrollLeft = pointer.current.left - distance;
      }}
      onPointerUp={() => { pointer.current = null; }}
      onPointerCancel={() => { pointer.current = null; }}
      onClickCapture={(event) => {
        if (dragged.current && !event.target.closest("button, a")) {
          event.preventDefault();
          event.stopPropagation();
          dragged.current = false;
        }
      }}
    >
      {items.slice(0,12).map((media) => <MediaCard key={media.id} media={media} favorites={favorites} onToggle={onToggle} updated={updated} />)}
    </div> : loading
      ? <div className="media-skeleton-rail" role="status" aria-label={`Loading ${title}`}>
        {Array.from({ length: 6 }, (_, index) => <div className="media-skeleton" key={index}><span /><i /><i /></div>)}
      </div>
      : <div className="media-empty">This feed is temporarily unavailable. Browse the manga collection while it reconnects.</div>}
  </section>;
}

function FreshnessStatus({ loading, error, usingCache, usingFallback, savedAt, onRefresh }) {
  return <div className="catalog-status" aria-live="polite">
    <span>{loading ? "Connecting to AniList…" : usingFallback ? "Showing the saved manga collection" : usingCache ? "Showing saved catalogue data" : "Live catalogue from AniList"}</span>
    {savedAt && <span>Last fetched {new Date(savedAt).toLocaleString()}</span>}
    {error && <span className="catalog-error">{error}</span>}
    <button type="button" className="text-link" onClick={onRefresh} disabled={loading}><RefreshCw size={14} /> {error?"Retry":"Refresh"}</button>
  </div>;
}

function HeroFeature({ media, index, total, onPrevious, onNext, favorites, onToggle }) {
  if (!media) return <section className="discovery-hero discovery-hero-empty">
    <div className="wrap"><p className="eyebrow">MANGAVERSE · MANGA DISCOVERY</p><h1>Find your next<br /><em>great story.</em></h1>
      <p className="discovery-hero-text">A fresh reading list is on its way. Browse the local manga guide while catalogue data reconnects.</p>
      <Link className="button button-red" to="/manga">Browse manga <ArrowRight size={16} /></Link>
    </div>
  </section>;
  return <section className="spot" onPointerMove={e=>{if(e.pointerType==='mouse'&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)e.currentTarget.style.setProperty('--shift',(e.clientX/window.innerWidth-.5)*16+'px')}}>
    <div className="panorama" key={'art'+media.id} style={{backgroundImage:'url("'+([30013,87216,105398,101517].includes(media.id)?'/featured/'+media.id+'.jpg':media.bannerImage?'/api/cover?url='+encodeURIComponent(media.bannerImage):imageOf(media))+'")'}}/>
    <div className="wrap stage">
      <div className="pitch" key={media.id}><p className="eyebrow">✦　FEATURED MANGA　 /　0{index+1}</p>
      <h1>{titleOf(media)}</h1>
      <div className="facts">{media.averageScore&&<b>★ {(media.averageScore/10).toFixed(1)}</b>} {media.genres?.slice(0,3).join('　·　')}　{media.startDate?.year}</div>
      <p className="intro">{cleanDescription(media.description).split('!~')[0].slice(0,220)}</p>
      <div className="hero-actions"><Link className="button button-red" to={'/series/'+media.id+'#chapters'}>View chapters <ArrowRight size={17}/></Link><Link className="button button-outline" to={'/series/'+media.id}>Series details</Link><FavoriteButton media={media} favorites={favorites} onToggle={onToggle}/></div></div>
      <div className="poster" key={'cover'+media.id}><MediaImage media={media} eager/></div>
      <div className="switcher"><button aria-label="Previous featured series" onClick={onPrevious}><ArrowLeft/></button>{Array.from({length:total},(_,i)=><i key={i} className={i===index?'lit':''}/>)}<button aria-label="Next featured series" onClick={onNext}><ArrowRight/></button></div>
    </div></section>
}

function GenreExplorer({ onSelect }) {
  return <section className="discovery-section genre-explorer" id="genres">
    <div className="discovery-heading">
      <div><p className="eyebrow">PICK A PATH</p><h2>Explore by Genre</h2><p className="section-intro">Find the kind of story you’re in the mood for.</p></div>
      <Link className="text-link" to="/manga">All manga <ArrowRight size={15} /></Link>
    </div>
    <div className="discovery-genres">{GENRES.map((genre, index) => <button className={`genre-tile genre-tone-${index % 6}`} key={genre} type="button" onClick={() => onSelect(genre)}>
      <DeferredImage alt="" src={seriesArt[['jujutsu-kaisen','one-piece','solo-leveling','spy-x-family','chainsaw-man','death-note','attack-on-titan','dragon-ball','bleach','my-hero-academia','blue-lock','naruto'][index]]}/><strong>{genre}</strong><ArrowUpRight size={16} />
    </button>)}</div>
  </section>;
}

export function DiscoveryHome({ catalog, loading, error, usingCache, usingFallback, savedAt, refresh, favorites, onToggle, settings }) {
  const allFeatures = useMemo(() => {
    const mangaItems = catalog.curatedManga?.length ? catalog.curatedManga : catalog.popularManga;
    const combined = [...new Map([...settings.customMedia,...Object.values(catalog).flat()].map(m=>[m.id,m])).values()];
    const ids = new Set(settings.featuredIds);
    const selected = [...ids].map(id=>combined.find(m=>m.id===id&&m.type==="MANGA")).filter(Boolean);
    return selected.length ? selected : mangaItems.slice(0, 4);
  }, [catalog, settings]);
  const [paused,pause]=useState(true);
  const [featureIndex, setFeatureIndex] = useState(0);
  useEffect(() => setFeatureIndex(0), [allFeatures.length]);
  useEffect(() => {
    if (paused || allFeatures.length < 2) return undefined;
    const timer = window.setInterval(() => setFeatureIndex((index) => (index + 1) % allFeatures.length), 8000);
    return () => window.clearInterval(timer);
  }, [allFeatures.length,paused]);
  const genreNavigate = useNavigate();
  const featured = allFeatures[featureIndex]||allFeatures[0];
  const progress = useProgress()
  const [showAll,setShowAll]=useState(false)
  const {starts,trending,popular,recent,ranked,picks,personalized,excluded}=homeShelves(catalog,progress,favorites,showAll)
  const cards={favorites,onToggle,loading}
  return <main className="discovery-page">
    <div className="featureShell" onFocus={()=>pause(true)}><button className="pause" aria-label={paused?"Play featured carousel":"Pause featured carousel"} onFocus={e=>e.stopPropagation()} onClick={()=>pause(!paused)}>{paused?"Play":"Pause"}</button><HeroFeature
      media={featured}
      index={featureIndex}
      total={allFeatures.length}
      onPrevious={() => setFeatureIndex((index) => (index - 1 + allFeatures.length) % allFeatures.length)}
      onNext={() => setFeatureIndex((index) => (index + 1) % allFeatures.length)}
      favorites={favorites}
      onToggle={onToggle}
    /></div>
    <div className="wrap discovery-content">
      <RankingList items={trending} trending/>
      <ContinueReading key={progress.key} progress={progress}/>
      <Available items={starts} expanded={showAll} setExpanded={setShowAll}/>
      <div className="split-list"><Updates excluded={excluded} catalog={catalog} favorites={favorites}/><RankingList items={ranked}/></div>
      <div id="popular-manga">
        <MediaCarousel title="Popular manga" items={popular} {...cards} action={{label:"All manga",to:"/manga"}}/>
        <MediaCarousel title="New releases" items={recent} {...cards} action={{label:"Newest",to:"/manga?sort=new"}}/>
      </div>
      <GenreExplorer onSelect={genre=>genreNavigate('/manga?genre='+encodeURIComponent(genre))}/>
      <div id="picks"><MediaCarousel title={personalized?"Recommended for you":"Discover more"} eyebrow={personalized?"INSPIRED BY YOUR LIBRARY":"READER FAVORITES"} items={picks} {...cards}/></div>
      <FreshnessStatus loading={loading} error={error} usingCache={usingCache} usingFallback={usingFallback} savedAt={savedAt} onRefresh={refresh}/>
    </div>
  </main>;
}

function BrowsePage({ catalog, favorites, onToggle, type }) {
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const letter=params.get('letter')
  const [limit,setLimit]=useState(24)
  useEffect(()=>setLimit(24),[location.search])
  const [genre, setGenre] = useState(params.get("genre") || "");
  const [query, setQuery] = useState(params.get("q") || "");
  const [status, setStatus] = useState(params.get("status") || "");
  const [sort, setSort] = useState(params.get("sort") || "popular");
  useEffect(() => {
    const current = new URLSearchParams(location.search);
    setGenre(current.get("genre") || "");
    setQuery(current.get("q") || "");
    setStatus(current.get("status") || "");
    setSort(current.get("sort") || "popular");
  }, [location.search]);
  const allMedia = type === "ANIME"
    ? [...catalog.trendingAnime, ...catalog.updatedAnime]
    : [...catalog.curatedManga, ...catalog.popularManga, ...catalog.trendingManga, ...catalog.newManga, ...catalog.updatedManga];
  const items = useMemo(() => {
    const unique = [...new Map(allMedia.map((media) => [media.id, media])).values()];
    const term = query.trim().toLowerCase();
    const filtered = unique.filter((media) =>
      (!letter || titleOf(media).toUpperCase().startsWith(letter.toUpperCase())) &&
      (!term || titleOf(media).toLowerCase().includes(term)) &&
      (!genre || mediaHasGenre(media, genre)) &&
      (!status || media.status === status),
    );
    if (sort === "score") filtered.sort((a, b) => (b.averageScore || 0) - (a.averageScore || 0));
    if (sort === "popular") filtered.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
    if (sort === "title") filtered.sort((a, b) => titleOf(a).localeCompare(titleOf(b)));
    if (sort === "new") filtered.sort((a, b) => (b.startDate?.year || 0) - (a.startDate?.year || 0));
    return filtered;
  }, [allMedia, genre, query, sort, status,letter]);
  function updateFilter(key, value) {
    const next = new URLSearchParams();
    const values = { letter,lang:params.get("lang"), genre, q: query.trim(), status, sort, [key]: value };
    Object.entries(values).forEach(([name, item]) => {
      if (item) next.set(name, item);
    });
    navigate({ search: next.toString() ? `?${next.toString()}` : "" }, { replace: true });
  }
  const heading = type === "ANIME" ? "Explore anime." : "Explore manga.";
  return <main className="wrap discovery-listing">
    <div className="page-banner"><p className="eyebrow">MANGAVERSE DISCOVERY · {type}</p><h1>{heading}</h1><p>Search real catalogue entries, explore by genre and find your next series.</p></div>
    {letter&&<Link className="text-link" to="/manga?sort=title">Starts with {letter} · Clear filter ×</Link>}
    <div className="discovery-filters">
      <label className="browse-search"><span>Title</span><input aria-label="Search titles" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by title" /></label>
      <label><span>Genre</span><select aria-label="Filter series by genre" value={genre} onChange={(event) => { setGenre(event.target.value); updateFilter("genre", event.target.value); }}><option value="">All genres</option>{GENRES.map((item) => <option key={item}>{item}</option>)}</select></label>
      {type==="MANGA"&&<label><span>Chapter language</span><select value={params.get('lang')||'en'} onChange={e=>updateFilter('lang',e.target.value)}>{Object.entries({en:'English',ja:'Japanese',es:'Spanish',fr:'French','pt-br':'Portuguese',hi:'Hindi'}).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>}
      <label><span>Status</span><select aria-label="Filter by publication status" value={status} onChange={(event) => { setStatus(event.target.value); updateFilter("status", event.target.value); }}><option value="">Any status</option><option value="RELEASING">Releasing</option><option value="FINISHED">Finished</option><option value="HIATUS">Hiatus</option><option value="NOT_YET_RELEASED">Not yet released</option><option value="CANCELLED">Cancelled</option></select></label>
      <label><span>Sort by</span><select aria-label="Sort series" value={sort} onChange={(event) => { setSort(event.target.value); updateFilter("sort", event.target.value); }}><option value="popular">Popularity</option><option value="score">Highest rating</option><option value="new">Release year</option><option value="title">Title A–Z</option></select></label>
      <span className="filter-count">{items.length} titles</span>
    </div>
    {items.length
      ? <><div className="discovery-grid">{items.slice(0,limit).map((media) => <MediaCard key={media.id} media={media} favorites={favorites} onToggle={onToggle} />)}</div>{limit<items.length&&<button className="button button-outline" onClick={()=>setLimit(limit+24)}>Show more titles</button>}</>
      : <div className="media-empty"><h2>No titles match those filters.</h2><p>Try a different title, genre or publication status.</p></div>}
  </main>;
}

function SearchPage({ catalog, favorites, onToggle }) {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const initialQuery = params.get("q") || "";
  const [input, setInput] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    setInput(initialQuery);
    setQuery(initialQuery);
  }, [initialQuery]);
  useEffect(() => {
    if (!query.trim()) { setItems([]); setLoading(false); setError(""); return undefined; }
    const genre = GENRES.find((item) => item.toLowerCase() === query.trim().toLowerCase());
    if (genre) {
      const localItems = [
        ...catalog.curatedManga, ...catalog.popularManga, ...catalog.trendingManga,
        ...catalog.newManga, ...catalog.trendingAnime,
        ...catalog.updatedManga, ...catalog.updatedAnime,
      ].filter((media) => mediaHasGenre(media, genre));
      setItems([...new Map(localItems.map((media) => [media.id, media])).values()]);
      setLoading(false);
      setError("");
      return undefined;
    }
    const controller = new AbortController();
    setLoading(true);
    setError("");
    searchAniList(query, { signal: controller.signal }).then(setItems).catch((requestError) => {
      if (requestError.name !== "AbortError") {
        const localItems = [
          ...catalog.curatedManga, ...catalog.popularManga, ...catalog.trendingManga,
          ...catalog.newManga, ...catalog.updatedManga, ...catalog.updatedAnime,
        ].filter((media) => titleOf(media).toLowerCase().includes(query.trim().toLowerCase()));
        setItems([...new Map(localItems.map((media) => [media.id, media])).values()]);
        setError(requestError.message);
      }
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [catalog, query]);
  return <main className="wrap discovery-listing">
    <div className="page-banner"><p className="eyebrow">SEARCH THE UNIVERSE</p><h1>Find a story.</h1></div>
    <form className="discovery-search" onSubmit={(event) => { event.preventDefault(); setQuery(input.trim()); }}>
      <Search size={18} /><input aria-label="Search AniList titles" value={input} onChange={(event) => setInput(event.target.value)} placeholder="Anime, manga or genre…" /><button className="button button-red" type="submit">Search</button>
    </form>
    {loading && <p className="catalog-loading" role="status">Searching AniList…</p>}
    {error && <p className="catalog-error" role="alert">{error}</p>}
    {!loading && query && !error && !items.length && <div className="media-empty"><h2>No matching titles</h2><p>Try a different title or genre.</p></div>}
    {items.length > 0 && <div className="discovery-grid">{items.map((media) => <MediaCard key={media.id} media={media} favorites={favorites} onToggle={onToggle} />)}</div>}
  </main>;
}

function UpdatesPage({ catalog, favorites, onToggle }) {
  return <main className="wrap discovery-listing">
    <div className="page-banner"><p className="eyebrow">LATEST AVAILABLE CATALOGUE DATA</p><h1>Recent updates.</h1><p>AniList record updates are shown here; they do not confirm a newly published chapter or episode.</p></div>
    <Updates catalog={catalog} favorites={favorites}/><MediaCarousel title="Manga catalogue updates" eyebrow="RECENTLY EDITED RECORDS" items={catalog.updatedManga} favorites={favorites} onToggle={onToggle} updated />
    <MediaCarousel title="Anime catalogue updates" eyebrow="RECENTLY EDITED RECORDS" items={catalog.updatedAnime} favorites={favorites} onToggle={onToggle} updated />
  </main>;
}

function LibraryPage({ favorites, onToggle }) {
  return <main className="wrap discovery-listing">
    <div className="page-banner"><h1>My Library</h1></div>
    <Shelf full/>
    <section className="shelf" id="favorites" aria-labelledby="favorites-title">
      <h2 id="favorites-title">Favorites</h2>
      {favorites.length
        ? <div className="discovery-grid">{favorites.map(media=>
            <MediaCard key={media.id} media={media} favorites={favorites} onToggle={onToggle}/>
          )}</div>
        : <p>Tap the heart on a series to save it here.</p>}
    </section>
  </main>;
}

function SeriesDetails({ catalog, favorites, onToggle }) {
  const { id } = useParams();
  const mediaId = Number(id);
  const known = useMemo(() => [
    ...catalog.curatedManga, ...catalog.popularManga, ...catalog.trendingManga,
    ...catalog.newManga, ...catalog.trendingAnime, ...catalog.updatedManga, ...catalog.updatedAnime,...Object.values(snapshot.catalog).flat(),
  ].find((item) => item.id === mediaId || item.id === id), [catalog, id, mediaId]);
  const [media, setMedia] = useState(known || null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!known);
  useEffect(() => {
    setMedia(known || null);
    setError("");
    setLoading(!known);
    if (known?.isFallback || known?.mangaDexId) return undefined;
    const controller = new AbortController();
    // The full request includes related series, which are not part of the list feeds.
    fetchAniListMedia(id, { signal: controller.signal }).then(setMedia).catch((requestError) => {
      if (requestError.name !== "AbortError") setError(requestError.message);
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id, known]);
  if (loading) return <main className="wrap discovery-listing"><p className="catalog-loading">Loading series details…</p></main>;
  if (!media) return <main className="wrap discovery-listing"><div className="media-empty"><h1>Series unavailable</h1><p>{error || "No details were found."}</p><Link className="text-link" to="/manga"><ArrowLeft size={15} /> Back to manga</Link></div></main>;
  const related = media.relations?.edges?.map((edge) => edge.node).filter((node) => node && node.id && node.type === "MANGA") || [];
  const contributors = [...new Set((media.staff?.edges || [])
    .filter((edge) => /story|art|author|original/i.test(edge.role || ""))
    .map((edge) => edge.node?.name?.full)
    .filter(Boolean))];
  const startDate = media.startDate?.year
    ? [media.startDate.year, media.startDate.month, media.startDate.day].filter(Boolean).join("-")
    : "";
  const status = media.status?.replaceAll("_", " ").toLowerCase();
  return <main className="wrap series-detail-page">
    <Link className="text-link" to={media.type === "ANIME" ? "/anime" : "/manga"}><ArrowLeft size={15} /> Back to {media.type === "ANIME" ? "anime" : "manga"}</Link>
    <div className="series-detail-grid" style={media.bannerImage?{backgroundImage:'linear-gradient(95deg,var(--ink),color-mix(in srgb,var(--ink) 84%,transparent)),url("/api/cover?url='+encodeURIComponent(media.bannerImage)+'")'}:{}}>
      <div className="series-detail-cover"><MediaImage media={media} eager /></div>
      <div className="series-detail-copy">
        <p className="eyebrow">{media.format || media.type} · SERIES GUIDE</p><h1>{titleOf(media)}</h1>
        {media.title?.native && <p className="series-native-title">{media.title.native}</p>}
        <p className="series-genres">{media.genres?.join(" · ")}</p>
        <div className="series-facts">{media.averageScore != null
          ? <span><Star size={14} fill="currentColor" /> {(media.averageScore / 10).toFixed(1)} / 10</span>
          : <span>Not rated</span>}
          {status && <span>{status}</span>}
          {startDate && <span>Started {startDate}</span>}
          {media.episodes && <span>{media.episodes} episodes</span>}
          {media.chapters && <span>{media.chapters} chapters</span>}
          {media.volumes && <span>{media.volumes} volumes</span>}
        </div>
        {contributors.length > 0 && <p className="series-contributors">Creator · {contributors.join(", ")}</p>}
        <div className="series-description">{cleanDescription(media.description) || (media.isFallback
          ? "Full synopsis and publication details will appear when AniList is available."
          : "AniList does not provide a synopsis for this series.")}</div>
        <div className="hero-actions"><button type="button" className={`button button-outline ${favorites.some((item) => item.id === media.id) ? "is-saved" : ""}`} onClick={() => onToggle(media)}><Heart size={16} fill={favorites.some((item) => item.id === media.id) ? "currentColor" : "none"} /> {favorites.some((item) => item.id === media.id) ? "In favorites" : "Add to favorites"}</button>
          {media.type !== "MANGA" && media.siteUrl && <a className="button button-ghost" href={media.siteUrl} target="_blank" rel="noreferrer">AniList page <ArrowUpRight size={15} /></a>}</div>
        <ReadSeriesLink media={media} />
      </div>
    </div>
    {media.type === "MANGA" && <Suspense fallback={<div className="loading-list" aria-label="Loading chapters" role="status"/>}><ChapterList key={media.id} media={media} /></Suspense>}
    {!related.length&&<MediaCarousel title="You might also like" eyebrow="SIMILAR GENRES" items={catalog.curatedManga.filter(m=>m.id!==media.id&&m.genres.some(g=>media.genres?.includes(g))).slice(0,8)} favorites={favorites} onToggle={onToggle}/>}
    {related.length > 0 && <MediaCarousel title="Related series" eyebrow="CONNECTED WORLDS" items={related} favorites={favorites} onToggle={onToggle} />}
  </main>;
}

export function DiscoveryRoutes({ catalog: incomingCatalog, loading, error, usingCache, usingFallback, savedAt, refresh }) {
  const catalog = incomingCatalog || EMPTY_CATALOG;
  const { favorites, toggleFavorite } = useFavorites();

  const location = useLocation();
  const page = location.pathname;
  const {user,loading:checking}=useAuth()
  const adminPage=page==='/admin'||page==='/manage'
  const spotlight=useSpotlight(catalog,page==='/'||(adminPage&&user?.admin),Boolean(user?.admin))
  const {settings}=spotlight
  if(adminPage)return checking?<main className="wrap discovery-listing">Checking access…</main>:user?.admin?
    <Suspense fallback={<p role="status">Loading dashboard…</p>}><SeriesManagement catalog={catalog} {...spotlight}/></Suspense>:
    <main className="wrap discovery-listing"><h1>Administrator access required</h1><Link className="text-link" to={user?'/':'/login'}>{user?'Return home':'Sign in'}</Link></main>
  if (page === "/anime") return <BrowsePage catalog={catalog} favorites={favorites} onToggle={toggleFavorite} type="ANIME" />;
  if (page === "/manga") return <BrowsePage catalog={catalog} favorites={favorites} onToggle={toggleFavorite} type="MANGA" />;
  if (page === "/search") return <SearchPage catalog={catalog} favorites={favorites} onToggle={toggleFavorite} />;
  if (page === "/updates") return <UpdatesPage catalog={catalog} favorites={favorites} onToggle={toggleFavorite} />;
  if (page === "/library") return <LibraryPage favorites={favorites} onToggle={toggleFavorite} />;
  if (page.startsWith("/series/")) return <SeriesDetails catalog={catalog} favorites={favorites} onToggle={toggleFavorite} />;
  return <DiscoveryHome catalog={catalog} loading={loading} error={error} usingCache={usingCache} usingFallback={usingFallback} savedAt={savedAt} refresh={refresh} favorites={favorites} onToggle={toggleFavorite} settings={settings} />;
}
