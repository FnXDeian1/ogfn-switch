import net from 'node:net';

export function parseUpstream(value) {
  if (value && typeof value === 'object') return value;

  const raw = String(value).trim();
  let address = raw;
  let port = 53;
  const match = /^(.+):(\d+)$/.exec(raw);
  if (match) {
    address = match[1];
    port = Number(match[2]);
  }
  address = address.replace(/^\[|\]$/g, '');
  if (!net.isIPv4(address)) {
    throw new Error(`DNS upstream must be an IPv4 address, got "${value}"`);
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`DNS upstream has an invalid port: "${value}"`);
  }
  return { address, port };
}
