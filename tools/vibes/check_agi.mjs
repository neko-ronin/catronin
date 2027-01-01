// Runs worker/agi.js against real SQLite: what is counted, what is stored, what is public.
//   node tools/vibes/check_agi.mjs
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import worker, { locate, parseAgent } from '../../worker/agi.js'
import { SERVERS, VPN } from '../../worker/network-index.js'
import { retag } from './retag.mjs'

const sql = new DatabaseSync(':memory:')
const migrations = new URL('../../worker/agi-migrations/', import.meta.url)
for (const file of readdirSync(migrations).sort()) sql.exec(readFileSync(new URL(file, migrations), 'utf8'))
// The part of D1's API the Worker uses.
const prepare = (query) => ({
  bind: (...values) => ({
    run: () => (/RETURNING/.test(query) ? { results: sql.prepare(query).all(...values) } : { meta: { changes: sql.prepare(query).run(...values).changes } }),
    all: async () => ({ results: sql.prepare(query).all(...values) }),
  }),
})
const DB = { prepare, batch: async (list) => list.map((s) => s.run()) }
const kept = new Map()
globalThis.caches = { default: {
  // As live: the zone's Browser Cache TTL rewrites max-age on whatever the cache returns.
  match: async (key) => {
    const hit = kept.get(key.url)?.clone()
    return hit && new Response(hit.body, { headers: { ...Object.fromEntries(hit.headers), 'Cache-Control': 'public, max-age=14400' } })
  },
  put: async (key, response) => void kept.set(key.url, response),
  delete: async (key) => kept.delete(key.url),
} }
const errors = []
console.error = (line) => errors.push(JSON.parse(line))
console.info = () => { }

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 20_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/20.0 Mobile/15E148 Safari/604.1'
const LISBON = { country: 'PT', region: 'Lisbon', city: 'Lisbon', latitude: '38.72230', longitude: '-9.13930', continent: 'EU', timezone: 'Europe/Lisbon', asn: 3243, asOrganization: 'Example Telecom', colo: 'LIS', postalCode: '1000-001' }
async function visit({ cf = LISBON, headers = {}, path = '/', method = 'GET', env = { DB } } = {}) {
  const request = new Request(`https://agi.catronin.com${path}`, { method })
  const all = { 'User-Agent': IPHONE, 'Sec-Fetch-Mode': 'navigate', 'Sec-Fetch-Dest': 'document', 'CF-Connecting-IP': '203.0.113.9', ...headers }
  // Node's Request drops Sec- headers, which only browsers may set.
  const view = { method, url: request.url, cf, headers: new Headers(Object.entries(all).filter(([, v]) => v !== null)) }
  const later = []
  const response = await worker.fetch(view, env, { waitUntil: (p) => later.push(p) })
  await Promise.all(later)
  return response
}
const count = (table) => sql.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n

const sent = await visit({ path: '/?utm_source=x', headers: { Referer: 'https://news.example.com/a?secret=1', 'Accept-Language': 'pt-PT,pt;q=0.9' } })
assert.equal(sent.status, 302)
assert.equal(sent.headers.get('Location'), 'https://catronin.com/#good-vibes')
assert.equal(sent.headers.get('Cache-Control'), 'no-store')
const row = sql.prepare('SELECT * FROM visits').get()
assert.deepEqual([row.city, row.lat, row.lon, row.precision], ['Lisbon', 38.7, -9.1, 'city'])
assert.deepEqual([row.browser, row.os, row.device, row.language, row.referrer, row.utm_source], ['Safari', 'iOS', 'mobile', 'pt-PT', 'news.example.com', 'x'])
assert.ok(!/203\.0\.113|AppleWebKit|secret|1000-001/.test(JSON.stringify(row)), 'an address, full user agent, private URL or postcode was stored')
console.log('ok: redirects, and stores the visit without IP address or full user agent')

for (const headers of [{ 'User-Agent': 'Twitterbot/1.0' }, { 'User-Agent': null }, { 'Sec-Fetch-Mode': null }, { 'Sec-Fetch-Dest': 'image' }, { 'Sec-Purpose': 'prefetch' }]) {
  assert.equal((await visit({ headers })).status, 302)
}
assert.equal((await visit({ method: 'HEAD' })).status, 302)
assert.equal((await visit({ method: 'POST' })).status, 405)
assert.equal(count('visits'), 1)
console.log('ok: bots, previews and prefetches are redirected but not counted')

