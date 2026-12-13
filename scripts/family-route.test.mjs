import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import ts from 'typescript'

// Проверяем сам Pages-обработчик. Криптографическая проверка JWT находится
// в middleware; здесь входящие contexts считаются уже прошедшими этот слой.
function moduleUrl(code) {
  return 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(code, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText).toString('base64')
}
const auth = moduleUrl(await readFile(new URL('../functions/_shared/proxyAuth.ts', import.meta.url), 'utf8'))
const source = (await readFile(new URL('../functions/family/[[path]].ts', import.meta.url), 'utf8'))
  .replace('"../_shared/proxyAuth"', JSON.stringify(auth))
const { onRequest } = await import(moduleUrl(source))
const cookie = 'CF_Authorization=x.' + Buffer.from(JSON.stringify({ email: 'fixture@example.invalid' })).toString('base64url') + '.x'

test('native root and assets are proxied; ordinary family HTML remains SPA', async () => {
  const originalFetch = globalThis.fetch
  const seen = []
  globalThis.fetch = async (url, init) => {
    seen.push({ url, init })
    return new Response('<html data-native="rod"></html>', { headers: { 'content-type': 'text/html' } })
  }
  try {
    for (const [parts, expected] of [
      [['rod', 'okno'], '/family/rod/okno/'],
      [['rod', 'okno', 'app.js'], '/family/rod/okno/app.js'],
    ]) {
      const response = await onRequest({
        request: new Request('https://example.invalid/family/' + parts.join('/') + '?lang=uk', {
          headers: { accept: 'text/html', cookie },
        }), params: { path: parts }, env: { ADAM_PROXY_SECRET: 'fixture-' + crypto.randomUUID() },
        next: () => { throw new Error('native window must not fall through to SPA') },
      })
      assert.equal(response.status, 200)
      assert.match(await response.text(), /data-native="rod"/)
      assert.equal(seen.at(-1).url, 'https://adam-api.groznov.uk' + expected + '?lang=uk')
      assert.ok(seen.at(-1).init.headers.get('X-Adam-Auth-Sig'))
      assert.equal(seen.at(-1).init.headers.get('cookie'), null)
    }
    const normal = await onRequest({
      request: new Request('https://example.invalid/family/chat', { headers: { accept: 'text/html' } }),
      params: { path: ['chat'] }, env: {}, next: () => new Response('SPA'),
    })
    assert.equal(await normal.text(), 'SPA')
    assert.equal(seen.length, 2)
  } finally { globalThis.fetch = originalFetch }
})

test('native window without verified identity is denied', async () => {
  const response = await onRequest({
    request: new Request('https://example.invalid/family/rod/okno/', { headers: { accept: 'text/html' } }),
    params: { path: ['rod', 'okno'] }, env: {},
    next: () => { throw new Error('unauthenticated native window must not become SPA') },
  })
  assert.equal(response.status, 401)
})
