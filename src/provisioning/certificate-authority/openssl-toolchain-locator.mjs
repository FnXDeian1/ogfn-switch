import fs from 'node:fs';
import path from 'node:path';
import { BUNDLED_OPENSSL_DIR, displayPath } from '../../kernel/runtime-environment-paths.mjs';

const BUNDLED_BINARY = path.join(BUNDLED_OPENSSL_DIR, process.platform === 'win32' ? 'openssl.exe' : 'openssl');
const BUNDLED_CONFIG = path.join(BUNDLED_OPENSSL_DIR, 'openssl.cnf');

export function locateOpenssl(env = process.env) {
  if (env.OPENSSL_BIN) return { bin: env.OPENSSL_BIN, env, source: 'OPENSSL_BIN' };
  if (fs.existsSync(BUNDLED_BINARY)) {
    const bundledEnv = { ...env, OPENSSL_CONF: BUNDLED_CONFIG };
    delete bundledEnv.OPENSSL_MODULES;
    delete bundledEnv.OPENSSL_ENGINES;
    return { bin: BUNDLED_BINARY, env: bundledEnv, source: 'bundled' };
  }
  return { bin: 'openssl', env, source: 'PATH' };
}

export function describeOpensslFailure(error) {
  if (error?.code === 'ENOENT') {
    return `OpenSSL was not found. It should be in ${displayPath(BUNDLED_OPENSSL_DIR)}; reinstall OGFN Switch.`;
  }
  return error?.stderr?.toString().trim() || error?.message || 'generation failed';
}
