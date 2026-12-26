// The Orbography backdrop: a cat photographer shooting portraits of sentient orbs,
// told in pencil lines and soft shadows. One list of shapes is drawn twice:
//   shadow: filled, projected away from a lamp onto the wall (tiny canvas, blurred by CSS)
//   ink:    stroked with a wobble that changes every tick, like hand-drawn animation
// Units: x to the right, y up from the floor, about 15 wide on a desktop.

const FPS = 12
const CYCLE = 7 // seconds per portrait: pose, direct, crouch, flash
const FLASH_AT = 5

const clamp01 = (x) => Math.min(1, Math.max(0, x))
const smooth = (a, b, x) => { const u = clamp01((x - a) / (b - a)); return u * u * (3 - 2 * u) }
const between = (a, b, c, d, x) => smooth(a, b, x) * (1 - smooth(c, d, x))
const backOut = (u) => 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2
const mix = (a, b, u) => (Array.isArray(a) ? a.map((v, i) => mix(v, b[i], u)) : a + (b - a) * u)
const noise = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return (s - Math.floor(s)) * 2 - 1 }

// The model's poses. Joints are [elbow x, y, hand x, y] from the orb's centre, in radii.
const POSES = [
  { tilt: -0.12, squash: 1, armL: [-1.55, -0.1, -0.92, -0.5], armR: [1.45, 0.7, 1.15, 1.55], legs: 0.5 }, // hand on hip, wave
  { tilt: 0.24, squash: 0.95, armL: [-1.5, 0.75, -0.5, 1.25], armR: [1.5, 0.75, 0.5, 1.25], legs: -0.5 }, // hands behind head
  { tilt: -0.28, squash: 1.04, armL: [-1.35, -0.75, -0.5, -0.6], armR: [1.6, 0.35, 2.15, 1.0], legs: 0.9 }, // the reach
  { tilt: 0.1, squash: 0.92, armL: [-1.5, -0.1, -0.92, -0.5], armR: [1.5, -0.1, 0.92, -0.5], legs: 0 }, // power stance
]

const ellipse = (cx, cy, rx, ry = rx, rot = 0, n = 22, from = 0, to = Math.PI * 2) =>
  Array.from({ length: n }, (_, i) => {
    const a = from + ((to - from) * i) / (to - from >= 6.28 ? n : n - 1)
    const x = Math.cos(a) * rx
    const y = Math.sin(a) * ry
    return [cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]
  })

// A bent limb with thickness: a quadratic from a to c, pulled towards b.
function limb(a, b, c, w0, w1 = w0) {
  const left = []
  const right = []
  for (let i = 0; i <= 7; i++) {
    const u = i / 7
    const at = (k) => (1 - u) ** 2 * a[k] + 2 * u * (1 - u) * b[k] + u * u * c[k]
    const d = (k) => 2 * (1 - u) * (b[k] - a[k]) + 2 * u * (c[k] - b[k])
    const len = Math.hypot(d(0), d(1)) || 1
    const w = mix(w0, w1, u) / 2
    left.push([at(0) - (d(1) / len) * w, at(1) + (d(0) / len) * w])
    right.unshift([at(0) + (d(1) / len) * w, at(1) - (d(0) / len) * w])
  }
  return [...left, ...right]
}

