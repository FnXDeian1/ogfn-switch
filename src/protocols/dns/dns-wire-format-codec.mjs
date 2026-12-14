export const TYPE_A = 1;
export const TYPE_ANY = 255;
export const CLASS_IN = 1;
export const RCODE_NOERROR = 0;
export const RCODE_SERVFAIL = 2;
export const RCODE_NOTIMP = 4;

const HEADER_LENGTH = 12;
const FLAG_RESPONSE = 0x8000;
const FLAG_RECURSION_DESIRED = 0x0100;
const FLAG_RECURSION_AVAILABLE = 0x0080;
const NAME_POINTER_TO_QUESTION = 0xc00c;

export function parseQuery(message) {
  if (message.length < HEADER_LENGTH) return null;

  const id = message.readUInt16BE(0);
  const flags = message.readUInt16BE(2);
  const qdcount = message.readUInt16BE(4);
  if (flags & FLAG_RESPONSE) return null;
  if (qdcount !== 1) return null;

  let offset = HEADER_LENGTH;
  const labels = [];
  for (;;) {
    if (offset >= message.length) return null;
    const length = message[offset];
    if (length === 0) {
      offset += 1;
      break;
    }
    if (length > 63 || offset + 1 + length > message.length) return null;
    labels.push(message.toString('ascii', offset + 1, offset + 1 + length));
    offset += 1 + length;
  }
  if (!labels.length || offset + 4 > message.length) return null;

  return {
    id,
    rd: (flags & FLAG_RECURSION_DESIRED) !== 0,
    opcode: (flags >> 11) & 0x0f,
    host: labels.join('.').toLowerCase(),
    qtype: message.readUInt16BE(offset),
    qclass: message.readUInt16BE(offset + 2),
    question: message.subarray(HEADER_LENGTH, offset + 4),
  };
}

export function encodeHeader(query, answerCount, rcode) {
  const header = Buffer.alloc(HEADER_LENGTH);
  header.writeUInt16BE(query.id, 0);
  let flags = FLAG_RESPONSE | FLAG_RECURSION_AVAILABLE | rcode;
  if (query.rd) flags |= FLAG_RECURSION_DESIRED;
  header.writeUInt16BE(flags, 2);
  header.writeUInt16BE(1, 4);
  header.writeUInt16BE(answerCount, 6);
  return header;
}

export function encodeAddress(query, address, ttl) {
  const seconds = Math.max(0, Math.min(0x7fffffff, Math.trunc(ttl)));
  const answer = Buffer.alloc(16);
  answer.writeUInt16BE(NAME_POINTER_TO_QUESTION, 0);
  answer.writeUInt16BE(TYPE_A, 2);
  answer.writeUInt16BE(CLASS_IN, 4);
  answer.writeUInt32BE(seconds, 6);
  answer.writeUInt16BE(4, 10);
  Buffer.from(address.split('.').map(Number)).copy(answer, 12);
  return Buffer.concat([encodeHeader(query, 1, RCODE_NOERROR), query.question, answer]);
}

export function encodeEmpty(query) {
  return Buffer.concat([encodeHeader(query, 0, RCODE_NOERROR), query.question]);
}

export function encodeError(query, rcode) {
  return Buffer.concat([encodeHeader(query, 0, rcode), query.question]);
}

export function frameForTcp(payload) {
  const length = Buffer.alloc(2);
  length.writeUInt16BE(payload.length);
  return Buffer.concat([length, payload]);
}

export function withMessageId(message, id) {
  const copy = Buffer.from(message);
  copy.writeUInt16BE(id, 0);
  return copy;
}
