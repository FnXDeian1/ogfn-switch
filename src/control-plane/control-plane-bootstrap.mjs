import { APP_VERSION } from '../kernel/runtime-environment-paths.mjs';
import { ServiceManager } from '../orchestration/service-process-supervisor.mjs';
import { LogTail } from '../orchestration/service-log-follower.mjs';
import { generateControlToken } from './control-plane-access-policy.mjs';
import { createConsolePresenceTracker } from './console-presence-tracker.mjs';
import { createControlPlaneHttpServer } from './control-plane-http-dispatcher.mjs';
import { createRouteTable } from './control-plane-route-table.mjs';
import { createEventHub } from './server-sent-event-hub.mjs';
import { createStateProjection } from './control-plane-state-projection.mjs';

export function readControlPlaneEnvironment(env = process.env) {
  return {
    token: env.OGFN_CONTROL_TOKEN || generateControlToken(),
    port: Number(env.OGFN_CONTROL_PORT ?? 0),
    watchStdin: env.OGFN_CONTROL_WATCH_STDIN === '1',
  };
}

export function startControlPlane({ token, port, watchStdin } = readControlPlaneEnvironment()) {
  const manager = new ServiceManager();
  const tail = new LogTail().start();
  const events = createEventHub();
  const presence = createConsolePresenceTracker();
  const publicState = createStateProjection({ manager, presence });
  let shuttingDown = false;
  let server = null;

  function shutdown() {
    if (shuttingDown) return;
    shuttingDown = true;
    tail.stop();
    manager.shutdownSync();
    events.closeAll();
    server?.close();
    process.exit(0);
  }

  tail.on('line', (entry) => {
    presence.noteLogLine(entry.text);
    events.broadcast('log', entry);
  });
  manager.on('change', () => events.broadcast('services', { at: Date.now() }));

  const routes = createRouteTable({ manager, tail, publicState, requestShutdown: shutdown });
  server = createControlPlaneHttpServer({ token, routes, events });

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  process.on('exit', () => manager.shutdownSync());

  if (watchStdin) {
    process.stdin.on('end', shutdown);
    process.stdin.on('close', shutdown);
    process.stdin.on('error', shutdown);
    process.stdin.resume();
  }

  server.listen(port, '127.0.0.1', () => {
    process.stdout.write(`${JSON.stringify({ ready: true, port: server.address().port, version: APP_VERSION })}\n`);
  });

  return { server, manager, tail, shutdown };
}
