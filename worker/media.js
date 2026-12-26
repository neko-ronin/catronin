// Byte ranges for video and audio. Safari will not play media from a server that
// ignores Range, and Cloudflare's static assets always answer 200 with the whole file.
// wrangler.jsonc sends only media paths here; everything else is served as an asset.
// https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/#range-requests

const STEP = 256 * 1024 // read in big steps: fewer trips through JS, little memory

// The ASSETS binding leaves out Content-Length, and a range reply must state the total.
// Count it by reading the file through once, in constant memory, then remember it: an
// ETag names one exact version of a file, so its size never changes.
const sizes = new Map()
async function sizeOf(asset, again) {
  const known = Number(asset.headers.get('Content-Length')) || sizes.get(asset.headers.get('ETag'))
  if (known) return known
  const reader = (await again()).body.getReader({ mode: 'byob' })
  let size = 0
  for (;;) {
    const { value, done } = await reader.readAtLeast(STEP, new Uint8Array(STEP))
    size += value?.byteLength ?? 0
    if (done) break
  }
  if (asset.headers.has('ETag')) sizes.set(asset.headers.get('ETag'), size)
  return size
}

// 'bytes=a-b', 'bytes=a-' or 'bytes=-n' -> [first, last]. null: ignore the header and
// send everything (malformed, or several ranges). false: nothing in the file matches.
function parseRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!m || (!m[1] && !m[2])) return null
  if (!m[1]) return Number(m[2]) > 0 && size > 0 ? [Math.max(0, size - Number(m[2])), size - 1] : false
  const first = Number(m[1])
  const last = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1
  if (m[2] && Number(m[2]) < first) return null
  return first < size ? [first, last] : false
}

// Copies bytes first..last of `body` to `writable`, then stops reading.
async function copyRange(body, writable, first, last) {
  const reader = body.getReader({ mode: 'byob' })
  const writer = writable.getWriter()
  // Both also report a lost connection here; the catch below already deals with it.
  reader.closed.catch(() => { })
  writer.closed.catch(() => { })
  try {
    for (let at = 0; at <= last;) {
      const { value, done } = await reader.readAtLeast(Math.min(STEP, last + 1 - at), new Uint8Array(STEP))
      if (value?.byteLength) {
        const part = value.subarray(Math.max(0, first - at), last + 1 - at)
        if (part.byteLength) await writer.write(part)
        at += value.byteLength
      }
      if (done) break
    }
    await writer.close()
  } catch (err) {
    await writer.abort(err).catch(() => { }) // the visitor seeked or left: normal for video
  } finally {
    await reader.cancel().catch(() => { })
  }
}

export default {
  async fetch(request, env, ctx) {
    const range = request.method === 'GET' ? request.headers.get('Range') : null
    const asked = new Request(request)
    asked.headers.delete('Range')
    const asset = await env.ASSETS.fetch(asked)
    const type = asset.headers.get('Content-Type') ?? ''
    if (asset.status !== 200 || !/^(video|audio)\//.test(type)) return asset

    const headers = new Headers(asset.headers)
    headers.set('Accept-Ranges', 'bytes')
    // If-Range: a resumed download must not mix bytes from two versions of a file.
    const ifRange = request.headers.get('If-Range')
    const size = range && (!ifRange || ifRange === asset.headers.get('ETag')) ? await sizeOf(asset, () => env.ASSETS.fetch(request.url)) : 0
    const wanted = size ? parseRange(range, size) : null
    if (wanted === null) return new Response(asset.body, { status: 200, headers })

    if (wanted === false) {
      ctx.waitUntil(asset.body.cancel())
      headers.delete('Content-Length')
      headers.set('Content-Range', `bytes */${size}`)
      return new Response(null, { status: 416, headers })
    }

    const [first, last] = wanted
    const { readable, writable } = new FixedLengthStream(last - first + 1)
    ctx.waitUntil(copyRange(asset.body, writable, first, last))
    headers.set('Content-Range', `bytes ${first}-${last}/${size}`)
    headers.set('Content-Length', String(last - first + 1))
    return new Response(readable, { status: 206, headers })
  },
}
