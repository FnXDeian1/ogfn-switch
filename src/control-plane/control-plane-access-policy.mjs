import crypto from 'node:crypto';

const ALLOWED_ORIGIN = /^(https?:\/\/tauri\.localhost|tauri:\/\/localhost|https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/i;

export const allowedOrigin = (origin) => !origin || ALLOWED_ORIGIN.test(origin);

export function tokenOf(request, url) {
  const header = String(request.headers.authorization ?? '');
  if (/^bearer\s+/i.test(header)) return header.replace(/^bearer\s+/i, '').trim();
  return url.searchParams.get('token') ?? '';
}

export function sameToken(given, expected) {
  const a = Buffer.from(String(given));
  const b = Buffer.from(String(expected));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export const generateControlToken = () => crypto.randomBytes(24).toString('hex');

export function applyCorsHeaders(response, origin) {
  if (!origin) return;
  response.setHeader('Access-Control-Allow-Origin', origin);
  response.setHeader('Vary', 'Origin');
}

export function answerPreflight(response) {
  response.writeHead(204, {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '600',
  }).end();
}
