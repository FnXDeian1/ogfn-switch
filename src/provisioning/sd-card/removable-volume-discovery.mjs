import fs from 'node:fs';
import path from 'node:path';

export const systemDrive = () => String(process.env.SystemDrive ?? 'C:').toUpperCase();

export function sdRoots() {
  if (process.platform !== 'win32') return [];
  const system = systemDrive();
  const roots = [];
  for (const letter of 'DEFGHIJKLMNOPQRSTUVWXYZ') {
    const root = `${letter}:\\`;
    if (`${letter}:` === system || !fs.existsSync(root)) continue;
    if (
      fs.existsSync(path.join(root, 'Nintendo'))
      || fs.existsSync(path.join(root, 'atmosphere'))
    ) roots.push(root);
  }
  return roots;
}

export function sdTargetProblem(target) {
  const sd = path.resolve(String(target ?? ''));
  if (!target || !fs.existsSync(sd) || !fs.statSync(sd).isDirectory()) {
    return { error: `"${target ?? ''}" is not a drive or folder that can be written to.` };
  }

  const driveRoot = path.parse(sd).root.toUpperCase();
  if (sd.toUpperCase() === driveRoot && driveRoot === `${systemDrive()}\\`) {
    return { error: `${sd} is the Windows system drive. Plug in the SD card and pick its drive letter.` };
  }

  const isDriveRoot = sd.toUpperCase() === driveRoot;
  if (!isDriveRoot && !fs.existsSync(path.join(sd, 'Nintendo'))) {
    return { error: `${sd} is a normal folder, not the SD card root.`, hint: 'Pick the drive letter (E:\\) or the mounted card path.' };
  }
  return null;
}
