import { hostMatches, normalizeHost } from './redirect-domain-catalog.mjs';

export function routeFor(sni, config) {
  const host = normalizeHost(sni);
  const route = host
    ? config.routes.find((candidate) => candidate.match && hostMatches(host, candidate.match))
    : null;
  if (!route) return { ...config.backend };

  const { match, ...overrides } = route;
  return { ...config.backend, ...overrides };
}
