// The Good Vibes war table in the night scene: a world map made of light, the swarm's
// launch sites and satellites, and a block where each visitor came from. night.js pins it
// to the page. Everything is additive light, drawn by a few shaders on a few meshes.
// Map space: x east, y north, z up off the table, 1 unit = 100 degrees.
import * as THREE from 'three/webgpu'
import {
  abs, atan, attribute, color, cos, exp, float, floor, fract, fwidth, hash, instanceIndex, length, max, min, mix,
  saturate, screenCoordinate, sin, smoothstep, step, texture, time, uniform, uv, vec2, vec3,
} from 'three/tsl'
import { BLOCK, CYCLE, FLIGHT, LAND, NORTH, SATELLITES, SILOS, SOUTH, TILE, WAKE, launches, phaseAt, project, willAt } from './vibes-geo.js'

const W = 3.6
const H = (NORTH - SOUTH) / 100
const TAU = Math.PI * 2
export const RADIUS = 2.12 // of the table: what night.js fits into the page's box
export const LEAN = 0.98 // the table's tilt away from the viewer, in radians

// The site's night colours: its cool rim light, pushed towards cyan, and its ember.
const COOL = color('#3db4ff')
const PALE = color('#c6e6ff')
const EMBER = color('#ffb44e')
const ROSE = color('#ff7fa8')
// A radar tube's P7 phosphor: the beam flashes blue-white, then the screen goes on glowing
// yellow-green where it passed.
const AFTERGLOW = color('#54ffb0')

// The tube itself: scanlines and grain, in screen space, over every light in the scene.
// The grain changes 18 times a second but averages out, so nothing flashes.
const DOT = Math.min(globalThis.devicePixelRatio ?? 1, 2) * 1.25 // a grain, in device pixels
const dot = floor(screenCoordinate.xy.div(DOT))
const reel = floor(time.mul(18)).mod(61)
const grain = hash(dot.x.add(dot.y.mul(4096)).add(reel.mul(7919)))
const scan = sin(screenCoordinate.y.div(DOT).mul(Math.PI / 1.6)).mul(0.15).add(0.85)
const hum = uniform(1) // the supply drifting by a few percent: set once a frame, not per pixel
const tube = grain.mul(0.75).add(0.68).mul(scan).mul(hum)

const light = (Material, { opacityNode, ...nodes }) => Object.assign(new Material({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }), nodes, { opacityNode: opacityNode.mul(tube) })
const band = (d, width) => exp(d.div(width).pow(2).negate()) // a soft line, d away from its middle
const at = (lat, lon, z = 0) => {
  const [u, v] = project(lat, lon)
  return new THREE.Vector3((u - 0.5) * W, (0.5 - v) * H, z)
}

