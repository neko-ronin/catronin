// The big scenes, each with a screen to itself. They drag a little against the scroll as
// they pass through the frame (.pin in home.css), and the rail at the edge of the page shows
// where the reader is among them. Like everything marked data-scene, they ease into place
// when the reader pauses (settle.js).
import { useEffect, useRef, useState } from 'react'
import { mountSettle } from './settle.js'

export const Pin = ({ id, name, children }) => (
  <div id={id} data-scene className="pin" data-name={name}>
    <div className="pin-frame">{children}</div>
  </div>
)

export function Rail() {
  const nav = useRef(null)
  const [stops, setStops] = useState([])
  useEffect(() => setStops([...document.querySelectorAll('.pin')].map((el) => ({ el, id: el.id, name: el.dataset.name }))), [])
  useEffect(mountSettle, [])

  useEffect(() => {
    if (!stops.length) return
    const links = [...nav.current.children]
    const update = () => {
      let on = false
      stops.forEach(({ el }, i) => {
        const { top, height } = el.getBoundingClientRect()
        links[i].hidden = !height // the map is not there on paper
        if (!height) return
        const p = (innerHeight / 2 - top) / height // half full when the scene is in frame
        links[i].style.setProperty('--p', Math.min(1, Math.max(0, p)))
        const here = p > 0 && p < 1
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
