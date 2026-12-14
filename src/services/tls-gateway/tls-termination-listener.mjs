import net from 'node:net';
import path from 'node:path';
import tls from 'node:tls';
import { routeFor } from '../../configuration/upstream-route-selector.mjs';
import { readCertFile } from '../shared/network-server-lifecycle.mjs';
import { traceHttpExchange } from './http-exchange-tracer.mjs';

function connectUpstream(route, sni) {
  return route.tls
    ? tls.connect({
        host: route.host,
        port: route.port,
        servername: route.servername || sni || undefined,
        rejectUnauthorized: route.rejectUnauthorized !== false,
      })
    : net.connect({ host: route.host, port: route.port });
}

export function createTlsTerminationListener({ config, relay, logOnce, warnOnce }) {
  const key = readCertFile(path.join(config.proxy.certDir, 'server.key'));
  const cert = readCertFile(path.join(config.proxy.certDir, 'server.crt'));

  const pendingHandshakes = new WeakSet();
  const server = tls.createServer({ key, cert, handshakeTimeout: 15000 }, (socket) => {
    if (socket._parent) pendingHandshakes.delete(socket._parent);
    const sni = (socket.servername || '').toLowerCase().slice(0, 255);
    const route = routeFor(sni, config);
    logOnce(
      `tls:${sni}`,
      `[tls] ${sni || '(no-sni)'} -> ${route.host}:${route.port}${route.tls ? ' over TLS' : ''}`,
    );

    const upstream = connectUpstream(route, sni);
    relay.wire(socket, upstream);
    traceHttpExchange(socket, upstream, sni || '(no-sni)', logOnce);
  });

  server.on('connection', (socket) => {
    relay.track(socket);
    const remote = socket.remoteAddress ?? 'unknown';
    pendingHandshakes.add(socket);
    logOnce(`conn:${remote}`, `[conn] tcp from ${remote}`);
    socket.once('close', () => {
      if (pendingHandshakes.has(socket)) {
        warnOnce(
          `conn-abort:${remote}`,
          `[conn] ${remote} closed during the TLS handshake (certificate rejected by client?)`,
        );
      }
    });
  });
  server.on('tlsClientError', (error, socket) => {
    const remote = socket?.remoteAddress ?? 'unknown';
    warnOnce(
      `tls-client:${remote}:${error.code ?? error.message}`,
      `[tls] handshake failed from ${remote}: ${error.code ?? error.message}`,
    );
  });

  return server;
}
