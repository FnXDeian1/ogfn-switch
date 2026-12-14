import { CERT_DIR, SD_FILES_DIR, displayPath } from '../../kernel/runtime-environment-paths.mjs';
import { ensureCertificates } from '../certificate-authority/certificate-authority-generator.mjs';
import { generateHostsFile } from '../atmosphere-hosts/atmosphere-hosts-file-generator.mjs';
import { syncBundledPatches } from '../sd-card/sd-card-files-assembler.mjs';

function certificateStep() {
  const certs = ensureCertificates();
  const where = displayPath(CERT_DIR);
  return {
    id: 'certs',
    ok: certs.ok,
    label: 'Certificates',
    detail: certs.ok ? `${certs.generated ? 'Generated in' : 'Already in'} ${where}` : certs.error,
  };
}

function hostsStep() {
  const hosts = generateHostsFile();
  return {
    id: 'hosts',
    ok: hosts.ok,
    label: 'SD hosts file',
    detail: hosts.ok ? `Points at ${hosts.ip}, in ${displayPath(SD_FILES_DIR)}` : hosts.error,
  };
}

function patchesStep() {
  const patches = syncBundledPatches();
  return {
    id: 'patches',
    ok: patches.ok,
    label: 'SSL patches',
    detail: patches.ok
      ? `${patches.folders.map((folder) => `${folder.name} (${folder.count} .ips)`).join(', ')} in ${displayPath(SD_FILES_DIR)}`
      : patches.error,
  };
}

export function assembleOutputFolder() {
  const steps = [certificateStep(), hostsStep(), patchesStep()];
  return { ok: steps.every((step) => step.ok), steps };
}
