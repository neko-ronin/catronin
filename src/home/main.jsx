import { StrictMode, useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { canEnhance, hasWebGL2, whenIdle } from '../enhance.jsx'
import { Lab, Orbography } from './sections.jsx'
import { GoodVibes } from './vibes.jsx'
import { Rail } from './pin.jsx'
import './home.css'
import '../tumbler-gate.js'

// The companion's compass in the hero illustration: the night opens from here.
const COMPASS = { x: 0.685, y: 0.64 }

// `commit` is the React side of the switch (the toggle's label). It runs inside the
// transition, so the old snapshot still shows the old label.
function setWorld(next, origin, commit) {
  const root = document.documentElement
  if (origin) {
    root.style.setProperty('--iris-x', `${origin[0]}px`)
    root.style.setProperty('--iris-y', `${origin[1]}px`)
  }
  if (!document.startViewTransition) {
    root.dataset.world = next // CSS colour transitions carry the change instead
    return commit()
  }
  const vt = document.startViewTransition(() => {
    root.dataset.world = next
    flushSync(commit)
  })
  vt.ready.catch(() => { }) // skipped (e.g. a hidden tab): the switch itself still ran
}

function useNight(artRef) {
  const stage = useRef(null)
  const [live, setLive] = useState(null) // { backend, hasSky, setPaused }
  const [world, setWorldState] = useState('paper')

  const go = useCallback(
    (next) => {
      const r = artRef.current?.getBoundingClientRect()
      const origin = r && r.bottom > 0 ? [r.left + r.width * COMPASS.x, r.top + r.height * COMPASS.y] : [innerWidth / 2, innerHeight / 2]
      live?.setPaused(next === 'paper')
      setWorld(next, origin, () => setWorldState(next))
    },
    [artRef, live],
  )

  useEffect(() => {
    if (!canEnhance()) return
    let cancelled = false
    let night
    whenIdle(async () => {
      try {
        const { mount } = await import('./night.js')
        if (cancelled) return
        night = await mount(stage.current, () => {
          if (cancelled) return
          setLive(night)
        })
        if (cancelled) night.dispose()
      } catch (err) {
        console.warn('[night] staying on paper:', err)
      }
    })
    return () => {
      cancelled = true
      night?.dispose()
    }
  }, [])

  // First frame is on screen: open the night once, from the compass.
  const opened = useRef(false)
  useEffect(() => {
    if (live && !opened.current) {
      opened.current = true
      go('night')
    }
  }, [live, go])

  return { stage, live, world, go }
}

function App() {
  const art = useRef(null)
  const { stage, live, world, go } = useNight(art)
  const [capable] = useState(canEnhance)
  // A lab that cannot run here is not linked.
  const [webgl2] = useState(hasWebGL2)

  return (
    <>
      <div ref={stage} className="stage" aria-hidden="true" />
      <a href="#specimens" className="skip">Skip to specimens</a>

      <header className="wrap relative z-10 flex items-center justify-between py-6">
        <a href="/" className="font-display text-xl font-bold uppercase tracking-wide no-underline">Cat Ronin</a>
        <nav className="flex items-center gap-6">
          <a href="#specimens" className="hidden sm:inline">Specimens</a>
          {webgl2 && <a href="https://orbius.catronin.com/" className="hidden sm:inline">Orbius</a>}
          {webgl2 && <a href="https://tumbler.catronin.com/" className="hidden sm:inline">Tumbler</a>}
          <a href="#lab">Lab</a>
          {/* Laid out from the start and shown once the night is live: arriving
              later, it made the header taller and pushed the page down. */}
          {capable && (
            <button type="button" className={`world-toggle ${live ? '' : 'invisible'}`} onClick={() => go(world === 'night' ? 'paper' : 'night')}>
              {world === 'night' ? 'Back to paper' : 'Light it up'}
            </button>
          )}
        </nav>
      </header>

      <main className="relative z-10">
        <section data-scene className="hero wrap grid min-h-[calc(100svh-88px)] items-center gap-8 pb-16 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h1 className="hero-title font-display text-[clamp(5rem,15vw,13.5rem)] font-black uppercase leading-[0.8] tracking-[-0.01em]">
              {/* Each word is rebuilt as physical letters in the night scene
                  (hero-text.js), measured from these boxes; the probe marks the baseline. */}
              <span className="hero-word inline-block">Cat<span className="baseline-probe" /></span>
              <br />
              <span className="hero-word inline-block">Ronin<span className="baseline-probe" /></span>
            </h1>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <p className="max-w-[38ch] text-xl leading-snug">
                Killswitch guy on perma PTO
              </p>
              <a
                href="https://ko-fi.com/cat_ronin"
                target="_blank"
                rel="noopener noreferrer"
                title="Support Cat Ronin on Ko-fi"
                className="inline-flex shrink-0 rounded-md bg-white p-1 no-underline transition-transform hover:-translate-y-0.5"
              >
                <img src="/ko-fi-cup.png" width="161" height="130" className="h-7 w-auto"
                  alt="Support Cat Ronin on Ko-fi" />
              </a>
            </div>
          </div>
          <figure ref={art} className="hero-art m-0 lg:col-span-7">
            <div className="photo-frame photo-frame--hero">
              <img src="/art/ronin-and-companion.webp" width="1920" height="1280" fetchPriority="high"
                alt="Cat Ronin, a one-eyed grey tabby in a mustard beanie and red plaid shirt, greets a fluffy white companion holding a brass compass and an old field book." />
            </div>
            <figcaption className="night-only text-sm text-muted">
              The Boltzmann Brain wakes, from the Orbius light lab, rendered live with {live?.backend}{live?.hasSky ? ' and vgpu' : ''}.
            </figcaption>
          </figure>
        </section>

        <Orbography orbius={webgl2} />
        <GoodVibes />
        <Lab webgl2={webgl2} />
      </main>
      <Rail />

      <footer data-scene className="wrap relative z-10 flex flex-wrap justify-between gap-3 py-10 text-sm text-muted">
        <span>catronin.com</span>
        <span>[React, three.js]  served from Cloudflare</span>
      </footer>
    </>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
