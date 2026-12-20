// node scripts/vad.test.mjs — логика слуха без браузера (TypeScript снимает сам vite).
import assert from 'node:assert/strict'
import { transformWithOxc } from 'vite'
import { readFile } from 'node:fs/promises'

const put = new URL("../src/voice/vad.ts", import.meta.url)
const { code } = await transformWithOxc(await readFile(put, "utf8"), put.pathname)
const { Vad, toWav16k } = await import(`data:text/javascript,${encodeURIComponent(code)}`)

const RATE = 48000
const block = (amp) => Float32Array.from({ length: 1024 }, (_, i) => amp * Math.sin(i / 8) + 0.001 * (Math.random() - 0.5))
function run(plan, adam = false) {
  const vad = new Vad(RATE)
  const ev = []
  let at = 0
  for (const [ms, amp] of plan) {
    for (let t = 0; t < ms; t += 1024 / 48) {
      const e = vad.push(block(amp), adam)
      at += 1024 / 48
      if (e) ev.push({ type: e.type, at, ms: e.pcm ? e.pcm.length / 48 : 0 })
    }
  }
  return ev
}

assert.deepEqual(run([[5000, 0]]), [], 'тишина — не речь')
let e = run([[1000, 0], [1500, 0.1], [1500, 0]])
assert.deepEqual(e.map((x) => x.type), ['start', 'end'])
assert.ok(e[1].ms > 1500 + 300 && e[1].ms < 3000, 'начало слова взято с запасом')
e = run([[1000, 0], [800, 0.1], [400, 0], [800, 0.1], [1500, 0]])
assert.equal(e.filter((x) => x.type === 'end').length, 1, 'пауза внутри фразы не рвёт её')
e = run([[1000, 0], [60, 0.3], [1500, 0]])
assert.equal(e.length, 0, 'стук — не речь')
assert.equal(run([[1000, 0], [200, 0.1], [1500, 0]], true).length, 0, 'Адама коротким звуком не перебить')
assert.equal(run([[1000, 0], [900, 0.1], [1500, 0]], true)[0].type, 'start', 'а речью — можно')
e = run([[200_000, 0.02]])
assert.ok(e.filter((x) => x.type === 'end').length <= 2, 'гудящий вентилятор становится фоном')

const wav = toWav16k(new Float32Array(48000).fill(0.5), RATE)
assert.equal(wav.byteLength, 44 + 16000 * 2)
assert.equal(new DataView(wav).getInt16(44 + 200, true), Math.trunc(0.5 * 32767))
console.log('vad: ok')
