import { isRedirectedHost, looksEpic } from '../../configuration/redirect-domain-catalog.mjs';
import {
  CLASS_IN,
  RCODE_NOTIMP,
  TYPE_A,
  TYPE_ANY,
  encodeAddress,
  encodeEmpty,
  encodeError,
  parseQuery,
} from '../../protocols/dns/dns-wire-format-codec.mjs';

export const FORWARD = Symbol('forward');

export function createRedirectPolicy(config, logOnce) {
  return function decide(message) {
    const query = parseQuery(message);
    if (!query) return null;
    if (query.opcode !== 0) return encodeError(query, RCODE_NOTIMP);
    if (query.qclass !== CLASS_IN) return FORWARD;

    if (isRedirectedHost(query.host, config)) {
      logOnce(`redirect:${query.host}`, `[dns] ${query.host} -> ${config.redirectIp}`);
      if (query.qtype === TYPE_A || query.qtype === TYPE_ANY) {
        return encodeAddress(query, config.redirectIp, config.dns.ttl);
      }
      return encodeEmpty(query);
    }

    if (looksEpic(query.host)) {
      logOnce(`miss:${query.host}`, `[dns] miss ${query.host} (not in redirect list) -> upstream`);
    } else if (config.dns.logAll) {
      logOnce(`forward:${query.host}`, `[dns] forward ${query.host}`);
    }
    return FORWARD;
  };
}
