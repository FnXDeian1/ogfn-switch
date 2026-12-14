import { DEFAULT_SHIM_PORT, SETUP_FALLBACK_BACKEND_PORT } from '../../kernel/redirector-runtime-constants.mjs';
import { isIpv4, readConfig, saveSetupConfig } from '../../configuration/persisted-settings-repository.mjs';
import { detectLanIpOrLoopback, listLanCandidates } from '../../networking/lan-interface-discovery.mjs';
import { assembleOutputFolder } from '../output-folder/output-folder-assembler.mjs';

export function setupError({ lanIp, backendPort, config }) {
  if (!isIpv4(lanIp)) return `"${lanIp}" is not a valid IPv4 address`;
  const shimPort = Number(config?.shim?.port ?? DEFAULT_SHIM_PORT);
  if (!Number.isInteger(backendPort) || backendPort <= 0 || backendPort > 65535 || backendPort === shimPort) {
    return `invalid backend port "${backendPort}" (${shimPort} is reserved for the shim)`;
  }
  return null;
}

export function resolveRequestedAddress(requested, detected) {
  const pinned = Boolean(requested) && requested !== 'auto' && requested !== detected;
  return { pinned, lanIp: pinned ? String(requested).trim() : detected };
}

export function isAddressOfThisPc(address, candidates = listLanCandidates()) {
  return candidates.some((candidate) => candidate.address === address);
}

export function applySetup({ lanIp: requested = 'auto', backendPort } = {}) {
  const config = readConfig();
  const detected = detectLanIpOrLoopback();
  const { pinned, lanIp } = resolveRequestedAddress(requested, detected);
  const port = Number(backendPort ?? config.backend?.port ?? SETUP_FALLBACK_BACKEND_PORT);

  const error = setupError({ lanIp, backendPort: port, config });
  if (error) return { ok: false, error, steps: [] };
  if (pinned && !isAddressOfThisPc(lanIp)) {
    return { ok: false, error: `${lanIp} is not an address of this PC, so the console could not reach it`, steps: [] };
  }

  const steps = [];
  saveSetupConfig({ lanIp, pinned, backendPort: port });
  steps.push({ id: 'config', ok: true, label: 'Settings saved', detail: `${pinned ? 'Fixed address' : 'Automatic address'} ${lanIp}, backend 127.0.0.1:${port}` });

  const output = assembleOutputFolder();
  steps.push(...output.steps);

  return { ok: output.ok, lanIp, pinned, steps };
}
