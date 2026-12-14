const MAX_SCAN = 4096;
const MAX_LINE = 300;

function logFirstLine(stream, direction, label, logOnce) {
  let buffered = '';
  const onData = (chunk) => {
    if (buffered.length < MAX_SCAN) buffered += chunk.toString('latin1');
    const index = buffered.indexOf('\r\n');
    if (index === -1) {
      if (buffered.length >= MAX_SCAN) stream.off('data', onData);
      return;
    }
    stream.off('data', onData);
    const line = buffered.slice(0, index).slice(0, MAX_LINE);
    logOnce(`${direction}:${label}:${line}`, `[http] ${label} ${direction === 'req' ? '>' : '<'} ${line}`);
  };
  stream.on('data', onData);
}

export function traceHttpExchange(client, upstream, label, logOnce) {
  logFirstLine(client, 'req', label, logOnce);
  logFirstLine(upstream, 'res', label, logOnce);
}
