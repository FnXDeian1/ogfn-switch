import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { CONFIG_PATH, DEFAULT_CERT_DIR_SETTING, ROOT } from '../kernel/runtime-environment-paths.mjs';
import {
  DEFAULT_BACKEND_HOST,
  DEFAULT_DNS_PORT,
  DEFAULT_HTTPS_PORT,
  DEFAULT_QOS_PORT,
  DEFAULT_QOS_REGION,
  RESOLVER_FALLBACK_BACKEND_PORT,
} from '../kernel/redirector-runtime-constants.mjs';
import { detectLanIp } from '../networking/lan-interface-discovery.mjs';
import { DEFAULT_REDIRECT_PATTERNS } from './redirect-domain-catalog.mjs';
import { parseUpstream } from './dns-upstream-parser.mjs';

function resolveProxy(partial) {
  const proxy = {
    mode: 'terminate',
    bindHost: '0.0.0.0',
    httpsPort: DEFAULT_HTTPS_PORT,
    httpPort: null,
    certDir: DEFAULT_CERT_DIR_SETTING,
    idleTimeoutMs: 0,
    ...partial,
  };
  proxy.certDir = path.isAbsolute(proxy.certDir) ? proxy.certDir : path.join(ROOT, proxy.certDir);
  if (proxy.mode !== 'terminate' && proxy.mode !== 'passthrough') {
    throw new Error('proxy.mode must be either "terminate" or "passthrough"');
  }
  return proxy;
}

function resolveDns(partial) {
  const dns = {
    bindHost: '0.0.0.0',
    port: DEFAULT_DNS_PORT,
    upstream: ['1.1.1.1', '8.8.8.8'],
    ttl: 30,
    log: true,
    logAll: false,
    ...partial,
  };
  dns.upstream = (dns.upstream ?? []).map(parseUpstream);
  return dns;
}

function resolveQos(partial = {}) {
  const qos = {
    enabled: true,
    bindHost: '0.0.0.0',
    port: DEFAULT_QOS_PORT,
    region: DEFAULT_QOS_REGION,
    ...partial,
  };
  qos.port = Number(qos.port);
  qos.region = String(qos.region).toUpperCase();
  if (!Number.isInteger(qos.port) || qos.port < 1 || qos.port > 65535) {
    throw new Error(`qos.port must be a UDP port, got "${partial.port}"`);
  }
  if (!/^[A-Z0-9]{1,16}$/.test(qos.region)) {
    throw new Error(`qos.region must be a region id such as NAE, got "${partial.region}"`);
  }
  return qos;
}

function resolveBuildAliases(partial) {
  return Object.fromEntries(Object.entries(partial ?? { 7463579: '7609292' })
    .map(([from, to]) => [String(from), String(to)])
    .filter(([from, to]) => /^\d+$/.test(from) && /^\d+$/.test(to)));
}

function resolveXmpp(partial = {}, redirectIp) {
  const xmpp = {
    enabled: true,
    bindHost: redirectIp,
    port: 5222,
    ...partial,
  };
  xmpp.port = Number(xmpp.port);
  if (typeof xmpp.enabled !== 'boolean') throw new Error('xmpp.enabled must be true or false');
  if (!Number.isInteger(xmpp.port) || xmpp.port < 1 || xmpp.port > 65535) {
    throw new Error(`xmpp.port must be a TCP port, got "${partial.port}"`);
  }
  if (!net.isIPv4(xmpp.bindHost)) throw new Error(`xmpp.bindHost must be an IPv4 address, got "${xmpp.bindHost}"`);
  return xmpp;
}

export function resolveConfig(partial = {}) {
  const redirectIp = !partial.redirectIp || partial.redirectIp === 'auto'
    ? detectLanIp()
    : partial.redirectIp;
  if (!net.isIPv4(redirectIp)) {
    throw new Error(`redirectIp must be an IPv4 address, got "${redirectIp}"`);
  }

  const backend = {
    host: DEFAULT_BACKEND_HOST,
    port: RESOLVER_FALLBACK_BACKEND_PORT,
    tls: false,
    servername: null,
    rejectUnauthorized: false,
    ...partial.backend,
  };
  const xmpp = resolveXmpp(partial.xmpp, redirectIp);
  const tcpForwards = [...(partial.tcpForwards ?? [])];
  if (xmpp.enabled && !tcpForwards.some((entry) => entry?.purpose === 'xmpp')) {
    tcpForwards.push({
      purpose: 'xmpp',
      bindHost: xmpp.bindHost,
      listenPort: xmpp.port,
      host: backend.host,
      port: backend.port,
    });
  }

  return {
    redirectIp,
    domains: {
      redirect: partial.domains?.redirect ?? [...DEFAULT_REDIRECT_PATTERNS],
      extraRedirect: partial.domains?.extraRedirect ?? [],
      extraHosts: partial.domains?.extraHosts ?? [],
    },
    backend,
    proxy: resolveProxy(partial.proxy),
    dns: resolveDns(partial.dns),
    qos: resolveQos(partial.qos),
    xmpp,
    shim: { ...partial.shim },
    buildAliases: resolveBuildAliases(partial.buildAliases),
    tcpForwards,
    routes: partial.routes ?? [],
  };
}

export function loadConfig(file) {
  const configPath = file ? path.resolve(file) : CONFIG_PATH;
  const raw = fs.existsSync(configPath)
    ? JSON.parse(fs.readFileSync(configPath, 'utf8'))
    : {};
  return resolveConfig(raw);
}
