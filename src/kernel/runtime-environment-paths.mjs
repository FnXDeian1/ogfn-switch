import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const CONFIG_PATH = path.join(ROOT, 'config.json');
export const PACKAGE_MANIFEST_PATH = path.join(ROOT, 'package.json');
export const LOG_DIR = path.join(ROOT, 'logs');

export const OUTPUT_DIR = path.join(ROOT, 'out');
export const CERT_DIR = path.join(OUTPUT_DIR, 'certs');
export const SD_FILES_DIR = path.join(OUTPUT_DIR, 'SD card files');
export const SD_HOSTS_DIR = path.join(SD_FILES_DIR, 'atmosphere', 'hosts');
export const SD_EXEFS_PATCHES_DIR = path.join(SD_FILES_DIR, 'atmosphere', 'exefs_patches');
export const HOSTS_FILE = path.join(SD_HOSTS_DIR, 'default.txt');

export const BUNDLED_ASSETS_DIR = path.join(ROOT, 'src', 'assets');
export const BUNDLED_PATCHES_DIR = path.join(BUNDLED_ASSETS_DIR, 'exefs_patches');
export const BUNDLED_OPENSSL_DIR = path.join(BUNDLED_ASSETS_DIR, 'openssl');

export const DEFAULT_CERT_DIR_SETTING = path.relative(ROOT, CERT_DIR).split(path.sep).join('/');

export const CERTIFICATE_FILES = ['ca.crt', 'server.crt', 'server.key'];

export const serviceLogFile = (serviceId) => path.join(LOG_DIR, `${serviceId}.log`);

export const displayPath = (target) => path.relative(ROOT, target) || '.';

export const APP_VERSION = (() => {
  try {
    return JSON.parse(fs.readFileSync(PACKAGE_MANIFEST_PATH, 'utf8')).version ?? '0.0.0';
  } catch {
    return '0.0.0';
  }
})();
