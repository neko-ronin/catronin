// Checks the Good Vibes map's geography and schedule, and the swim borrowed from Tumbler.
//   node tools/vibes/check_vibes.mjs
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Bone, Group, Quaternion } from 'three/webgpu'
import { CYCLE, FLIGHT, SILOS, arrangeLabels, launches, WAKE, phaseAt, placeName, project, tagOf, willAt } from '../../src/home/vibes-geo.js'
import { createSwimLayer, paddle } from '../../src/home/swim.js'

assert.deepEqual(project(84, -180), [0, 0])
assert.deepEqual(project(-58, 180), [1, 1])
assert.deepEqual(project(-90, 0), [0.5, 1]) // Antarctica is off the map: pinned to its edge
const place = (i) => ({ lat: i, lon: i, country: 'PT', region: '', city: `C${i}`, precision: 'city' })
assert.equal(placeName({ city: 'Lisbon', region: 'Lisbon', country: 'PT' }), 'Lisbon, Portugal')
assert.equal(placeName({ city: '', region: '', country: 'KE' }), 'Kenya')
// [vpn, servers, visits]: a place is tagged by what at least half of its visits were.
assert.deepEqual([[0, 0, 3], [1, 0, 3], [1, 0, 2], [0, 8, 9], [1, 2, 3], [1, 1, 3], [undefined, undefined, 1]].map(([vpn, servers, visits]) => tagOf({ vpn, servers, visits })), ['', '', 'VPN', 'server', 'server', '', ''])
console.log('ok: places land where they should')

for (const n of [0, 1, 9, 16, 200]) {
  const arcs = launches(Array.from({ length: n }, (_, i) => place(i)))
  assert.ok(arcs.length >= 10 && arcs.length <= 16, `${n} places gave ${arcs.length} launches`)
  arcs.slice(0, n).forEach(({ to }, i) => assert.deepEqual(to, [i, i])) // real visitors first
  for (const { from, start } of arcs) {
    assert.ok('satellite' in from || SILOS[from.silo])
    assert.equal(phaseAt(start), 'launch')
    assert.ok(start + FLIGHT + 8 <= CYCLE, 'a flower would be cut off by the next show') // 8 s: hologram.js
  }
}
assert.deepEqual([0, 3, 6, 12, 20, CYCLE + 3].map(phaseAt), ['watch', 'alert', 'launch', 'bloom', 'watch', 'alert'])
console.log('ok: every show finishes before the next, with or without visitors')

// The brain causes the map and every launch: it gathers, then wills it, then it happens.
const peak = (key, from, to) => {
  let best = from
  for (let t = from; t < to; t += 0.01) if (willAt(t)[key] > willAt(best)[key]) best = t
  return best
}
assert.ok(peak('gather', 0, WAKE) < peak('surge', 0, WAKE), 'it must gather before it wills')
assert.equal(willAt(peak('surge', 0, WAKE) - 0.2).beam, 0, 'light left the brain before it willed it')
assert.ok(willAt(WAKE).beam === 1 && willAt(WAKE + 200).beam === 1, 'the light must reach the table as the map starts, and stay')
for (const show of [0, CYCLE, 5 * CYCLE]) {
  const first = WAKE + show + Math.min(...launches([]).map(({ start }) => start))
  assert.ok(willAt(first - 0.5).gather > 0.5 && willAt(first).surge > 0.5, 'a launch the brain did not will')
}
for (let t = 0; t < WAKE + 2 * CYCLE; t += 0.05) { // and nothing jumps
  for (const key of ['gather', 'surge', 'beam']) assert.ok(Math.abs(willAt(t + 0.05)[key] - willAt(t)[key]) < 0.4, `${key} flashes at ${t.toFixed(2)}`)
}
console.log('ok: the brain gathers, wills and only then projects, and wills every launch')

// Labels: Toronto, New York and Ashburn sit within a dozen pixels of each other.
const room = { width: 1280, height: 800 }
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const boxes = (tips, spots) => tips.flatMap((t, i) => (spots[i] ? [{ x: t.x + spots[i].dx, y: t.y + spots[i].dy, w: t.w, h: t.h }] : []))
const tidy = (tips, blocked = []) => {
  const spots = arrangeLabels(tips, room, blocked)
  const all = boxes(tips, spots)
  all.forEach((a, i) => {
    assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= room.width && a.y + a.h <= room.height, 'a label leaves the map')
    assert.ok(![...all.slice(i + 1), ...blocked].some((b) => overlap(a, b)), 'labels overlap')
  })
  return spots
}
const east = [{ x: 520, y: 330, w: 64, h: 18, weight: 1 }, { x: 509, y: 322, w: 58, h: 18, weight: 8 }, { x: 513, y: 334, w: 60, h: 18, weight: 1 }]
assert.ok(tidy(east).every(Boolean), 'a label in the crowded north-east went missing')
assert.ok(tidy([{ x: 1275, y: 3, w: 90, h: 18, weight: 1 }]).every(Boolean), 'no label at the edge')
assert.equal(tidy(east, [{ x: 0, y: 0, w: 1280, h: 800 }]).filter(Boolean).length, 0)
const crowd = Array.from({ length: 60 }, (_, i) => ({ x: 500 + (i % 6), y: 300, w: 80, h: 18, weight: i }))
const kept = tidy(crowd)
assert.ok(kept.at(-1) && kept.filter(Boolean).length <= 12, 'the busiest place must keep its label')
console.log('ok: labels never overlap, and the busiest places get theirs first')

// The layer must leave no trace, or he slowly winds himself into a knot.
const model = new Group()
const chain = ['hips', 'spine', 'head', 'upper_armL', 'forearmL'].map((name) => Object.assign(new Bone(), { name }))
chain.reduce((parent, bone) => (parent.add(bone), bone.position.set(0, 0.2, 0), bone), model)
chain[1].quaternion.setFromAxisAngle({ x: 1, y: 0, z: 0 }, 0.3)
const rest = chain.map((b) => b.quaternion.clone())
const layer = createSwimLayer(model)
let moved = 0
for (let i = 0; i < 240; i++) {
  layer.restore()
  chain.forEach((b, k) => assert.ok(b.quaternion.equals(rest[k]), `${b.name} drifted by frame ${i}`))
  layer.apply(paddle(i * 0.05))
  moved = Math.max(moved, new Quaternion().copy(chain[3].quaternion).angleTo(rest[3]))
}
assert.ok(moved > 0.2, 'the swim moved nothing')
console.log('ok: 240 frames of paddling leave his bones where the clip put them')

// Same strokes as the game, wherever Tumbler is checked out next door.
const diver = fileURLToPath(new URL('../../../tumbler/client/web/src3d/diver.js', import.meta.url))
if (existsSync(diver)) {
  const { diverTurns } = await import(diver)
  for (const stroke of [0, 1, 2.5, 4, 9]) {
    const theirs = diverTurns({ phase: 'hover', stroke, w: 1 })
    const ours = paddle(stroke)
    for (const [name, turn] of Object.entries(theirs)) {
      const mine = ours[name.replace('.', '')]
      ;(turn.aim ?? turn).forEach((v, k) => assert.ok(Math.abs(v - (mine.aim ?? mine.turn)[k]) < 1e-3, `${name} differs from Tumbler at ${stroke}`))
    }
  }
  console.log("ok: matches Tumbler's diver.js")
} else console.log("skipped: no Tumbler checkout to compare the swim with")
