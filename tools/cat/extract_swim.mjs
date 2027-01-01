// Tumbler's underwater base pose (its swim_dive clip) -> src/home/swim.clip.json.
//   node tools/cat/extract_swim.mjs [../tumbler/shared/geometry/cat-ronin/ronin.glb]
// The site's Ronin has the same bones at the same rest, so the keys copy straight over;
// this refuses to write if that ever stops being true. His paddling is swim.js.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const here = (p) => fileURLToPath(new URL(p, import.meta.url))
function glb(path) {
  const data = readFileSync(path)
  const size = data.readUInt32LE(12)
  return { gltf: JSON.parse(data.subarray(20, 20 + size)), blob: data.subarray(28 + size) }
}
const source = glb(process.argv[2] ?? here('../../../tumbler/shared/geometry/cat-ronin/ronin.glb'))
const site = glb(here('../../public/cat/ronin.glb'))
const rest = ({ gltf }) => new Map(gltf.skins[0].joints.map((j) => [gltf.nodes[j].name, gltf.nodes[j].rotation ?? [0, 0, 0, 1]]))
const [theirs, ours] = [rest(source), rest(site)]
for (const [bone, q] of theirs) {
  const dot = Math.abs(q.reduce((s, v, i) => s + v * ours.get(bone)[i], 0))
  assert.ok(dot > 0.999999, `${bone} rests differently on the site's Ronin`)
}

const { gltf, blob } = source
const read = (index, width) => {
  const a = gltf.accessors[index]
  const at = (gltf.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0)
  assert.equal(a.componentType, 5126)
  return Array.from({ length: a.count * width }, (_, i) => Math.round(blob.readFloatLE(at + i * 4) * 1e4) / 1e4)
}
const clip = gltf.animations.find((a) => a.name === 'swim_dive')
const tracks = []
for (const { sampler, target } of clip.channels) {
  const bone = gltf.nodes[target.node].name
  if (target.path !== 'rotation' || !ours.has(bone)) continue
  const s = clip.samplers[sampler]
  // three's loader drops the dots from bone names.
  tracks.push({ name: `${bone.replaceAll('.', '')}.quaternion`, type: 'quaternion', times: read(s.input, 1), values: read(s.output, 4) })
}
assert.ok(tracks.some((t) => t.name === 'hips.quaternion' && t.values[0] > 0.6), 'swim_dive no longer lies him on his front')
const duration = Math.max(...tracks.flatMap((t) => t.times))
const out = here('../../src/home/swim.clip.json')
writeFileSync(out, JSON.stringify({ name: 'swim', duration, tracks }) + '\n')
console.log(`wrote src/home/swim.clip.json: ${tracks.length} bones, ${duration}s, ${readFileSync(out).length} bytes`)
