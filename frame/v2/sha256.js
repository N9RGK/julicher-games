// SHA-256 (FIPS 180-4). Browsers offer crypto.subtle only over https, and at home the site is also reached over http.
const isPrime = n => { for (let d = 2; d * d <= n; d++) if (n % d === 0) return false; return true; };
const PRIMES = Array.from({ length: 310 }, (_, i) => i + 2).filter(isPrime).slice(0, 64);
const fractionBits = x => ((x - Math.floor(x)) * 2 ** 32) >>> 0;
const K = PRIMES.map(p => fractionBits(Math.cbrt(p)));
const H = PRIMES.slice(0, 8).map(p => fractionBits(Math.sqrt(p)));
const rotr = (x, n) => (x >>> n) | (x << (32 - n));

function padded(bytes) {
  const blocks = new DataView(new ArrayBuffer(Math.ceil((bytes.length + 9) / 64) * 64));
  bytes.forEach((byte, i) => blocks.setUint8(i, byte));
  blocks.setUint8(bytes.length, 0x80);
  blocks.setUint32(blocks.byteLength - 4, bytes.length * 8);
  return blocks;
}

function schedule(blocks, start) {
  const w = Array.from({ length: 16 }, (_, t) => blocks.getUint32(start + t * 4));
  for (let t = 16; t < 64; t++) {
    const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
    const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
    w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
  }
  return w;
}

function compress(hash, w) {
  let [a, b, c, d, e, f, g, h] = hash;
  for (let t = 0; t < 64; t++) {
    const t1 = h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[t] + w[t];
    const t2 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c));
    [a, b, c, d, e, f, g, h] = [(t1 + t2) >>> 0, a, b, c, (d + t1) >>> 0, e, f, g];
  }
  return [a, b, c, d, e, f, g, h].map((word, i) => (word + hash[i]) >>> 0);
}

export function sha256Hex(text) {
  const blocks = padded(new TextEncoder().encode(text));
  let hash = H;
  for (let start = 0; start < blocks.byteLength; start += 64) hash = compress(hash, schedule(blocks, start));
  return hash.map(word => word.toString(16).padStart(8, '0')).join('');
}
