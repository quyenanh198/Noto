/**
 * Cloudflare Access already stops strangers at the edge. This checks its signed token again, so a mistake there (the
 * application deleted, a hostname left out) closes the notes instead of opening them. Missing settings close them too.
 */
export interface AccessEnv {
  /** `https://<team>.cloudflareaccess.com` */
  ACCESS_ISSUER: string;
  /** Application Audience (AUD) tag of the Access application in front of this site. */
  ACCESS_AUD: string;
}

const KEYS_TTL_MS = 60 * 60_000;
let cached: { issuer: string; at: number; keys: Map<string, CryptoKey> } | null = null;

const decode = (part: string) => Uint8Array.from(atob(part.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const decodeJson = (part: string) => JSON.parse(new TextDecoder().decode(decode(part))) as Record<string, unknown>;

async function loadKeys(issuer: string): Promise<Map<string, CryptoKey>> {
  if (cached?.issuer === issuer && Date.now() - cached.at < KEYS_TTL_MS) return cached.keys;
  const res = await fetch(`${issuer}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error(`Access keys: ${res.status}`);
  const { keys: jwks } = (await res.json()) as { keys: (JsonWebKey & { kid: string })[] };
  const keys = new Map<string, CryptoKey>();
  for (const jwk of jwks) {
    keys.set(jwk.kid, await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']));
  }
  cached = { issuer, at: Date.now(), keys };
  return keys;
}

export async function isAllowed(request: Request, env: AccessEnv): Promise<boolean> {
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token || !env.ACCESS_ISSUER || !env.ACCESS_AUD) return false;
  try {
    const [head, body, signature] = token.split('.');
    const { alg, kid } = decodeJson(head);
    if (alg !== 'RS256') return false;
    const key = (await loadKeys(env.ACCESS_ISSUER)).get(String(kid));
    if (!key) return false;
    const signed = new TextEncoder().encode(`${head}.${body}`);
    if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, decode(signature), signed))) return false;
    const claims = decodeJson(body);
    const now = Date.now() / 1000;
    const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    return (
      claims.iss === env.ACCESS_ISSUER &&
      audience.includes(env.ACCESS_AUD) &&
      typeof claims.exp === 'number' &&
      claims.exp > now &&
      (claims.nbf === undefined || Number(claims.nbf) <= now + 60)
    );
  } catch (e) {
    console.error(`access check: ${(e as Error).message}`);
    return false;
  }
}
