// agi.catronin.com: notes roughly where a visitor is, then sends them to the Good Vibes
// map on the home page. /map.json is the public, per-place count that the map draws.
// Setup and limits: DEPLOY.md. Check: node tools/vibes/check_agi.mjs
import { SERVERS, VPN } from './network-index.js'

const MAP_PAGE = 'https://catronin.com/#good-vibes'
const MAP_DAYS = 30
const KEEP_DAYS = 365

const daysAgo = (days) => new Date(Date.now() - days * 864e5).toISOString()
const text = (value, max = 80) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null)
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|monitor|scan/i

// One JSON line per event (Workers Logs). Never log a visitor's details here.
function log(level, event, request, fields = {}) {
  console[level](JSON.stringify({
    ts: new Date().toISOString(), level, component: 'agi', event,
    session_id: request?.headers.get('CF-Ray') ?? 'cron', pid: 0, ...fields, // Workers have no process ID
  }))
}

// A person opening the page in a browser: not a bot, a link preview, a prefetch or an
// image tag. Browsers too old to send Sec-Fetch-Mode (Safari before 16.4) go uncounted.
export function isVisit(request) {
  const h = request.headers
  return request.method === 'GET' && h.get('Sec-Fetch-Mode') === 'navigate' && h.get('Sec-Fetch-Dest') === 'document' &&
    !h.has('Sec-Purpose') && !BOT.test(h.get('User-Agent') ?? 'bot')
}

