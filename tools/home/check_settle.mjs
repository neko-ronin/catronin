// The pull into frame: cushioned, and never a trap. node tools/home/check_settle.mjs
import assert from 'node:assert/strict'
import { choose, spring } from '../../src/home/settle.js'

let before = 300
assert.equal(spring(300, 0), 300)
for (let t = 1 / 60; t < 4; t += 1 / 60) {
  const x = spring(300, t)
  assert(x > 0 && x < before, 'always closing in, never past the frame')
  before = x
}
assert(300 - spring(300, 1 / 60) < 1, 'starts from rest')
assert(spring(300, 2.5) < 0.5, 'arrives')
console.log('ok: the pull starts softly, never overshoots, and arrives')

const page = ['a', 'b', 'c']
let was = { at: null, side: 0 }
const pause = (near, off) => {
  const next = choose(page, near, off, was)
  was = next.was
  return next.to
}
assert.equal(pause('b', -900), 'b', 'any distance pulls')
assert.equal(pause('b', -40), 'b', 'a first push is drawn back')
assert.equal(pause('b', 40), 'b', 'and so is a first push the other way')
assert.equal(pause('b', 0), 'b', 'arriving is a pause too, and does not forget the push')
assert.equal(pause('b', 40), 'c', 'a second push goes on')
assert.equal(pause('b', 90), 'c', 'even if they cut that short')
was = { at: 'c', side: 1 }
assert.equal(pause('c', 40), 'c', 'nothing after the last')
console.log('ok: every pause has somewhere to go, and small steps can still leave')