function scene(t, W, look) {
  const out = []
  const solid = (pts) => out.push({ pts, closed: true, shadow: true })
  const wire = (pts, w = 0.07) => out.push({ pts, w, shadow: true, sharp: true })
  const mark = (pts, o) => out.push({ pts, ...o }) // pencil only, casts nothing

  const n = Math.floor(t / CYCLE)
  const u = t - n * CYCLE
  const settle = backOut(clamp01(u / 0.75))
  const from = POSES[(n + POSES.length - 1) % POSES.length]
  const to = POSES[n % POSES.length]
  const pose = Object.fromEntries(Object.keys(to).map((k) => [k, mix(from[k], to[k], settle)]))
  const direct = between(1, 1.5, 3.2, 3.7, u)
  const crouch = between(3.6, 4.4, 5.5, 6.2, u)
  const flash = u < FLASH_AT ? 0 : Math.exp((FLASH_AT - u) * 4)
  const roomy = W > 11

  // ── The photographer: a cat in a beanie, behind a camera on a tripod ──
  const x = roomy ? W * 0.15 : 1.05
  const cam = [x + 1.75, 3.05]
  const hx = x + 0.1 + crouch * 0.5
  const hy = 3.75 - crouch * 0.55
  const sway = Math.sin(t * 1.7)
  solid(limb([x - 0.4, 1.25], [x - 1.7 - sway * 0.2, 0.5], [x - 1.55 + sway * 0.35, 2.15 + sway * 0.2], 0.3, 0.2)) // tail
  solid(limb([x - 0.25, 1.5], [x - 0.5 - crouch * 0.3, 0.9], [x - 0.35, 0], 0.55, 0.36))
  solid(limb([x + 0.25, 1.5], [x + 0.5 + crouch * 0.4, 0.9], [x + 0.35, 0], 0.55, 0.36))
  solid([[x - 0.62, 1.4], [x - 0.6, 2.3], [hx - 0.42, hy - 0.62], [hx + 0.38, hy - 0.62], [x + 0.6, 2.3], [x + 0.6, 1.4], [x, 1.2]])
  solid(ellipse(hx, hy, 0.74, 0.62))
  solid([[hx - 0.66, hy + 0.25], [hx - 0.62, hy + 1.02], [hx - 0.16, hy + 0.56]])
  solid([[hx + 0.12, hy + 0.56], [hx + 0.56, hy + 1.04], [hx + 0.66, hy + 0.25]])
  solid([...ellipse(hx, hy + 0.24, 0.68, 0.58, 0, 12, 0, Math.PI), [hx, hy + 0.2]]) // beanie
  mark(ellipse(hx + 0.34, hy + 0.06, 0.07, 0.1, 0, 8), { closed: true, fill: true }) // the one good eye
  mark([[hx + 0.35, hy - 0.12], [hx + 0.85, hy - 0.06], [hx + 1.1, hy + 0.02]])
  mark([[hx + 0.35, hy - 0.2], [hx + 0.85, hy - 0.24], [hx + 1.08, hy - 0.3]])
  for (const k of [0.2, 0.45, 0.7]) mark([[x - 0.52, 1.5 + k], [x, 1.42 + k], [x + 0.52, 1.5 + k]]) // plaid
  const beat = Math.sin(t * 7) * 0.22 * direct
  const paw = mix([cam[0] - 0.35, cam[1] - 0.1], [x + 1.35 + beat, 4.95], direct)
  solid(limb([hx + 0.25, hy - 0.8], mix([x + 0.9, 2.2], [x + 1.45, 3.4], direct), paw, 0.34, 0.26))
  solid(ellipse(paw[0], paw[1], 0.19))

  // Camera, lens, flashgun, tripod.
  solid([[cam[0] - 0.42, cam[1] - 0.3], [cam[0] - 0.42, cam[1] + 0.32], [cam[0] + 0.42, cam[1] + 0.32], [cam[0] + 0.42, cam[1] - 0.3]])
  solid([[cam[0] + 0.42, cam[1] - 0.2], [cam[0] + 0.42, cam[1] + 0.22], [cam[0] + 0.95, cam[1] + 0.3], [cam[0] + 0.95, cam[1] - 0.28]])
  solid([[cam[0] - 0.12, cam[1] + 0.32], [cam[0] - 0.16, cam[1] + 0.78], [cam[0] + 0.4, cam[1] + 0.86], [cam[0] + 0.3, cam[1] + 0.32]])
  for (const dx of [-0.85, 0.05, 0.85]) wire([[cam[0], cam[1] - 0.3], [cam[0] + dx, 0]], 0.09)
  if (flash > 0.25)
    for (let i = 0; i < 9; i++) {
      const a = -1.1 + i * 0.28
      mark([[cam[0] + 0.5 + Math.cos(a) * 0.4, cam[1] + 0.6 + Math.sin(a) * 0.4], [cam[0] + 0.5 + Math.cos(a) * (0.9 + (i % 2) * 0.4), cam[1] + 0.6 + Math.sin(a) * (0.9 + (i % 2) * 0.4)]], { sharp: true })
    }

  // ── The set: seamless paper on a roll, a softbox on a boom ──
  const m = roomy ? W * 0.7 : W * 0.74
  const half = roomy ? 3 : 2.1
  mark([[m - half, 7.6], [m - half, 2.6], [m - half - 0.25, 1], [m - half - 1.1, -0.5]])
  mark([[m + half, 7.6], [m + half, 2.6], [m + half + 0.25, 1], [m + half + 1.1, -0.5]])
  mark([[m - half - 0.3, 7.65], [m + half + 0.3, 7.6]], { sharp: true })
  const bx = m - 1.9
  wire([[m + half + 0.8, 0], [m + half + 0.6, 6.9]], 0.09)
  wire([[m + half + 1.1, 6.4], [bx + 0.4, 7.3]], 0.08)
  const box = [[bx - 0.75, 6.2], [bx - 0.35, 7.5], [bx + 0.75, 7.1], [bx + 0.75, 5.55]]
  solid(box)
  mark([box[0], box[2]], { sharp: true })
  mark([box[1], box[3]], { sharp: true })

  // ── The sitters ──
  const eye = (cx, cy, r, tilt, blinkSeed, aim) => {
    const blink = (t + blinkSeed) % 3.7 < 0.17 ? 0.12 : 1
    const ex = cx + Math.sin(tilt) * r * -0.15 + aim[0] * r * 0.24
    const ey = cy + r * 0.12 + aim[1] * r * 0.18
    mark(ellipse(ex, ey, r * 0.32, r * 0.24 * blink, tilt, 16), { closed: true })
    if (blink === 1) mark(ellipse(ex + aim[0] * r * 0.13, ey + aim[1] * r * 0.08, r * 0.11, r * 0.13, 0, 10), { closed: true, fill: true })
  }
  const glass = (cx, cy, r, tilt, squash, turn) => {
    solid(ellipse(cx, cy, r / Math.sqrt(squash), r * squash, tilt, 30))
    mark(ellipse(cx, cy, r * 0.84, r * 0.84, tilt, 9, 2.1, 2.9)) // the highlight
    for (let i = 0; i < 3; i++) mark(ellipse(cx, cy - r * 0.05, r * 0.74, r * (0.2 + i * 0.2), turn + i * 0.5, 12, 3.5, 5.9)) // what is inside
  }
  // Everyone watches the visitor's pointer until it is time to face the camera.
  const facing = crouch
  const aimFrom = (cx, cy) => {
    const toCam = [-0.95, -0.15]
    if (!look) return toCam
    const d = [look[0] - cx, look[1] - cy]
    const len = Math.max(1.5, Math.hypot(...d))
    return mix([d[0] / len, d[1] / len], toCam, facing)
  }

  const r = roomy ? 1.2 : 0.95
  const hop = Math.abs(Math.sin(clamp01(u / 0.75) * Math.PI)) * 0.55
  const cy = 1.95 + r * 0.95 + hop + Math.sin(t * 2) * 0.03
  solid(ellipse(m, 1.9, 0.85, 0.16))
  for (const dx of [-0.75, 0, 0.75]) wire([[m + dx * 0.55, 1.85], [m + dx, 0]], 0.09)
  const joint = (a) => [[m + a[0] * r, cy + a[1] * r], [m + a[2] * r, cy + a[3] * r]]
  const [eL, hL] = joint(pose.armL)
  const [eR, hR] = joint(pose.armR)
  for (const s of [-1, 1]) {
    const foot = [m + s * 0.38 + pose.legs * 0.9, 0.75 + hop + (s > 0 ? Math.abs(pose.legs) * 0.35 : 0)]
    solid(limb([m + s * 0.35, cy - r * 0.85], [m + s * 0.5 + pose.legs * 1.3, cy - r * 1.05], foot, 0.15, 0.12))
    solid(ellipse(foot[0] + 0.1, foot[1], 0.22, 0.11))
  }
  glass(m, cy, r, pose.tilt, pose.squash, t * 0.25)
  solid(limb([m - r * 0.9, cy], eL, hL, 0.14, 0.11))
  solid(limb([m + r * 0.9, cy], eR, hR, 0.14, 0.11))
  eye(m, cy, r, pose.tilt, 0, aimFrom(m, cy))

  if (roomy) {
    // The assistant, holding a reflector, and the next model, warming up on a crate.
    const ax = m - 3.6
    const ay = 0.62 + Math.abs(Math.sin(t * 1.3)) * 0.08
    solid(limb([ax + 0.4, ay + 0.3], [ax + 0.9, ay + 0.7], [ax + 0.75, ay + 1.3], 0.13, 0.1))
    solid(ellipse(ax + 0.85, ay + 2.05, 0.5, 0.95, -0.25 + Math.sin(t * 0.9) * 0.08))
    glass(ax, ay, 0.6, 0.1, 1, -t * 0.3)
    eye(ax, ay, 0.6, 0.1, 1.4, aimFrom(ax, ay))
    const qx = m + 2.6
    const bounce = Math.abs(Math.sin(t * 2.4)) * 0.3
    solid([[qx - 0.7, 0], [qx - 0.7, 1.15], [qx + 0.7, 1.15], [qx + 0.7, 0]])
    glass(qx, 1.88 + bounce, 0.72, Math.sin(t * 1.2) * 0.25, 1 + (bounce - 0.15) * 0.25, t * 0.5)
    eye(qx, 1.88 + bounce, 0.72, 0, 2.3, aimFrom(qx, 1.9))
  }
  mark([[-1, 0.02], [W * 0.35, -0.03], [m - half - 0.7, 0.02]]) // floor
  mark([[cam[0], 0.05], [cam[0] + 1.2, -0.45], [cam[0] + 2.4, -0.2], [cam[0] + 3.2, -0.6], [m, -0.55]]) // cable

  // The lamp hangs high on the left; for one instant the flashgun is brighter.
  const key = [W * 0.32 + Math.sin(t * 0.35) * 0.8, 4.2 + Math.sin(t * 0.27) * 0.4]
  return { shapes: out, flash, lamp: mix(key, [cam[0] + 0.3, cam[1] + 0.2], flash), throwK: mix(1.32, 1.62, flash) }
}

