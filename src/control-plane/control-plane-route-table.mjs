import { readConfig } from '../configuration/persisted-settings-repository.mjs';
import { healthCheck } from '../diagnostics/end-to-end-health-check.mjs';
import { applySetup } from '../provisioning/setup-workflow/initial-setup-workflow.mjs';
import { sdRoots } from '../provisioning/sd-card/removable-volume-discovery.mjs';
import { writeSdPack } from '../provisioning/sd-card/sd-card-package-writer.mjs';
import { openFolder } from './workspace-folder-launcher.mjs';

export function createRouteTable({ manager, tail, publicState, requestShutdown }) {
  return {
    'GET /api/state': async () => publicState(),
    'GET /api/logs': async () => ({ entries: tail.recent() }),
    'POST /api/start': async () => {
      const results = await manager.startAll(readConfig());
      return { results, state: await publicState() };
    },
    'POST /api/stop': async () => {
      const stopped = await manager.stopAll();
      return { stopped, state: await publicState() };
    },
    'POST /api/health': async () => ({ checks: await healthCheck(readConfig()) }),
    'POST /api/setup': async (body) => {
      const result = applySetup({ lanIp: body.lanIp ?? 'auto', backendPort: body.backendPort });
      return { ...result, state: await publicState() };
    },
    'GET /api/sd': async () => ({ drives: sdRoots() }),
    'POST /api/sd': async (body) => writeSdPack(body.target),
    'POST /api/open': async (body) => ({ ok: openFolder(String(body.target ?? '')) }),
    'POST /api/shutdown': async () => {
      setTimeout(requestShutdown, 50);
      return { ok: true };
    },
  };
}

export const routeKey = (method, pathname) => `${method} ${pathname}`;
