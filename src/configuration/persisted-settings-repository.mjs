import net from 'node:net';
import { CONFIG_PATH } from '../kernel/runtime-environment-paths.mjs';
import { readJson, writeJson } from '../kernel/json-document-store.mjs';
import { DEFAULT_BACKEND_HOST, SETUP_FALLBACK_BACKEND_PORT } from '../kernel/redirector-runtime-constants.mjs';

export function readConfig() {
  return readJson(CONFIG_PATH);
}

export function isIpv4(value) {
  return net.isIPv4(String(value ?? '').trim());
}

export function configuredRedirectIp(config) {
  return config.redirectIp ?? 'auto';
}

export function backendEndpointOf(config) {
  return {
    host: config.backend?.host ?? DEFAULT_BACKEND_HOST,
    port: Number(config.backend?.port ?? SETUP_FALLBACK_BACKEND_PORT),
  };
}

export function saveSetupConfig({ lanIp, pinned, backendPort }) {
  const config = readConfig();
  config.redirectIp = pinned ? lanIp : 'auto';
  config.backend = {
    ...(config.backend ?? {}),
    host: DEFAULT_BACKEND_HOST,
    port: backendPort,
    tls: false,
    rejectUnauthorized: false,
  };
  writeJson(CONFIG_PATH, config);
  return config;
}
