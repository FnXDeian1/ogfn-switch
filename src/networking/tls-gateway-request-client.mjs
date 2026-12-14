import tls from 'node:tls';
import { parseHttpResponse, serializeHttpRequest, statusCodeOf } from '../protocols/http/http-response-parser.mjs';

function openGatewaySocket({ servername, host, port, timeout }, onSettle) {
  const socket = tls.connect({ host, port, servername, rejectUnauthorized: false });
  let settled = false;
  const finish = (result) => {
    if (settled) return;
    settled = true;
    socket.destroy();
    onSettle(result);
  };
  socket.setTimeout(timeout);
  socket.once('timeout', () => finish({ ok: false, error: 'timeout' }));
  socket.once('error', (error) => finish({ ok: false, error: error.code ?? error.message }));
  return { socket, finish };
}

export function fetchOverTls(servername, requestPath, { port = 443, host = '127.0.0.1', timeout = 5000 } = {}) {
  return new Promise((resolve) => {
    const { socket, finish } = openGatewaySocket({ servername, host, port, timeout }, resolve);
    let buffered = '';
    socket.once('secureConnect', () => {
      socket.write(serializeHttpRequest({ method: 'GET', requestPath, host: servername }));
    });
    socket.on('data', (chunk) => {
      buffered += chunk.toString('latin1');
      const status = statusCodeOf(buffered);
      if (status !== null) finish({ ok: true, status });
    });
  });
}

export function requestOverTls(servername, requestPath, { method = 'GET', headers = {}, body = '', port = 443, host = '127.0.0.1', timeout = 5000 } = {}) {
  return new Promise((resolve) => {
    const { socket, finish } = openGatewaySocket({ servername, host, port, timeout }, resolve);
    const chunks = [];
    socket.once('secureConnect', () => {
      socket.write(serializeHttpRequest({ method, requestPath, host: servername, headers, body }));
    });
    socket.on('data', (chunk) => chunks.push(chunk));
    socket.once('end', () => {
      const response = parseHttpResponse(Buffer.concat(chunks).toString('utf8'));
      finish(response ? { ok: true, status: response.status, body: response.body } : { ok: false, error: 'no HTTP answer' });
    });
  });
}
