import fs from 'node:fs';
import { EventEmitter } from 'node:events';
import { spawn } from 'node:child_process';
import { LOG_DIR, ROOT, serviceLogFile } from '../kernel/runtime-environment-paths.mjs';
import { SERVICE_START_ORDER } from '../kernel/redirector-runtime-constants.mjs';
import { sleep } from '../kernel/asynchronous-control-flow.mjs';
import { checkPort } from '../networking/tcp-port-availability-probe.mjs';
import { servicesFor } from '../services/redirector-service-catalog.mjs';
import { forceKillProcessTree, waitForExit } from './windows-process-tree-terminator.mjs';

const START_SETTLE_MS = 800;
const STOP_GRACE_MS = 600;
const STOP_WAIT_MS = 1500;

export class ServiceManager extends EventEmitter {
  constructor() {
    super();
    this.children = new Map();
    this.lastLines = new Map();
  }

  has(id) {
    return this.children.has(id);
  }

  pid(id) {
    return this.children.get(id)?.pid;
  }

  lastLine(id) {
    return this.lastLines.get(id) ?? '';
  }

  start(service) {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    const logStream = fs.createWriteStream(serviceLogFile(service.id), { flags: 'a' });
    const child = spawn(process.execPath, [service.script, ...(service.args ?? [])], {
      cwd: ROOT,
      env: process.env,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    this.children.set(service.id, child);

    const record = (text) => {
      this.lastLines.set(service.id, text);
      this.emit('log', service.id, text);
      logStream.write(`${text}\n`);
    };
    const onChunk = (chunk) => {
      for (const text of chunk.toString().split(/\r?\n/)) {
        if (text.trim()) record(text.trimEnd());
      }
    };
    const forget = () => {
      if (this.children.get(service.id) === child) this.children.delete(service.id);
      this.emit('change');
    };

    child.stdout.on('data', onChunk);
    child.stderr.on('data', onChunk);
    child.on('error', (error) => {
      record(`spawn error: ${error.message}`);
      forget();
    });
    child.on('exit', (code) => {
      record(`exited with code ${code ?? 'unknown'}`);
      logStream.end();
      forget();
    });

    this.emit('change');
    return child;
  }

  async startAll(config) {
    const services = servicesFor(config);
    const order = SERVICE_START_ORDER.map((id) => services.find((service) => service.id === id));
    const results = [];
    for (const service of order) {
      const base = { id: service.id, label: service.label, port: service.port };
      if (this.children.has(service.id)) {
        results.push({ ...base, status: 'running', pid: this.pid(service.id) });
        continue;
      }
      if (await checkPort(service.port)) {
        results.push({ ...base, status: 'busy' });
        continue;
      }
      const child = this.start(service);
      await sleep(START_SETTLE_MS);
      if (await checkPort(service.port)) results.push({ ...base, status: 'started', pid: child.pid });
      else results.push({ ...base, status: 'failed', detail: this.lastLine(service.id) });
    }
    return results;
  }

  async stopAll() {
    const children = [...this.children.values()];
    if (!children.length) return 0;

    for (const child of children) {
      try {
        child.kill();
      } catch {}
    }
    await sleep(STOP_GRACE_MS);

    for (const child of children) forceKillProcessTree(child.pid);

    await Promise.race([
      Promise.all(children.map(waitForExit)),
      sleep(STOP_WAIT_MS),
    ]);

    this.children.clear();
    this.emit('change');
    return children.length;
  }

  shutdownSync() {
    for (const child of this.children.values()) {
      try {
        child.kill();
      } catch {}
      forceKillProcessTree(child.pid);
    }
    this.children.clear();
  }
}
