const KEEP_ALIVE_MS = 15000;

export function createEventHub() {
  const streams = new Set();

  const send = (stream, event, data) => {
    stream.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  setInterval(() => {
    for (const stream of streams) stream.write(': keep-alive\n\n');
  }, KEEP_ALIVE_MS).unref();

  return {
    attach(request, response) {
      response.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-store',
        Connection: 'keep-alive',
      });
      response.write('retry: 2000\n\n');
      streams.add(response);
      request.on('close', () => streams.delete(response));
    },
    broadcast(event, data) {
      for (const stream of streams) send(stream, event, data);
    },
    closeAll() {
      for (const stream of streams) stream.end();
      streams.clear();
    },
  };
}
