import http from 'node:http';
import { createBuildAliaser } from './build-changelist-aliasing.mjs';
import {
  CONTENT_PAGES,
  ENGINE_INI_PATH,
  SESSIONS,
  SYSTEM_FILES,
  WAITING_ROOM,
  pathOf,
} from './core-shim-endpoints.mjs';
import { sendRewrittenSessions } from './matchmaking-session-address-rewriter.mjs';
import { sendSystemFile } from './system-file-qos-injector.mjs';

export function createCoreShimRequestHandler({ config, upstream, qos, logOnce, writeLog }) {
  const aliasBuild = createBuildAliaser(config.buildAliases, logOnce);

  const upstreamFailed = (res) => (error) => {
    logOnce(`error:${error.code ?? error.message}`, `[shim] upstream error: ${error.code ?? error.message}`);
    if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'text/plain' });
    res.end();
  };

  function answerWaitingRoom(req, res) {
    logOnce('waitingroom', `[shim] ${req.method} ${req.url} -> 204 No Content`);
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*' });
    res.end();
  }

  function passThrough(req, res, requestPath) {
    const isSessions = requestPath.startsWith(SESSIONS);
    let headers = req.headers;
    if (isSessions) headers = { ...headers, 'accept-encoding': 'identity' };
    if (requestPath.startsWith(CONTENT_PAGES) && req.headers.host) {
      headers = { ...headers, 'x-forwarded-proto': 'https', 'x-forwarded-host': req.headers.host };
    }

    const proxied = http.request(
      { host: upstream.host, port: upstream.port, method: req.method, path: req.url, headers },
      (upstreamRes) => {
        if (isSessions && !upstreamRes.headers['content-encoding']
          && /json/i.test(upstreamRes.headers['content-type'] ?? '')) {
          sendRewrittenSessions({ upstreamRes, res, lanIp: config.redirectIp, writeLog });
          return;
        }
        res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.headers);
        upstreamRes.pipe(res);
      },
    );
    proxied.on('error', upstreamFailed(res));
    req.pipe(proxied);
  }

  return function handle(req, res) {
    res.on('finish', () => {
      writeLog(`[shim] ${req.method} ${(req.url ?? '').slice(0, 200)} -> ${res.statusCode}`);
    });

    if (req.headers['user-agent']) req.headers['user-agent'] = aliasBuild(req.headers['user-agent']);

    const requestPath = pathOf(req.url);
    if (requestPath === WAITING_ROOM) {
      answerWaitingRoom(req, res);
      return;
    }

    if (qos?.isAnswering() && req.method === 'GET' && (requestPath === SYSTEM_FILES || requestPath === ENGINE_INI_PATH)) {
      sendSystemFile({ req, res, requestPath, upstream, section: qos.section }).catch(upstreamFailed(res));
      return;
    }

    passThrough(req, res, requestPath);
  };
}
