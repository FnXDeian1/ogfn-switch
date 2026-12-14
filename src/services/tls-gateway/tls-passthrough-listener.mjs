import net from 'node:net';
import { routeFor } from '../../configuration/upstream-route-selector.mjs';
import { sniffSni } from '../../protocols/tls/tls-client-hello-inspector.mjs';

const MAX_CLIENT_HELLO_BYTES = 64 * 1024;

export function createTlsPassthroughListener({ config, relay, logOnce, warnOnce }) {
  return net.createServer((socket) => {
    relay.track(socket);
    socket.pause();
    socket.setNoDelay?.(true);

    let buffered = Buffer.alloc(0);
    let decided = false;

    const abort = () => {
      decided = true;
      socket.off('readable', onReadable);
      socket.destroy();
    };

    const connectUpstream = (sni) => {
      const route = routeFor(sni, config);
      logOnce(`pass:${sni}`, `[pass] ${sni || '(no-sni)'} -> ${route.host}:${route.port}`);

      const upstream = relay.track(net.connect({ host: route.host, port: route.port }));
      upstream.setNoDelay?.(true);
      upstream.setKeepAlive?.(true, 60000);
      socket.setKeepAlive?.(true, 60000);

      socket.on('error', () => upstream.destroy());
      upstream.on('error', (error) => {
        warnOnce(
          `pass-upstream:${error.code ?? error.message}`,
          `[pass] upstream error: ${error.code ?? error.message}`,
        );
        socket.destroy();
      });
      socket.on('close', () => upstream.destroy());
      upstream.on('close', () => socket.destroy());

      upstream.on('connect', () => {
        if (buffered.length) upstream.write(buffered);
        socket.pipe(upstream);
        upstream.pipe(socket);
        socket.resume();
      });
    };

    function onReadable() {
      if (decided) return;

      let chunk;
      while ((chunk = socket.read()) !== null) {
        buffered = buffered.length ? Buffer.concat([buffered, chunk]) : chunk;
        if (buffered.length > MAX_CLIENT_HELLO_BYTES) {
          abort();
          return;
        }

        const result = sniffSni(buffered);
        if (result === undefined) continue;
        if (result === null) {
          abort();
          return;
        }

        decided = true;
        socket.off('readable', onReadable);
        connectUpstream(result.sni);
        return;
      }
    }

    socket.on('readable', onReadable);
    socket.on('error', () => socket.destroy());
    socket.on('close', () => socket.off('readable', onReadable));
    onReadable();
  });
}
