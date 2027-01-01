import assert from 'node:assert/strict'
import { test } from 'node:test'
import worker from '../../worker/index.js'

const ask = (url, method = 'GET') => worker.fetch(new Request(url, { method }), { ASSETS: { fetch: async () => new Response('file') } })

test('http moves to the same https address, once', async () => {
  const page = await ask('http://mercerline.com/learn?r=twt')
  assert.deepEqual([page.status, page.headers.get('location')], [301, 'https://mercerline.com/learn?r=twt'])
  assert.equal((await ask('http://mercerline.com/api/auth/login', 'POST')).status, 308)
})

test('https and local previews are served, not redirected', async () => {
  for (const origin of ['https://mercerline.com', 'http://localhost:8787']) {
    const res = await ask(`${origin}/learn`)
    assert.equal(res.status, 200)
    assert.match(await res.text(), /msvalidate\.01/)
  }
})
