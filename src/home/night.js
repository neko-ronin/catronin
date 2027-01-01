// The night stage, loaded in the background only on capable browsers.
//   sky:      vgpu fullscreen WGSL effect (WebGPU only; skipped without it)
//   brain:    Orbius's Boltzman brain in dodecahedral glass (brain.js)
//   title:    the hero's "CAT RONIN" as physical letters (hero-text.js)
//   ronin:    Cat Ronin sitting on them (ronin.js, ronin-director.js)
//   vibes:    further down, the Good Vibes hologram (hologram.js), which the brain comes over
//             to project, and him afloat beside it (swim.js)
// All read one lerped scroll clock (progress 0..1) and a lerped pointer.
import * as THREE from 'three/webgpu'
import { createRenderer } from '../enhance.jsx'
import skyShader from './sky.wgsl'
import { createBrain } from './brain.js'
import { loadRonin } from './ronin.js'
import { createDirector } from './ronin-director.js'
import { createHeroText } from './hero-text.js'
import { createHologram, LEAN, RADIUS } from './hologram.js'
import { createFloater } from './swim.js'
import { arrangeLabels, loadMap } from './vibes-geo.js'

const LERP = 0.08 // displayed values chase their targets; the "butter"

// What the glass reflects: the night itself, not a lit room. A dark dome, one
// small warm softbox and a thin ember strip, so facets catch small highlights
// instead of big white panels.
function nightEnvironment() {
  const env = new THREE.Scene()
  env.background = new THREE.Color('#0b0c12')
  const light = (w, h, colour, pos) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: colour, side: THREE.DoubleSide }))
    m.position.set(...pos)
    m.lookAt(0, 0, 0)
    env.add(m)
  }
  light(1.2, 0.8, '#fff4e0', [-3, 4, 3]) // key softbox, above left
  light(4, 0.12, '#e6b25a', [4, -1, 2]) // ember strip, low right
  light(0.5, 2.2, '#9aa6ff', [3, 1, -4]) // cool rim, behind right
  return env
}

// Lerped, eased 0..1 for how far the reader has left the hero.
function smooth(target, shown) {
  shown.away = (shown.away ?? 0) + (target - (shown.away ?? 0)) * LERP
  const x = shown.away
  return x * x * (3 - 2 * x)
}

async function mountSky(el) {
  if (!('gpu' in navigator)) return null
  const { init, effect, surface, clock, frame } = await import('vgpu')
  const gpu = await init({ powerPreference: 'high-performance' })
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'
  el.appendChild(canvas)
  const target = surface(gpu, canvas, { dpr: [1, 1.5] })
  const fx = effect(gpu, skyShader, {
    set: { sky: { time: 0, progress: 0, aspect: 1, center: [0.68, 0.5], pointer: [0, 0] } },
  })
  await fx.compile({ colors: [target.format] }) // off the GPU's main thread, not in the first frame
  const t = clock(gpu)
  return {
    draw(state) {
      fx.set({ sky: { time: t.time, ...state, aspect: canvas.clientWidth / Math.max(1, canvas.clientHeight) } })
      frame(gpu, (f) => f.pass(target, fx)) // surfaces only accept passes inside a frame
    },
    dispose() {
      canvas.remove()
      gpu.dispose()
    },
  }
}

const clamp01 = (x) => Math.min(1, Math.max(0, x))
const easeOutCubic = (x) => 1 - (1 - x) ** 3
const easeOutBack = (x) => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2 // overshoots, settles

// Sitting on the letters, in model units (tools/cat/build_cat.py, "sit" clip).
const SEAT = 0.47 // underside of the hakama thighs above his root
const HIPS_BACK = 0.14 // hips sit this far behind the letters' front edge; knees overhang
const TALL = 1.47 // seat to ear tips
// Phones held upright: he and the title are the hero (home.css has the same query).
const UPRIGHT = matchMedia('(orientation: portrait) and (max-width: 767px)')
const KEY_DIR = new THREE.Vector3(3, 4, 5).normalize()
// Opening, in seconds after the night is switched on. The compass iris (1.5s,
// from the right) reaches the title around 0.9s; the letters rise as it passes,
// then he pops onto them.
const RISE_AT = 0.9
const RISE_FOR = 0.9
const POP_AT = 1.85
const POP_FOR = 0.35

