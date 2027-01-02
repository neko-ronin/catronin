// The Good Vibes map's place on the page: the hologram is drawn behind this box
// (hologram.js) and these are its readouts. Night only: home.css hides the section on
// paper and wherever the 3D scene cannot run.
import { useEffect, useRef, useState } from 'react'
import { Pin } from './pin.jsx'
import { loadMap, placeName, shortName, tagOf } from './vibes-geo.js'

const fullName = (p) => placeName(p) + (tagOf(p) && ` (${tagOf(p)})`)
const ID = 'good-vibes' // worker/agi.js redirects to this

// Arriving from agi.catronin.com: the section only appears once the night has loaded, and
// fonts and the night's taller phone title still move it after that. Go to it when it
// comes, and hold it in place until the reader takes over.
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
    const timer = setTimeout(release, 30_000) // long enough for the night to load on a slow phone
    settle.observe(document.body)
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

export function GoodVibes() {
  const section = useRef(null)
  useArrival(section)
  const map = useMap(section)
  const places = map?.places ?? []

  const status = map === null ? 'Listening' : map === false ? 'Signal lost' : places.length ? fullName(places[0]) : 'Nobody yet'
  return (
    <section id={ID} ref={section} className="vibes" aria-label="Good Vibes map">
      <div className="wrap">
        <Pin id="vibes-map" name="Good Vibes">
        <div className="vibes-stage">
          <div className="vibes-cat" aria-hidden="true" />
          {/* Pinned to the beams by night.js, which drops data-off from those it has room for,
              heaviest first: servers only get what the others leave.
              Screen readers get the places from the list below instead. */}
          <ul className="vibes-labels" aria-hidden="true">
            {places.map((p) => (
              <li key={`${p.country}/${p.region}/${p.city}`} data-weight={tagOf(p) === 'server' ? p.visits / 1e6 : p.visits} data-off=""><i /><span>{shortName(p)}{tagOf(p) && <b className={tagOf(p)}>{tagOf(p)}</b>}</span></li>
            ))}
          </ul>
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
        </Pin>
        <div data-scene>
          {places.length > 1 && (
            <p className="vibes-places">
              <span className="text-muted">Also heard from </span>
              {places.slice(1, 9).map(fullName).join(' / ')}
            </p>
          )}
          <p className="vibes-note text-muted">
            Places and tags are guesses from IP addresses, and the addresses are not kept. Opening agi.catronin.com also notes your browser, device, language, network and the site you came from, for a year.
          </p>
        </div>
      </div>
    </section>
  )
}
