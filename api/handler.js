import { handleRequest } from '../server.mjs'

export default function handler(req, res) {
  const url = new URL(req.url, 'https://localhost')
  if (url.pathname === '/api/handler' && url.searchParams.has('mvroute')) {
    url.pathname = '/api/' + url.searchParams.get('mvroute')
  }
  url.searchParams.delete('mvroute')
  if (!url.pathname.startsWith('/api/')) return res.writeHead(404).end()
  req.url = url.pathname + url.search
  return handleRequest(req, res)
}