export async function createHologram() {
  const land = await new THREE.TextureLoader().loadAsync(LAND)
  land.generateMipmaps = false
  land.minFilter = land.magFilter = THREE.LinearFilter

  const on = uniform(0) // 0 dark .. 1 switched on
  const alert = uniform(0) // 0 calm .. 1 launching
  const show = uniform(0) // seconds into the current show
  const mood = mix(COOL, EMBER, alert) // the instruments turn amber; the map stays blue

  const table = new THREE.Group() // tilted and turned by night.js's clock
  const group = new THREE.Group()
  group.add(table)
  // All of it after the brain's glass: behind that it is simply out of sight. Refracted, this
  // much added light goes past what the glass can sample and comes out as black specks.
  // (Every nested group needs telling: three sorts by the nearest one.)
  const afterGlass = (g) => Object.assign(g, { renderOrder: 1 })
  afterGlass(table)
  const disposables = [land]
  const add = (geometry, material, parent = table) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.frustumCulled = false // shaders move things the bounds do not know about
    disposables.push(geometry, material)
    parent.add(mesh)
    return mesh
  }

  // ── The map ── one shader, drawn as a stack of sheets so the land has thickness.
  {
    const SHEETS = 5
    // Now and then a band of the picture slips sideways, like a bad sync.
    const tear = step(0.82, hash(floor(time.mul(5)).mod(997))).mul(step(0.86, hash(floor(uv().y.mul(26)).add(floor(time.mul(5)).mod(997).mul(31)))))
    const p = uv().add(vec2(tear.mul(0.006), 0))
    const grid = vec2(360 / TILE, (NORTH - SOUTH) / TILE)
    const cell = p.mul(grid)
    const here = texture(land, p).r
    const tile = step(0.5, texture(land, floor(cell).add(0.5).div(grid)).r)
    const inside = fract(cell).sub(0.5).abs()
    const square = smoothstep(0.42, 0.3, max(inside.x, inside.y))
    const coast = smoothstep(max(fwidth(here), 0.0001).mul(1.6), 0, abs(here.sub(0.5)))
    const shore = smoothstep(0.02, 0.5, here).mul(smoothstep(0.98, 0.5, here)) // the mask's own blur, as glow

    const sheet = float(instanceIndex).div(SHEETS - 1) // 0 table .. 1 top
    const centre = p.sub(0.5).mul(vec2(W, H))
    const reach = length(centre)
    // Switching on: the map arrives from the middle outwards, tile by tile.
    const arrive = smoothstep(0, 0.5, on.mul(3).sub(reach).sub(hash(floor(cell.x).add(floor(cell.y).mul(181))).mul(0.5)))
    const sweep = fract(time.mul(0.09)).mul(3.4).sub(reach)
    const wake = exp(sweep.mul(-3.2)).mul(step(0, sweep))
    const after = exp(sweep.mul(-0.7)).mul(step(0, sweep)).mul(smoothstep(0, 0.5, sweep)) // what the phosphor keeps
    const flicker = hash(floor(cell.x).mul(7).add(floor(cell.y).mul(131)).add(floor(time.mul(1.5)))).mul(0.45).add(0.55)
    const lon = abs(fract(p.x.mul(12).add(0.5)).sub(0.5)).div(fwidth(p.x.mul(12)))
    const lat = abs(fract(p.y.mul((NORTH - SOUTH) / 30).sub(NORTH / 30).add(0.5)).sub(0.5)).div(fwidth(p.y.mul((NORTH - SOUTH) / 30)))
    const graticule = smoothstep(1.2, 0.2, min(lon, lat)).mul(0.13)
    const fade = smoothstep(0, 0.05, min(min(p.x, p.x.oneMinus()), min(p.y, p.y.oneMinus()).mul(0.5)))

    const top = step(0.99, sheet)
    const base = step(sheet, 0.01)
    const glow = tile.mul(square).mul(flicker).mul(mix(0.1, 0.34, top)).mul(wake.mul(1.8).add(after.mul(0.9)).add(1))
      .add(coast.mul(mix(0.18, 1, top)))
      .add(shore.mul(0.24))
      .add(graticule.add(wake.mul(0.07)).mul(base))
    const sheets = new THREE.InstancedMesh(new THREE.PlaneGeometry(W, H), light(THREE.MeshBasicNodeMaterial, {
      colorNode: mix(mix(COOL, AFTERGLOW, saturate(after.mul(1.15))), PALE, max(coast.mul(top).mul(0.45), wake.mul(0.5))),
      opacityNode: saturate(glow.mul(arrive).mul(fade)),
    }), SHEETS)
    for (let i = 0; i < SHEETS; i++) sheets.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, 0, i * 0.014))
    sheets.frustumCulled = false
    disposables.push(sheets.geometry, sheets.material, sheets)
    table.add(sheets)

    // Halation: bright land lights up the glass around it. Two rings of samples make a blur.
    const near = (radius) => Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * TAU + radius * 40
      return texture(land, uv().add(vec2(Math.cos(a) * radius, Math.sin(a) * radius * (W / H)))).r
    }).reduce((sum, tap) => sum.add(tap)).div(8)
    const halo = near(0.012).mul(0.55).add(near(0.036).mul(0.45))
    add(new THREE.PlaneGeometry(W, H), light(THREE.MeshBasicNodeMaterial, {
      colorNode: mix(COOL, AFTERGLOW, saturate(after.mul(1.1).add(0.18))),
      opacityNode: saturate(halo.mul(after.mul(0.55).add(0.3)).mul(arrive).mul(fade)),
    })).position.z = 0.03
  }

  // ── The radar hand ── a slow sweep of light round the table.
  {
    const q = uv().sub(0.5).mul(2 * RADIUS)
    const r = length(q)
    const turn = atan(q.y, q.x).div(TAU).add(0.5)
    const hand = fract(turn.add(time.mul(0.06))).pow(9).mul(smoothstep(RADIUS, 1.2, r)).mul(smoothstep(0.1, 0.9, r))
    add(new THREE.PlaneGeometry(2 * RADIUS, 2 * RADIUS), light(THREE.MeshBasicNodeMaterial, {
      colorNode: mood,
      opacityNode: saturate(hand.mul(0.16).mul(smoothstep(0.1, 0.6, on))),
    })).position.z = -0.03
  }

  // ── Static ── sparks in the phosphor, and a faint drifting haze over the whole table.
  {
    const q = uv().sub(0.5).mul(4)
    const r = length(q)
    // Three slow waves crossing: cloud enough at this strength, and far cheaper than noise.
    const haze = sin(q.x.mul(2.3).add(time.mul(0.21))).add(sin(q.y.mul(3.1).sub(time.mul(0.17)))).add(sin(q.x.add(q.y).mul(1.7).add(time.mul(0.13)))).div(6).add(0.5)
    const sparks = step(0.988, hash(dot.x.mul(3).add(dot.y.mul(5003)).add(reel.mul(104729))))
    add(new THREE.PlaneGeometry(4, 4), light(THREE.MeshBasicNodeMaterial, {
      colorNode: mix(mood, AFTERGLOW, haze.mul(0.45)),
      opacityNode: saturate(haze.mul(haze).mul(0.11).add(sparks.mul(0.4)).mul(smoothstep(1.97, 1.6, r)).mul(smoothstep(0.1, 0.8, on))),
    })).position.z = 0.01
  }

  // ── The projection ── light the brain throws down onto the table, rose where it leaves
  // the glass and the map's own blue where it lands.
  const source = uniform(new THREE.Vector3(0, 0, 1.4)) // the brain, in map space
  const beam = uniform(0) // how far down its light has got
  const gather = uniform(0)
  const surge = uniform(0)
  {
    const around = uv().x.mul(TAU)
    const down = uv().y.oneMinus()
    const rim = vec3(cos(around), sin(around), 0)
    const rays = hash(floor(uv().x.mul(90))).mul(0.7).add(0.3)
    const lines = sin(down.mul(70).sub(time.mul(6))).mul(0.25).add(0.75) // running down, away from it
    const lit = smoothstep(beam.add(0.02), beam.sub(0.06), down).mul(smoothstep(0, 0.05, beam))
    const edge = band(down.sub(beam), 0.05).mul(beam.oneMinus()).mul(step(0.01, beam)) // the light's leading edge
    const wave = band(down.sub(surge.oneMinus().mul(1.2)), 0.07).mul(surge).mul(step(0.99, beam))
    add(new THREE.CylinderGeometry(1, 1, 1, 96, 1, true), light(THREE.MeshBasicNodeMaterial, {
      positionNode: mix(source.add(rim.mul(0.12)), rim.mul(1.98), down),
      colorNode: mix(ROSE, mood, smoothstep(0.1, 0.85, down)),
      opacityNode: saturate(down.oneMinus().pow(1.7).mul(0.34).add(0.035).mul(rays).mul(lines).mul(lit).add(edge.mul(0.5)).add(wave.mul(0.35))),
    }))

    // Motes of it, each carried from the brain to its own spot on the table.
    const MOTES = 220
    const id = float(instanceIndex)
    const u = fract(time.mul(hash(id).mul(0.16).add(0.2)).add(hash(id.add(411))))
    const turn = hash(id.add(97)).mul(TAU)
    const spot = vec3(cos(turn).mul(1.75), sin(turn).mul(0.95), 0.05).mul(vec3(vec2(hash(id.add(1213)).sqrt()), 1))
    const r = length(uv().sub(0.5))
    const geometry = new THREE.PlaneGeometry(1, 1)
    const material = light(THREE.SpriteNodeMaterial, {
      positionNode: mix(source, spot, u),
      scaleNode: hash(id.add(31)).mul(0.022).add(0.014).mul(step(u, beam)),
      colorNode: mix(ROSE, PALE, smoothstep(0.2, 0.9, u)),
      opacityNode: exp(r.mul(-8)).mul(smoothstep(0.5, 0.35, r)).mul(smoothstep(0, 0.2, u)).mul(smoothstep(1, 0.85, u)).mul(surge.mul(0.8).add(0.9)).mul(beam),
    })
    const motes = new THREE.Sprite(material)
    motes.count = MOTES

    // And before it wills anything, light drawn in to it from all around, quickening.
    const DRAWN = 140
    const v = fract(time.mul(hash(id.add(7)).mul(0.5).add(0.75)).add(hash(id.add(619))))
    const high = hash(id.add(23)).mul(2).sub(1)
    const way = vec3(vec2(cos(turn), sin(turn)).mul(high.mul(high).oneMinus().sqrt()), high)
    const drawing = light(THREE.SpriteNodeMaterial, {
      positionNode: source.add(way.mul(v.mul(v).oneMinus().mul(hash(id.add(53)).mul(0.5).add(0.75)))),
      scaleNode: hash(id.add(31)).mul(0.03).add(0.02),
      colorNode: mix(ROSE, PALE, hash(id.add(5)).mul(0.6)),
      opacityNode: exp(r.mul(-8)).mul(smoothstep(0.5, 0.35, r)).mul(smoothstep(0, 0.35, v)).mul(smoothstep(1, 0.8, v)).mul(gather).mul(1.6),
    })
    const drawn = new THREE.Sprite(drawing)
    drawn.count = DRAWN
    for (const sprite of [motes, drawn]) {
      sprite.geometry = geometry // not three's shared sprite quad
      sprite.frustumCulled = false
      table.add(sprite)
    }
    disposables.push(geometry, material, drawing)
  }

  // ── Ground silos ── a hatch that opens into a column of light.
  const open = smoothstep(3, 5, show).mul(smoothstep(12, 9, show))
  {
    const q = uv().sub(0.5).mul(2)
    const r = length(q)
    const turn = atan(q.y, q.x).div(TAU).add(0.5)
    const hatch = band(r.sub(0.82), 0.05).mul(step(0.25, fract(turn.mul(4).add(time.mul(0.15)))))
      .add(band(r.sub(mix(0.12, 0.55, open)), 0.05))
      .add(exp(r.mul(-4)).mul(open))
    const hatches = light(THREE.MeshBasicNodeMaterial, { colorNode: EMBER, opacityNode: saturate(hatch.mul(on).mul(mix(0.55, 1, alert)).mul(smoothstep(1, 0.95, r))) })
    const column = light(THREE.MeshBasicNodeMaterial, {
      colorNode: EMBER,
      opacityNode: saturate(uv().y.oneMinus().pow(2).mul(smoothstep(0.5, 0, abs(uv().x.sub(0.5)))).mul(open).mul(0.75)),
    })
    const disc = new THREE.PlaneGeometry(0.22, 0.22)
    const sheet = new THREE.PlaneGeometry(0.09, 0.6).rotateX(Math.PI / 2)
    for (const [lat, lon] of SILOS) {
      add(disc, hatches).position.copy(at(lat, lon, 0.075))
      add(sheet, column).position.copy(at(lat, lon, 0.37))
    }
  }

  // ── Satellites ── they come round to the same place every show, so launches line up.
  const orbit = (i, t, out = new THREE.Vector3()) => {
    const a = TAU * (i / SATELLITES + t / CYCLE)
    return out.set(Math.cos(a) * 1.72, Math.sin(a) * 1.0, 0.86 + 0.14 * Math.sin(a * 2 + i))
  }
  const satellites = Array.from({ length: SATELLITES }, () => {
    const craft = afterGlass(new THREE.Group())
    const wire = light(THREE.LineBasicNodeMaterial, { colorNode: PALE, opacityNode: on.mul(0.95) })
    const skin = light(THREE.MeshBasicNodeMaterial, { colorNode: mood, opacityNode: on.mul(0.3) })
    disposables.push(wire, skin)
    for (const [w, h, d, x] of [[0.05, 0.05, 0.09, 0], [0.13, 0.004, 0.07, 0.1], [0.13, 0.004, 0.07, -0.1], [0.05, 0.02, 0.05, 0]]) {
      const box = new THREE.BoxGeometry(w, h, d)
      const edges = new THREE.EdgesGeometry(box)
      disposables.push(box, edges)
      for (const part of [new THREE.Mesh(box, skin), new THREE.LineSegments(edges, wire)]) {
        part.position.x = x
        part.frustumCulled = false
        craft.add(part)
      }
    }
    table.add(craft)
    return craft
  })
  {
    const path = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 129 }, (_, i) => orbit(0, (i / 128) * CYCLE)))
    path.setAttribute('along', new THREE.Float32BufferAttribute(Array.from({ length: 129 }, (_, i) => i / 128), 1))
    const material = light(THREE.LineBasicNodeMaterial, { colorNode: mood, opacityNode: step(0.5, fract(attribute('along').mul(64))).mul(on).mul(0.35) })
    disposables.push(path, material)
    table.add(new THREE.Line(path, material))
  }

  // ── What depends on the visitors ── rebuilt when the counts arrive.
  let scene = null
  let tips = [] // the top of each visitor's beam, in map space
  function setPlaces(places) {
    tips = []
    if (scene) {
      table.remove(scene.group)
      scene.parts.forEach((part) => part.dispose())
    }
    scene = { group: afterGlass(new THREE.Group()), parts: [] }
    table.add(scene.group)
    const keep = (object, ...parts) => {
      object.frustumCulled = false
      scene.parts.push(...parts)
      scene.group.add(object)
    }
    const arcs = launches(places)
    const unit = (TILE / 100) * 1.7

    // Visitors: a block of tiles as wide as the guess is vague, under a thin beam.
    if (places.length) {
      const n = places.length
      const size = attribute('size')
      const q = uv().mul(size)
      const inside = fract(q).sub(0.5).abs()
      const tiles = smoothstep(0.45, 0.36, max(inside.x, inside.y))
      const seed = floor(q.x).add(floor(q.y).mul(13)).add(attribute('seed').mul(97))
      const twinkle = sin(time.mul(1.4).add(hash(seed).mul(TAU))).mul(0.3).add(0.7)
      const edge = min(min(uv().x, uv().x.oneMinus()), min(uv().y, uv().y.oneMinus())).mul(size)
      const frame = smoothstep(0.16, 0.08, edge)
      const solid = mix(0.6, 1, step(size, 1.5)) // the surer the guess, the brighter
      const pad = new THREE.PlaneGeometry(1, 1)
      pad.setAttribute('size', new THREE.InstancedBufferAttribute(new Float32Array(places.map((p) => BLOCK[p.precision] ?? BLOCK.country)), 1))
      pad.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(places.map((_, i) => i)), 1))
      const blocks = new THREE.InstancedMesh(pad, light(THREE.MeshBasicNodeMaterial, {
        colorNode: mix(EMBER, color('#fff1d6'), frame.mul(0.35)),
        opacityNode: saturate(tiles.mul(twinkle).mul(solid).add(frame.mul(0.9)).mul(smoothstep(0.5, 1, on))),
      }), n)
      blocks.material.blending = THREE.NormalBlending // added to the blue land, amber would only wash out
      const beam = new THREE.PlaneGeometry(0.035, 1).rotateX(Math.PI / 2).translate(0, 0, 0.5)
      const beams = new THREE.InstancedMesh(beam, light(THREE.MeshBasicNodeMaterial, {
        colorNode: EMBER,
        opacityNode: saturate(uv().y.oneMinus().pow(1.5).mul(smoothstep(0.5, 0, abs(uv().x.sub(0.5)))).mul(0.9).mul(smoothstep(0.5, 1, on))),
      }), n)
      const m = new THREE.Matrix4()
      places.forEach((p, i) => {
        const width = unit * (BLOCK[p.precision] ?? BLOCK.country)
        blocks.setMatrixAt(i, m.makeScale(width, width, 1).setPosition(at(p.lat, p.lon, 0.08)))
        const tall = 0.16 + Math.min(0.34, 0.09 * Math.log2(1 + p.visits))
        beams.setMatrixAt(i, m.makeScale(1, 1, tall).setPosition(at(p.lat, p.lon, 0.08)))
        tips.push(at(p.lat, p.lon, 0.08 + tall * 0.8)) // where it has all but faded out
      })
      keep(blocks, blocks, pad, blocks.material)
      keep(beams, beams, beam, beams.material)
    }

    // The swarm's paths: up from a silo or down from orbit, over the top, to a place.
    const curves = arcs.map(({ from, to, start }) => {
      const end = at(...to, 0.08)
      const begin = 'silo' in from ? at(...SILOS[from.silo], 0.08) : orbit(from.satellite, start)
      const over = begin.clone().lerp(end, 0.45)
      over.z = Math.max(begin.z, 0.5 + begin.distanceTo(end) * 0.3)
      return { curve: new THREE.QuadraticBezierCurve3(begin, over, end), start }
    })
    const life = (along, start) => show.sub(start).div(FLIGHT).sub(along)

    {
      const STEPS = 48
      const points = []
      const along = []
      const starts = []
      for (const { curve, start } of curves) {
        const line = curve.getPoints(STEPS)
        for (let i = 0; i < STEPS; i++) {
          points.push(...line[i].toArray(), ...line[i + 1].toArray())
          along.push(i / STEPS, (i + 1) / STEPS)
          starts.push(start, start)
        }
      }
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
      geometry.setAttribute('along', new THREE.Float32BufferAttribute(along, 1))
      geometry.setAttribute('start', new THREE.Float32BufferAttribute(starts, 1))
      const behind = life(attribute('along'), attribute('start')) // >0 once the swarm has passed
      const trail = step(0, behind).mul(exp(behind.mul(-2.2))).mul(0.75)
      const plan = smoothstep(2.6, 4.2, show).mul(step(behind, 0)).mul(step(0.5, fract(attribute('along').mul(24)))).mul(0.22) // dashed, before launch
      const material = light(THREE.LineBasicNodeMaterial, { colorNode: mix(EMBER, ROSE, attribute('along')), opacityNode: saturate(trail.add(plan).mul(on)) })
      keep(new THREE.LineSegments(geometry, material), geometry, material)
    }

    // The swarm itself: each mote flies its path a little late and a little off it.
    {
      const EACH = 90
      const n = curves.length * EACH
      const data = { p0: [], p1: [], p2: [], when: [] }
      for (const { curve, start } of curves) {
        for (let i = 0; i < EACH; i++) {
          data.p0.push(...curve.v0.toArray())
          data.p1.push(...curve.v1.toArray())
          data.p2.push(...curve.v2.toArray())
          data.when.push(start + 0.9 * (i / EACH) ** 2)
        }
      }
      const geometry = new THREE.PlaneGeometry(1, 1)
      for (const [name, values] of Object.entries(data)) {
        geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(values), name === 'when' ? 1 : 3))
      }
      const raw = show.sub(attribute('when')).div(FLIGHT)
      const u = saturate(raw)
      const back = u.oneMinus()
      const path = attribute('p0').mul(back.mul(back)).add(attribute('p1').mul(back.mul(u).mul(2))).add(attribute('p2').mul(u.mul(u)))
      const id = float(instanceIndex)
      const phase = vec3(hash(id), hash(id.add(7777)), hash(id.add(15555))).mul(TAU)
      const wander = sin(vec3(2.1, 2.7, 3.3).mul(time).add(phase)).mul(0.055).mul(sin(u.mul(Math.PI)))
      const flying = step(0.001, raw).mul(step(raw, 0.999))
      const material = light(THREE.SpriteNodeMaterial, {
        positionNode: path.add(wander),
        scaleNode: hash(id.add(31)).mul(0.045).add(0.028).mul(flying),
        colorNode: mix(EMBER, mix(ROSE, PALE, hash(id.add(5))), hash(id.add(3)).mul(0.8)),
        opacityNode: exp(length(uv().sub(0.5)).mul(-9)).mul(1.5).mul(smoothstep(0.5, 0.35, length(uv().sub(0.5)))).mul(on),
      })
      const swarm = new THREE.Sprite(material)
      swarm.geometry = geometry // not three's shared sprite quad: this one carries the paths
      swarm.count = n
      keep(swarm, geometry, material)
    }

    // Impact: a flower opens, and a ring rolls away from it.
    {
      const geometry = new THREE.PlaneGeometry(1, 1)
      geometry.setAttribute('hit', new THREE.InstancedBufferAttribute(new Float32Array(curves.map(({ start }) => start + FLIGHT)), 1))
      const age = show.sub(attribute('hit'))
      const grow = saturate(age.div(1.4)).oneMinus().pow(3).oneMinus()
      const q = uv().sub(0.5).mul(2)
      const r = length(q)
      const angle = atan(q.y, q.x).add(age.mul(0.12)).add(float(instanceIndex))
      const petals = abs(cos(angle.mul(2.5))).mul(0.34).add(0.1).mul(grow)
      const flower = smoothstep(petals.add(0.02), petals.sub(0.02), r).mul(0.34).add(band(r.sub(petals), 0.018).mul(0.9)).add(exp(r.mul(-22)))
      const ring = band(r.sub(saturate(age.div(2.2)).mul(0.9)), 0.02).mul(saturate(age.div(2.2)).oneMinus())
      const material = light(THREE.MeshBasicNodeMaterial, {
        colorNode: mix(ROSE, EMBER, smoothstep(0.05, 0.4, r).oneMinus()),
        opacityNode: saturate(flower.add(ring).mul(smoothstep(0, 0.3, age)).mul(smoothstep(8, 4.5, age)).mul(on)),
      })
      const blooms = new THREE.InstancedMesh(geometry, material, curves.length)
      curves.forEach(({ curve }, i) => blooms.setMatrixAt(i, new THREE.Matrix4().makeScale(0.52, 0.52, 1).setPosition(curve.v2.x, curve.v2.y, 0.1)))
      keep(blooms, blooms, geometry, material)
    }
  }
  setPlaces([])

  let age = 0 // since the brain noticed this place (willAt)
  return {
    object: group,
    setPlaces,
    get count() {
      return tips.length
    },
    // World position of place i's beam tip, as last posed by tick().
    tip(i, out) {
      table.updateWorldMatrix(true, false)
      return out.copy(tips[i]).applyMatrix4(table.matrixWorld)
    },
    // Where the light comes from, in the world.
    from(position) {
      table.updateWorldMatrix(true, false)
      table.worldToLocal(source.value.copy(position))
    },
    // dt in seconds; pointer -0.5..0.5; `willed` while the brain keeps the map up. Returns
    // the show's phase for the page's readouts (null while dark), and the brain's state.
    tick(t, dt, pointer, willed) {
      if (willed) age += dt
      const clock = Math.max(0, age - WAKE)
      const lit = willed && clock > 0
      on.value = lit ? Math.min(1, on.value + dt / 1.8) : Math.max(0, on.value - dt / 0.5)
      if (!willed && on.value === 0) age = 0
      const will = willAt(age)
      beam.value = willed ? will.beam : Math.max(0, beam.value - dt / 0.4)
      gather.value = willed ? will.gather : 0
      surge.value = will.surge
      show.value = clock % CYCLE
      hum.value = 1 + 0.04 * Math.sin(t * 2.3) + 0.03 * Math.sin(t * 5.1 + 1)
      const phase = lit ? phaseAt(clock) : null
      const want = phase === 'alert' || phase === 'launch' ? 1 : 0
      alert.value += (want - alert.value) * (1 - Math.exp(-dt * 1.5)) // ramps, never strobes
      table.rotation.set(-LEAN + pointer[1] * 0.12, 0, 0.05 * Math.sin(t * 0.23) + pointer[0] * 0.14)
      satellites.forEach((craft, i) => {
        orbit(i, show.value, craft.position)
        craft.rotation.set(0.5, t * 0.25 + i, 0.2)
      })
      return { phase, will }
    },
    // Out of view: dark, and ready to be willed again from the start.
    reset() {
      age = 0
      on.value = alert.value = show.value = beam.value = gather.value = surge.value = 0
    },
    dispose() {
      scene.parts.forEach((part) => part.dispose())
      disposables.forEach((part) => part.dispose())
    },
  }
}
