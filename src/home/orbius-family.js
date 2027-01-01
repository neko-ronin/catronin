// Renders an Orbius shader family (exported by scripts/export-orbius.mjs) with
// Orbius's own GLSL in a small offscreen WebGL 2 context. The canvas is then used
// as a live texture inside the three.js glass.

// Orbius's value noise hashes eight lattice corners with sin() per lookup, and the
// Boltzman brain needs four lookups a step: 10 ms a frame on an M-series Mac. The same
// corners, baked once by the same GPU, make each lookup one texture read: 3.4 ms.
// (Not baked in JS: its sin() rounds differently, and the folds would change shape.)
// Coordinates past +-32 repeat; only the finest, faintest octave gets there.
const LATTICE = 64
const HASH = 'float hash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}'
const NOISE = /^float noise\(vec3 p\)\{.*\}$/m
const fast = (fragment) =>
  fragment.replace(NOISE, `uniform highp sampler3D uLattice;
float noise(vec3 p){vec3 i=floor(p),f=fract(p);return texture(uLattice,(i+f*f*(3.-2.*f)+.5)/${LATTICE}.).r;}`)

// Thought, after Tumbler's organoid-material.js: bright points glide through the volume and
// light only where the ray has been running along a fold, which is what a ridge is, so
// they ride the ridges. uFront is a wave crossing
// it from top to bottom. Drawn by wrapping the family's own `medium`.
const think = (fragment) =>
  !fragment.includes('uLattice') ? fragment : fragment.replace('vec4 medium(vec3 q)', 'vec4 tissue(vec3 q)').replace('void main()', `
uniform float uSpark,uDim,uFront,uPulse;
float run=0.; // how long the ray has been inside a fold
float pick(ivec3 c){return texelFetch(uLattice,c&${LATTICE - 1},0).r;}
vec4 medium(vec3 q){
 vec4 m=tissue(q);
 run=mix(run,m.a,.2);
 m.rgb*=uDim;
 float w=(q.y+.22*q.x-uFront)*4.;
 m.rgb+=vec3(1.,.72,.82)*(uPulse*exp(-w*w)*9.);
 if(run<.13)return m;
 vec3 p=q*6.5+vec3(.35*sin(uTime*.4),-uTime*.42,.35*cos(uTime*.33));
 ivec3 c=ivec3(floor(p));
 float h=pick(c);
 if(h<.55)return m;
 float h2=pick(c+ivec3(17,5,31));
 float beat=fract(uTime*(.16+.22*h2)+h*17.);
 vec3 d=fract(p)-.5-.4*(vec3(h2,fract(h*29.),fract(h2*31.))-.5);
 float s=uSpark*smoothstep(.13,.27,run)*smoothstep(0.,.1,beat)*exp(-beat*2.6)*exp(-dot(d,d)*30.);
 m.rgb+=vec3(1.,.95,.88)*s*130.;
 m.a*=1.+s*9.; // solid enough to hide what is behind it
 return m;
}
void main()`)

function bakeLattice(gl, vertex) {
  const program = link(gl, vertex, `#version 300 es
precision highp float;
uniform float uLayer;out vec4 frag;
${HASH}
void main(){vec3 p=vec3(floor(gl_FragCoord.xy),uLayer);frag=vec4(hash(p-${LATTICE}.*step(${LATTICE / 2}.,p)));}`)
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_3D, texture)
  gl.texStorage3D(gl.TEXTURE_3D, 1, gl.R8, LATTICE, LATTICE, LATTICE) // wraps by default
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  const target = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, target)
  gl.useProgram(program)
  gl.viewport(0, 0, LATTICE, LATTICE)
  const layer = gl.getUniformLocation(program, 'uLayer')
  for (let z = 0; z < LATTICE; z++) {
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, texture, 0, z)
    gl.uniform1f(layer, z)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  gl.deleteFramebuffer(target)
  gl.deleteProgram(program)
}

// Orbius writes linear HDR; its composite pass applies exposure and this curve.
// Alpha = brightest channel, so empty background is discarded by the card.
const wrap = (bundle) =>
  think(fast(bundle.fragment)).replace('void main()', 'void orbiusMain()') +
  `
uniform float uExposure;
void main(){orbiusMain();vec3 c=1.-exp(-frag.rgb*uExposure);c=pow(c,vec3(.88));frag=vec4(c,max(c.r,max(c.g,c.b)));}`

function compile(gl, type, source) {
  const shader = gl.createShader(type)
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(`Orbius shader: ${gl.getShaderInfoLog(shader)}`)
  return shader
}

function link(gl, vertex, fragment) {
  const program = gl.createProgram()
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertex))
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragment))
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(`Orbius link: ${gl.getProgramInfoLog(program)}`)
  return program
}

export function createOrbiusFamily(bundle, size = 512) {
  const fragment = wrap(bundle)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false })
  if (!gl) throw Error('Orbius families need WebGL 2')

  const program = link(gl, bundle.vertex, fragment)
  gl.bindVertexArray(gl.createVertexArray()) // fullscreen triangle from gl_VertexID
  if (fragment.includes('uLattice')) bakeLattice(gl, bundle.vertex) // stays bound to unit 0, uLattice's default
  gl.useProgram(program)

  // Set each uniform with the setter its declared GLSL type needs.
  const setters = {}
  for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
    const { name, type } = gl.getActiveUniform(program, i)
    const at = gl.getUniformLocation(program, name)
    const by = {
      [gl.FLOAT]: (v) => gl.uniform1f(at, v),
      [gl.INT]: (v) => gl.uniform1i(at, v),
      [gl.SAMPLER_2D]: (v) => gl.uniform1i(at, v),
      [gl.FLOAT_VEC2]: (v) => gl.uniform2fv(at, v),
      [gl.FLOAT_VEC3]: (v) => gl.uniform3fv(at, v),
      [gl.FLOAT_VEC4]: (v) => gl.uniform4fv(at, v),
    }
    setters[name] = by[type]
  }
  const set = (values) => {
    for (const [name, v] of Object.entries(values)) setters[name]?.(v)
  }
  set({ ...bundle.uniforms, uSteps: 96, uResolution: [size, size], uExposure: bundle.exposure, uSpark: 1, uDim: 1, uFront: 2, uPulse: 0 })

  const base = bundle.uniforms.uRotation
  return {
    canvas,
    shell: bundle.shell,
    // `turn` is extra rotation in radians from pointer/scroll; the brain itself
    // is raymarched, so turning it here turns it in real 3D, not a flat sprite.
    // `part` draws it smaller, into that fraction of the canvas from its bottom left.
    render(time, turn = 0, tilt = 0, extra = {}, part = 1) {
      set({ ...extra, uTime: time, uRotation: base + turn, uTilt: bundle.uniforms.uTilt + tilt })
      gl.viewport(0, 0, size * part, size * part)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    dispose() {
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
