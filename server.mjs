import { createServer } from 'node:http';
import { gzipSync } from 'node:zlib';
const bundles = new Map();
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { createAuth } from './server/auth.mjs';
const development = process.argv.includes('--dev');
const port = Number(process.env.PORT) || (development ? 5173 : 3000);
const root = resolve('dist');
const auth = createAuth();
const vite = development ? await (await import('vite')).createServer({ server: { middlewareMode: true }, appType: 'spa' }) : null;
const cache = new Map();
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
export async function handleRequest(req, res) {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (await auth.handle(req, res, url.pathname)) return;
    const pageRoute = url.pathname.match(/^\/api\/reader-page\/([a-f0-9-]{36})\/(data|data-saver)\/(\d{1,4})$/);
    if (pageRoute && req.method === 'GET') {
      const [, chapter, quality, position] = pageRoute;
      const manifestUrl = `https://api.mangadex.org/at-home/server/${chapter}`;
      let stored = cache.get(manifestUrl);
      if (!stored || stored.until <= Date.now()) {
        const manifestResponse = await fetch(manifestUrl, { signal: AbortSignal.timeout(15000) });
        const text = await manifestResponse.text();
        stored = { text, status: manifestResponse.status, until: Date.now() + 120000 };
        if (manifestResponse.ok) cache.set(manifestUrl, stored);
      }
      if (stored.status !== 200) { res.writeHead(stored.status).end(); return; }
      const manifest = JSON.parse(stored.text);
      const files = manifest.chapter?.[quality === 'data' ? 'data' : 'dataSaver'];
      const file = files?.[Number(position)];
      if (!file) { res.writeHead(404).end(); return; }
      const validImageUrl = (value) => value.protocol === 'https:' && (!value.port || value.port === '443') && !value.username && !value.password && (value.hostname === 'uploads.mangadex.org' || value.hostname.endsWith('.mangadex.network') || value.hostname.endsWith('.mangadex.org'));
      let imageUrl = new URL(`${manifest.baseUrl}/${quality}/${manifest.chapter.hash}/${encodeURIComponent(file)}`);
      let imageResponse;
      for (let redirect = 0; redirect < 4; redirect++) {
        if (!validImageUrl(imageUrl)) { res.writeHead(502).end(); return; }
        imageResponse = await fetch(imageUrl, { redirect: 'manual', signal: AbortSignal.timeout(20000), headers: { 'User-Agent': 'MangaVerse/1.0' } });
        if (![301,302,303,307,308].includes(imageResponse.status)) break;
        const location = imageResponse.headers.get('location');
        if (!location) break;
        imageUrl = new URL(location, imageUrl);
      }
      if (!imageResponse.ok || !imageResponse.headers.get('content-type')?.startsWith('image/')) {
        cache.delete(manifestUrl);
        res.writeHead(502).end(); return;
      }
      const chunks = []; let size = 0;
      for await (const chunk of imageResponse.body) { size += chunk.length; if (size > 20 * 1024 * 1024) { res.writeHead(502).end(); return; } chunks.push(Buffer.from(chunk)); }
      res.writeHead(200, { 'Content-Type': imageResponse.headers.get('content-type'), 'Cache-Control': 'private, max-age=300' }); res.end(Buffer.concat(chunks)); return;
    }
    if (url.pathname === '/api/cover' && req.method === 'GET') {
      let imageUrl;
      try { imageUrl = new URL(url.searchParams.get('url')); } catch { res.writeHead(400).end(); return; }
      const allowed = new Set(['s1.anilist.co', 's2.anilist.co', 's3.anilist.co', 's4.anilist.co', 'uploads.mangadex.org']);
      if (imageUrl.protocol !== 'https:' || !allowed.has(imageUrl.hostname) || imageUrl.port || imageUrl.username || imageUrl.password) { res.writeHead(400).end(); return; }
      const image = await fetch(imageUrl, { redirect: 'error', signal: AbortSignal.timeout(15000) });
      if (!image.ok || !image.headers.get('content-type')?.startsWith('image/')) { res.writeHead(404).end(); return; }
      const chunks = []; let size = 0;
      for await (const chunk of image.body) { size += chunk.length; if (size > 10 * 1024 * 1024) { res.writeHead(502).end(); return; } chunks.push(Buffer.from(chunk)); }
      res.writeHead(200, { 'Content-Type': image.headers.get('content-type'), 'Cache-Control': 'public, max-age=86400' }); res.end(Buffer.concat(chunks)); return;
    }
    if (url.pathname.startsWith('/.data/') || url.pathname.startsWith('/server/')) { res.writeHead(404).end(); return; }
    let target;
    let body;
    let ttl = 60000;
    if (url.pathname.startsWith('/api/mangadex/')) {
      const path = url.pathname.slice('/api/mangadex'.length);
      if (!/^\/(manga(?:\/[a-f0-9-]+(?:\/feed)?)?|chapter(?:\/[a-f0-9-]+)?|at-home\/server\/[a-f0-9-]+)$/.test(path) || req.method !== 'GET') { res.writeHead(404).end(); return; }
      target = `https://api.mangadex.org${path}${url.search}`;
      if (path.startsWith('/at-home/')) ttl = 120000;
    } else if (url.pathname === '/api/anilist' && req.method === 'POST') {
      body = req.body == null ? '' : typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
      if (Buffer.byteLength(body) > 64000) { res.writeHead(413).end(); return; }
      if (req.body == null) for await (const chunk of req) { body += chunk; if (Buffer.byteLength(body) > 64000) { res.writeHead(413).end(); return; } }
      let parsed;
      try { parsed = JSON.parse(body); } catch { res.writeHead(400).end(); return; }
      if (typeof parsed.query !== 'string' || !/^\s*query\s+MangaVerse(?:Catalog|Curated\d+|Search|Details)\b/.test(parsed.query) || /\bmutation\b/.test(parsed.query)) { res.writeHead(400).end(); return; }
      target = 'https://graphql.anilist.co';
      ttl = 300000;
    }
    if (target) {
      const key = target + (body || '');
      const saved = cache.get(key);
      if (saved?.until > Date.now()) { res.writeHead(saved.status, { 'Content-Type': 'application/json' }); res.end(saved.text); return; }
      const upstream = await fetch(target, { method: body ? 'POST' : 'GET', body, signal: AbortSignal.timeout(20000), headers: { 'User-Agent': 'MangaVerse/1.0', Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) } });
      const text = await upstream.text();
      if (upstream.ok || upstream.status === 404) {
        if (cache.size > 500) cache.delete(cache.keys().next().value);
        cache.set(key, { status: upstream.status, text, until: Date.now() + ttl });
      }
      res.writeHead(upstream.status, { 'Content-Type': 'application/json' }); res.end(text); return;
    }
    if (url.pathname.startsWith('/api/')) { res.writeHead(404, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'API route not found.' })); return; }
    if (process.env.VERCEL) { res.writeHead(404).end(); return; }
    if (vite) { vite.middlewares(req, res); return; }
    const file = resolve(root, '.' + decodeURIComponent(url.pathname));
    if (!file.startsWith(root + sep) && file !== root) { res.writeHead(403).end(); return; }
    let content; let extension = extname(file);
    try { content = await readFile(file); } catch { if (extension) { res.writeHead(404).end(); return; } content = await readFile(resolve(root, 'index.html')); extension = '.html'; }
    if (url.pathname.startsWith('/assets/')) res.setHeader('Cache-Control','public, max-age=31536000, immutable');
    if (['.css','.js','.html'].includes(extension)) {
      res.setHeader('Vary','Accept-Encoding');
      if (/\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
        res.setHeader('Content-Encoding','gzip');
        if (extension === '.html') content = gzipSync(content);
        else {
          if (!bundles.has(file)) bundles.set(file,gzipSync(content));
          content = bundles.get(file);
        }
      }
    }
    res.writeHead(200, { 'Content-Type': types[extension] || 'application/octet-stream' }); res.end(content);
  } catch { res.writeHead(502, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ result: 'error', error: 'Content service unavailable. Please retry shortly.' })); }
}
if (!process.env.VERCEL) {
const server = createServer(handleRequest);
server.listen(port, '127.0.0.1', () => console.log(`MangaVerse ${development ? 'preview' : 'server'}: http://127.0.0.1:${port}`));
async function shutdown() { await vite?.close(); server.close(); auth.close(); }
process.on('SIGINT', async () => { await shutdown(); process.exit(0); });
process.on('SIGTERM', async () => { await shutdown(); process.exit(0); });
}
