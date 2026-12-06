import { test } from 'node:test'
import assert from 'node:assert/strict'
import { onRequest } from '../functions/api/[[path]].js'

const env = {
  API_ORIGIN: 'https://origin.example.org',
  CF_ACCESS_CLIENT_ID: 'test-client',
  CF_ACCESS_CLIENT_SECRET: 'test-secret',
}

test('Pages forwards the request and keeps the upstream credential out of the response', async () => {
  const original = globalThis.fetch
  try {
    globalThis.fetch = async request => {
      assert.equal(request.url, 'https://origin.example.org/api/rpc/booking_history')
      assert.equal(request.headers.get('Authorization'), 'Bearer test-passenger')
      assert.equal(request.headers.get('CF-Access-Client-Secret'), 'test-secret')
      assert.equal(request.headers.get('Cookie'), null)
      assert.deepEqual(await request.json(), {})
      return globalThis.Response.json([], { headers: { 'Set-Cookie': 'secret=hidden', 'CF-Access-Client-Secret': 'test-secret' } })
    }
    const response = await onRequest({ env, request: new globalThis.Request('https://frontend.example.org/api/rpc/booking_history', {
      method: 'POST', headers: { Authorization: 'Bearer test-passenger', Cookie: 'untrusted=value' }, body: '{}',
    }) })
    assert.deepEqual(await response.json(), [])
    assert.equal(response.headers.get('CF-Access-Client-Secret'), null)
    assert.equal(response.headers.get('Set-Cookie'), null)
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
  } finally {
    globalThis.fetch = original
  }
})

test('Pages rejects an unconfigured, insecure or oversized origin request', async () => {
  const request = new globalThis.Request('https://frontend.example.org/api/health')
  assert.equal((await onRequest({ request, env: {} })).status, 503)
  assert.equal((await onRequest({ request, env: { ...env, API_ORIGIN: 'http://origin.example.org' } })).status, 503)
  const oversized = new globalThis.Request('https://frontend.example.org/api/assistant', { method: 'POST', body: 'a'.repeat(33_000) })
  assert.equal((await onRequest({ request: oversized, env })).status, 413)
})

test('Pages uses the private Worker binding and forwards only API headers', async () => {
  const request = new globalThis.Request('https://frontend.example.org/api/rpc/booking_history?test=1', {
    method: 'POST',
    headers: { Authorization: 'Bearer test-passenger', Cookie: 'private=1', 'X-MAHSR-Origin-Token': 'untrusted' },
    body: '{}',
  })
  const response = await onRequest({
    request,
    env: {
      MAHSR_API: {
        async fetch(upstream) {
          assert.equal(upstream.url, request.url)
          assert.equal(upstream.headers.get('Authorization'), 'Bearer test-passenger')
          assert.equal(upstream.headers.get('Cookie'), null)
          assert.equal(upstream.headers.get('X-MAHSR-Origin-Token'), null)
          assert.deepEqual(await upstream.json(), {})
          return globalThis.Response.json([], { headers: { 'Set-Cookie': 'private=1' } })
        },
      },
    },
  })
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), [])
  assert.equal(response.headers.get('Set-Cookie'), null)
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
})
