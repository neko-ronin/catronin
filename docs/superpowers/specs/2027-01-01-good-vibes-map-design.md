# Good Vibes map

People who open `agi.catronin.com` land on a hologram war table on the catronin.com
home page. It shows where visitors came from and launches the "Good Vibes Swarm" at them.

## Decided by the owner

- `agi.catronin.com` is only a redirect, to the home page scrolled to the widget.
- Location blocks come in several sizes, for how precisely an IP could be placed.
- Scene: a global launch from ground silos and satellites, with a "Good Vibes Swarm"
  launched alert, like a film's war room. It must look very sci-fi, and still belong
  to the site.
- Cat Ronin floats beside it with Tumbler's underwater swim, looking at the map, then
  at the visitor, back and forth.
- The Boltzmann brain from the top of the page initiates, wills and projects the map: it
  comes over, gathers light, and its beam brings the map up. It wills each launch too.
- Typical visitor information is stored for later analysis and never shown in the widget.
- Stay inside Cloudflare's free plan.

## Approach

Draw the hologram inside the existing night scene (`night.js`), pinned to a DOM box the
way the 3D title is. One renderer, one cat. Rejected: a second canvas (a second 1.6 MB
cat and GPU context) and a globe (hides half the visitors).

## Parts

| Part | File |
|---|---|
| Redirect, visitor log, public map JSON | `worker/agi.js`, `wrangler.agi.jsonc`, `worker/agi-migrations/` |
| Projection, land mask, launch schedule | `src/home/vibes-geo.js`, `public/vibes/land.png` |
| Hologram (night) | `src/home/hologram.js` |
| Section and readouts (night only) | `src/home/vibes.jsx`, `home.css` |
| The brain, and when it does what | `src/home/brain.js`, `willAt` in `src/home/vibes-geo.js` |
| Underwater swim | `src/home/swim.js`, `swim.clip.json` |

## Data

- `visits`: one private row per visit: time, place, timezone, network, device, browser,
  OS, language, referring site, campaign tags, VPN or hosting company (from `worker/network-index.js`). Kept 365 days. **No** IP address, full
  user agent or visitor ID, so it counts visits, not people.
- `places`: one public row per day and place, with a count. Kept 30 days. `/map.json`
  reads only this table.
- Free plan: two rows written per visit (100,000 a day allowed), and the map query is
  cached for a minute, so it reads thousands of rows, not millions. Worker requests
  (100,000 a day) are shared with the site's videos and are the limit to watch.
- Logging must never stop the redirect.

## Must not

- Look like a real alert: no strobing, no real missile sites, flowers on impact.
- Show invented visitors. Swarms may fly to random land, but only real visits get a block.
- Appear on the paper version, or describe itself: no heading or introduction.
- Break the page without WebGPU/WebGL, with reduced motion, or when the map cannot load.