await visit()
await visit({ cf: { country: 'BR', region: 'Bahia', latitude: '-12.5', longitude: '-41.7' } })
await visit({ cf: { country: 'JP', latitude: '35.7', longitude: '139.7' } })
await visit({ cf: { country: 'T1' } })
await visit({ cf: {} })
await visit({ cf: { ...LISBON, city: "x'); DROP TABLE visits;--" } })
sql.prepare("INSERT INTO places (day, country, region, city, precision, lat, lon) VALUES ('2020-01-01', 'FR', '', 'Old', 'city', 1, 1)").run()
const answer = await visit({ path: '/map.json' })
assert.equal(answer.headers.get('Access-Control-Allow-Origin'), '*')
const map = await answer.json()
for (const reply of [answer, await visit({ path: '/map.json' })]) assert.equal(reply.headers.get('Cache-Control'), 'no-store', 'a browser would keep an old map')
kept.clear()
assert.equal(map.total, 7)
assert.equal(map.places.length, 4)
assert.equal(map.places.find((p) => p.city === 'Lisbon').visits, 2)
assert.deepEqual(new Set(map.places.map((p) => p.precision)), new Set(['city', 'region', 'country']))
assert.deepEqual(Object.keys(map.places[0]).sort(), ['city', 'country', 'last', 'lat', 'lon', 'precision', 'region', 'servers', 'visits', 'vpn'])
// Someone from a new place must find themselves on the map they are being sent to.
await visit({ cf: { ...LISBON, city: 'Porto', region: 'Porto' } })
const porto = async () => (await (await visit({ path: '/map.json' })).json()).places.find((p) => p.city === 'Porto')?.visits
assert.equal(await porto(), 1)
await visit({ cf: { ...LISBON, city: 'Porto', region: 'Porto' } })
assert.equal(await porto(), 1, 'a known place should keep the cached map, to save database reads')
kept.clear()
assert.equal(await porto(), 2)
kept.clear()
console.log('ok: the map groups places, skips unknown and old ones, and exposes nothing private')

// VPNs and hosting are known by their network, not their city, and never confused.
const M247 = { ...LISBON, city: 'Frankfurt', region: 'Hesse', country: 'DE', asn: 9009 }
await visit({ cf: M247 })
await visit({ cf: { ...M247, asn: 24940 } })
await visit({ cf: { ...M247, asn: 3243 } }) // a home connection
const tagged = () => sql.prepare("SELECT n, vpn, servers FROM places WHERE city = 'Frankfurt'").get()
assert.deepEqual({ ...tagged() }, { n: 3, vpn: 1, servers: 1 })
assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM visits WHERE vpn IS NOT NULL').get().n, 1)
assert.equal(sql.prepare('SELECT host FROM visits WHERE host IS NOT NULL').all().map((r) => r.host).join(), 'Hetzner')
const shown = (await (await visit({ path: '/map.json' })).json()).places.find((p) => p.city === 'Frankfurt')
assert.deepEqual([shown.vpn, shown.servers, shown.visits], [1, 1, 3])
assert.ok(!/M247|Hetzner/.test(JSON.stringify(shown)), 'the public map names a network')
kept.clear()
for (const asn of SERVERS.keys()) assert.ok(!VPN.has(asn), `AS${asn} is in both lists`)
// Apple's iCloud Private Relay and Cloudflare WARP send ordinary people out through these.
for (const asn of [13335, 20940, 36183, 54113]) assert.ok(!VPN.has(asn) && !SERVERS.has(asn), `AS${asn} carries people`)
// Older visits are tagged again when the index changes, as often as you like.
sql.exec('UPDATE visits SET vpn = NULL, host = NULL; UPDATE places SET vpn = 0, servers = 0')
for (let i = 0; i < 2; i++) sql.exec(retag())
assert.deepEqual({ ...tagged() }, { n: 3, vpn: 1, servers: 1 })
console.log('ok: VPNs and servers are tagged apart, people are not, and old visits can be re-tagged')

// The owner's own town: logged, but absent from everything public, the total included.
const publicMap = async (env) => (await visit({ path: '/map.json', env })).json()
const everyone = await publicMap({ DB })
kept.clear()
const others = await publicMap({ DB, HIDDEN_PLACE: 'DE/Hesse/Frankfurt' })
kept.clear()
assert.ok(everyone.places.some((p) => p.city === 'Frankfurt') && !JSON.stringify(others).includes('Frankfurt'))
assert.equal(others.total, everyone.total - 3)
assert.equal(others.places.length, everyone.places.length - 1)
assert.ok(others.places.some((p) => p.region === 'Bahia' && !p.city), 'hiding one place hid another')
console.log('ok: a hidden place is kept in the log and out of the map')

sql.prepare("INSERT INTO visits (ts, precision) VALUES ('2020-01-01T00:00:00.000Z', 'unknown')").run()
const before = count('visits')
await worker.scheduled({}, { DB })
assert.equal(count('visits'), before - 1)
assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM places WHERE city = 'Old'").get().n, 0)
console.log('ok: old rows are deleted')

const broken = { DB: { prepare, batch: async () => { throw new Error('daily row write limit') } } }
assert.equal((await visit({ env: broken })).status, 302)
assert.equal(errors.at(-1).event, 'visit_not_recorded')
const down = await visit({ path: '/map.json', env: { DB: { prepare: () => { throw new Error('daily row read limit') } } } })
assert.equal(down.status, 503)
console.log('ok: over the free limit, visitors are still redirected')

assert.equal(locate({ country: 'US', latitude: '0', longitude: '0' }).lat, 0)
assert.equal(locate({ country: 'US', latitude: 'x', longitude: '1' }).lon, null)
assert.deepEqual(parseAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0 Safari/537.36 Edg/150.0'), { browser: 'Edge', os: 'Windows', device: 'desktop' })
assert.deepEqual(parseAgent('Mozilla/5.0 (Linux; Android 16; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0 Safari/537.36'), { browser: 'Chrome', os: 'Android', device: 'tablet' })
console.log('ok: odd locations and browsers')
