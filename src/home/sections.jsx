import { useEffect, useRef, useState } from 'react'
import { Pin } from './pin.jsx'
import { mountStudio } from './studio.js'

// Observational captions only — rename or rewrite these in your own words.
// `at` places the print on the 12-column wall (see .wall in home.css).
const PRINTS = [
  { slug: 'bloom-orb', name: 'Bloom', note: 'Thin-film ribbons wrapped around a clear orb.', w: 960, h: 638, at: '1 / span 7' },
  { slug: 'audio-reactive-beach-boys', name: 'Beach Boys', note: 'Visuals that move with a Beach Boys track.', w: 630, h: 720, at: '9 / span 4', drop: 9 },
  { slug: 'coral-reliquary', name: 'Coral reliquary', note: 'A glass dodecahedron holding something that looks alive.', w: 960, h: 598, at: '3 / span 7' },
].map((p) => ({ ...p, poster: `/work/${p.slug}.webp`, src: `/work/${p.slug}.mp4` }))

const trailer = (slug, name, w, h, alt) => ({ name, w, h, alt, poster: `/play/${slug}.webp`, src: `/play/${slug}.mp4` })
const TRAILERS = {
  tumbler: trailer('tumbler', 'Tumbler', 1280, 720, 'Cat Ronin and four friends ride unicycles along a high wire over a mountain lake.'),
  vertigo: trailer('vertigo', 'Vertigo', 720, 1280, 'A robot in a red knitted apron carries flowers along a boardwalk at dusk, neighbours on either side.'),
  mittenmoor: trailer('mittenmoor', 'Mittenmoor', 1280, 720, 'A needle-felted tabby kitten sits on a board of stitched felt tiles among other kittens.'),
}
const MUTIES = [
  { file: 'mutie-lineup', name: 'The line-up', w: 1280, h: 633, alt: 'Character select: Puke Face stands in front of the other seven playable characters in a city garden.' },
  { file: 'mutie-charge', name: 'The charge', w: 1280, h: 720, alt: 'A giant armoured robot strides down a city street behind a swarm of small crab-like machines, with the playable characters leaping and firing powers around it.' },
  { file: 'mutie-flight', name: 'Vesper', w: 1280, h: 1016, alt: 'Vesper, in a long black lace dress, hovers above the city rooftops while a burst of light goes off against a giant robot in the street below.' },
].map((m) => ({ ...m, poster: `/play/${m.file}.webp` }))

// Muted footage that plays only while it is on screen. Reduced-motion and
// data-saver visitors keep the poster; the viewer still plays on request.
function Footage({ item }) {
  const ref = useRef(null)
  useEffect(() => {
    if (!item.src || matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData) return
    const el = ref.current
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? el.play().catch(() => { }) : el.pause()), { threshold: 0.35 })
    io.observe(el)
    return () => io.disconnect()
  }, [item])
  const size = { width: item.w, height: item.h }
  if (!item.src) return <img src={item.poster} alt={item.alt ?? ''} loading="lazy" {...size} />
  return <video ref={ref} src={item.src} poster={item.poster} aria-label={item.alt} muted loop playsInline preload="none" {...size} />
}

// One full-size viewer for prints, stills and trailers: native <dialog>, so focus
// trapping, Escape and the backdrop come from the browser.
function Viewer({ items, index, onMove, onClose }) {
  const ref = useRef(null)
  const item = items[index]
  useEffect(() => {
    // No close() on cleanup: it would fire onClose. Removing the element is enough.
    if (!ref.current.open) ref.current.showModal()
  }, [])
  const step = (d) => onMove((index + d + items.length) % items.length)
  const onKeyDown = (e) => {
    if (items.length < 2 || e.target.tagName === 'VIDEO') return // arrows seek inside a video
    if (e.key === 'ArrowRight') step(1)
    if (e.key === 'ArrowLeft') step(-1)
  }
  return (
    <dialog ref={ref} className="viewer" aria-label={item.name} onClose={onClose} onKeyDown={onKeyDown}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
      {item.src ? (
        <video key={item.src} src={item.src} poster={item.poster} width={item.w} height={item.h} controls autoPlay loop playsInline />
      ) : (
        <img key={item.poster} src={item.poster} alt={item.alt ?? item.name} width={item.w} height={item.h} />
      )}
      <div className="viewer-bar">
        <p><strong className="font-display text-2xl font-bold uppercase leading-none">{item.name}</strong>{item.note && <span>{item.note}</span>}</p>
        <div className="flex gap-2">
          {items.length > 1 && <button type="button" className="pill" onClick={() => step(-1)}>Previous</button>}
          {items.length > 1 && <button type="button" className="pill" onClick={() => step(1)}>Next</button>}
          <button type="button" className="pill" onClick={() => ref.current.close()}>Close</button>
        </div>
      </div>
    </dialog>
  )
}

