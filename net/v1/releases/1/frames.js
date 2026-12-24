// A frame between players: [to][from][header length, 2 bytes][header, JSON][content: JSON or bytes].
const ADDRESS_BYTES = 2;
const PREFIX_BYTES = ADDRESS_BYTES + 2;

export function encodeFrame(to, header, content) {
  const isBytes = content instanceof Uint8Array;
  const head = new TextEncoder().encode(JSON.stringify({ ...header, isBytes }));
  const body = isBytes ? content : new TextEncoder().encode(JSON.stringify(content ?? null));
  const frame = new Uint8Array(PREFIX_BYTES + head.length + body.length);
  frame[0] = to;
  new DataView(frame.buffer).setUint16(ADDRESS_BYTES, head.length);
  frame.set(head, PREFIX_BYTES);
  frame.set(body, PREFIX_BYTES + head.length);
  return frame;
}

export function decodeFrame(frame) {
  try {
    const headLength = new DataView(frame.buffer, frame.byteOffset).getUint16(ADDRESS_BYTES);
    const header = parse(frame.subarray(PREFIX_BYTES, PREFIX_BYTES + headLength));
    const body = frame.subarray(PREFIX_BYTES + headLength);
    if (header === null || typeof header !== 'object') return null;
    return { from: frame[1], header, content: header.isBytes ? body.slice() : parse(body) };
  } catch {
    return null;
  }
}

const parse = bytes => JSON.parse(new TextDecoder().decode(bytes));
