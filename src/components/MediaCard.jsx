import {DeferredImage} from './DeferredImage'
import {useState,useEffect} from 'react'
import {Link,useLocation} from 'react-router-dom'
import {Heart,Star} from 'lucide-react'
import {getLocalCover} from '../data/seriesArt'

export function titleOf(media) {
  return media.displayTitle || media.title?.english || media.title?.romaji || media.title?.native || "Untitled";
}

export function imageOf(media) {
  return media.coverUrl || media.coverImage?.extraLarge || media.coverImage?.large || media.coverImage?.medium || "";
}

export function cleanDescription(description = "") {
  if (typeof description !== "string") return "";
  return description.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

export function mediaHasGenre(media, genre) {
  return media.genres?.includes(genre) || media.tags?.some((tag) => tag.name === genre);
}

export function MediaImage({ media, className = "", eager = false }) {
  const candidates = [...new Set([getLocalCover(media), !eager && media.coverImage?.large, imageOf(media), media.coverImage?.medium].filter(Boolean))];
  const [index, setIndex] = useState(0);
  const image = candidates[index];
  useEffect(() => setIndex(0), [media.id, media.coverUrl]);
  return <div className={`media-image ${!image ? "media-image-fallback" : ""} ${className}`}>
    {image ? <DeferredImage eager={eager} src={image.startsWith("https://") ? `/api/cover?url=${encodeURIComponent(image)}` : image} alt={`${titleOf(media)} cover`} fetchpriority={eager?"high":"auto"} referrerPolicy="no-referrer" onError={() => setIndex((value) => value + 1)} /> : <div className="media-image-fallback-art" role="img" aria-label={`${titleOf(media)} cover artwork unavailable`}><span>{media.genres?.[0] || "MANGAVERSE"}</span><strong>{titleOf(media)}</strong><small>Cover unavailable</small></div>}
  </div>;
}

export function FavoriteButton({ media, favorites, onToggle }) {
  const saved = favorites.some((item) => item.id === media.id);
  return <button
    type="button"
    className={`media-favorite ${saved ? "is-saved" : ""}`}
    aria-label={saved ? `Remove ${titleOf(media)} from favorites` : `Add ${titleOf(media)} to favorites`}
    aria-pressed={saved}
    onClick={() => onToggle(media)}
  ><Heart size={17} fill={saved ? "currentColor" : "none"} /></button>;
}

export function ReadSeriesLink({ media }) {
  const lang=new URLSearchParams(useLocation().search).get('lang')
  return <Link className="media-add-button" to={`/series/${media.id}${media.type === "MANGA" ? (lang?"?lang="+encodeURIComponent(lang):"")+"#chapters" : ""}`}>{media.type === "MANGA" ? "Read chapters" : "Explore anime"}</Link>;
}

export function MediaCard({ media, favorites, onToggle, updated = false }) {
  const date = media.updatedDate || (media.updatedAt ? new Date(media.updatedAt * 1000).toISOString() : "");
  const year = media.startDate?.year;
  return <article className="media-card">
    <div className="media-card-art">
      <Link to={`/series/${media.id}`} aria-label={`View details for ${titleOf(media)}`}>
        <MediaImage media={media} />
      </Link>
      <FavoriteButton media={media} favorites={favorites} onToggle={onToggle} />
      {updated && date && <span className="media-update-tag">CATALOGUE RECORD</span>}
    </div>
    <div className="media-card-copy">
      <div className="media-card-meta">
        <span>{media.genres?.slice(0, 2).join(" · ") || media.type}</span>
        {media.averageScore != null
          ? <span className="media-rating"><Star size={12} fill="currentColor" /> {(media.averageScore / 10).toFixed(1)}</span>
          : <span className="media-rating">No score</span>}
      </div>
      <Link className="media-title" to={`/series/${media.id}`}>{titleOf(media)}</Link>
      <p className="media-card-description">{cleanDescription(media.description) || "Explore the series, its publication details and related stories."}</p>
      <div className="media-card-footer"><span>{year || media.status?.replaceAll("_", " ").toLowerCase() || "AniList title"}{media.chapters ? ` · ${media.chapters} chapters` : ""}</span>
        {updated && date && <time dateTime={date}>{new Date(date).toLocaleDateString()}</time>}
      </div>
      <ReadSeriesLink media={media} />
    </div>
  </article>;
}
