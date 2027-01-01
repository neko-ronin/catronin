# Deploying catronin.com

Static site, built with Vite, deployed to Cloudflare as a static-asset Worker.
Static asset requests on Cloudflare are free and unlimited — no bandwidth bill.

`wrangler` and `vite` are local devDependencies. There is no global install and there
does not need to be one: `npm run <script>` puts `node_modules/.bin` on PATH for you.

## 1. Install

    npm install

## 2. Build

    npm run build

Output lands in `dist/`.

## 3. Authenticate (once)

    npm run login

Opens a browser for Cloudflare OAuth. Nothing else needs configuring.

## 4. Deploy

    npm run deploy          # builds, then uploads dist/ to the Worker named catronin

Dry-run first if you want to see what would be uploaded without touching production:

    npx wrangler deploy --dry-run

## 5. Attach the domain

Cloudflare dashboard → Workers & Pages → `catronin` → Settings → Domains & Routes
→ Add → Custom domain → `catronin.com`.

The zone is already in the account (nameservers dora/rohin.ns.cloudflare.com), so this
is a single click and TLS is issued automatically.

## 6. Iterate

    npm run dev             # local dev server with hot reload
    npm run build && npm run deploy

## 7. The Good Vibes map (agi.catronin.com)

A second, tiny Worker (`worker/agi.js`, `wrangler.agi.jsonc`) redirects agi.catronin.com to
the map on the home page and logs the visit in a D1 database. First time only:

    npx wrangler d1 create catronin-agi

Add the `database_id` it prints to the entry in `wrangler.agi.jsonc`, then:

    npx wrangler d1 migrations apply catronin-agi --remote -c wrangler.agi.jsonc

Deploy it, before the home page that reads from it. This also creates the subdomain:

    npm run deploy:agi

Locally, run `npm run dev:agi` beside `npm run dev`; vite passes the map's requests to it.

Look at the log (nothing but `/map.json`, which has only places and counts, is public):

    npx wrangler d1 execute catronin-agi --remote -c wrangler.agi.jsonc --command "SELECT browser, os, COUNT(*) AS visits FROM visits GROUP BY 1, 2 ORDER BY 3 DESC"

Free plan, per day for the whole account: 100,000 Worker requests (shared with the site's
videos), 100,000 D1 rows written (two per visit) and 5 million read. Past a limit, requests
fail until midnight UTC; nothing is billed.

Network index: `worker/network-index.js` names the networks tagged VPN or server, for the map
and for the `vpn` and `host` columns of `visits`. After changing it, `npm run deploy:agi`, then re-tag what is stored:

    node tools/vibes/retag.mjs > retag.sql
    npx wrangler d1 execute catronin-agi --remote -c wrangler.agi.jsonc --file retag.sql

Your own town: to keep your visits off the public map (they stay in the log), set it once as a
secret, exactly as the log spells it. Never write it in this repo.

    npx wrangler secret put HIDDEN_PLACE -c wrangler.agi.jsonc     # country/region/city

Rebuild its parts: `python3 tools/vibes/bake_land.py <three.js earth_specular_2048.jpg>`
(coastlines) and `node tools/cat/extract_swim.mjs` (Ronin's underwater pose, from Tumbler).

## Notes

- `wrangler.jsonc` sets `assets.directory = "./dist"` and `not_found_handling =
  "404-page"`. Cloudflare serves the assets directly, except `.mp4` and `.m4a`: those run
  `worker/media.js`, which answers byte-range requests so Safari and iPhones can play them.
  After a deploy: `node tools/media/check_ranges.mjs https://catronin.com`
- Pages-per-file limit is 25 MiB. Anything larger (heavy meshes, HDRIs) belongs in R2:
  10 GB free, zero egress fees.
- Bundle is ~535 kB / ~133 kB gzipped, almost entirely three.js core.
