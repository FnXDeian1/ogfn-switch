import {
  DEFAULT_DNS_PORT,
  DEFAULT_HTTPS_PORT,
  DEFAULT_SHIM_PORT,
  SERVICE_IDS,
} from '../kernel/redirector-runtime-constants.mjs';

export { SERVICE_IDS };

export const SERVICE_ENTRYPOINTS = Object.freeze({
  dns: 'src/services/dns-redirector/dns-redirector-process.mjs',
  proxy: 'src/services/tls-gateway/tls-gateway-process.mjs',
  shim: 'src/services/core-shim/core-shim-process.mjs',
});

export function servicesFor(config = {}) {
  const shimPort = Number(config.shim?.port ?? DEFAULT_SHIM_PORT);
  return [
    {
      id: 'dns',
      label: 'DNS',
      port: Number(config.dns?.port ?? DEFAULT_DNS_PORT),
      script: SERVICE_ENTRYPOINTS.dns,
      args: [],
    },
    {
      id: 'proxy',
      label: 'TLS gateway',
      port: Number(config.proxy?.httpsPort ?? DEFAULT_HTTPS_PORT),
      script: SERVICE_ENTRYPOINTS.proxy,
      args: [],
    },
    {
      id: 'shim',
      label: 'Core Shim',
      port: shimPort,
      script: SERVICE_ENTRYPOINTS.shim,
      args: shimPort === DEFAULT_SHIM_PORT ? [] : ['--listen', String(shimPort)],
    },
  ];
}
