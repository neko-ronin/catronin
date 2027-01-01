// The Good Vibes map's place on the page. At night the hologram is drawn behind this box
// (hologram.js) and these are its readouts; on paper, or wherever the 3D scene cannot
// run, a still ink chart takes its place.
import { useEffect, useRef, useState } from 'react'
import { BLOCK, LAND, NORTH, SILOS, SOUTH, TILE, launches, loadMap, placeName, project } from './vibes-geo.js'

const ID = 'good-vibes' // worker/agi.js redirects to this

// Arriving from agi.catronin.com, before the page has settled: fonts, and the night
// world's taller phone title, still move everything below. Hold the section in place
// until the reader takes over.
function useArrival(ref) {
  useEffect(() => {
    if (location.hash !== `#${ID}`) return
    const hold = () => ref.current.scrollIntoView({ behavior: 'instant' })
    const settle = new ResizeObserver(hold)
    const events = ['wheel', 'touchstart', 'pointerdown', 'keydown']
    const release = () => {
      settle.disconnect()
      clearTimeout(timer)
      events.forEach((e) => removeEventListener(e, release))
    }
    const timer = setTimeout(release, 10_000)
    settle.observe(document.body) // reports once straight away, so this also makes the jump
    events.forEach((e) => addEventListener(e, release, { passive: true }))
    return release
  }, [ref])
}

function useMap(ref) {
  const [map, setMap] = useState(null) // null loading, false unavailable
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      loadMap().then(setMap, () => setMap(false))
    }, { rootMargin: '100% 0px' })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [ref])
  return map
}

async function drawChart(canvas, places) {
  const image = new Image()
  image.src = LAND
  await image.decode()
  const cols = 360 / TILE
  const rows = (NORTH - SOUTH) / TILE
  const small = new OffscreenCanvas(cols, rows).getContext('2d')
  small.drawImage(image, 0, 0, cols, rows)
  const land = small.getImageData(0, 0, cols, rows).data

  const css = getComputedStyle(canvas)
  const ink = (name) => css.getPropertyValue(name)
  const g = canvas.getContext('2d')
  const S = canvas.width / cols
  g.clearRect(0, 0, canvas.width, canvas.height)
  const at = ([lat, lon]) => {
    const [u, v] = project(lat, lon)
    return [u * canvas.width, v * canvas.height]
  }
  g.fillStyle = ink('--muted')
  for (let i = 0; i < cols * rows; i++) {
    if (land[i * 4] > 127) g.fillRect((i % cols) * S + S * 0.15, Math.floor(i / cols) * S + S * 0.15, S * 0.7, S * 0.7)
  }
  g.strokeStyle = ink('--accent')
  g.lineWidth = S * 0.22
  g.setLineDash([S * 0.9, S * 0.7])
  for (const { from, to } of launches(places)) {
    if (!('silo' in from)) continue // orbit does not fit on paper
    const [x0, y0] = at(SILOS[from.silo])
    const [x1, y1] = at(to)
    g.beginPath()
    g.moveTo(x0, y0)
    g.quadraticCurveTo((x0 + x1) / 2, Math.min(y0, y1) - Math.abs(x1 - x0) * 0.22 - S * 4, x1, y1)
    g.stroke()
  }
  g.setLineDash([])
  for (const silo of SILOS) {
    const [x, y] = at(silo)
    g.beginPath()
    g.arc(x, y, S * 1.3, 0, 7)
    g.stroke()
  }
  for (const p of places) {
    const [x, y] = at([p.lat, p.lon])
    const size = (BLOCK[p.precision] ?? BLOCK.country) * S * 1.5
    g.globalAlpha = p.precision === 'city' ? 1 : 0.35
    g.fillStyle = ink('--accent')
    g.fillRect(x - size / 2, y - size / 2, size, size)
    g.globalAlpha = 1
    g.strokeRect(x - size / 2, y - size / 2, size, size)
  }
}

export function GoodVibes() {
  const section = useRef(null)
  const chart = useRef(null)
  useArrival(section)
  const map = useMap(section)
  const places = map?.places ?? []

  useEffect(() => {
    if (map !== null) drawChart(chart.current, map?.places ?? []).catch((err) => console.warn('[vibes] no chart:', err))
  }, [map])

  const status = map === null ? 'Listening' : map === false ? 'Signal lost' : places.length ? placeName(places[0]) : 'Nobody yet'
  return (
    <section id={ID} ref={section} className="vibes" aria-labelledby="vibes-title">
      <div className="wrap">
        <div className="vibes-stage">
          <canvas ref={chart} className="vibes-chart" width="1440" height="568" aria-hidden="true" />
          <div className="vibes-cat" aria-hidden="true" />
          <header className="vibes-head">
            <h2 id="vibes-title" className="section-title">Good vibes</h2>
            <p className="mt-4 max-w-[30ch] text-xl leading-snug">
              Come in through <a href="https://agi.catronin.com/" className="underline decoration-accent decoration-2">agi.catronin.com</a> and the swarm will find you.
            </p>
          </header>
          {/* A cartoon alarm on a loop: decoration, so it is not announced. */}
          <p className="vibes-alert font-display" aria-hidden="true">
            <span>Alert</span>
            <strong>Good Vibes Swarm launched</strong>
          </p>
          <dl className="vibes-data">
            <div><dt>Last {map?.days ?? 30} days</dt><dd>{map ? map.total.toLocaleString('en') : '–'}</dd></div>
            <div><dt>Places</dt><dd>{map ? places.length : '–'}</dd></div>
            <div className="vibes-latest"><dt>Latest signal</dt><dd>{status}</dd></div>
          </dl>
          <ul className="vibes-key" aria-label="Block sizes on the map">
            <li><i style={{ '--n': 1 }} />City</li>
            <li><i style={{ '--n': 2 }} />Region</li>
            <li><i style={{ '--n': 3 }} />Country</li>
          </ul>
        </div>
        {places.length > 1 && (
          <p className="vibes-places">
            <span className="text-muted">Also heard from </span>
            {places.slice(1, 9).map(placeName).join(' / ')}
          </p>
        )}
        <p className="vibes-note text-muted">
          Places are guesses from IP addresses, and the addresses are not kept. Opening agi.catronin.com also notes your browser, device, language, network and the site you came from, for a year.
        </p>
      </div>
    </section>
  )
}
