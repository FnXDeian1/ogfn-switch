import fs from 'node:fs';
import path from 'node:path';
import { BUNDLED_PATCHES_DIR, SD_EXEFS_PATCHES_DIR, displayPath } from '../../kernel/runtime-environment-paths.mjs';
import { generateHostsFile } from '../atmosphere-hosts/atmosphere-hosts-file-generator.mjs';

export function directoryNames(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch {
    return [];
  }
}

export function countIps(dir) {
  let total = 0;
  try {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) total += countIps(full);
      else if (entry.name.toLowerCase().endsWith('.ips')) total += 1;
    }
  } catch {}
  return total;
}

export const bundledPatchFolders = () => directoryNames(BUNDLED_PATCHES_DIR);

export function stalePatchFolders() {
  return bundledPatchFolders().filter((name) => (
    countIps(path.join(SD_EXEFS_PATCHES_DIR, name)) < countIps(path.join(BUNDLED_PATCHES_DIR, name))
  ));
}

export function syncBundledPatches() {
  const names = bundledPatchFolders();
  if (!names.length) {
    return { ok: false, error: `No patches in ${displayPath(BUNDLED_PATCHES_DIR)}`, folders: [] };
  }
  const folders = [];
  for (const name of names) {
    const destination = path.join(SD_EXEFS_PATCHES_DIR, name);
    try {
      fs.cpSync(path.join(BUNDLED_PATCHES_DIR, name), destination, { recursive: true, force: true });
    } catch (error) {
      return { ok: false, error: `Could not copy ${name}: ${error.message}`, folders };
    }
    folders.push({ name, count: countIps(destination) });
  }
  return { ok: true, folders };
}

export function assembleSdCardFiles() {
  const patches = syncBundledPatches();
  const hosts = generateHostsFile();
  return { ok: patches.ok && hosts.ok, patches, hosts };
}