function useViewer(items) {
  const [index, setIndex] = useState(null)
  return [setIndex, index !== null && <Viewer items={items} index={index} onMove={setIndex} onClose={() => setIndex(null)} />]
}

function Studio() {
  const host = useRef(null)
  useEffect(() => mountStudio(host.current), [])
  return (
    <div className="studio" aria-hidden="true">
      <div className="studio-room" ref={host} />
    </div>
  )
}

export function Orbography({ orbius }) {
  const [open, viewer] = useViewer(PRINTS)
  return (
    <section id="specimens" className="orbography" aria-labelledby="orbography-title">
      <Studio />
      <div className="wrap relative">
        <header data-scene className="sitting">
          <h2 id="orbography-title" className="section-title">Orbography</h2>
          <p className="mt-4 max-w-[30ch] text-xl leading-snug">Studio portraits of orbs. They know they’re being photographed.</p>
        </header>
        <ul className="wall">
          {PRINTS.map((p, i) => (
            <li key={p.slug} data-scene style={{ '--at': p.at, '--drop': `${p.drop ?? 0}rem` }}>
              <button type="button" className="print" onClick={() => open(i)} aria-label={`Open ${p.name}`}>
                <Footage item={p} />
              </button>
              <h3 className="font-display mt-4 text-3xl font-bold uppercase leading-none">{p.name}</h3>
              <p className="mt-1 max-w-[38ch] text-muted">{p.note}</p>
            </li>
          ))}
        </ul>
        {orbius && (
          <p className="wall-end text-lg">
            Every sitter was made in <a href="https://orbius.catronin.com/" className="underline decoration-accent decoration-2">Orbius</a>.
          </p>
        )}
      </div>
      {viewer}
    </section>
  )
}

const Screen = ({ id, onClick }) => (
  <button type="button" className="screen" onClick={onClick} aria-label={`Watch the ${TRAILERS[id].name} trailer with sound`}>
    <Footage item={TRAILERS[id]} />
  </button>
)
const Watch = ({ id, onClick }) => (
  <button type="button" className="pill" onClick={onClick} aria-label={`Watch with sound: ${TRAILERS[id].name}`}>Watch with sound</button>
)
const Unreleased = () => <span className="text-muted">Not public yet</span>
const Name = ({ children }) => <h3 className="game-name font-display">{children}</h3>

