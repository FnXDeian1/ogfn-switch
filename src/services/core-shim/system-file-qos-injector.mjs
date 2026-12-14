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

const servable = (answer) => answer.status === 200 && !answer.headers['content-encoding'];

export async function sendSystemFile({ req, res, requestPath, upstream, section }) {
  const answer = await fetchUpstream(upstream, req, req.url);
  let body = answer.body;
  if (servable(answer)) {
    if (requestPath === ENGINE_INI_PATH) {
      body = withQosSection(body, section);
    } else {
      try {
        const files = JSON.parse(body.toString('utf8'));
        if (Array.isArray(files) && files.some((file) => file?.filename === ENGINE_INI)) {
          const engine = await fetchUpstream(upstream, req, ENGINE_INI_PATH);
          if (servable(engine)) {
            const patched = patchSystemFileList(files, withQosSection(engine.body, section));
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
