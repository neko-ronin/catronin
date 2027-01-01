// Prints SQL that tags every stored visit from the current worker/vpn-index.js. Run it
// after changing the index; it is safe to repeat.
//   node tools/vibes/retag_vpn.mjs > /tmp/retag.sql
import { fileURLToPath } from 'node:url'
import { VPN } from '../../worker/vpn-index.js'

const quote = (text) => `'${text.replaceAll("'", "''")}'`
export const retag = () => `UPDATE visits SET vpn = CASE asn ${[...VPN].map(([asn, name]) => `WHEN ${asn} THEN ${quote(name)}`).join(' ')} END;
UPDATE places SET vpn = (SELECT COUNT(*) FROM visits v WHERE v.vpn IS NOT NULL AND substr(v.ts, 1, 10) = places.day
  AND IFNULL(v.country, '') = places.country AND IFNULL(v.region, '') = places.region AND IFNULL(v.city, '') = places.city);
`

if (process.argv[1] === fileURLToPath(import.meta.url)) process.stdout.write(retag())
