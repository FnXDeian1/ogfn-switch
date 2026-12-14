import http from 'node:http';
import {
  allowedOrigin,
  answerPreflight,
  applyCorsHeaders,
  sameToken,
  tokenOf,
} from './control-plane-access-policy.mjs';
import { json, readBody } from './json-http-exchange.mjs';
import { routeKey } from './control-plane-route-table.mjs';

export function createControlPlaneHttpServer({ token, routes, events }) {
  return http.createServer(async (request, response) => {
    const origin = request.headers.origin;
    if (!allowedOrigin(origin)) {
      response.writeHead(403).end();
      return;
    }
    applyCorsHeaders(response, origin);
    if (request.method === 'OPTIONS') {
      answerPreflight(response);
      return;
    }

    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    if (!sameToken(tokenOf(request, url), token)) {
      json(response, 401, { error: 'unauthorized' });
      return;
    }

    if (request.method === 'GET' && url.pathname === '/api/events') {
      events.attach(request, response);
      return;
    }

    const key = routeKey(request.method, url.pathname);
    const handler = Object.hasOwn(routes, key) ? routes[key] : null;
    if (!handler) {
      json(response, 404, { error: 'not found' });
      return;
    }
    try {
      const body = request.method === 'POST' ? await readBody(request) : {};
      json(response, 200, await handler(body));
    } catch (error) {
      json(response, 500, { error: error.message });
    }
  });
}
