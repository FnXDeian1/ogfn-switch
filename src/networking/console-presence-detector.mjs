import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { serviceLogFile } from '../kernel/runtime-environment-paths.mjs';
import { DEFAULT_HTTP_PORT, DEFAULT_HTTPS_PORT } from '../kernel/redirector-runtime-constants.mjs';
import { timestampOf } from '../kernel/structured-timestamp-logger.mjs';
import { ownAddresses } from './lan-interface-discovery.mjs';

export function isOtherDevice(address, own = ownAddresses()) {
  return Boolean(address) && !address.startsWith('127.') && address !== '0.0.0.0' && !own.has(address);
}

export function gatewayPortsOf(config) {
  return new Set([
    Number(config.proxy?.httpsPort ?? DEFAULT_HTTPS_PORT),
    Number(config.proxy?.httpPort ?? DEFAULT_HTTP_PORT),
  ]);
}

const ESTABLISHED_ROW = /^\s*TCP\s+[\d.]+:(\d+)\s+([\d.]+):\d+\s+ESTABLISHED\b/;

export function parseEstablishedClients(netstatOutput, ports, own = ownAddresses()) {
  const clients = new Set();
  for (const line of String(netstatOutput).split(/\r?\n/)) {
    const match = ESTABLISHED_ROW.exec(line);
    if (match && ports.has(Number(match[1])) && isOtherDevice(match[2], own)) clients.add(match[2]);
  }
  return [...clients];
}

export function gatewayClients(config) {
  const ports = gatewayPortsOf(config);
  return new Promise((resolve) => {
    execFile('netstat', ['-ano', '-p', 'TCP'], { windowsHide: true, timeout: 3000 }, (error, stdout) => {
      resolve(error ? [] : parseEstablishedClients(stdout, ports));
    });
  });
}

const CLIENT_LINE = /\bfrom (\d{1,3}(?:\.\d{1,3}){3})\b/;

export function clientFromLogLine(text, own = ownAddresses()) {
  const at = timestampOf(text);
  const match = CLIENT_LINE.exec(String(text));
  if (at === null || !match || !isOtherDevice(match[1], own)) return null;
  return { ip: match[1], at };
}

function readTail(file, bytes) {
  const size = fs.statSync(file).size;
  const length = Math.min(size, bytes);
  const buffer = Buffer.alloc(length);
  const handle = fs.openSync(file, 'r');
  try {
    fs.readSync(handle, buffer, 0, length, size - length);
  } finally {
    fs.closeSync(handle);
  }
  return buffer.toString('utf8');
}

export function lastClientInLogs({ serviceIds = ['proxy', 'shim'], bytes = 512 * 1024 } = {}) {
  const own = ownAddresses();
  let latest = null;
  for (const id of serviceIds) {
    let text;
    try {
      text = readTail(serviceLogFile(id), bytes);
    } catch {
      continue;
    }
    for (const line of text.split(/\r?\n/)) {
      const client = clientFromLogLine(line, own);
      if (client && (!latest || client.at > latest.at)) latest = client;
    }
  }
  return latest;
}
