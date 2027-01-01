// Sections that lock to the screen for a stretch of scrolling, and the rail at the edge of
// the page that shows how much of each is left. The locking is position: sticky (.pin in
// home.css); this only measures it.
import { useEffect, useRef, useState } from 'react'

export const Pin = ({ id, name, children }) => (
  <div id={id} className="pin" data-name={name}>
    <div className="pin-frame">{children}</div>
  </div>
)

export function Rail() {
  const nav = useRef(null)
  const [stops, setStops] = useState([])
  useEffect(() => setStops([...document.querySelectorAll('.pin')].map((el) => ({ el, id: el.id, name: el.dataset.name }))), [])

  useEffect(() => {
    if (!stops.length) return
    const links = [...nav.current.children]
    const update = () => {
      let on = false
      stops.forEach(({ el }, i) => {
        const { top, bottom, height } = el.getBoundingClientRect()
        // Nothing to hold: too small a screen, reduced motion, or the map on paper.
        const hold = height - el.firstElementChild.offsetHeight
        links[i].hidden = hold < 1
        if (hold < 1) return
        links[i].style.setProperty('--p', Math.min(1, Math.max(0, -top / hold)))
        const here = top < innerHeight / 2 && bottom > innerHeight / 2
        links[i].setAttribute('aria-current', here)
        on ||= here
      })
      nav.current.toggleAttribute('data-on', on)
    }
    const resized = new ResizeObserver(update) // the night opening makes the page taller
    resized.observe(document.body)
    addEventListener('scroll', update, { passive: true })
    addEventListener('resize', update)
    return () => {
      resized.disconnect()
      removeEventListener('scroll', update)
      removeEventListener('resize', update)
    }
  }, [stops])

  return (
    <nav ref={nav} className="rail" aria-label="Scenes">
      {stops.map((s) => <a key={s.id} href={`#${s.id}`}><span>{s.name}</span></a>)}
    </nav>
  )
}
