// Prints SQL that tags every stored visit from the current worker/network-index.js. Run it
// after changing the index; it is safe to repeat.
//   node tools/vibes/retag.mjs > /tmp/retag.sql
import { fileURLToPath } from 'node:url'
import { SERVERS, VPN } from '../../worker/network-index.js'

const named = (index) => `CASE asn ${[...index].map(([asn, name]) => `WHEN ${asn} THEN '${name.replaceAll("'", "''")}'`).join(' ')} END`
const counted = (column) => `(SELECT COUNT(v.${column}) FROM visits v WHERE substr(v.ts, 1, 10) = places.day
  AND IFNULL(v.country, '') = places.country AND IFNULL(v.region, '') = places.region AND IFNULL(v.city, '') = places.city)`
export const retag = () => `UPDATE visits SET vpn = ${named(VPN)}, host = ${named(SERVERS)};
UPDATE places SET vpn = ${counted('vpn')}, servers = ${counted('host')};
`

if (process.argv[1] === fileURLToPath(import.meta.url)) process.stdout.write(retag())
