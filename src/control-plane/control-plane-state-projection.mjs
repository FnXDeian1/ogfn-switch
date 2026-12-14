import {
  APP_VERSION,
  CERT_DIR,
  CONFIG_PATH,
  HOSTS_FILE,
  LOG_DIR,
  OUTPUT_DIR,
  ROOT,
  SD_FILES_DIR,
} from '../kernel/runtime-environment-paths.mjs';
import { readConfig } from '../configuration/persisted-settings-repository.mjs';
import { collectState } from '../diagnostics/runtime-state-snapshot.mjs';
import { gatewayClients } from '../networking/console-presence-detector.mjs';
import { certificatesReady } from '../provisioning/certificate-authority/certificate-authority-generator.mjs';

export function createStateProjection({ manager, presence }) {
  return async function publicState() {
    const [state, clients] = await Promise.all([collectState(manager), gatewayClients(readConfig())]);
    presence.noteConnected(clients);
    return {
      version: APP_VERSION,
      root: ROOT,
      lanIp: state.lanIp,
      detected: state.detected,
      configuredIp: state.configuredIp,
      lanInfo: state.lanInfo,
      candidates: state.candidates,
      pinnedMissing: state.pinnedMissing,
      backend: { host: state.backendHost, port: state.backendPort, ...state.backend },
      services: state.services.map(({ id, label, port, online, ms, managed, pid }) => ({ id, label, port, online, ms, managed, pid: pid ?? null })),
      hostsIp: state.hostsIp,
      device: presence.snapshot(clients),
      certsReady: certificatesReady(),
      setupNeeded: !state.output.ready,
      outMissing: state.output.missing,
      qos: state.config.qos ?? null,
      paths: {
        config: CONFIG_PATH,
        logs: LOG_DIR,
        out: OUTPUT_DIR,
        certs: CERT_DIR,
        sdFiles: SD_FILES_DIR,
        hosts: HOSTS_FILE,
      },
    };
  };
}
