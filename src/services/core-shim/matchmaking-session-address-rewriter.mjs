import { headersForRewrittenBody } from './upstream-backend-client.mjs';

export const isLoopback = (address) => typeof address === 'string'
  && (address === 'localhost' || address === '::1' || /^(::ffff:)?127\./.test(address));

export function pointSessionsAtLan(value, lanIp, changed = []) {
  if (Array.isArray(value)) {
    for (const entry of value) pointSessionsAtLan(entry, lanIp, changed);
  } else if (value && typeof value === 'object' && isLoopback(value.serverAddress)) {
    changed.push(`${value.id ?? 'session'} ${value.serverAddress}:${value.serverPort ?? '?'} -> ${lanIp}`);
    value.serverAddress = lanIp;
  }
  return changed;
}

export function sendRewrittenSessions({ upstreamRes, res, lanIp, writeLog }) {
  const chunks = [];
  upstreamRes.on('data', (chunk) => chunks.push(chunk));
  upstreamRes.on('end', () => {
    const original = Buffer.concat(chunks);
    let body = original;
    try {
      const json = JSON.parse(original.toString('utf8'));
      const changed = pointSessionsAtLan(json, lanIp);
      if (changed.length) {
        body = Buffer.from(JSON.stringify(json));
        for (const entry of changed) writeLog(`[shim] game server ${entry}`);
      }
    } catch {
    }
    res.writeHead(upstreamRes.statusCode ?? 502, headersForRewrittenBody(upstreamRes.headers, body, { changed: body !== original }));
    res.end(body);
  });
  upstreamRes.on('error', () => res.destroy());
}
