// The Boltzmann brain: Orbius's folded tissue in dodecahedral glass, with Tumbler's smoke
// lit from inside. night.js moves it about; the hologram (hologram.js) is its doing.
import * as THREE from 'three/webgpu'
import { abs, color, dot, exp, float, length, max, min, mix, normalize, positionLocal, sign, sin, time, uniform, vec3 } from 'three/tsl'
import { createOrbiusFamily } from './orbius-family.js'
import bundle from './boltzman.bundle.json'

// Smoke fills the vessel and the brain lights it, after Tumbler's organoid-material.js:
// how much glass the line of sight crosses, and how near the brain it passes.
function smoke(hull) {
  const eye = uniform(new THREE.Vector3()) // the camera, in the vessel's own space
  const strength = uniform(1)

  // Twelve faces in opposite pairs: six axes, all the same distance from the middle.
  const { position, normal } = hull.attributes
  const axes = []
  const n = new THREE.Vector3()
  for (let i = 0; i < normal.count; i += 3) {
    n.fromBufferAttribute(normal, i)
    if (!axes.some((a) => Math.abs(a.dot(n)) > 0.99)) axes.push(n.clone())
  }
  const inradius = axes[0].dot(n.fromBufferAttribute(position, 0))

  const ray = normalize(positionLocal.sub(eye))
  const chord = axes.reduce((nearest, a) => {
    const slope = dot(vec3(a), ray)
    return min(nearest, float(inradius).sub(dot(vec3(a), positionLocal).mul(sign(slope))).div(max(abs(slope), 0.0001)))
  }, float(3))

  // Wisps roll slowly outwards from the brain.
  const wisp = (q) => sin(length(q).mul(8).sub(time.mul(0.8)).add(sin(q.x.mul(5).add(time.mul(0.3))).add(sin(q.y.mul(6).sub(time.mul(0.23)))).add(sin(q.z.mul(5.5).add(time.mul(0.19)))).mul(1.1))).mul(0.5).add(0.5)
  const thick = wisp(positionLocal.add(ray.mul(chord.mul(0.3)))).add(wisp(positionLocal.add(ray.mul(chord.mul(0.7))))).mul(0.5)
  const along = dot(eye, ray)
  const near = max(0, dot(eye, eye).sub(along.mul(along)))
  const lit = exp(near.mul(-3.2)).mul(thick.mul(0.6).add(0.4))
  const clear = exp(near.mul(-9)).mul(-0.7).add(1) // thin in front of the brain, to keep its folds crisp
  const cloud = exp(chord.mul(thick.mul(1.6).add(1.15)).negate()).oneMinus()

  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })
  material.colorNode = mix(color('#b51b7c'), color('#f590ac'), thick.mul(0.45).add(0.25)) // Orbius's Rose gold
  material.opacityNode = lit.mul(cloud).mul(clear).mul(strength)
  return { mesh: new THREE.Mesh(hull, material), eye, strength }
}

export function createBrain() {
  const group = new THREE.Group()
  const hull = new THREE.DodecahedronGeometry(1, 0)

  // Thin, faintly bending glass and no dispersion, so the folds stay legible.
  const glass = new THREE.Mesh(
    hull,
    new THREE.MeshPhysicalMaterial({
      color: '#f1ecf7',
      transmission: 1,
      roughness: 0.03,
      ior: 1.28,
      thickness: 0.6,
      clearcoat: 0.3,
      envMapIntensity: 1,
      transparent: true,
    }),
  )
  group.add(glass)
  // Lit edges, so the geodesic reads even where the glass is clearest.
  group.add(new THREE.LineSegments(new THREE.EdgesGeometry(hull), new THREE.LineBasicMaterial({ color: '#f3d6e2', transparent: true, opacity: 0.28 })))

  // The contents are Orbius's own render of the Boltzman brain's folded tissue, drawn
  // onto a card that always faces the camera. It is raymarched, so it still turns
  // in real 3D.
  const tissue = createOrbiusFamily(bundle, 512)
  const map = new THREE.CanvasTexture(tissue.canvas)
  map.colorSpace = THREE.SRGBColorSpace
  // No mipmaps: averaging would melt the one-pixel filaments into flat colour.
  map.generateMipmaps = false
  map.minFilter = THREE.LinearFilter
  // The WebGL canvas holds premultiplied colour (alpha = brightest channel). Upload
  // it as-is: un-premultiplying would divide by alpha and saturate every faint veil.
  map.premultiplyAlpha = true
  const CARD = 1.3
  const card = new THREE.Mesh(
    new THREE.PlaneGeometry(CARD, CARD),
    // Opaque (empty pixels discarded) so it lands in the pass the glass's
    // transmission samples: the shell genuinely refracts the brain.
    new THREE.MeshBasicMaterial({ map, alphaTest: 0.04, toneMapped: false }), // Orbius already tone-mapped it
  )
  group.add(card)

  const fog = smoke(hull)
  fog.mesh.renderOrder = 1 // after the glass it fills
  group.add(fog.mesh)

  return {
    group,
    // `height` is the canvas's, in device pixels. `will` is willAt()'s answer (vibes-geo.js):
    // how hard it is thinking.
    render(t, camera, height, tilt = 0, { gather = 0, surge = 0, front = 2 } = {}) {
      group.updateMatrixWorld()
      group.worldToLocal(fog.eye.value.copy(camera.position))
      fog.strength.value = 1.1 + 0.06 * Math.sin(t * 0.83) - 0.45 * gather + 0.9 * surge
      card.quaternion.copy(group.quaternion).invert() // faces the camera; the tissue turns instead
      // Small on screen, as it is everywhere but the hero: a quarter of the pixels will do.
      const across = (CARD * group.scale.x * height) / (2 * Math.tan((camera.fov * Math.PI) / 360) * (camera.position.z - group.position.z))
      const part = across < 300 ? 0.5 : 1
      map.repeat.setScalar(part)
      tissue.render(t, group.rotation.y, tilt, { uSpark: 1 + 1.6 * gather + 1.2 * surge, uDim: 0.72 - 0.25 * gather + 0.4 * surge, uFront: front, uPulse: surge }, part)
      map.needsUpdate = true
    },
    // Builds Orbius's own pipeline, which otherwise happens on the first visible frame.
    warm() {
      tissue.render(0)
    },
    dispose() {
      tissue.dispose()
      map.dispose()
      group.traverse((o) => {
        o.geometry?.dispose()
        o.material?.dispose()
      })
    },
  }
}
