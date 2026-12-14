import { spawnSync } from 'node:child_process';

export function forceKillProcessTree(pid) {
  if (process.platform !== 'win32' || !pid) return;
  spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
}

export function waitForExit(child) {
  return new Promise((resolve) => {
    if (child.exitCode !== null) {
      resolve();
      return;
    }
    child.once('exit', resolve);
  });
}
