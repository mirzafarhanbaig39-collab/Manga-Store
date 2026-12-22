import {useMemo,useState} from 'react'
import {Settings2,ArrowRight} from 'lucide-react'
import {fetchAniListMedia} from '../services/anilist'
import {MediaImage,titleOf} from '../components/MediaCard'

export function SeriesManagement({ catalog, settings, setSettings, publish, message, ready }) {
  const [idInput, setIdInput] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const candidates = useMemo(() => [...new Map([
    ...settings.customMedia, ...catalog.trendingAnime, ...catalog.popularManga,
    ...catalog.updatedAnime, ...catalog.updatedManga, ...catalog.curatedManga,
    ...catalog.trendingManga, ...catalog.newManga,
  ].filter(item=>item.type==="MANGA" && Number.isInteger(item.id)).map((item) => [item.id, item])).values()], [catalog, settings.customMedia]);
  const featured = useMemo(() => {
    const byId = new Map(candidates.map((item) => [item.id, item]));
    return settings.featuredIds.map((id) => byId.get(id)).filter(Boolean);
  }, [candidates, settings.featuredIds]);
  function toggleFeatured(media) {
    setSettings((current) => ({
      ...current,
      featuredIds: current.featuredIds.includes(media.id)
        ? current.featuredIds.filter((id) => id !== media.id)
        : [...current.featuredIds, media.id],
    }));
    setNotice(`${titleOf(media)} ${settings.featuredIds.includes(media.id) ? "removed from" : "added to"} featured series.`);
  }
  async function addById(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const media = await fetchAniListMedia(idInput);
      if(media.type!=="MANGA")throw Error("Choose a manga ID.")
      setSettings((current) => ({
        ...current,
        customMedia: [...current.customMedia.filter((item) => item.id !== media.id), media],
        featuredIds: current.featuredIds.includes(media.id) ? current.featuredIds : [...current.featuredIds, media.id],
      }));
      setIdInput("");
      setNotice(`${titleOf(media)} added to your draft.`);
    } catch (requestError) {
      setError(requestError.message || "Could not add that AniList series.");
    } finally {
      setBusy(false);
    }
  }
  if(!ready)return <main className="wrap discovery-listing" role="status">{message||"Loading editorial settings…"}</main>
  return <main className="wrap discovery-listing management-page">
    <div className="page-banner"><p className="eyebrow"><Settings2 size={14} /> ADMIN DASHBOARD</p><h1>Curate the spotlight.</h1><p>Feature or unfeature series without removing them from the AniList catalogue. Publish up to 12 manga. Collection notes stay private.</p><button className="button button-red" disabled={message==='Publishing…'} onClick={publish}>Publish spotlight</button><p role="status">{message}</p></div>
    <form className="discovery-search management-add" onSubmit={addById}><label htmlFor="anilist-series-id">Add series by AniList ID</label><input id="anilist-series-id" inputMode="numeric" pattern="[0-9]+" required value={idInput} onChange={(event) => setIdInput(event.target.value)} placeholder="e.g. 21" /><button className="button button-red" type="submit" disabled={busy}>{busy ? "Adding…" : "Add series"}</button></form>
    {error && <p className="catalog-error" role="alert">{error}</p>}{notice && <p className="form-status status-success" role="status">{notice}</p>}
    <section className="management-featured"><div className="discovery-heading"><div><p className="eyebrow">HOMEPAGE ROTATION</p><h2>Featured series · {featured.length}</h2></div></div>
      {featured.length ? <div className="management-feature-list">{featured.map((media) => <article key={media.id}><MediaImage media={media} /><div><b>{titleOf(media)}</b><small>{media.type} · AniList ID {media.id}</small><label>Collection note<input value={settings.notes[media.id] || ""} maxLength={100} placeholder="Optional editorial note" onChange={(event) => setSettings((current) => ({ ...current, notes: { ...current.notes, [media.id]: event.target.value } }))} /></label></div><button type="button" className="button button-outline" onClick={() => toggleFeatured(media)}>Unfeature</button></article>)}</div> : <p className="media-empty">No featured series yet. Feature an existing series or add one by AniList ID.</p>}
    </section>
    <section className="management-candidates"><div className="discovery-heading"><div><p className="eyebrow">AVAILABLE CATALOGUE TITLES</p><h2>Choose what appears.</h2></div></div>
      <div className="management-list">{candidates.map((media) => <div key={media.id}><span>{titleOf(media)} <small>{media.type}</small></span><button type="button" className="text-link" onClick={() => toggleFeatured(media)}>{settings.featuredIds.includes(media.id) ? "Unfeature" : "Feature"} <ArrowRight size={14} /></button></div>)}</div>
    </section>
  </main>;
}
