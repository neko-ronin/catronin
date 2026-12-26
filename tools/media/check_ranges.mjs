// Asks for media the way Safari does and compares every byte with the file in public/.
//   npx wrangler dev                                  (after npm run build)
//   node tools/media/check_ranges.mjs [http://localhost:8787 | https://catronin.com]
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const base = process.argv[2] ?? 'http://localhost:8787'
const get = (path, headers = {}, method = 'GET') => fetch(base + path, { method, headers: { 'Accept-Encoding': 'identity', ...headers } })

for (const path of ['/play/tumbler.mp4', '/work/bloom-orb.mp4', '/labs/scrapbook/films/vats-song.m4a']) {
  const file = readFileSync(new URL(`../../public${path}`, import.meta.url))
  const size = file.length
  const mid = Math.floor(size / 2)
  const good = {
    'bytes=0-1': [0, 1], // Safari's opening probe
    [`bytes=0-${size - 1}`]: [0, size - 1],
    'bytes=0-': [0, size - 1],
    [`bytes=${mid}-${mid + 700000}`]: [mid, Math.min(mid + 700000, size - 1)],
    [`bytes=262143-262144`]: [262143, 262144], // straddles a read step
    [`bytes=${size - 1}-`]: [size - 1, size - 1],
    'bytes=-500': [size - 500, size - 1],
    [`bytes=${size - 10}-${size + 999}`]: [size - 10, size - 1],
  }
  await Promise.all(Object.entries(good).map(async ([range, [a, b]]) => {
    if (a >= size || b >= size) return // step-straddling probe on a file shorter than that
    const r = await get(path, { Range: range })
    assert.equal(r.status, 206, `${path} ${range}`)
    assert.equal(r.headers.get('content-range'), `bytes ${a}-${b}/${size}`)
    assert.ok(Buffer.from(await r.arrayBuffer()).equals(file.subarray(a, b + 1)), `${path} ${range}: wrong bytes`)
  }))

  const full = await get(path)
  assert.equal(full.status, 200)
  assert.equal(full.headers.get('accept-ranges'), 'bytes')
  assert.match(full.headers.get('content-type'), /^(video|audio)\//)
  assert.ok(Buffer.from(await full.arrayBuffer()).equals(file), `${path}: full file differs`)

  const past = await get(path, { Range: `bytes=${size}-` })
  assert.equal(past.status, 416)
  assert.equal(past.headers.get('content-range'), `bytes */${size}`)
  for (const odd of ['bytes=5-2', 'bytes=0-1,4-5', 'items=0-1', 'bytes=-']) {
    const r = await get(path, { Range: odd })
    assert.equal(r.status, 200, odd)
    await r.body.cancel()
  }
  const etag = full.headers.get('etag')
  for (const [tag, status] of [[etag, 206], ['"stale"', 200]]) {
    const r = await get(path, { Range: 'bytes=0-1', 'If-Range': tag })
    assert.equal(r.status, etag?.startsWith('W/') && tag === etag ? r.status : status, `If-Range ${tag}`)
    await r.body.cancel()
  }
  assert.equal((await get(path, { 'If-None-Match': etag })).status, 304)
  assert.equal((await get(path, {}, 'HEAD')).status, 200)
  console.log(`ok: ${path} (${size} bytes)`)
}
for (const [path, status] of [['/', 200], ['/labs/scrapbook/', 200], ['/play/tumbler.webp', 200], ['/play/missing.mp4', 404], ['/nope', 404]]) {
  const r = await get(path)
  assert.equal(r.status, status, path)
  await r.body?.cancel()
}
console.log('ok: pages, images and missing files are unaffected')