export function Lab({ webgl2 }) {
  const reels = Object.values(TRAILERS)
  const [openStill, stills] = useViewer(MUTIES)
  const [openReel, reel] = useViewer(reels)
  const watch = (key) => ({ id: key, onClick: () => openReel(Object.keys(TRAILERS).indexOf(key)) })

  return (
    <section id="lab" className="wrap lab" aria-labelledby="lab-title">
      <header data-scene>
        <h2 id="lab-title" className="section-title">Lab</h2>
        <p className="mt-4 text-xl leading-snug">Mostly games.</p>
      </header>

      <Pin id="tumbler" name="Tumbler">
      <article className="game game--tumbler">
        <Screen {...watch('tumbler')} />
        <div className="game-info">
          <Name>Tumbler</Name>
          <div>
            <p className="text-sm"><strong>0.32.0 Dec 25 2026</strong> - Speedflying courses.</p>
            <p className="mt-3 text-lg text-muted">
              It eats up RAM, like it's a game or something. You might freeze up from OOM error. It's a chill little space, not a lot of game in it yet.
            </p>
            <div className="game-actions">
              {webgl2 ? <a href="https://tumbler.catronin.com/" className="pill pill--go">Play Tumbler</a>
                : <span className="text-muted">Playing needs WebGL 2, and this browser does not offer it.</span>}
              <Watch {...watch('tumbler')} />
              <a href="/labs/clouds/" className="field-note">Field note: Inside the clouds</a>
            </div>
          </div>
        </div>
      </article>
      </Pin>

      <Pin id="vertigo" name="Vertigo">
      <article className="game game--vertigo">
        <div className="game-info">
          <Name>Vertigo</Name>
          <p className="text-lg text-muted">
            A city strung up on cables, with weather. Everyone in it has somewhere to be, and if you stop them and ask, they’ll tell you where.
          </p>
          <div className="game-actions">
            <Watch {...watch('vertigo')} />
            <Unreleased />
            <a href="/labs/scrapbook/" className="field-note">Development Scrapbook</a>
            <a href="/labs/gym/" className="field-note">Field note: Nobody animated this fall</a>
            <a href="/labs/observatory/" className="field-note">Field note: Signal in the crowd</a>
          </div>
        </div>
        <Screen {...watch('vertigo')} />
      </article>
      </Pin>

      <Pin id="mutie" name="Mutie Patooties">
      <article className="game game--mutie">
        <div className="game-info">
          <Name>Mutie Patooties</Name>
          <div>
            <p className="text-lg text-muted">
              Eight people born with powers in a city that breaks. Nobody has been tuned to be fair. One of them is me.
            </p>
            <div className="game-actions">
              {navigator.gpu ? <>
                <a href="https://mutie.catronin.com/" className="pill pill--go">Play Mutie Patooties</a>
                <span className="text-muted">Needs a keyboard and mouse, or a gamepad.</span>
              </> : <span className="text-muted">Playing needs WebGPU, and this browser does not offer it.</span>}
            </div>
          </div>
        </div>
        <div className="mutie-stills">
          {MUTIES.map((m, i) => (
            <button key={m.file} type="button" className="screen" onClick={() => openStill(i)} aria-label={`Open still: ${m.name}`}>
              <Footage item={m} />
            </button>
          ))}
        </div>
      </article>
      </Pin>

      <Pin id="mittenmoor" name="Mittenmoor">
      <article className="game game--mittenmoor">
        <Screen {...watch('mittenmoor')} />
        <div className="game-info">
          <Name>Mittenmoor</Name>
          <p className="text-lg text-muted">
            A board game about settling kittens, for two to four players online. Bots take the empty seats. Watch out for the vacuum.
          </p>
          <div className="game-actions">
            <Watch {...watch('mittenmoor')} />
            <Unreleased />
          </div>
        </div>
      </article>
      </Pin>

      {webgl2 && (
        <Pin id="orbius" name="Orbius">
        <article className="game game--orbius">
          <div className="game-info">
            <Name>Orbius</Name>
            <p className="text-sm"><strong>Nov 22 2026 10:45PM</strong> - There's a completely different mobile version for audio mapped orbs.</p>
            <p className="text-lg text-muted">
              Astra test. Currently slop but can't say I'm not delighted by the 3D artifacts created.
              UX and composition architecture is atrocious but I poke at it every once and awhile.
            </p>
            <div className="game-actions">
              <a href="https://orbius.catronin.com/" className="pill pill--go">Open Orbius</a>
              <span className="text-muted">Not a game. It makes the orbs.</span>
            </div>
          </div>
          <a href="https://orbius.catronin.com/" className="screen" tabIndex={-1} aria-hidden="true">
            <img src="/play/orbius.webp" width="1200" height="630" alt="" loading="lazy" />
          </a>
        </article>
        </Pin>
      )}
      {reel}
      {stills}
    </section>
  )
}
