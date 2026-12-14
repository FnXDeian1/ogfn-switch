import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { CERT_DIR, CERTIFICATE_FILES } from '../../kernel/runtime-environment-paths.mjs';
import { isEntrypoint } from '../../kernel/entrypoint-detection.mjs';
import { log } from '../../kernel/structured-timestamp-logger.mjs';
import { loadConfig } from '../../configuration/gateway-configuration-resolver.mjs';
import { certSans } from '../../configuration/redirect-domain-catalog.mjs';
import { serverCertificateExtensions } from './x509-extension-profile.mjs';
import { describeOpensslFailure, locateOpenssl } from './openssl-toolchain-locator.mjs';

export function generateCerts({ dir, sans, openssl = locateOpenssl() }) {
  const names = [...new Set(sans.map((name) => name.trim().toLowerCase()).filter(Boolean))];
  if (!names.length) throw new Error('No certificate names were configured.');

  fs.mkdirSync(dir, { recursive: true });

  const caKey = path.join(dir, 'ca.key');
  const caCert = path.join(dir, 'ca.crt');
  const serverKey = path.join(dir, 'server.key');
  const serverCsr = path.join(dir, 'server.csr');
  const serverCert = path.join(dir, 'server.crt');
  const extensions = path.join(dir, 'server.ext');
  const serial = path.join(dir, 'ca.srl');

  const run = (args) => execFileSync(openssl.bin, args, { env: openssl.env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });

  if (!fs.existsSync(caKey) || !fs.existsSync(caCert)) {
    run([
      'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-sha256', '-days', '3650',
      '-keyout', caKey,
      '-out', caCert,
      '-subj', '/CN=Epic LAN Gateway CA',
      '-addext', 'basicConstraints=critical,CA:TRUE',
      '-addext', 'keyUsage=critical,keyCertSign,cRLSign',
    ]);
  }

  fs.rmSync(serial, { force: true });

  run([
    'req', '-newkey', 'rsa:2048', '-nodes', '-sha256',
    '-keyout', serverKey,
    '-out', serverCsr,
    '-subj', '/CN=epic-lan-gateway',
  ]);

  fs.writeFileSync(extensions, serverCertificateExtensions(names));

  run([
    'x509', '-req', '-sha256', '-days', '825',
    '-in', serverCsr,
    '-CA', caCert,
    '-CAkey', caKey,
    '-CAcreateserial',
    '-out', serverCert,
    '-extfile', extensions,
  ]);

  fs.rmSync(serverCsr, { force: true });
  fs.rmSync(extensions, { force: true });

  return { caKey, caCert, serverKey, serverCert, sans: names };
}

export function missingCertificateFiles(dir = CERT_DIR) {
  return CERTIFICATE_FILES.filter((name) => !fs.existsSync(path.join(dir, name)));
}

export const certificatesReady = (dir = CERT_DIR) => missingCertificateFiles(dir).length === 0;

export function ensureCertificates() {
  const missing = missingCertificateFiles();
  if (!missing.length) return { ok: true, generated: false, missing };
  try {
    const config = loadConfig();
    generateCerts({ dir: config.proxy.certDir, sans: certSans(config) });
    return { ok: true, generated: true, missing };
  } catch (error) {
    return { ok: false, generated: false, missing, error: describeOpensslFailure(error) };
  }
}

export function runCertificateAuthorityCli() {
  const config = loadConfig();
  const names = certSans(config);
  const result = generateCerts({ dir: config.proxy.certDir, sans: names });

  log(`[certs] CA: ${result.caCert}`);
  log(`[certs] server certificate: ${result.serverCert}`);
  log(`[certs] ${names.length} DNS names: ${names.join(', ')}`);
  log('[certs] re-run this after changing domains.redirect / extraRedirect.');
}

if (isEntrypoint(import.meta.url)) runCertificateAuthorityCli();
