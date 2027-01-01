// Networks known to carry VPN traffic, by autonomous system number (request.cf.asn).
//
// Mostly X4BNet's curated list, "strictly just known VPN networks":
//   https://github.com/X4BNet/lists_vpn/blob/main/input/vpn/ASN.txt, read 2027-01-01
//   MIT, Copyright (c) 2026 X4B (Mathew Heard)
// without its Tor exits, which are not a VPN. Those marked * are our additions: their
// registered holder, from RIPEstat the same day, is a VPN company on that list.
//
// A network is a good hint, not proof. Some here also rent servers to others, and a VPN
// on an ordinary host (DigitalOcean, Hetzner) is missed: calling those VPNs would mislabel
// every bot and server on them. Kept in the repo so no visitor's address goes to a lookup
// service. After a change: see "VPN index" in DEPLOY.md.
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
