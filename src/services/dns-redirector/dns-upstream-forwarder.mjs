import crypto from 'node:crypto';
import dgram from 'node:dgram';
import net from 'node:net';
import {
  RCODE_SERVFAIL,
  encodeError,
  frameForTcp,
  parseQuery,
  withMessageId,
} from '../../protocols/dns/dns-wire-format-codec.mjs';

const UDP_ATTEMPT_TIMEOUT_MS = 2000;
const TCP_ATTEMPT_TIMEOUT_MS = 3000;

function answerServfail(message, respond) {
  const query = parseQuery(message);
  if (query) respond(encodeError(query, RCODE_SERVFAIL));
}

export function forwardOverUdp({ message, upstreams, respond, isClosed = () => false, attempt = 0 }) {
  if (isClosed()) return;
  if (attempt >= upstreams.length) {
    answerServfail(message, respond);
    return;
  }

  const upstream = upstreams[attempt];
  const upstreamId = crypto.randomInt(0, 0x10000);
  const query = withMessageId(message, upstreamId);
  const socket = dgram.createSocket('udp4');
  let settled = false;

  const finish = (next) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    try {
      socket.close();
    } catch {}
    next();
  };
  const tryNext = () => forwardOverUdp({ message, upstreams, respond, isClosed, attempt: attempt + 1 });
  const timer = setTimeout(() => finish(tryNext), UDP_ATTEMPT_TIMEOUT_MS);

  socket.on('message', (response) => {
    if (response.length < 12 || response.readUInt16BE(0) !== upstreamId) return;
    finish(() => respond(withMessageId(response, message.readUInt16BE(0))));
  });
  socket.on('error', () => finish(tryNext));
  socket.send(query, upstream.port, upstream.address, (error) => {
    if (error) finish(tryNext);
  });
}

export function forwardOverTcp({ message, upstreams, respond, isClosed, attempt = 0 }) {
  if (isClosed()) return;
  if (attempt >= upstreams.length) {
    answerServfail(message, respond);
    return;
  }

  const upstream = upstreams[attempt];
  const upstreamId = crypto.randomInt(0, 0x10000);
  const query = withMessageId(message, upstreamId);
  const connection = net.connect({ host: upstream.address, port: upstream.port });
  let settled = false;
  let received = Buffer.alloc(0);

  const fail = () => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    connection.destroy();
    forwardOverTcp({ message, upstreams, respond, isClosed, attempt: attempt + 1 });
  };
  const timer = setTimeout(fail, TCP_ATTEMPT_TIMEOUT_MS);

  connection.on('connect', () => connection.write(frameForTcp(query)));
  connection.on('data', (chunk) => {
    received = Buffer.concat([received, chunk]);
    if (received.length < 2) return;
    const size = received.readUInt16BE(0);
    if (received.length < size + 2) return;

    settled = true;
    clearTimeout(timer);
    connection.end();
    let payload = Buffer.from(received.subarray(2, 2 + size));
    if (payload.length >= 12 && payload.readUInt16BE(0) === upstreamId) {
      payload = withMessageId(payload, message.readUInt16BE(0));
    }
    respond(payload);
  });
  connection.on('error', fail);
  connection.on('close', fail);
}
