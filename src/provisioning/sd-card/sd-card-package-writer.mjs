import fs from 'node:fs';
import path from 'node:path';
import { HOSTS_FILE, SD_EXEFS_PATCHES_DIR } from '../../kernel/runtime-environment-paths.mjs';
import { generatedHostsIp } from '../atmosphere-hosts/atmosphere-hosts-file-generator.mjs';
import { assembleSdCardFiles, countIps } from './sd-card-files-assembler.mjs';
import { sdTargetProblem } from './removable-volume-discovery.mjs';

function copyPatches(sd, folders, steps) {
  const exefs = path.join(sd, 'atmosphere', 'exefs_patches');
  for (const { name } of folders) {
    const destination = path.join(exefs, name);
    try {
      fs.cpSync(path.join(SD_EXEFS_PATCHES_DIR, name), destination, { recursive: true, force: true });
      steps.push({ ok: true, label: name, detail: `${countIps(destination)} .ips` });
    } catch (error) {
      steps.push({ ok: false, label: name, detail: error.message });
      return { ok: false, error: `Could not copy ${name}: ${error.message}`, steps };
    }
  }
  return null;
}

function installHostsFile(sd, lanIp, steps) {
  const hostsDir = path.join(sd, 'atmosphere', 'hosts');
  fs.mkdirSync(hostsDir, { recursive: true });
  const names = ['default.txt'];
  if (fs.existsSync(path.join(hostsDir, 'emummc.txt'))) names.push('emummc.txt');

  for (const name of names) {
    const file = path.join(hostsDir, name);
    if (fs.existsSync(file)) fs.copyFileSync(file, `${file}.bak`);
    fs.copyFileSync(HOSTS_FILE, file);
    steps.push({ ok: true, label: `hosts/${name}`, detail: lanIp });
  }
}

export function writeSdPack(target) {
  const problem = sdTargetProblem(target);
  if (problem) return { ok: false, ...problem, steps: [] };
  const sd = path.resolve(String(target));

  const steps = [];
  const prepared = assembleSdCardFiles();
  if (!prepared.patches.ok) return { ok: false, error: prepared.patches.error, steps };
  if (!prepared.hosts.ok) {
    steps.push({ ok: false, label: 'hosts', detail: prepared.hosts.error });
    return { ok: false, error: 'The hosts file could not be generated.', steps };
  }
  const lanIp = generatedHostsIp();
  if (!lanIp) {
    steps.push({ ok: false, label: 'hosts', detail: 'generated file has no address' });
    return { ok: false, error: 'The generated hosts file has no address.', steps };
  }

  const patchFailure = copyPatches(sd, prepared.patches.folders, steps);
  if (patchFailure) return patchFailure;

  installHostsFile(sd, lanIp, steps);
  return { ok: true, sd, lanIp, steps };
}
