// What kind of network a visit came from, by autonomous system number (request.cf.asn).
// Kept in the repo so no visitor's address goes to a lookup service. After a change: see
// "Network index" in DEPLOY.md.
//
// VPN: mostly X4BNet's curated list, "strictly just known VPN networks":
//   https://github.com/X4BNet/lists_vpn/blob/main/input/vpn/ASN.txt, read 2027-01-01
//   MIT, Copyright (c) 2026 X4B (Mathew Heard)
// without its Tor exits, which are not a VPN. Those marked * are our additions: their
// registered holder, from RIPEstat the same day, is a VPN company on that list.
//
// A network is a good hint, not proof: some of these also rent servers to others.
export const VPN = new Map([
  [9009, 'M247 (NordVPN and others)'],
  [20448, 'VPNtranet'],
  [27683, 'VPN de Mexico'],
  [32751, 'Octovpn'],
  [50525, 'PrivadoVPN'],
  [136787, 'NordVPN'],
  [141039, 'NordVPN'], // *
  [147049, 'NordVPN'], // *
  [154050, 'Gaming VPN'],
  [197141, 'Mullvad'],
  [198571, '3xktech'],
  [199218, 'Proton VPN'], // *
  [200373, '3xktech'],
  [207137, 'NordVPN'],
  [207957, 'serv.host'],
  [208172, 'Proton VPN'],
  [208765, 'Bullet Proof VPN'],
  [209103, 'Proton VPN'], // *
  [209854, 'Surfshark'],
  [212238, 'Datacamp'],
  [216025, 'Mullvad'],
  [218659, 'Free VPN One'],
  [218908, 'SSS VPN'],
  [219022, 'Free VPN Global'],
  [219329, 'Flashproxy'],
  [219467, 'Suyou VPN'],
  [397282, 'Castle VPN'],
  [398391, 'Check Point VPN'],
  [401401, 'Unredacted'],
  [401720, 'Unredacted'],
])

// Hosting companies: nobody browses from a rented server, so these are mostly bots and
// scanners, with the odd home-made VPN. Holders checked on RIPEstat, 2027-01-01. The big
// names and whoever has turned up in the log, not every host there is.
//
// Left out on purpose: Cloudflare (13335), Akamai (20940, 36183) and Fastly (54113). Apple's
// iCloud Private Relay and Cloudflare WARP send ordinary people out through those.
export const SERVERS = new Map([
  [8075, 'Microsoft'],
  [8560, 'IONOS'],
  [11878, 'tzulo'],
  [12876, 'Scaleway'],
  [14061, 'DigitalOcean'],
  [14618, 'Amazon'],
  [16276, 'OVH'],
  [16509, 'Amazon'],
  [20473, 'Vultr'],
  [24940, 'Hetzner'],
  [28753, 'Leaseweb'],
  [31898, 'Oracle'],
  [36352, 'ColoCrossing'],
  [37963, 'Alibaba'],
  [45090, 'Tencent'],
  [45102, 'Alibaba'],
  [46562, 'Performive'],
  [47583, 'Hostinger'],
  [51167, 'Contabo'],
  [53667, 'FranTech'],
  [55286, 'ServerMania'],
  [60068, 'Datacamp'],
  [60781, 'Leaseweb'],
  [62240, 'Clouvider'],
  [62567, 'DigitalOcean'],
  [63949, 'Linode'],
  [132203, 'Tencent'],
  [197540, 'netcup'],
  [213230, 'Hetzner'],
  [396982, 'Google Cloud'],
])
