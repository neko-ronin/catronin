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
export const placeName = (p) => [p.city || p.region, countryName(p.country)].filter(Boolean).join(', ')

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
