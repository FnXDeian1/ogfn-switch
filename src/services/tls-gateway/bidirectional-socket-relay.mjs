export function createSocketRelay({ idleTimeoutMs = 0, warnOnce }) {
  const sockets = new Set();

  function track(socket) {
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
    return socket;
  }

  function wire(client, upstream) {
    track(client);
    track(upstream);
    client.setNoDelay?.(true);
    upstream.setNoDelay?.(true);
    client.setKeepAlive?.(true, 60000);
    upstream.setKeepAlive?.(true, 60000);

    const destroyBoth = () => {
      client.destroy();
      upstream.destroy();
    };

    client.on('error', destroyBoth);
    upstream.on('error', (error) => {
      warnOnce(
        `upstream:${error.code ?? error.message}`,
        `[gateway] upstream error: ${error.code ?? error.message}`,
      );
      destroyBoth();
    });
    client.on('close', () => upstream.destroy());
    upstream.on('close', () => client.destroy());

    client.pipe(upstream);
    upstream.pipe(client);

    if (idleTimeoutMs > 0) {
      client.setTimeout(idleTimeoutMs, destroyBoth);
      upstream.setTimeout(idleTimeoutMs, destroyBoth);
    }
  }

  function destroyAll() {
    for (const socket of sockets) socket.destroy();
    sockets.clear();
  }

  return { track, wire, destroyAll };
}
