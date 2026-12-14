import http from 'node:http';
import { createLogOnce, ts } from '../../kernel/structured-timestamp-logger.mjs';
import { closeServer } from '../shared/network-server-lifecycle.mjs';
import { WAITING_ROOM } from './core-shim-endpoints.mjs';
import { createQosResponder } from './qos-datacenter-responder.mjs';
import { createCoreShimRequestHandler } from './core-shim-request-pipeline.mjs';

export function createCoreShim({ config, upstream, listenPort, logger = console }) {
  if (upstream.port === listenPort) {
    throw new Error('Shim listen port must differ from the upstream port');
  }

  const writeLog = (message) => logger.log(`${ts()} ${message}`);
  const logOnce = createLogOnce(logger);
  const qos = config.qos.enabled ? createQosResponder({ config, writeLog }) : null;
  const server = http.createServer(createCoreShimRequestHandler({ config, upstream, qos, logOnce, writeLog }));

  function start() {
    qos?.start();
    return new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(listenPort, '127.0.0.1', () => {
        server.off('error', reject);
        const port = server.address().port;
        writeLog(`[shim] listening on 127.0.0.1:${port}, forwarding to ${upstream.host}:${upstream.port}`);
        writeLog(`[shim] ${WAITING_ROOM} is answered locally with 204 No Content`);
        resolve(port);
      });
    });
  }

  async function stop() {
    qos?.stop();
    server.closeAllConnections?.();
    await closeServer(server);
  }

  return { start, stop, server };
}
