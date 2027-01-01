// The Good Vibes map's geography, launch schedule and visitor counts, for the hologram
// (hologram.js) and its readouts (vibes.jsx). No DOM and no three.js, so
// tools/vibes/check_vibes.mjs can test it.

// The land mask's crop (tools/vibes/bake_land.py): a plain latitude/longitude map.
export const NORTH = 84
export const SOUTH = -58
export const LAND = '/vibes/land.png'
export const TILE = 2 // degrees: one light tile of the land

// Latitude and longitude -> 0..1 from the map's top-left corner.
export const project = (lat, lon) => [(lon + 180) / 360, (NORTH - Math.max(SOUTH, Math.min(NORTH, lat))) / (NORTH - SOUTH)]

// How many tiles across a visitor's block is: an IP address may be good for a city,
// only a region, or only a country. The bigger the block, the vaguer the guess.
export const BLOCK = { city: 1, region: 3, country: 6 }

// Made-up launch sites. Nobody's real ones.
export const SILOS = [[64.9, -18.5], [-44, -69], [-20, 46.5], [-43.5, 171], [71, -42]]
export const SATELLITES = 3

// Somewhere for the swarm to go when there are few visitors. These get flowers, never a
// block: blocks are real visits only.
const ELSEWHERE = [[40, -100], [-8, -60], [25, 5], [60, 100], [-25, 134], [50, 20], [30, 110], [-29, 24], [62, -120], [20, 78], [5, 20], [45, 80]]

// One show, in seconds. Nothing here flashes: every light ramps (see hologram.js).
export const CYCLE = 26
export const FLIGHT = 4
export const PHASES = [[0, 'watch'], [2.5, 'alert'], [5, 'launch'], [9.5, 'bloom'], [18, 'watch']]
export const phaseAt = (t) => PHASES.findLast(([from]) => t % CYCLE >= from)[1]

// The brain's part (brain.js). It sees the map's place come into view, glides over it,
// gathers itself, and wills the map into being: the show starts WAKE seconds in, when its
// light reaches the table. It gathers again before each launch, which is its doing too.
export const WAKE = 2.5
const LAUNCH = PHASES.find(([, name]) => name === 'launch')[0]
const ramp = (x, from, to) => {
  const u = Math.min(1, Math.max(0, (x - from) / (to - from)))
  return u * u * (3 - 2 * u)
}
// `age` is seconds since it noticed. Everything is 0..1, but `front`: where the wave of
// thought is in the brain, from 1.4 above its middle to 1.6 below.
export function willAt(age) {
  const show = age - WAKE
  const waking = show < 2.5 // the first surge has died away by then
  const since = waking ? age - 1.7 : (show % CYCLE) - LAUNCH // the moment it wills it
  const before = waking ? 0.8 : 1.6 // how long it gathers first
  return {
    gather: since < 0 ? ramp(since, -before, -0.1) : 1 - ramp(since, 0, 0.25),
    surge: since < 0 ? 0 : ramp(since, 0, 0.3) * Math.exp(-Math.max(0, since - 0.3) * 1.3),
    front: 1.4 - 3 * Math.min(1, Math.max(0, since / 0.9)),
    beam: ramp(age, 1.9, WAKE),
  }
}

// Who launches at what, and when: ground first, then orbit, newest visitors first.
export function launches(places, most = 16) {
  const real = places.slice(0, most).map((p) => [p.lat, p.lon])
  const targets = [...real, ...ELSEWHERE.slice(0, Math.max(0, 10 - real.length))]
  return targets.map((to, i) => {
    const orbit = i % 2 === 1
    const wave = Math.floor(i / 2)
    return {
      from: orbit ? { satellite: wave % SATELLITES } : { silo: wave % SILOS.length },
      to,
      start: (orbit ? 6.4 : 5.2) + wave * 0.27,
    }
  })
}

const countries = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(['en'], { type: 'region' }) : null
function countryName(code) {
  try {
    return countries?.of(code) ?? code
  } catch {
    return code // not a code Intl knows
  }
}
export const shortName = (p) => p.city || p.region || countryName(p.country)
export const placeName = (p) => [p.city || p.region, countryName(p.country)].filter(Boolean).join(', ')

// What at least half of a place's visits were, going by worker/network-index.js.
export function tagOf({ vpn = 0, servers = 0, visits }) {
  if (Math.max(vpn, servers) * 2 < visits) return ''
  return vpn >= servers ? 'VPN' : 'server'
}

// Where each label goes, as an offset from the tip of its beam, or null for no room.
// `tips` are { x, y, w, h, weight } in pixels, `blocked` are { x, y, w, h } to keep clear
// of. The busiest places choose first, nearest spot first: beside the tip, then further
// up or down, where a leader line joins them.
export function arrangeLabels(tips, { width, height }, blocked = [], most = 12) {
  const GAP = 3
  const taken = [...blocked]
  const spots = tips.map(() => null)
  const order = tips.map((_, i) => i).sort((a, b) => tips[b].weight - tips[a].weight || a - b)
  let placed = 0
  for (const i of order) {
    if (placed === most) break
    const { x, y, w, h } = tips[i]
    search: for (let far = 0; far < 7; far++) {
      for (const up of far ? [-1, 1] : [-1]) {
        for (const side of [1, -1]) {
          const reach = 8 + far * 5
          const dx = side > 0 ? reach : -reach - w
          const dy = -h / 2 + up * far * (h + GAP)
          const box = { x: x + dx - GAP, y: y + dy - GAP / 2, w: w + 2 * GAP, h: h + GAP }
          if (box.x < 0 || box.y < 0 || box.x + box.w > width || box.y + box.h > height) continue
          if (taken.some((b) => box.x < b.x + b.w && b.x < box.x + box.w && box.y < b.y + b.h && b.y < box.y + box.h)) continue
          taken.push(box)
          spots[i] = { dx, dy }
          placed++
          break search
        }
      }
    }
  }
  return spots
}

// The public counts from worker/agi.js, fetched once. In development, vite passes /agi
// to `wrangler dev` (see DEPLOY.md).
let request = null
export function loadMap() {
  request ??= fetch(import.meta.env.DEV ? '/agi/map.json' : 'https://agi.catronin.com/map.json').then((r) => {
    if (!r.ok) throw new Error(`map.json answered ${r.status}`)
    return r.json()
  })
  return request
}