// Startup stages as User Timing measures (DevTools' Timings track): a slow start
// can only be diagnosed from a trace of the visit that was slow.
function stages(prefix) {
  let last = performance.now()
  return (name) => {
    const now = performance.now()
    performance.measure(`${prefix}:${name}`, { start: last, end: now })
    last = now
  }
}

export async function mount(el, onFirstFrame) {
  const step = stages('night')
  // The model is the biggest download: fetch it while everything else is built.
  const roninLoad = loadRonin('/cat/ronin.glb', { fur: 4 }).catch((err) => {
    console.warn('[night] ronin unavailable:', err)
    return null
  })

  let sky = await mountSky(el).catch((err) => {
    console.warn('[night] vgpu sky unavailable, continuing without it:', err)
    return null
  })
  step('sky')

  const layer = document.createElement('div')
  layer.style.cssText = 'position:absolute;inset:0'
  el.appendChild(layer)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100)
  camera.position.z = 7
  camera.updateMatrixWorld()
  const brain = createBrain()
  const { group } = brain
  scene.add(group)
  step('brain')

  // The hero title as physical letters, and Cat Ronin sitting on them. Either can
  // fail on its own (fonts, a missing file) and the rest of the scene carries on.
  const words = [...document.querySelectorAll('.hero-word')]
  const title = await createHeroText(words).catch((err) => {
    console.warn('[night] 3D title unavailable, keeping the HTML one:', err)
    return null
  })
  if (title) {
    scene.add(title.group)
    document.documentElement.dataset.text3d = ''
  }
  step('title')
  const ronin = title && (await roninLoad)
  step('ronin')
  const cast = ronin && createDirector(ronin)
  if (ronin) {
    ronin.object.visible = false
    // Solid parts cast shadows onto the letters; outline hulls and fur shells don't.
    ronin.object.traverse((o) => (o.castShadow = o.isMesh && !/\.(outline|fur\d+)$/.test(o.name)))
    scene.add(ronin.object)
    ronin.play('sit')
  }

  // The hologram further down the page, and where he floats beside it.
  const vibesBox = document.querySelector('.vibes-stage')
  const catBox = document.querySelector('.vibes-cat')
  const holo = vibesBox && (await createHologram().catch((err) => {
    console.warn('[night] hologram unavailable, leaving its section out:', err)
    return null
  }))
  const floater = ronin && createFloater(ronin)
  if (holo) {
    scene.add(holo.object)
    document.documentElement.dataset.holo = ''
  }
  step('hologram')

  scene.add(new THREE.HemisphereLight('#c9c3ff', '#2a2433', 0.9), new THREE.AmbientLight('#8a86a8', 0.4))
  const key = new THREE.DirectionalLight('#ffe2b0', 1)
  key.position.copy(KEY_DIR).multiplyScalar(6)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.bias = -0.0004
  scene.add(key, key.target)

  const target = { progress: 0, pointer: [0, 0] }
  const shown = { progress: 0, pointer: [0, 0] }
  const onScroll = () => {
    const max = document.documentElement.scrollHeight - innerHeight
    target.progress = max > 0 ? scrollY / max : 0
  }
  let moved = false
  const onMove = (e) => {
    target.pointer = [e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5]
    moved = true
  }
  addEventListener('scroll', onScroll, { passive: true })
  addEventListener('pointermove', onMove, { passive: true })
  onScroll()

  // Viewport pixel -> a plane facing the camera; z = 0 is where the letters' front faces are pinned.
  const ray = new THREE.Vector3()
  const toPlane = (px, py, w, h, z = 0) => {
    ray.set((px / w) * 2 - 1, 1 - (py / h) * 2, 0.5).unproject(camera).sub(camera.position).normalize()
    return camera.position.clone().addScaledVector(ray, (z - camera.position.z) / ray.z)
  }
  const pxToWorld = (h) => (2 * camera.position.z * Math.tan((camera.fov * Math.PI) / 360)) / h

  // The key light rides along so its shadow map is spent on him.
  function lightUp(s) {
    key.target.position.copy(ronin.object.position)
    key.position.copy(ronin.object.position).addScaledVector(KEY_DIR, 6)
    key.target.updateMatrixWorld()
    const r = 1.7 * s
    Object.assign(key.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 12 })
    key.shadow.camera.updateProjectionMatrix()
  }

  // The hologram, pinned to its box on the page while any of it is on screen. Returns
  // whether it is, because then he is there and not up on the title.
  const CAT_Z = 1.5 // in front of the table's near rim
  let phase = null
  let willed = false // the brain is at the map, or on its way
  let will // what it is doing there (willAt)
  let posted = 0 // 0 in its corner .. 1 over the table
  const post = { position: new THREE.Vector3(), radius: 1, scale: 1 }
  let afloat = false
  let asked = false

  // Place names (vibes.jsx) follow the tips of their beams. Where each sits beside its tip
  // is settled once per size, not per frame, or they would hop about as the table sways.
  const tip = new THREE.Vector3()
  let arranged = ''
  let named = []
  function label(box, w, h) {
    const names = vibesBox.querySelectorAll('.vibes-labels > li')
    if (!names.length || names.length !== holo.count) return // the page and the scene load the counts separately
    const at = (i) => {
      holo.tip(i, tip).project(camera)
      return [((tip.x + 1) / 2) * w - box.left, ((1 - tip.y) / 2) * h - box.top]
    }
    const key = `${names.length} ${Math.round(box.width)} ${Math.round(box.height)}`
    if (key !== arranged) {
      arranged = key
      const tips = [...names].map((li, i) => {
        const [x, y] = at(i)
        const { offsetWidth, offsetHeight } = li.lastElementChild
        return { x, y, w: offsetWidth, h: offsetHeight, weight: Number(li.dataset.weight) }
      })
      // The key's items, not its box: on phones that box is padded across the whole map.
      const blocked = [...vibesBox.querySelectorAll('.vibes-cat, .vibes-alert, .vibes-data, .vibes-key li')].map((el) => {
        const r = el.getBoundingClientRect()
        return { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height }
      })
      tip.copy(post.position).project(camera)
      const r = post.radius
      blocked.push({ x: ((tip.x + 1) / 2) * w - box.left - r, y: ((1 - tip.y) / 2) * h - box.top - r, w: 2 * r, h: 2 * r })
      const spots = arrangeLabels(tips, box, blocked, box.width < 600 ? 6 : 12)
      named = spots.flatMap((spot, i) => {
        names[i].toggleAttribute('data-off', !spot)
        if (!spot) return []
        // The leader line runs from the tip to the near edge of the name.
        const dx = spot.dx > 0 ? spot.dx - 3 : spot.dx + tips[i].w + 3
        const dy = spot.dy + tips[i].h / 2
        names[i].style.cssText = `--dx:${spot.dx}px;--dy:${spot.dy}px;--long:${Math.hypot(dx, dy)}px;--turn:${Math.atan2(dy, dx)}rad`
        return [[names[i], i]]
      })
    }
    for (const [li, i] of named) {
      const [x, y] = at(i)
      li.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`
    }
  }

  function project(t, dt, w, h) {
    const box = vibesBox.getBoundingClientRect()
    const near = box.width > 0 && box.bottom > -h && box.top < 2 * h
    if (near && !asked) {
      asked = true
      loadMap().then((map) => holo.setPlaces(map.places)).catch((err) => console.warn('[night] no visitor map:', err))
    }
    const inView = box.width > 0 && box.bottom > 0 && box.top < h
    if (inView !== holo.object.visible) {
      holo.object.visible = inView
      if (!inView) {
        holo.reset()
        willed = false
        will = undefined
        phase = null
        delete vibesBox.dataset.phase
      }
    }
    if (!inView) return false
    // It waits for a good part of the table to be on screen, and for the night to have opened.
    const seen = (Math.min(h, box.bottom) - Math.max(0, box.top)) / Math.min(h, box.height)
    if (seen < 0.25) willed = false
    else if (seen > 0.55 && openAt !== null && t - openAt > 1.1) willed = true
    // Seen in perspective, the tilted table comes out about 0.8 as tall as it is wide.
    const s = Math.min(box.width / (2.1 * RADIUS), box.height / (1.78 * RADIUS)) * pxToWorld(h)
    holo.object.position.copy(toPlane(box.left + box.width / 2, box.top + box.height * 0.51, w, h))
    holo.object.scale.setScalar(s)
    // Its post is straight up from the middle of the table, which leans back from us.
    const up = box.width < 600 ? 2.7 : 1.36
    post.position.copy(holo.object.position)
    post.position.y += Math.sin(LEAN) * up * s
    post.position.z += Math.cos(LEAN) * up * s
    post.radius = Math.min(box.height * 0.1, box.width * 0.15)
    post.scale = post.radius * pxToWorld(h) * (1 - post.position.z / camera.position.z)
    const now = holo.tick(t, dt, shown.pointer, willed)
    will = now.will
    if (now.phase !== phase) {
      phase = now.phase
      if (phase) vibesBox.dataset.phase = phase // home.css shows the matching readouts
      else delete vibesBox.dataset.phase
      if (phase !== 'watch') floater?.look(phase === 'bloom' ? 'visitor' : 'map', t)
    }
    if (!phase && willed) floater?.look('brain', t)
    label(box, w, h)
    return true
  }
  function float(t, dt, w, h) {
    if (!afloat) {
      afloat = true
      floater.start(t)
    }
    const box = catBox.getBoundingClientRect()
    const scale = ((box.height * pxToWorld(h)) / 1.9) * (1 - CAT_Z / camera.position.z)
    const { x, y, z } = toPlane(box.left + box.width / 2, box.bottom, w, h, CAT_Z)
    ronin.object.visible = true
    ronin.object.position.set(x, y, z)
    lightUp(scale)
    floater.tick(t, dt, { x, y, z, scale })
  }
  function land() {
    afloat = false
    floater.stop()
    cast.reset()
  }

  // He sits on the "I" of "RONIN", knees over the edge, shins against the face.
  const headScreen = new THREE.Vector3()
  const pointerNdc = { x: 0, y: 0 }
  let seated = false
  function sit(t, dt, since) {
    const edge = title.ledge(1, 'I')
    const cap = title.capHeight(1)
    const s = ((UPRIGHT.matches ? 2.3 : 1.25) * cap) / TALL
    if (UPRIGHT.matches) edge.x += 0.1 * cap // centred in the notch beside "CAT"
    const pop = since < POP_AT ? 0 : easeOutBack(clamp01((since - POP_AT) / POP_FOR))
    if (pop > 0 && !seated) {
      seated = true
      cast.start()
    }
    ronin.object.visible = pop > 0
    ronin.object.scale.setScalar(s * Math.max(pop, 0.001))
    ronin.object.position.set(edge.x, edge.y - SEAT * s, edge.z - HIPS_BACK * s)
    ronin.object.rotation.y = 0.12

    lightUp(s)
    ronin.bone('head').getWorldPosition(headScreen).project(camera)
    pointerNdc.x = target.pointer[0] * 2
    pointerNdc.y = -target.pointer[1] * 2
    cast.tick(t, dt, pointerNdc, headScreen, moved)
    moved = false
    ronin.update(dt)
  }

  let paused = false // paper world: keep the stage warm but draw nothing
  let openAt = null // set on the first frame after the night opens
  let wantOpen = false
  let now = 0
  let pmrem = null
  const handle = await createRenderer(THREE, layer, onFirstFrame, (t, { w, h }) => {
    if (paused) return
    const dt = Math.min(0.1, t - now)
    now = t
    if (wantOpen) {
      openAt = t
      wantOpen = false
    }
    shown.progress += (target.progress - shown.progress) * LERP
    shown.pointer = shown.pointer.map((v, i) => v + (target.pointer[i] - v) * LERP)
    const p = shown.progress

    camera.aspect = w / h
    camera.updateProjectionMatrix()
    const beside = holo ? project(t, dt, w, h) : false

    // Past the hero, the brain shrinks into the top-right corner like a lantern,
    // so it never sits on text. `away` is 0 in the hero and 1 once it has left.
    const away = smooth(Math.min(1, scrollY / innerHeight), shown)
    // Upright phones start it small at the upper left, clear of the cat, and set back
    // so the title scrolls past in front of it (`far` keeps its size on screen).
    const [cx, cy, size] = UPRIGHT.matches ? [0.24, 0.27, 0.8] : [0.68, 0.5, 1]
    const center = [cx + away * (0.92 - cx), cy + away * (0.16 - cy)]
    const halfH = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z
    const z = UPRIGHT.matches ? -1.2 : 0
    const far = 1 - z / camera.position.z
    group.position.set((center[0] - 0.5) * 2 * halfH * camera.aspect, (0.5 - center[1]) * 2 * halfH, z)
    group.position.x *= far
    group.position.y *= far
    group.scale.setScalar(Math.min(1, camera.aspect * 0.75) * (size + away * (0.28 - size)) * far)
    // At the map it leaves that corner for its post, and draws itself in before each surge.
    posted = clamp01(posted + (willed ? dt : -dt) / 1.2)
    const there = posted * posted * (3 - 2 * posted)
    group.position.lerp(post.position, there)
    group.scale.setScalar(group.scale.x + (post.scale - group.scale.x) * there)
    if (will) group.scale.multiplyScalar(1 - 0.09 * will.gather + 0.07 * will.surge)
    group.position.y += there * 0.02 * Math.sin(t * 0.9)
    if (beside) holo.from(group.position)
    group.rotation.set(0.35 + shown.pointer[1] * 0.6 + p * 2.2, t * 0.12 + shown.pointer[0] * 0.8 + p * 3.1, 0)

    // Letters pinned to the DOM title every frame (resizes, scrolling), rising out
    // of the page once the night has opened; then he pops onto them.
    if (title) {
      const since = openAt === null ? -1 : t - openAt
      title.layout((px, py) => toPlane(px, py, w, h), pxToWorld(h), since < 0 ? 0 : easeOutCubic(clamp01((since - RISE_AT) / RISE_FOR)))
    }
    if (ronin && beside) float(t, dt, w, h)
    else if (ronin) {
      if (afloat) land()
      sit(t, dt, openAt === null ? -1 : t - openAt)
    }

    brain.render(t, camera, handle.renderer.domElement.height, shown.pointer[1] * 0.4, will)

    if (ronin) ronin.ink(camera, handle.renderer.domElement.height)
    handle.renderer.render(scene, camera)
    try {
      headScreen.copy(group.position).project(camera)
      sky?.draw({ progress: p, center: [(headScreen.x + 1) / 2, (1 - headScreen.y) / 2], pointer: shown.pointer })
    } catch (err) {
      console.warn('[night] sky failed, dropping it:', err)
      sky.dispose()
      sky = null
    }
    // Dev only (stripped from builds): WebGPU canvases can only be read during the
    // task that drew them, so frame captures for review hook in here.
    if (import.meta.env.DEV && window.__captureNext) {
      const take = window.__captureNext
      window.__captureNext = null
      take([...el.querySelectorAll('canvas')])
    }
  }, async (renderer) => {
    step('renderer')
    renderer.shadowMap.enabled = true
    pmrem = new THREE.PMREMGenerator(renderer)
    scene.environment = pmrem.fromScene(nightEnvironment(), 0.04).texture
    step('environment')
    // Build every shader now, in small async steps, rather than in the first
    // frames: the Ronin's too, which otherwise build the moment he pops on.
    if (ronin) ronin.object.visible = true
    await renderer.compileAsync(scene, camera).catch((err) => console.warn('[night] precompile failed, shaders build on first draw:', err))
    step('compile')
    // compileAsync skips shadow passes and three's own passes (output, mipmaps); one
    // frame on the still-hidden stage builds those. They compile on the GPU process's
    // main thread, stalling every frame until done, so wait them out here: the
    // opening must not start on a stalled compositor. The Orbius draw comes first:
    // its WebGL pipeline builds on first draw too, and the frame's texture upload
    // waits on it, so the same wait covers both.
    brain.warm()
    renderer.render(scene, camera)
    if (ronin) ronin.object.visible = false
    if (holo) holo.object.visible = false
    if (renderer.backend.isWebGPUBackend) await renderer.backend.device.queue.onSubmittedWorkDone()
    step('warm')
  })
  if (import.meta.env.DEV) window.__night = { THREE, scene, camera, title, ronin, holo, brain } // console debugging only

  return {
    backend: handle.backend,
    hasSky: !!sky,
    // Paper hides the stage; night replays the opening: letters rise, he pops on.
    setPaused(v) {
      paused = v
      if (v) {
        openAt = null
        seated = false
        if (ronin) {
          ronin.object.visible = false
          if (afloat) land()
          else cast.reset()
        }
      } else wantOpen = true
    },
    dispose() {
      removeEventListener('scroll', onScroll)
      removeEventListener('pointermove', onMove)
      delete document.documentElement.dataset.text3d
      delete document.documentElement.dataset.holo
      handle.dispose()
      pmrem.dispose()
      brain.dispose()
      ronin?.dispose()
      title?.dispose()
      holo?.dispose()
      sky?.dispose()
      el.replaceChildren()
    },
  }
}
