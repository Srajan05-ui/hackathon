/* global Request, Response, Headers, URL, fetch, AbortController, setTimeout, clearTimeout */
const limit = 32_768

function error(status, message) {
  return Response.json({ message }, { status, headers: { 'Cache-Control': 'no-store' } })
}

async function boundedBody(request) {
  if (!request.body) return undefined
  const reader = request.body.getReader()
  const buffer = new Uint8Array(limit)
  let size = 0
  while (true) {
    const { value, done } = await reader.read()
    if (done) return buffer.slice(0, size)
    if (size + value.length > limit) {
      void reader.cancel()
      return null
    }
    buffer.set(value, size)
    size += value.length
  }
}

export async function onRequest({ request, env }) {
  const current = new URL(request.url)
  if (!current.pathname.startsWith('/api/')) return error(404, 'API endpoint unavailable')
  if (!['GET', 'POST', 'PATCH'].includes(request.method)) return error(405, 'Unsupported API method')
  let origin
  try {
    origin = new URL(env.API_ORIGIN)
    if (origin.protocol !== 'https:' || origin.origin !== env.API_ORIGIN.replace(/\/$/, '') ||
      origin.origin === current.origin || !env.CF_ACCESS_CLIENT_ID || !env.CF_ACCESS_CLIENT_SECRET) {
      return error(503, 'Python API hosting is not configured')
    }
  } catch {
    return error(503, 'Python API hosting is not configured')
  }

  const headers = new Headers({
    'CF-Access-Client-Id': env.CF_ACCESS_CLIENT_ID,
    'CF-Access-Client-Secret': env.CF_ACCESS_CLIENT_SECRET,
    Accept: 'application/json',
  })
  const authorization = request.headers.get('Authorization')
  if (authorization?.startsWith('Bearer ')) headers.set('Authorization', authorization)
  const body = request.method === 'GET' ? undefined : await boundedBody(request)
  if (body === null) return error(413, 'Request body is too large')
  if (body) headers.set('Content-Type', 'application/json')

  const timer = new AbortController()
  const timeout = setTimeout(() => timer.abort(), 18_000)
  try {
    const upstream = new URL(origin.origin + current.pathname + current.search)
    const result = await fetch(new Request(upstream, { method: request.method, headers, body, redirect: 'manual', signal: timer.signal }))
    if (result.status >= 300 && result.status < 400) return error(502, 'Python API returned an unexpected redirect')
    if (!result.headers.get('Content-Type')?.includes('application/json')) return error(502, 'Python API response unavailable')
    const data = await result.arrayBuffer()
    return new Response(data, { status: result.status, headers: {
      'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    } })
  } catch {
    return error(502, 'Python API unavailable')
  } finally {
    clearTimeout(timeout)
  }
}
