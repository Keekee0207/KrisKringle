import crypto from 'node:crypto';

export interface GoogleUserProfile {
  email: string;
  name: string;
  picture: string;
  sub: string;
}

export interface GoogleJwk {
  kty: string;
  n?: string;
  e?: string;
  kid?: string;
  alg?: string;
  use?: string;
  [key: string]: unknown;
}

const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
let cachedCerts: { keys: GoogleJwk[]; expiresAt: number } | null = null;

export function getGoogleClientId(): string {
  return process.env.GOOGLE_CLIENT_ID?.trim() || '';
}

export function isGoogleAuthConfigured(): boolean {
  return Boolean(getGoogleClientId());
}

function decodeBase64UrlJson<T>(segment: string): T {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const json = Buffer.from(padded, 'base64').toString('utf8');
  return JSON.parse(json) as T;
}

async function fetchGoogleCerts(forceRefresh = false): Promise<GoogleJwk[]> {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && cachedCerts.expiresAt > now) {
    return cachedCerts.keys;
  }

  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Google public keys (${res.status})`);
  }

  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 60 * 60 * 1000;

  const data = (await res.json()) as { keys?: GoogleJwk[] };
  const keys = Array.isArray(data.keys) ? data.keys : [];
  cachedCerts = { keys, expiresAt: now + Math.max(60_000, ttlMs) };
  return keys;
}

export async function verifyGoogleIdToken(
  idToken: string,
  options?: { clientId?: string; certs?: GoogleJwk[] }
): Promise<GoogleUserProfile> {
  const clientId = options?.clientId ?? getGoogleClientId();
  if (!clientId) {
    throw new Error('Google Sign-In is not configured on this server.');
  }

  const parts = idToken.trim().split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid Google credential format.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported Google token algorithm.');
  }

  let keys = options?.certs ?? (await fetchGoogleCerts(false));
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk && !options?.certs) {
    keys = await fetchGoogleCerts(true);
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) {
    throw new Error('Could not find matching Google signing key.');
  }

  const publicKey = crypto.createPublicKey({
    key: jwk as unknown as crypto.JsonWebKeyInput['key'],
    format: 'jwk',
  });
  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
  const signature = Buffer.from(signatureB64, 'base64url');
  const isValid = crypto.verify('RSA-SHA256', signingInput, publicKey, signature);

  if (!isValid) {
    throw new Error('Google token signature verification failed.');
  }

  const payload = decodeBase64UrlJson<{
    iss?: string;
    aud?: string;
    exp?: number;
    email?: string;
    email_verified?: boolean | string;
    name?: string;
    given_name?: string;
    picture?: string;
    sub?: string;
  }>(payloadB64);

  if (payload.iss !== 'https://accounts.google.com' && payload.iss !== 'accounts.google.com') {
    throw new Error('Invalid Google token issuer.');
  }
  if (payload.aud !== clientId) {
    throw new Error('Google token audience does not match this app.');
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.exp || payload.exp < nowSec - 60) {
    throw new Error('Google sign-in session expired. Please try again.');
  }

  const emailVerified = payload.email_verified === true || payload.email_verified === 'true';
  if (!emailVerified || !payload.email) {
    throw new Error('Your Google account email must be verified to sign in.');
  }

  const email = payload.email.trim().toLowerCase();
  const displayName = (payload.name || payload.given_name || email.split('@')[0] || 'Player').trim();

  return {
    email,
    name: displayName,
    picture: (payload.picture || '').trim(),
    sub: (payload.sub || email).trim(),
  };
}
