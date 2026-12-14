const CONTENT_TYPE_HANDSHAKE = 0x16;
const HANDSHAKE_CLIENT_HELLO = 0x01;
const EXTENSION_SERVER_NAME = 0;
const NAME_TYPE_HOST = 0;

export function sniffSni(buffer) {
  let offset = 0;
  let handshake = Buffer.alloc(0);

  while (offset + 5 <= buffer.length) {
    if (buffer[offset] !== CONTENT_TYPE_HANDSHAKE) return null;

    const recordLength = buffer.readUInt16BE(offset + 3);
    if (offset + 5 + recordLength > buffer.length) return undefined;

    const fragment = buffer.subarray(offset + 5, offset + 5 + recordLength);
    handshake = handshake.length ? Buffer.concat([handshake, fragment]) : fragment;
    offset += 5 + recordLength;

    if (handshake.length >= 4) {
      if (handshake[0] !== HANDSHAKE_CLIENT_HELLO) return null;
      const bodyLength = handshake.readUIntBE(1, 3);
      if (handshake.length < 4 + bodyLength) continue;
      return { sni: parseServerName(handshake.subarray(4, 4 + bodyLength)) };
    }
  }

  return undefined;
}

export function parseServerName(body) {
  if (body.length < 34) return null;

  let offset = 2 + 32;
  const sessionLength = body[offset];
  offset += 1;
  if (offset + sessionLength > body.length) return null;
  offset += sessionLength;

  if (offset + 2 > body.length) return null;
  const cipherLength = body.readUInt16BE(offset);
  offset += 2;
  if (offset + cipherLength > body.length) return null;
  offset += cipherLength;

  if (offset + 1 > body.length) return null;
  const compressionLength = body[offset];
  offset += 1;
  if (offset + compressionLength > body.length) return null;
  offset += compressionLength;

  if (offset + 2 > body.length) return null;
  const extensionsLength = body.readUInt16BE(offset);
  offset += 2;
  const end = Math.min(body.length, offset + extensionsLength);

  while (offset + 4 <= end) {
    const type = body.readUInt16BE(offset);
    const length = body.readUInt16BE(offset + 2);
    offset += 4;
    if (offset + length > end) return null;

    if (type === EXTENSION_SERVER_NAME) {
      if (length < 5) return null;
      const listLength = body.readUInt16BE(offset);
      const listEnd = Math.min(offset + length, offset + 2 + listLength);
      let cursor = offset + 2;

      while (cursor + 3 <= listEnd) {
        const nameType = body[cursor];
        const nameLength = body.readUInt16BE(cursor + 1);
        cursor += 3;
        if (cursor + nameLength > listEnd) return null;
        if (nameType === NAME_TYPE_HOST) {
          return body.toString('ascii', cursor, cursor + nameLength).toLowerCase().slice(0, 255);
        }
        cursor += nameLength;
      }
      return null;
    }

    offset += length;
  }

  return null;
}
