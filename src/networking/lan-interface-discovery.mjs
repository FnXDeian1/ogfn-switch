import dgram from 'node:dgram';
import os from 'node:os';

const VIRTUAL_ADAPTER = /vpn|virtual|vmware|vbox|vethernet|hyper-?v|loopback|radmin|wireguard|wintun|proton|nordlynx|mullvad|surfshark|expressvpn|openvpn|softether|hamachi|tailscale|zerotier|docker|wsl|tun|tap\d/i;

export function isPrivateV4(address) {
  return address.startsWith('192.168.')
    || address.startsWith('10.')
    || /^172\.(1[6-9]|2\d|3[01])\./.test(address);
}

export function isUnusableV4(address) {
  return address.startsWith('169.254.')
    || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(address)
    || address === '0.0.0.0';
}

export function isVirtualAdapter(name) {
  return VIRTUAL_ADAPTER.test(name);
}

export function defaultRouteAddress() {
  for (const target of ['8.8.8.8', '1.1.1.1']) {
    let socket;
    try {
      socket = dgram.createSocket('udp4');
      socket.connect(53, target);
      const address = socket.address().address;
      if (address && address !== '0.0.0.0') return address;
    } catch {
    } finally {
      try { socket?.close(); } catch {}
    }
  }
  return null;
}

export function scoreLanCandidate({ name, address, routed }) {
  const virtual = isVirtualAdapter(name);
  let score = virtual ? -40 : 10;
  if (isPrivateV4(address)) score += 25;
  else if (address !== routed) score -= 30;
  if (address.startsWith('192.168.')) score += 5;
  if (address === routed) score += virtual ? 0 : 15;
  return { name, address, score, virtual };
}

export function rankLanCandidates(interfaces, routed) {
  const candidates = [];
  for (const [name, addresses] of Object.entries(interfaces)) {
    for (const entry of addresses ?? []) {
      if (entry.family !== 'IPv4' || entry.internal) continue;
      if (isUnusableV4(entry.address)) continue;
      candidates.push(scoreLanCandidate({ name, address: entry.address, routed }));
    }
  }
  return candidates.sort((a, b) => b.score - a.score);
}

export function listLanCandidates() {
  return rankLanCandidates(os.networkInterfaces(), defaultRouteAddress());
}

export function detectLanIp() {
  const candidates = listLanCandidates();
  if (!candidates.length) {
    throw new Error('Could not detect a LAN IPv4 address. Set "redirectIp" in config.json to this PC\'s LAN IP.');
  }
  return candidates[0].address;
}

export function detectLanIpOrLoopback() {
  return listLanCandidates()[0]?.address ?? '127.0.0.1';
}

export function ownAddresses() {
  return new Set(Object.values(os.networkInterfaces()).flat().filter(Boolean).map((entry) => entry.address));
}
