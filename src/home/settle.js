// Wherever the reader pauses, the nearest scene ([data-scene]) is drawn into frame, as if on
// a soft spring. There is no spot on the page where nothing pulls, so everything worth
// reading has to be in a scene. It only ever acts in a pause: any input ends it on the spot.
const BREATHER = 220 // ms without input that count as a pause
const STIFF = 4 // rad/s. Lower is gentler and slower

// A critically damped spring let go from rest: cushioned at the end, never overshoots.
export const spring = (from, t) => from * (1 + STIFF * t) * Math.exp(-STIFF * t)

// Which scene to go to, from `off` px past the nearest one. The first push out of a scene is
// drawn back; a second push the same way is meant, and goes on to the next scene. Without
// that, someone scrolling in small steps (arrow keys, a wheel's notches) could never leave.
// `was` is the scene they were last drawn to, and the side they were last drawn back from.
export function choose(scenes, near, off, was) {
  const side = Math.abs(off) < 0.5 ? 0 : Math.sign(off)
  if (was.at !== near) return { to: near, was: { at: near, side: 0 } }
  if (!side) return { to: near, was } // at rest: still remembers the last push
  if (was.side !== side) return { to: near, was: { at: near, side } }
  return { to: scenes[scenes.indexOf(near) + side] ?? near, was }
}

// How far the page is scrolled past having this scene in frame: centred if it fits on the
// screen, and anywhere within it if it does not. The first scene takes in the page's header.
function offset(el, first) {
  const box = el.firstElementChild?.matches('.pin-frame') ? el.firstElementChild : el
  // A .pin has spare height for the drag (home.css), half of it used when it is in frame.
  let top = scrollY + el.getBoundingClientRect().top + (el.offsetHeight - box.offsetHeight) / 2
  let height = box.offsetHeight
  if (first) {
    height += top
    top = 0
  }
  const room = innerHeight - height
  const end = document.documentElement.scrollHeight - innerHeight
  const clamp = (y) => Math.min(end, Math.max(0, y))
  const from = clamp(top - Math.max(0, room / 2))
  const to = clamp(top - Math.min(room, room / 2))
  return scrollY - Math.min(to, Math.max(from, scrollY))
}

export function mountSettle() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const all = [...document.querySelectorAll('[data-scene]')]
  const off = (el) => offset(el, el === all[0])
  let timer = 0
  let raf = 0
  let held = false // a finger or button is down
  let tabbed = false // the last thing they did was move the focus
  let was = { at: null, side: 0 }

  const wait = () => {
    cancelAnimationFrame(raf)
    raf = 0
    clearTimeout(timer)
    timer = setTimeout(rest, BREATHER)
  }
  function rest() {
    if (held) return
    const scenes = all.filter((el) => el.offsetHeight) // the map is not there on paper
    const nearest = scenes.reduce((a, b) => (Math.abs(off(b)) < Math.abs(off(a)) ? b : a))
    const focused = tabbed && document.activeElement.closest('[data-scene]')
    const next = focused ? { to: focused, was: { at: focused, side: 0 } } : choose(scenes, nearest, off(nearest), was)
    was = next.was
    const { to } = next
    const from = off(to)
    if (Math.abs(from) < 0.5) return
    let t = 0
    let before = performance.now()
    let put = scrollY // where the last frame left the page
    const step = (now) => {
      // Something else scrolled (the scrollbar, find in page), or the scene went away.
      if (Math.abs(scrollY - put) > 2 || !to.offsetHeight) return wait()
      t += Math.min(0.05, Math.max(0, now - before) / 1000) // a stall slows it, never makes it jump
      before = now
      const left = spring(from, t)
      const done = Math.abs(left) < 0.5
      // Measured afresh each frame: the page can grow above it while it moves.
      scrollTo({ top: scrollY - off(to) + (done ? 0 : left), behavior: 'instant' })
      put = scrollY
      raf = done ? 0 : requestAnimationFrame(step)
      if (done && was.at !== to) was = { at: to, side: 0 }
    }
    raf = requestAnimationFrame(step)
  }

  const down = () => {
    held = true
    tabbed = false
    wait()
  }
  const up = () => {
    held = false
    wait()
  }
  const listeners = {
    scroll: () => raf || wait(),
    resize: wait,
    wheel: () => {
      tabbed = false
      wait()
    },
    keydown: (e) => {
      tabbed = e.key === 'Tab'
      wait()
    },
    pointerdown: down,
    touchstart: down,
    pointerup: up,
    touchend: up,
    touchcancel: up,
    // A drag or a context menu can swallow the mouse's pointerup.
    pointermove: (e) => held && e.pointerType === 'mouse' && !e.buttons && up(),
  }
  for (const type in listeners) addEventListener(type, listeners[type], { passive: true })
  const grown = new ResizeObserver(listeners.scroll) // night and paper are different heights
  grown.observe(document.body)
  return () => {
    grown.disconnect()
    clearTimeout(timer)
    cancelAnimationFrame(raf)
    for (const type in listeners) removeEventListener(type, listeners[type])
  }
}
