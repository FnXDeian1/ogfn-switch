import net from 'node:net';
import { parseArgs } from 'node:util';
import { isEntrypoint, onTerminationSignal } from '../../kernel/entrypoint-detection.mjs';
import { log as writeLog } from '../../kernel/structured-timestamp-logger.mjs';
import { loadConfig } from '../../configuration/gateway-configuration-resolver.mjs';
import { createDnsServer } from './dns-redirector-server.mjs';

export async function runDnsRedirectorProcess(argv = process.argv.slice(2)) {
  const { values } = parseArgs({
    args: argv,
    options: {
      config: { type: 'string' },
      port: { type: 'string' },
      ip: { type: 'string' },
    },
  });

  const config = loadConfig(values.config);
  if (values.port) config.dns.port = Number(values.port);
  if (values.ip) {
    if (!net.isIPv4(values.ip)) throw new Error(`--ip must be an IPv4 address, got "${values.ip}"`);
    config.redirectIp = values.ip;
  }

  const server = createDnsServer(config);
  await server.start();
  writeLog(`[dns] set the console DNS to ${config.redirectIp} (this PC) and keep this process running`);

  onTerminationSignal(async () => {
    await server.stop();
    process.exit(0);
  });
}

if (isEntrypoint(import.meta.url)) await runDnsRedirectorProcess();
