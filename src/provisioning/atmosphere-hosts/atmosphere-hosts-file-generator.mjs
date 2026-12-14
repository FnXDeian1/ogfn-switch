import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { HOSTS_FILE } from '../../kernel/runtime-environment-paths.mjs';
import { isEntrypoint } from '../../kernel/entrypoint-detection.mjs';
import { log } from '../../kernel/structured-timestamp-logger.mjs';
import { loadConfig } from '../../configuration/gateway-configuration-resolver.mjs';
import { firstAddressIn, renderHostsFile } from './atmosphere-hosts-file-renderer.mjs';

export function writeHostsFile({ configFile, out = HOSTS_FILE, ip } = {}) {
  const config = loadConfig(configFile);
  const address = ip ?? config.redirectIp;
  if (!net.isIPv4(address)) {
    throw new Error(`--ip must be an IPv4 address, got "${address}"`);
  }
  const { names, text } = renderHostsFile(config, address);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, text);
  return { out, address, count: names.length };
}

export function generatedHostsIp() {
  try {
    return firstAddressIn(fs.readFileSync(HOSTS_FILE, 'utf8'));
  } catch {
    return null;
  }
}

export function generateHostsFile() {
  try {
    writeHostsFile();
  } catch (error) {
    return { ok: false, error: error.message || 'generation failed' };
  }
  if (!fs.existsSync(HOSTS_FILE)) return { ok: false, error: 'generation failed' };
  return { ok: true, ip: generatedHostsIp() };
}

export function runHostsFileCli(argv = process.argv.slice(2)) {
  const { values } = parseArgs({
    args: argv,
    options: {
      config: { type: 'string' },
      out: { type: 'string', default: HOSTS_FILE },
      ip: { type: 'string' },
    },
  });

  const { out, address, count } = writeHostsFile({ configFile: values.config, out: values.out, ip: values.ip });
  log(`[hosts] wrote ${out} (${count} entries -> ${address})`);
  log('[hosts] copy it to sd:/atmosphere/hosts/ (default.txt, or emummc.txt on emuMMC) and reboot the console.');
  log('[hosts] check sd:/atmosphere/logs/dns_mitm_startup.log on the console to confirm it loaded.');
}

if (isEntrypoint(import.meta.url)) runHostsFileCli();
