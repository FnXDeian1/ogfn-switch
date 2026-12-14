import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function isEntrypoint(moduleUrl) {
  return Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(moduleUrl);
}

export function onTerminationSignal(handler) {
  let handled = false;
  const run = async () => {
    if (handled) return;
    handled = true;
    await handler();
  };
  process.on('SIGINT', run);
  process.on('SIGTERM', run);
}
