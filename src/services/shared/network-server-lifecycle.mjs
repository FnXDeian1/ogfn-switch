import fs from 'node:fs';

export function listen(server, port, bindHost, label) {
  return new Promise((resolve, reject) => {
    const onError = (error) => {
      server.off('error', onError);
      const hint = error.code === 'EADDRINUSE'
        ? ` (port already in use; check "netstat -ano | findstr :${port}")`
        : '';
      reject(new Error(`Could not bind ${label} port ${port}: ${error.code ?? error.message}${hint}`));
    };

    server.once('error', onError);
    server.listen(port, bindHost, () => {
      server.off('error', onError);
      resolve(server.address().port);
    });
  });
}

export function closeServer(server) {
  if (!server || !server.listening) return Promise.resolve();
  return new Promise((resolve) => server.close(() => resolve()));
}

export function readCertFile(file) {
  try {
    return fs.readFileSync(file);
  } catch {
    throw new Error(`Missing TLS file "${file}". Run "npm run certs" first.`);
  }
}
