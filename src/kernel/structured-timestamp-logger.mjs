export function ts(date = new Date()) {
  return date.toISOString().replace('T', ' ').slice(0, 19);
}

export function log(...args) {
  console.log(ts(), ...args);
}

export function createLogOnce(logger = console, enabled = true) {
  const seen = new Set();
  return (key, message) => {
    if (!enabled || seen.has(key)) return;
    seen.add(key);
    logger.log(`${ts()} ${message}`);
  };
}

const TIMESTAMP = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})\b/;

export function timestampOf(line) {
  const match = TIMESTAMP.exec(String(line));
  return match ? Date.parse(`${match[1]}T${match[2]}Z`) : null;
}
