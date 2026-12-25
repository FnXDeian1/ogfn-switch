import { createLogOnce, ts } from '../../kernel/structured-timestamp-logger.mjs';
import { closeServer, listen } from '../shared/network-server-lifecycle.mjs';
import { createSocketRelay } from './bidirectional-socket-relay.mjs';
import { createTlsPassthroughListener } from './tls-passthrough-listener.mjs';
import { createTlsTerminationListener } from './tls-termination-listener.mjs';
import { createPlainHttpListener, createTcpForwardListener, validateTcpForward } from './raw-tcp-forward-listener.mjs';

export function createGateway(config, { logger = console } = {}) {
  const logOnce = createLogOnce(logger, true);
  const warnOnce = createLogOnce(logger, true);
  const relay = createSocketRelay({ idleTimeoutMs: config.proxy.idleTimeoutMs, warnOnce });
  const context = { config, relay, logOnce, warnOnce };
  const forwardServers = [];
  let httpsServer = null;
  let httpServer = null;

  function logStartup({ httpsPort, httpPort, forwards }) {
    logger.log(
      `${ts()} [gateway] mode=${config.proxy.mode} listening on ${config.proxy.bindHost}:${httpsPort}`
      + (httpPort ? ` and :${httpPort}` : ''),
    );
    logger.log(
      `${ts()} [gateway] default upstream ${config.backend.host}:${config.backend.port}`
      + (config.backend.tls ? ' over TLS' : ''),
    );
    if (forwards.length) {
      logger.log(
        `${ts()} [gateway] raw TCP forwards: `
        + forwards.map((item) => `${item.bindHost}:${item.listenPort} -> ${item.host}:${item.port}`).join(', '),
      );
    }
  }

  async function start() {
    if (httpsServer) throw new Error('Gateway already started');

    try {
      httpsServer = config.proxy.mode === 'passthrough'
        ? createTlsPassthroughListener(context)
        : createTlsTerminationListener(context);
      const httpsPort = await listen(httpsServer, config.proxy.httpsPort, config.proxy.bindHost, 'HTTPS');

      let httpPort = null;
      if (config.proxy.httpPort != null) {
        httpServer = createPlainHttpListener(context);
        httpPort = await listen(httpServer, config.proxy.httpPort, config.proxy.bindHost, 'HTTP');
      }

      const forwards = [];
      for (const [index, entry] of config.tcpForwards.entries()) {
        const forward = validateTcpForward(entry, index);
        const server = createTcpForwardListener({ ...context, forward });
        forwardServers.push(server);
        const bindHost = forward.bindHost ?? config.proxy.bindHost;
        const listenPort = await listen(server, forward.listenPort, bindHost, `TCP ${forward.listenPort}`);
        forwards.push({ bindHost, listenPort, host: forward.host, port: forward.port });
      }

      const ports = { httpsPort, httpPort, forwards };
      logStartup(ports);
      return ports;
    } catch (error) {
      await stop();
      throw error;
    }
  }

  async function stop() {
    relay.destroyAll();
    const servers = [httpsServer, httpServer, ...forwardServers];
    forwardServers.length = 0;
    httpsServer = null;
    httpServer = null;
    await Promise.all(servers.map(closeServer));
  }

  return { start, stop };
}
