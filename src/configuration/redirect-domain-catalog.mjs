export const DEFAULT_REDIRECT_PATTERNS = Object.freeze([
  'epicgames.com',
  '*.epicgames.com',
  '*.ol.epicgames.com',
  '*.on.epicgames.com',
  '*.ak.epicgames.com',
  'epicgames.dev',
  '*.epicgames.dev',
  '*.api.epicgames.dev',
  'fortnite.com',
  '*.fortnite.com',
  'unrealengine.com',
  '*.unrealengine.com',
  '*.epicgamescdn.com',
]);

const EPIC_SUFFIXES = Object.freeze([
  '.epicgames.com',
  '.epicgames.dev',
  '.fortnite.com',
  '.unrealengine.com',
  '.epicgamescdn.com',
]);

export const normalizeHost = (host) => String(host ?? '').toLowerCase().trim().replace(/\.$/, '');

export function hostMatches(host, pattern) {
  if (!host) return false;
  const value = normalizeHost(host);
  const glob = normalizeHost(pattern);
  if (!glob) return false;
  if (glob === '*') return true;
  if (glob.startsWith('*.')) {
    const suffix = glob.slice(1);
    return value === glob.slice(2) || value.endsWith(suffix);
  }
  if (glob.startsWith('*')) return value.endsWith(glob.slice(1));
  return value === glob;
}

export function looksEpic(host) {
  const value = normalizeHost(host);
  return EPIC_SUFFIXES.some((suffix) => value.endsWith(suffix));
}

export function redirectPatternsOf(config) {
  return [
    ...(config.domains?.redirect ?? DEFAULT_REDIRECT_PATTERNS),
    ...(config.domains?.extraRedirect ?? []),
    ...(config.domains?.extraHosts ?? []),
  ];
}

export function isRedirectedHost(host, config) {
  return redirectPatternsOf(config).some((pattern) => hostMatches(host, pattern));
}

export function expandRedirectHostnames(config) {
  const names = new Set();
  for (const value of redirectPatternsOf(config)) {
    const pattern = normalizeHost(value);
    if (!pattern || pattern === '*') continue;
    if (pattern.startsWith('*.')) {
      names.add(pattern);
      names.add(pattern.slice(2));
      continue;
    }
    if (!pattern.includes('*')) names.add(pattern);
  }
  return [...names];
}

export const certSans = expandRedirectHostnames;
