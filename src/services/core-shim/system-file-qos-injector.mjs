import crypto from 'node:crypto';
import { ENGINE_INI, ENGINE_INI_PATH } from './core-shim-endpoints.mjs';
import { fetchUpstream, headersForRewrittenBody } from './upstream-backend-client.mjs';

const digest = (algorithm, data) => crypto.createHash(algorithm).update(data).digest('hex');

export const withQosSection = (data, section) => Buffer.concat([data, section]);

export function patchSystemFileList(files, engineData) {
  const entry = Array.isArray(files) ? files.find((file) => file?.filename === ENGINE_INI) : null;
  if (!entry) return null;
  entry.hash = digest('sha1', engineData);
  entry.hash256 = digest('sha256', engineData);
  entry.length = engineData.length;
  return files;
}

export function withXmppEndpoint(data, endpoint) {
  if (!endpoint) return data;
  const lines = data.toString('utf8').split(/\r?\n/);
  let section = false;
  let changed = false;
  for (let index = 0; index < lines.length; index += 1) {
    const heading = lines[index].match(/^\s*\[([^\]]+)\]\s*$/);
    if (heading) {
      section = /^OnlineSubsystemMcp\.XMPP(?: Prod)?$/i.test(heading[1]);
      continue;
    }
    if (!section) continue;
    if (/^\s*ServerAddr\s*=/i.test(lines[index])) {
      lines[index] = `ServerAddr=${endpoint.address}`;
      changed = true;
    } else if (/^\s*ServerPort\s*=/i.test(lines[index])) {
      lines[index] = `ServerPort=${endpoint.port}`;
      changed = true;
    }
  }
  return changed ? Buffer.from(lines.join('\r\n'), 'utf8') : data;
}

const servable = (answer) => answer.status === 200 && !answer.headers['content-encoding'];

export async function sendSystemFile({ req, res, requestPath, upstream, section, xmppEndpoint }) {
  const answer = await fetchUpstream(upstream, req, req.url);
  let body = answer.body;
  if (servable(answer)) {
    if (requestPath === ENGINE_INI_PATH) {
      if (section) body = withQosSection(body, section);
      body = withXmppEndpoint(body, xmppEndpoint);
    } else {
      try {
        const files = JSON.parse(body.toString('utf8'));
        if (Array.isArray(files) && files.some((file) => file?.filename === ENGINE_INI)) {
          const engine = await fetchUpstream(upstream, req, ENGINE_INI_PATH);
          if (servable(engine)) {
            let engineData = engine.body;
            if (section) engineData = withQosSection(engineData, section);
            engineData = withXmppEndpoint(engineData, xmppEndpoint);
            const patched = patchSystemFileList(files, engineData);
            if (patched) body = Buffer.from(JSON.stringify(patched));
          }
        }
      } catch {
      }
    }
  }
  res.writeHead(answer.status, headersForRewrittenBody(answer.headers, body, { changed: body !== answer.body }));
  res.end(body);
}
