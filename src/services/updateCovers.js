// Resolve the visible series in one request. MangaDex can return them in any order.
const cache = new Map()

export async function updateCovers(ids, signal) {
  const result = {}
  const params = new URLSearchParams({'includes[]':'cover_art'})
  for (const id of new Set(ids)) {
    const cached = cache.get(id)
    if (cached?.expires > Date.now()) result[id] = cached.url
    else params.append('ids[]', id)
  }
  if (!params.has('ids[]')) return result
  const response = await fetch('/api/mangadex/manga?' + params, {signal})
  if (!response.ok) return result
  const {data} = await response.json()
  for (const manga of data || []) {
    if (!ids.includes(manga.id)) continue
    const name = manga.relationships?.find(r => r.type === 'cover_art')?.attributes?.fileName
    if (!name || !/^[\w-]+\.(jpe?g|png|webp)$/i.test(name)) continue
    const url = 'https://uploads.mangadex.org/covers/' + manga.id + '/' + name
    result[manga.id] = url
    if (cache.size >= 100) cache.delete(cache.keys().next().value)
    cache.set(manga.id, {url, expires:Date.now() + 30 * 60 * 1000})
  }
  return result
}

export function coverUrl(base, size = 256) {
  return '/api/cover?url=' + encodeURIComponent(base + '.' + size + '.jpg')
}
