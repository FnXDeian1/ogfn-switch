import http from 'node:http';

export function checkBackendHttp(host, port, timeout = 2000) {
  return new Promise((resolve) => {
    const request = http.get({ host, port, path: '/', timeout }, (response) => {
      response.resume();
      resolve({ ok: true, status: response.statusCode ?? 0 });
    });
    request.on('timeout', () => {
      request.destroy();
      resolve({ ok: false, error: 'timeout' });
    });
    request.on('error', (error) => resolve({ ok: false, error: error.code ?? error.message }));
  });
}
