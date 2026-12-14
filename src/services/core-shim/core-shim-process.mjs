import { parseArgs } from 'node:util';
import { isEntrypoint, onTerminationSignal } from '../../kernel/entrypoint-detection.mjs';
import { DEFAULT_SHIM_PORT } from '../../kernel/redirector-runtime-constants.mjs';
import { loadConfig } from '../../configuration/gateway-configuration-resolver.mjs';
import { createCoreShim } from './core-shim-server.mjs';

export async function runCoreShimProcess(argv = process.argv.slice(2)) {
  const { values } = parseArgs({
    args: argv,
    options: {
      config: { type: 'string' },
      listen: { type: 'string', default: String(DEFAULT_SHIM_PORT) },
      upstreamHost: { type: 'string' },
      upstreamPort: { type: 'string' },
    },
  });

  const config = loadConfig(values.config);
  const shim = createCoreShim({
    config,
    upstream: {
      host: values.upstreamHost ?? config.backend.host,
      port: Number(values.upstreamPort ?? config.backend.port),
    },
    listenPort: Number(values.listen),
  });
  await shim.start();

  onTerminationSignal(async () => {
    await shim.stop();
    process.exit(0);
  });
}

if (isEntrypoint(import.meta.url)) await runCoreShimProcess();