// Closed or open curve through the midpoints of `pts`; `sharp` keeps the corners.
function trace(ctx, pts, closed, sharp) {
  ctx.beginPath()
  if (sharp || pts.length < 3) {
    pts.forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo'](px, py))
    return
  }
  const N = pts.length
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  // Four-cornered things keep crisp corners.
  if (closed && N <= 4) {
    pts.forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo'](px, py))
    ctx.closePath()
    return
  }
  ctx.moveTo(...(closed ? mid(pts[N - 1], pts[0]) : pts[0]))
  for (let i = closed ? 0 : 1; i < (closed ? N : N - 1); i++) {
    const next = pts[(i + 1) % N]
    ctx.quadraticCurveTo(...pts[i], ...(closed || i < N - 2 ? mid(pts[i], next) : next))
  }
  if (closed) ctx.closePath()
}

export function mountStudio(host) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const [shade, ink] = ['studio-shade', 'studio-ink'].map((c) => {
    const el = document.createElement('canvas')
    el.className = c
    host.append(el)
    return el
  })
  const burst = document.createElement('div')
  burst.className = 'studio-flash'
  host.append(burst)
  const sctx = shade.getContext('2d')
  const ictx = ink.getContext('2d')
  const DPR = Math.min(devicePixelRatio, 1.5)
  let pointer = null

  function draw(t) {
    const w = host.clientWidth
    const h = host.clientHeight
    if (!w || !h) return
    const s = w < 760 ? w / 8.6 : Math.min(w / 14, h / 9.2)
    const W = w / s
    const floor = h * 0.88
    const look = pointer && [pointer[0] / s, (floor - pointer[1]) / s]
    const { shapes, flash, lamp, throwK } = scene(t, W, look)
    const tick = Math.floor(t * 8) // lines are redrawn 8 times a second

    const fit = (canvas, ctx, k) => {
      const [cw, ch] = [Math.round(w * k), Math.round(h * k)]
      if (canvas.width !== cw || canvas.height !== ch) Object.assign(canvas, { width: cw, height: ch })
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, cw, ch)
      ctx.setTransform(s * k, 0, 0, -s * k, 0, floor * k)
      ctx.lineCap = ctx.lineJoin = 'round'
    }

    fit(shade, sctx, 0.2)
    sctx.fillStyle = sctx.strokeStyle = getComputedStyle(shade).color
    const cast = ([px, py]) => [lamp[0] + (px - lamp[0]) * throwK, lamp[1] + (py - lamp[1]) * throwK]
    for (const q of shapes) {
      if (!q.shadow) continue
      trace(sctx, q.pts.map(cast), q.closed, q.sharp)
      if (q.closed) sctx.fill()
      else {
        sctx.lineWidth = q.w * throwK
        sctx.stroke()
      }
    }

    fit(ink, ictx, DPR)
    ictx.fillStyle = ictx.strokeStyle = getComputedStyle(ink).color
    ictx.lineWidth = 1.3 / s
    shapes.forEach((q, i) => {
      if (q.closed && !q.fill) { // solid things hide the lines behind them
        trace(ictx, q.pts, true, q.sharp)
        ictx.globalCompositeOperation = 'destination-out'
        ictx.fill()
        ictx.globalCompositeOperation = 'source-over'
      }
      for (let pass = 0; pass < (q.fill ? 1 : 2); pass++) {
        const seed = i * 53 + pass * 977 + (still ? 0 : tick % 5) * 311
        const amp = 0.022 + pass * 0.02
        trace(ictx, q.pts.map(([px, py], j) => [px + noise(seed + j) * amp, py + noise(seed + j + 0.5) * amp]), q.closed, q.sharp)
        ictx.globalAlpha = pass ? 0.45 : 1
        q.fill ? ictx.fill() : ictx.stroke()
      }
    })
    ictx.globalAlpha = 1
    burst.style.opacity = flash.toFixed(3)
    // Once prints hang in front of the room, the pencil steps back so captions stay clear.
    const past = clamp01(-host.parentElement.getBoundingClientRect().top / h)
    ink.style.opacity = mix(0.55, 0.16, past).toFixed(3)
  }

  // Still visitors get one held pose, redrawn only when the size or the world changes.
  if (still) {
    const again = () => draw(2.4)
    const ro = new ResizeObserver(again)
    const mo = new MutationObserver(again)
    ro.observe(host)
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-world'] })
    return () => {
      ro.disconnect()
      mo.disconnect()
      host.replaceChildren()
    }
  }

  let raf = 0
  let last = 0
  const loop = (now) => {
    raf = requestAnimationFrame(loop)
    if (now - last < 1000 / FPS - 4) return
    last = now
    draw(now / 1000)
  }
  const io = new IntersectionObserver(([e]) => {
    cancelAnimationFrame(raf)
    if (e.isIntersecting) raf = requestAnimationFrame(loop)
  })
  io.observe(host)
  const move = (e) => {
    const b = host.getBoundingClientRect()
    pointer = [e.clientX - b.left, e.clientY - b.top]
  }
  addEventListener('pointermove', move, { passive: true })
  return () => {
    cancelAnimationFrame(raf)
    io.disconnect()
    removeEventListener('pointermove', move)
    host.replaceChildren()
  }
}
