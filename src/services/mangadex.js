import mappings from '../data/dex.json' with {type:'json'};
const API = '/api/mangadex';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const mangaCache = new Map();
const manifestCache = new Map();
async function request(path, signal) {
  let response;
  try { response = await fetch(`${API}${path}`, { signal }); }
  catch (error) { if (error.name === 'AbortError') throw error; throw new Error('Cannot reach the manga service. Check your connection and try again.'); }
  if (!response.ok) {
    const error = new Error(response.status === 429 ? 'MangaDex is busy. Please wait a moment and try again.' : response.status === 404 && path.startsWith('/at-home/') ? 'MangaDex no longer provides page images for this chapter. Use an available publisher link or choose another chapter.' : 'The manga service is temporarily unavailable. Please retry shortly.');
    error.status = response.status; throw error;
  }
  const result = await response.json();
  if (result.result === 'error') throw new Error('MangaDex could not load this content.');
  return result;
}
const normalize = (value) => value.normalize('NFKD').toLowerCase().replace(/×/g, 'x').replace(/[^\p{L}\p{N}]/gu, '');
export async function resolveManga(media, signal) {
  const names = [...new Set([media.displayTitle, ...Object.values(media.title || {})].filter(Boolean))];
  const mapped = mappings[media.id]?.id || media.mangaDexId
  const key = mapped ? mapped+'|'+media.id : media.id || names.map(normalize).join('|');
  if (mangaCache.has(key)) return mangaCache.get(key);
  if (mapped) {
    const {data}=await request('/manga/'+mapped+'?includes[]=cover_art', signal)
    if(data?.id!==mapped || (data.attributes.links?.al && Number(media.id) && Number(data.attributes.links.al)!==Number(media.id))) throw new Error('The series mapping could not be verified.')
    mangaCache.set(key,data)
    return data
  }
  let fallback
  for (const name of names) {
    const params = new URLSearchParams({ title: name, limit: '20', 'includes[]': 'cover_art' });
    const result = await request(`/manga?${params}`, signal);
    if(!Array.isArray(result.data))throw new Error('Invalid MangaDex search response.')
    const linked=result.data.find(x=>Number(media.id)>0 && Number(x.attributes.links?.al)===Number(media.id))
    if(linked){mangaCache.set(key,linked);return linked}
    const candidates=result.data.filter(x=>!Number(media.id)||!x.attributes.links?.al);
    // Prefer the primary title over an incidental alternative title on a spin-off.
    const exact = (titles) => titles.some((title) => names.some((n) => normalize(n) === normalize(title)));
    const match = candidates.find((item) => exact(Object.values(item.attributes.title))) || candidates.find((item) => exact((item.attributes.altTitles || []).flatMap(Object.values)));
    if(match && !fallback)fallback=match
  }
  return fallback||null;
}
export async function chapterFeed(id, offset = 0, signal, language = 'en') {
  if (!UUID.test(id)) throw new Error('Invalid manga identifier.');
  const params = new URLSearchParams({ 'translatedLanguage[]': language, 'order[chapter]': 'asc', 'includes[]': 'scanlation_group', limit: '100', offset: String(offset), includeFutureUpdates: '0', includeUnavailable: '0' });
  if(!language)params.delete("translatedLanguage[]")
  const result = await request(`/manga/${id}/feed?${params}`, signal);
  if(!Array.isArray(result.data)||!Number.isInteger(result.total))throw new Error('MangaDex returned an incomplete chapter list.')
  const chapters = result.data.filter((chapter) => !chapter.attributes.isUnavailable && (!chapter.attributes.readableAt || Date.parse(chapter.attributes.readableAt)<=Date.now()) && (chapter.attributes.externalUrl || chapter.attributes.pages !== 0));
  return { chapters, total: result.total, received:result.data.length };
}
export async function chapterPages(id, quality = 'dataSaver', signal) {
  if (!UUID.test(id)) throw new Error('Invalid chapter link. Choose a chapter from a series page.');
  let result = manifestCache.get(id);
  if (!result || result.until < Date.now()) {
    result = { ...(await request(`/at-home/server/${id}`, signal)), until: Date.now() + 120000 };
    manifestCache.set(id, result);
  }
  const mode = quality === 'data' ? 'data' : 'dataSaver';
  const files = result.chapter?.[mode]?.length ? result.chapter[mode] : result.chapter?.data;
  if (!files?.length || !result.baseUrl?.startsWith('https://')) throw new Error('No readable pages are available for this chapter.');
  const folder = result.chapter?.[mode]?.length && mode === 'dataSaver' ? 'data-saver' : 'data';
  return { pages: files.map((file) => `${result.baseUrl}/${folder}/${result.chapter.hash}/${file}`), proxyPages: files.map((_, index) => `/api/reader-page/${id}/${folder}/${index}`) };
}
export function clearMangaDexCache() { mangaCache.clear(); manifestCache.clear(); }

export async function chapterContext(id,signal){
  if(!UUID.test(id))return null
  const {data}=await request('/chapter/'+id+'?includes[]=manga',signal)
  const manga=data?.relationships?.find(r=>r.type==='manga')
  if(!manga||data.id!==id)return null
  const titles=manga.attributes?.title||{}
  const series=Object.entries(mappings).find(([,m])=>m.id===manga.id)
  return {mangaId:manga.id,seriesId:series?.[0],language:data.attributes.translatedLanguage,
    title:series?.[1].title||titles.en||Object.values(titles)[0]}
}