const first = (list, ua) => list.find(([, pattern]) => pattern.test(ua))?.[0] ?? 'Other'
export function parseAgent(ua) {
  return {
    // Order matters: most browsers also claim to be Chrome, and Chrome to be Safari.
    browser: first([['Edge', /Edg/], ['Opera', /OPR\//], ['Samsung Internet', /SamsungBrowser/], ['Firefox', /Firefox|FxiOS/], ['Chrome', /Chrome|CriOS/], ['Safari', /Safari/]], ua),
    os: first([['iOS', /iPhone|iPad|iPod/], ['Android', /Android/], ['Windows', /Windows/], ['ChromeOS', /CrOS/], ['macOS', /Mac OS X/], ['Linux', /Linux/]], ua),
    device: /iPad|Tablet/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua)) ? 'tablet' : /Mobi/.test(ua) ? 'mobile' : 'desktop',
  }
}

// What Cloudflare's IP lookup could tell, and how precisely.
export function locate(cf = {}) {
  const country = /^[A-Z]{2}$/.test(cf.country ?? '') && cf.country !== 'XX' ? cf.country : null // T1 is Tor
  const region = country && text(cf.region)
  const city = country && text(cf.city)
  const degrees = (v) => (country && text(v) && Number.isFinite(Number(v)) ? Math.round(Number(v) * 10) / 10 : null)
  const [lat, lon] = [degrees(cf.latitude), degrees(cf.longitude)]
  return {
    precision: city ? 'city' : region ? 'region' : country ? 'country' : 'unknown',
    country, region, city, ...(lat === null || lon === null ? { lat: null, lon: null } : { lat, lon }),
  }
}

function refererHost(value) {
  try {
    return text(new URL(value).hostname)
  } catch {
    return null
  }
}

// The one cached copy of /map.json in this data centre.
const mapKey = (request) => new Request(new URL('/map.json', request.url))

async function record(request, env) {
  const { cf = {}, headers: h } = request
  const query = new URL(request.url).searchParams
  const at = locate(cf)
  const agent = parseAgent(h.get('User-Agent') ?? '')
  const ts = new Date().toISOString()
  const row = {
    ts, ...at, continent: text(cf.continent), timezone: text(cf.timezone),
    asn: Number.isInteger(cf.asn) ? cf.asn : null, network: text(cf.asOrganization), vpn: VPN.get(cf.asn) ?? null, host: SERVERS.get(cf.asn) ?? null, colo: text(cf.colo), ...agent,
    language: text(h.get('Accept-Language')?.split(/[,;]/)[0], 20), referrer: refererHost(h.get('Referer')),
    utm_source: text(query.get('utm_source')), utm_medium: text(query.get('utm_medium')), utm_campaign: text(query.get('utm_campaign')),
  }
  const columns = Object.keys(row) // our own names above, never the visitor's
  const [, place] = await env.DB.batch([
    env.DB.prepare(`INSERT INTO visits (${columns}) VALUES (${columns.map(() => '?')})`).bind(...Object.values(row)),
    env.DB.prepare(`INSERT INTO places (day, country, region, city, precision, lat, lon, vpn, servers) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT DO UPDATE SET n = n + 1, vpn = vpn + excluded.vpn, servers = servers + excluded.servers RETURNING n`).bind(ts.slice(0, 10), at.country ?? '', at.region ?? '', at.city ?? '', at.precision, at.lat, at.lon, row.vpn ? 1 : 0, row.host ? 1 : 0),
  ])
  // First from here today: they are on their way to the map, and should find themselves on
  // it. Later visits leave the cache alone, which keeps a busy day inside the free plan.
  if (place.results[0].n === 1) await caches.default.delete(mapKey(request))
}

// Only Cloudflare keeps a copy. The zone's Browser Cache TTL would otherwise stretch the
// minute to hours, and people coming back would see an old map.
const forBrowser = (response) => {
  const headers = new Headers(response.headers)
  headers.set('Cache-Control', 'no-store')
  return new Response(response.body, { headers })
}

async function map(request, env, ctx) {
  // One cached copy per data centre per minute keeps database reads far below the free limit.
  const key = mapKey(request)
  const cached = await caches.default.match(key)
  if (cached) return forBrowser(cached)
  // HIDDEN_PLACE is the owner's own town, 'country/region/city', so their visits stay in the
  // log and off the map. A secret, not a setting in this repo, which would publish it.
  const { results } = await env.DB.prepare(`SELECT country, region, city, precision, lat, lon,
      SUM(n) AS visits, SUM(vpn) AS vpn, SUM(servers) AS servers, MAX(day) AS last, SUM(SUM(n)) OVER () AS total
    FROM places WHERE day >= ? AND country || '/' || region || '/' || city <> ? GROUP BY country, region, city ORDER BY last DESC, visits DESC LIMIT 200`).bind(daysAgo(MAP_DAYS).slice(0, 10), env.HIDDEN_PLACE ?? '').all()
  const body = {
    days: MAP_DAYS,
    total: results[0]?.total ?? 0,
    places: results.filter((p) => p.lat !== null).map(({ total, ...place }) => place),
  }
  const response = Response.json(body, { headers: { 'Cache-Control': 'public, max-age=60', 'Access-Control-Allow-Origin': '*' } })
  ctx.waitUntil(caches.default.put(key, response.clone()))
  return forBrowser(response)
}

export default {
  async fetch(request, env, ctx) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })
    if (new URL(request.url).pathname === '/map.json') {
      try {
        return await map(request, env, ctx)
      } catch (err) {
        log('error', 'map_failed', request, { error_type: err.name, message: err.message })
        return Response.json({ error: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' } })
      }
    }
    // After the redirect is sent, so a slow or full database never holds anyone up.
    if (isVisit(request)) {
      ctx.waitUntil(record(request, env).catch((err) => log('error', 'visit_not_recorded', request, { error_type: err.name, message: err.message })))
    }
    // 302 and no-store: a remembered redirect would skip this Worker on the next visit.
    return new Response(null, { status: 302, headers: { Location: MAP_PAGE, 'Cache-Control': 'no-store' } })
  },

  // Daily: forget what is too old.
  async scheduled(controller, env) {
    const [visits, places] = await env.DB.batch([
      env.DB.prepare('DELETE FROM visits WHERE ts < ?').bind(daysAgo(KEEP_DAYS)),
      env.DB.prepare('DELETE FROM places WHERE day < ?').bind(daysAgo(MAP_DAYS).slice(0, 10)),
    ])
    log('info', 'old_rows_deleted', null, { visits: visits.meta.changes, places: places.meta.changes })
  },
}
