// Cat Ronin under water, from Tumbler's web client: the base pose is its swim_dive clip
// (swim.clip.json, from tools/cat/extract_swim.mjs) and the paddling laid over it is the
// 'hover' phase of its client/web/src3d/diver.js, with that file's numbers.
// Check: node tools/vibes/check_vibes.mjs
import * as THREE from 'three/webgpu'

const mirror = (v) => [-v[0], v[1], v[2]]

// Where each limb points, or how far a bone turns, at time-like phase `stroke` (radians).
// Aims are in his body's own frame: +z toward the head, +y his back, +x his left.
export function paddle(stroke) {
  const s = Math.sin(stroke)
  const c = Math.cos(stroke)
  const turns = {}
  for (const side of ['L', 'R']) {
    const left = side === 'L'
    const own = (v) => (left ? v : mirror(v))
    const a = left ? s : -s
    const b = left ? c : -c
    const knee = left ? Math.sin(stroke - 1) : -Math.sin(stroke - 1) // a beat after the hip
    turns[`upper_arm${side}`] = { aim: own([0.62, -0.62, 0.3 + 0.12 * a]) }
    turns[`forearm${side}`] = { aim: own([0.5, -0.3 + 0.15 * b, 0.75]) }
    turns[`thigh${side}`] = { aim: own([0.1, -0.12 - 0.22 * a, -1]) }
    turns[`shin${side}`] = { aim: own([0.06, -0.05 - 0.198 * knee, -1]) }
  }
  // His back works like an otter's; a wave runs down the tail.
  const roll = stroke * 0.5
  turns.spine = { turn: [0.0385 * Math.sin(roll), 0, 0] }
  turns.head = { turn: [-0.0347 * Math.sin(roll - 0.6), 0, 0] }
  for (let k = 1; k <= 7; k++) {
    const u = k / 7
    const p = roll - k * 0.62
    turns[`tail${k}`] = { aim: [0.33 * u * Math.sin(p), 0.16 + 0.1 * (1 - u) + 0.24 * u * Math.cos(p * 0.9), -1] }
  }
  return turns
}

// Applies those turns on top of the clip. Like aim-layer.js, every frame must restore()
// before the mixer runs: the mixer does not rewrite bones whose keys have not changed.
export function createSwimLayer(model) {
  const bones = []
  model.traverse((n) => n.isBone && !bones.includes(n) && bones.push(n)) // parents first
  // Each bone points at the next one; a forearm points at its paw, which is a mesh.
  const tips = new Map(bones.map((bone) => {
    const paw = bone.children.find((k) => /^paw/.test(k.name))
    if (!paw) return [bone, bone.children.find((k) => k.isBone)?.position.clone() ?? null]
    model.updateWorldMatrix(true, true)
    const centre = new THREE.Box3().setFromObject(paw).getCenter(new THREE.Vector3())
    return [bone, bone.worldToLocal(centre)]
  }))
  const before = new Map()
  const [frame, back, parent, world, turn] = Array.from({ length: 5 }, () => new THREE.Quaternion())
  const [from, to, want] = Array.from({ length: 3 }, () => new THREE.Vector3())
  const euler = new THREE.Euler()
  return {
    restore() {
      for (const [bone, q] of before) bone.quaternion.copy(q)
      before.clear()
    },
    apply(turns) {
      model.updateWorldMatrix(true, true)
      model.getWorldQuaternion(frame)
      back.copy(frame).invert()
      for (const bone of bones) {
        const t = turns[bone.name]
        if (!t) continue
        if (t.aim) {
          const tip = tips.get(bone)
          if (!tip) continue
          bone.getWorldPosition(from)
          to.copy(tip).applyMatrix4(bone.matrixWorld).sub(from).normalize()
          turn.setFromUnitVectors(to, want.fromArray(t.aim).normalize().applyQuaternion(frame))
        } else turn.setFromEuler(euler.fromArray(t.turn)).premultiply(frame).multiply(back)
        before.set(bone, bone.quaternion.clone())
        bone.parent.getWorldQuaternion(parent).invert()
        bone.getWorldQuaternion(world)
        bone.quaternion.copy(parent.multiply(turn.multiply(world)))
        bone.updateMatrixWorld(true)
      }
    },
  }
}

const approach = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt))

// His manner beside the map: he looks it over, turns to the visitor, and back again.
// Angles are in radians for the body, degrees for the head and eye (ronin.aim).
const LOOK = {
  map: { yaw: -0.95, head: { pitch: -24, yaw: -16 }, eye: { pitch: 4, yaw: -5 } },
  brain: { yaw: -0.8, head: { pitch: -52, yaw: -18 }, eye: { pitch: 10, yaw: -5 } },
  visitor: { yaw: -0.5, head: { pitch: -40, yaw: 24 }, eye: { pitch: 0, yaw: 2 } },
}
const PITCH = -0.72 // chest up out of Tumbler's level swim, so his face can be seen
const CALM = 0.35 // how fast he swims, against the game: he is only keeping himself afloat
const DROWSY = 0.25 // how far his eyelid hangs, 0 open .. 1 shut

export function createFloater(ronin) {
  const now = structuredClone(LOOK.map)
  let stroke = 0
  let at = 'map'
  let turnAt = 0
  let blinkAt = 1.5
  let lid = DROWSY
  return {
    start(t) {
      ronin.play('swim', { fade: 0 })
      this.look('map', t)
    },
    // Something worth seeing: look there now, and go back to taking turns after.
    look(where, t) {
      at = where
      turnAt = t + 3.5
    },
    // `place(x, y, z, scale)` comes from the page; the bob and lean are his own.
    tick(t, dt, { x, y, z, scale }) {
      if (t > turnAt) {
        at = at === 'map' ? 'visitor' : 'map'
        turnAt = t + (at === 'map' ? 8 : 5) + Math.random() * 2
        blinkAt = t // people blink as they look away; so does he
      }
      const want = LOOK[at]
      now.yaw = approach(now.yaw, want.yaw, 0.9, dt)
      for (const axis of ['pitch', 'yaw']) {
        now.head[axis] = approach(now.head[axis], want.head[axis], 1.6, dt)
        now.eye[axis] = approach(now.eye[axis], want.eye[axis], 20, dt) // eyes lead, the body follows
      }
      stroke += dt * 3.2 * CALM // 3.2 is Tumbler's hover rate
      ronin.object.scale.setScalar(scale)
      ronin.object.position.set(x + 0.03 * scale * Math.sin(t * 0.4), y + 0.07 * scale * Math.sin(t * 0.65), z)
      ronin.object.rotation.set(PITCH + 0.05 * Math.sin(t * 0.5), now.yaw, 0.05 * Math.sin(t * 0.35), 'YXZ')
      // A cat at ease blinks slowly.
      lid = approach(lid, t > blinkAt && t < blinkAt + 0.45 ? 1 : DROWSY, 9, dt)
      if (t > blinkAt + 0.45) blinkAt = t + 4 + Math.random() * 4
      ronin.aim('head', now.head)
      ronin.aim('eye.L', now.eye)
      ronin.aim('lid.L', { pitch: 23 * lid })
      ronin.aim('lid_lower.L', { pitch: -15.5 * lid })
      ronin.pose(paddle(stroke))
      ronin.update(dt * CALM) // the clip under the strokes works his back and head
    },
    stop() {
      ronin.pose(null)
      ronin.object.rotation.set(0, 0, 0, 'XYZ')
    },
  }
}
