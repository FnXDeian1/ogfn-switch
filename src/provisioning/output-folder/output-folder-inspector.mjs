import fs from 'node:fs';
import { HOSTS_FILE, OUTPUT_DIR } from '../../kernel/runtime-environment-paths.mjs';
import { certificatesReady } from '../certificate-authority/certificate-authority-generator.mjs';
import { bundledPatchFolders, stalePatchFolders } from '../sd-card/sd-card-files-assembler.mjs';

export function outputFolderStatus() {
  if (!fs.existsSync(OUTPUT_DIR)) return { exists: false, ready: false, missing: ['certs', 'hosts', 'patches'] };
  const missing = [];
  if (!certificatesReady()) missing.push('certs');
  if (!fs.existsSync(HOSTS_FILE)) missing.push('hosts');
  if (!bundledPatchFolders().length || stalePatchFolders().length) missing.push('patches');
  return { exists: true, ready: missing.length === 0, missing };
}

export const setupNeeded = () => !outputFolderStatus().ready;
