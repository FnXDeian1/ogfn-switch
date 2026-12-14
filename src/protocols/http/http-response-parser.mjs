const STATUS_LINE = /^HTTP\/1\.[01] (\d{3})/;

export function statusCodeOf(text) {
  const match = STATUS_LINE.exec(text);
  return match ? Number(match[1]) : null;
}

export function decodeChunkedBody(raw) {
  let rest = raw;
  let decoded = '';
  while (rest) {
    const lineEnd = rest.indexOf('\r\n');
    const size = parseInt(rest.slice(0, lineEnd), 16);
    if (!(size > 0)) break;
    decoded += rest.slice(lineEnd + 2, lineEnd + 2 + size);
    rest = rest.slice(lineEnd + 2 + size + 2);
  }
  return decoded;
}

export function parseHttpResponse(text) {
  const status = statusCodeOf(text);
  if (status === null) return null;
  const split = text.indexOf('\r\n\r\n');
  const head = split === -1 ? text : text.slice(0, split);
  const raw = split === -1 ? '' : text.slice(split + 4);
  const body = /^transfer-encoding:\s*chunked/im.test(head) ? decodeChunkedBody(raw) : raw;
  return { status, head, body };
}

export function serializeHttpRequest({ method, requestPath, host, headers = {}, body = '' }) {
  const lines = [`${method} ${requestPath} HTTP/1.1`, `Host: ${host}`, 'Connection: close'];
  for (const [name, value] of Object.entries(headers)) lines.push(`${name}: ${value}`);
  if (body) lines.push(`Content-Length: ${Buffer.byteLength(body)}`);
  return `${lines.join('\r\n')}\r\n\r\n${body}`;
}
