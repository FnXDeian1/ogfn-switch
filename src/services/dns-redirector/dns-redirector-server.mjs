import dgram from 'node:dgram';
import net from 'node:net';
import { createLogOnce, ts } from '../../kernel/structured-timestamp-logger.mjs';
import { redirectPatternsOf } from '../../configuration/redirect-domain-catalog.mjs';
import { frameForTcp } from '../../protocols/dns/dns-wire-format-codec.mjs';
import { closeServer } from '../shared/network-server-lifecycle.mjs';
import { FORWARD, createRedirectPolicy } from './dns-redirect-policy.mjs';
import { forwardOverTcp, forwardOverUdp } from './dns-upstream-forwarder.mjs';

function bindUdp(socket, port, host) {
  return new Promise((resolve, reject) => {
    const onError = (error) => reject(error);
    socket.once('error', onError);
    socket.bind(port, host, () => {
      socket.off('error', onError);
      resolve();
    });
  });
}

function listenTcp(server, port, host) {
  return new Promise((resolve, reject) => {
    const onError = (error) => reject(error);
    server.once('error', onError);
    server.listen(port, host, () => {
      server.off('error', onError);
      resolve();
    });
  });
}

function createTcpMessageReader(socket, onMessage) {
  let buffer = Buffer.alloc(0);
  let expected = -1;
  return (chunk) => {
    buffer = buffer.length ? Buffer.concat([buffer, chunk]) : chunk;
    for (;;) {
      if (expected < 0) {
        if (buffer.length < 2) return;
        expected = buffer.readUInt16BE(0);
        buffer = buffer.subarray(2);
        if (expected < 12) {
          socket.destroy();
          return;
        }
      }
      if (buffer.length < expected) return;

      const message = buffer.subarray(0, expected);
      buffer = buffer.subarray(expected);
      expected = -1;
      onMessage(message);
    }
  };
}

export function createDnsServer(config, { logger = console } = {}) {
  const decide = createRedirectPolicy(config, createLogOnce(logger, config.dns.log));
  const tcpSockets = new Set();
  let udpSocket = null;
  let tcpServer = null;

  const sendUdp = (payload, rinfo) => {
    if (udpSocket) udpSocket.send(payload, rinfo.port, rinfo.address, () => {});
  };

  function onUdpMessage(message, rinfo) {
    const result = decide(message);
    if (!result) return;
    if (result === FORWARD) {
      forwardOverUdp({
        message,
        upstreams: config.dns.upstream,
        respond: (payload) => sendUdp(payload, rinfo),
        isClosed: () => !udpSocket,
      });
      return;
    }
    sendUdp(result, rinfo);
  }

  function onTcpConnection(socket) {
    tcpSockets.add(socket);
    socket.once('close', () => tcpSockets.delete(socket));
    socket.on('error', () => socket.destroy());

    const respond = (payload) => {
      if (!socket.destroyed) socket.write(frameForTcp(payload));
    };
    socket.on('data', createTcpMessageReader(socket, (message) => {
      const result = decide(message);
      if (!result) return;
      if (result === FORWARD) {
        forwardOverTcp({ message, upstreams: config.dns.upstream, respond, isClosed: () => socket.destroyed });
      } else {
        respond(result);
      }
    }));
  }

  async function start() {
    if (udpSocket || tcpServer) throw new Error('DNS server already started');

    const socket = dgram.createSocket('udp4');
    try {
      await bindUdp(socket, config.dns.port, config.dns.bindHost);
    } catch (error) {
      try {
        socket.close();
      } catch {}
      throw new Error(`Could not bind DNS port ${config.dns.port}/udp: ${error.code ?? error.message}`);
    }

    udpSocket = socket;
    socket.on('message', onUdpMessage);
    socket.on('error', (error) => logger.log?.(`${ts()} [dns] socket error: ${error.message}`));

    const port = socket.address().port;
    const server = net.createServer(onTcpConnection);
    try {
      await listenTcp(server, port, config.dns.bindHost);
    } catch (error) {
      await closeServer(server);
      udpSocket.close();
      udpSocket = null;
      throw new Error(`Could not bind DNS port ${port}/tcp: ${error.code ?? error.message}`);
    }

    tcpServer = server;
    logger.log(`${ts()} [dns] redirect target ${config.redirectIp}`);
    logger.log(
      `${ts()} [dns] ${redirectPatternsOf(config).length} redirect entries,`
      + ` ${config.dns.upstream.length} upstream server(s)`,
    );
    logger.log(`${ts()} [dns] listening on udp+tcp ${config.dns.bindHost}:${port}`);
    return port;
  }

  async function stop() {
    for (const socket of tcpSockets) socket.destroy();
    tcpSockets.clear();

    const waits = [];
    if (tcpServer) {
      waits.push(closeServer(tcpServer));
      tcpServer = null;
    }
    if (udpSocket) {
      const socket = udpSocket;
      udpSocket = null;
      waits.push(new Promise((resolve) => {
        try {
          socket.close(() => resolve());
        } catch {
          resolve();
        }
      }));
    }
    await Promise.all(waits);
  }

  return { start, stop };
}
