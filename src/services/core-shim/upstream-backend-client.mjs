import http from 'node:http';

export function fetchUpstream(upstream, req, requestPath) {
  const headers = { ...req.headers, 'accept-encoding': 'identity' };
  delete headers['if-none-match'];
  delete headers['if-modified-since'];
  return new Promise((resolve, reject) => {
    const request = http.request(
      { host: upstream.host, port: upstream.port, method: 'GET', path: requestPath, headers },
      (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => resolve({ status: response.statusCode ?? 502, headers: response.headers, body: Buffer.concat(chunks) }));
        response.on('error', reject);
      },
    );
    request.on('error', reject);
    request.end();
  });
}

export function headersForRewrittenBody(headers, body, { changed }) {
  const next = { ...headers };
  delete next['transfer-encoding'];
  if (changed) delete next.etag;
  next['content-length'] = String(body.length);
  return next;
}
