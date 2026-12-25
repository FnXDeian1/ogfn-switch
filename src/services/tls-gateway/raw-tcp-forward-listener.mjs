import net from 'node:net';
import { routeFor } from '../../configuration/upstream-route-selector.mjs';

export function createPlainHttpListener({ config, relay, logOnce }) {
  return net.createServer((socket) => {
    const route = routeFor('', config);
    logOnce('http', `[http] -> ${route.host}:${route.port}`);
    relay.wire(socket, net.connect({ host: route.host, port: route.port }));
  });
}

export function validateTcpForward(forward, index) {
  if (!forward || !forward.host || !Number.isInteger(forward.listenPort) || !Number.isInteger(forward.port)) {
    throw new Error(`tcpForwards[${index}] needs "host", integer "listenPort", and integer "port"`);
  }
  if (forward.bindHost !== undefined && typeof forward.bindHost !== 'string') {
    throw new Error(`tcpForwards[${index}].bindHost must be an IP address`);
  }
  return forward;
}

export function createTcpForwardListener({ forward, relay, logOnce }) {
  return net.createServer((socket) => {
    logOnce(
      `forward:${forward.listenPort}`,
      `[forward] tcp :${forward.listenPort} -> ${forward.host}:${forward.port}`,
    );
    relay.wire(socket, net.connect({ host: forward.host, port: forward.port }));
  });
}
