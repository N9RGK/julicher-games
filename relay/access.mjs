// Who may see the dashboard: machines on the LAN that reach this server directly, and, once ACCESS_TEAM and
// ACCESS_AUD are set, requests through the tunnel that carry a Cloudflare Access token for that application.
// Cloudflare Access tokens: RS256 JWTs, keys at https://<team>.cloudflareaccess.com/cdn-cgi/access/certs.
import crypto from 'node:crypto';

const PRIVATE = [/^10\./, /^192\.168\./, /^172\.(1[6-9]|2\d|3[01])\./, /^127\./, /^::1$/, /^fe80:/i, /^f[cd]/i];

function cameThroughAProxy(req) {
  return !!(req.headers['cf-connecting-ip'] || req.headers['cf-ray'] || req.headers['x-forwarded-for']);
}
function onTheLan(req) {
  const ip = (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  return PRIVATE.some(re => re.test(ip)) && !cameThroughAProxy(req);
}

const b64json = s => JSON.parse(Buffer.from(s, 'base64url').toString());

export function createAccess({ team = process.env.ACCESS_TEAM, aud = process.env.ACCESS_AUD,
                               certsUrl = team && `https://${team}.cloudflareaccess.com/cdn-cgi/access/certs` } = {}) {
  let keys = new Map(), fetchedAt = 0;

  async function keyFor(kid) {
    if (!keys.has(kid) && Date.now() - fetchedAt > 60e3) {
      fetchedAt = Date.now();
      try {
        const r = await fetch(certsUrl, { signal: AbortSignal.timeout(5000) });
        const { keys: jwks } = await r.json();
        keys = new Map(jwks.map(k => [k.kid, crypto.createPublicKey({ key: k, format: 'jwk' })]));
      } catch {}
    }
    return keys.get(kid);
  }

  async function validToken(token) {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) return false;
    try {
      const head = b64json(parts[0]), body = b64json(parts[1]);
      if (head.alg !== 'RS256') return false;
      const key = await keyFor(head.kid);
      if (!key) return false;
      const signed = crypto.verify('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]), key, Buffer.from(parts[2], 'base64url'));
      const audOk = [].concat(body.aud).includes(aud);
      return signed && audOk && body.exp * 1000 > Date.now();
    } catch { return false; }
  }

  return {
    async allowed(req) {
      if (onTheLan(req)) return true;
      if (!team || !aud) return false;
      return validToken(req.headers['cf-access-jwt-assertion']);
    },
  };
}
