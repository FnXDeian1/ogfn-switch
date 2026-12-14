import { parseArgs } from 'node:util';
import { isEntrypoint, onTerminationSignal } from '../../kernel/entrypoint-detection.mjs';
import { log as writeLog } from '../../kernel/structured-timestamp-logger.mjs';
import { DEFAULT_HTTPS_PORT } from '../../kernel/redirector-runtime-constants.mjs';
import { loadConfig } from '../../configuration/gateway-configuration-resolver.mjs';
import { createGateway } from './tls-gateway-server.mjs';

export async function runTlsGatewayProcess(argv = process.argv.slice(2)) {
  const { values } = parseArgs({
    args: argv,
    options: {
      config: { type: 'string' },
      port: { type: 'string' },
    },
  });

  const config = loadConfig(values.config);
  if (values.port) config.proxy.httpsPort = Number(values.port);

  const gateway = createGateway(config);
  const ports = await gateway.start();

  if (ports.httpsPort !== DEFAULT_HTTPS_PORT) {
    writeLog('[gateway] note: the console always dials 443; a custom port is only useful for testing');
  }
  writeLog(`[gateway] allow inbound TCP ${ports.httpsPort} from your console subnet in the firewall`);

  onTerminationSignal(async () => {
    await gateway.stop();
    process.exit(0);
  });
}

if (isEntrypoint(import.meta.url)) await runTlsGatewayProcess();
