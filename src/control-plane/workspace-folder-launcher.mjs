import fs from 'node:fs';
import { spawn } from 'node:child_process';
import {
  CERT_DIR,
  LOG_DIR,
  OUTPUT_DIR,
  ROOT,
  SD_FILES_DIR,
} from '../kernel/runtime-environment-paths.mjs';

export const OPENABLE = Object.freeze({
  root: ROOT,
  logs: LOG_DIR,
  out: OUTPUT_DIR,
  certs: CERT_DIR,
  'sd-files': SD_FILES_DIR,
});

export function openFolder(target) {
  const folder = Object.hasOwn(OPENABLE, target) ? OPENABLE[target] : null;
  if (!folder) return false;
  fs.mkdirSync(folder, { recursive: true });
  spawn('explorer.exe', [folder], { detached: true, stdio: 'ignore' }).unref();
  return true;
}
