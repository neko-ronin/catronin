// Confirm before leaving for Tumbler: it eats RAM and GPU and crashes phones.
// Capable machines get a warning they can continue past; phones, tablets and
// weak or software-rendered GPUs get a closed door. Ported from the portfolio's
// Glacial Valley gate. Any page that links Tumbler imports this module.
import './tumbler-gate.css'

const LINK = 'a[href^="https://tumbler.catronin.com"]'

const COPY = {
  ok: {
    title: 'Bring a gaming machine',
    body: 'Tumbler is a full 3D valley. It wants a dedicated GPU or Apple Silicon, WebGL 2, and around 5 GB of free RAM. On lesser hardware it stutters, then stalls.',
    buttons: '<button value="cancel" autofocus>Stay here</button><button value="continue" class="go">Launch Tumbler ↗</button>',
  },
  no: {
    title: 'Not on this device',
    body: 'Tumbler needs a desktop or laptop with a real GPU, WebGL 2, and 8 GB of RAM or more. This one would likely crash. The field note on its clouds reads fine anywhere.',
    buttons: '<a href="/labs/clouds/">Read the field note</a><button value="cancel" autofocus>Close</button>',
  },
}

// Each check is a hint, not a guarantee: browsers don't expose free RAM.
// Runs on the first click so visitors who never click pay nothing.
function deviceUnsuitable() {
  // phones and tablets (iPadOS reports itself as a Mac, so touch gives it away)
  const ua = navigator.userAgent
  if (navigator.userAgentData?.mobile || /Android|iPhone|iPad|iPod|Mobi/i.test(ua) ||
      (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return true
  // Chromium only (others leave it undefined): total RAM in GB, coarsely rounded
  if (navigator.deviceMemory && navigator.deviceMemory < 8) return true
  // null when the browser would render on the CPU instead of a real GPU
  let gl
  try {
    gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
  } catch {
    return true
  }
  if (!gl) return true
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
  gl.getExtension('WEBGL_lose_context')?.loseContext() // hand the probe context back right away
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer)
}

// Canary beacon (same token as the portfolio): pings once per page view,
// the first time the gate opens. Visitor count for free hosting.
const CANARY = 'https://canarytokens.com/feedback/izmcj1295pgp2i13lp7c2i1ql/brand-logo.png'

let gate
function build() {
  new Image().src = CANARY
  const c = COPY[deviceUnsuitable() ? 'no' : 'ok']
  gate = document.createElement('dialog')
  gate.className = 'tumbler-gate'
  gate.setAttribute('aria-labelledby', 'tumbler-gate-title')
  gate.setAttribute('aria-describedby', 'tumbler-gate-body')
  // Static copy only, no visitor data: innerHTML is safe here.
  gate.innerHTML = `<p class="eyebrow">Lab · Tumbler</p>
    <h2 id="tumbler-gate-title">${c.title}</h2>
    <p id="tumbler-gate-body">${c.body}</p>
    <form method="dialog">${c.buttons}</form>`
  // already on the field note: don't offer it
  if (location.pathname.startsWith('/labs/clouds')) gate.querySelector('form a')?.remove()
  gate.addEventListener('close', () => {
    if (gate.returnValue === 'continue') location.href = gate.dataset.href
  })
  gate.addEventListener('click', (e) => e.target === gate && gate.close()) // backdrop click
  document.body.append(gate)
}

document.addEventListener('click', (e) => {
  const a = e.target.closest(LINK)
  if (!a || !window.HTMLDialogElement) return // no <dialog> support: let the link through
  e.preventDefault()
  if (!gate) build()
  gate.dataset.href = a.href
  gate.returnValue = ''
  gate.showModal()
})
