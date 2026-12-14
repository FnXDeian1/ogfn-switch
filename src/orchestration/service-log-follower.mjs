import fs from 'node:fs';
import { EventEmitter } from 'node:events';
import { serviceLogFile } from '../kernel/runtime-environment-paths.mjs';
import { SERVICE_IDS } from '../kernel/redirector-runtime-constants.mjs';

const SEED_WINDOW_BYTES = 64 * 1024;
const MAX_READ_BYTES = 1024 * 1024;

function readRange(file, from, to) {
  const length = to - from;
  if (length <= 0) return '';
  const buffer = Buffer.alloc(length);
  const fd = fs.openSync(file, 'r');
  try {
    fs.readSync(fd, buffer, 0, length, from);
  } finally {
    fs.closeSync(fd);
  }
  return buffer.toString('utf8');
}

function sizeOf(file) {
  return fs.statSync(file).size;
}

export function orderByTimestamp(seeded) {
  const stamp = (line) => line.slice(0, 19);
  return [...seeded].sort((a, b) => (stamp(a.line) < stamp(b.line) ? -1 : stamp(a.line) > stamp(b.line) ? 1 : 0));
}

export class LogTail extends EventEmitter {
  constructor({ ids = SERVICE_IDS, interval = 400, keep = 600, seedLines = 80 } = {}) {
    super();
    this.ids = ids;
    this.interval = interval;
    this.keep = keep;
    this.seedLines = seedLines;
    this.offsets = new Map();
    this.partials = new Map();
    this.entries = [];
    this.seq = 0;
    this.timer = null;
  }

  file(id) {
    return serviceLogFile(id);
  }

  push(service, text) {
    const entry = { seq: ++this.seq, service, text };
    this.entries.push(entry);
    if (this.entries.length > this.keep) this.entries.splice(0, this.entries.length - this.keep);
    return entry;
  }

  seed() {
    const seeded = [];
    for (const id of this.ids) {
      let size = 0;
      try { size = sizeOf(this.file(id)); } catch {}
      this.offsets.set(id, size);
      if (!size) continue;
      const from = Math.max(0, size - SEED_WINDOW_BYTES);
      const lines = readRange(this.file(id), from, size).split(/\r?\n/).filter((line) => line.trim());
      if (from > 0) lines.shift();
      for (const line of lines.slice(-this.seedLines)) seeded.push({ id, line });
    }
    for (const { id, line } of orderByTimestamp(seeded)) this.push(id, line.trimEnd());
  }

  start() {
    this.seed();
    this.timer = setInterval(() => this.poll(), this.interval);
    this.timer.unref?.();
    return this;
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  read(id, from, to) {
    return readRange(this.file(id), from, to);
  }

  poll() {
    for (const id of this.ids) {
      let size = 0;
      try { size = sizeOf(this.file(id)); } catch { continue; }
      let offset = this.offsets.get(id) ?? 0;
      if (size < offset) {
        offset = 0;
        this.partials.set(id, '');
      }
      if (size === offset) continue;
      const to = Math.min(size, offset + MAX_READ_BYTES);
      let text = '';
      try { text = (this.partials.get(id) ?? '') + this.read(id, offset, to); } catch { continue; }
      this.offsets.set(id, to);
      const lines = text.split(/\r?\n/);
      this.partials.set(id, lines.pop() ?? '');
      for (const line of lines) {
        if (line.trim()) this.emit('line', this.push(id, line.trimEnd()));
      }
    }
  }

  recent() {
    return this.entries.slice();
  }
}
