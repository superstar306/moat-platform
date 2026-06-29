import { createHmac, timingSafeEqual } from 'node:crypto';
import { forbidden, unauthorized } from './errors';

export interface User {
  sub: string;
  email: string;
}

export interface AuthPolicy {
  jwtSecret: string;
  allowedEmailDomains: string[];
  invitedEmails: string[];
  now?: () => number;
}

/**
 * Verifies the session token issued after Microsoft Graph SSO and enforces invitation-only access.
 * The email must be allowed by an explicit invite or by domain, so a forged address
 * in an otherwise valid token is still rejected.
 */
export function authenticate(authorization: string | undefined, policy: AuthPolicy): User {
  const token = /^Bearer (.+)$/.exec(authorization ?? '')?.[1];
  if (!token) throw unauthorized();
  const parts = token.split('.');
  if (parts.length !== 3) throw unauthorized('Malformed token');
  const [h, p, sig] = parts;

  let claims: { sub?: unknown; email?: unknown; exp?: unknown };
  try {
    const header = JSON.parse(Buffer.from(h, 'base64url').toString());
    if (header.alg !== 'HS256') throw unauthorized('Unsupported token algorithm');
    const expected = createHmac('sha256', policy.jwtSecret).update(`${h}.${p}`).digest();
    const given = Buffer.from(sig, 'base64url');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw unauthorized('Bad signature');
    claims = JSON.parse(Buffer.from(p, 'base64url').toString());
  } catch (err) {
    throw err instanceof Error && err.name === 'ApiError' ? err : unauthorized('Malformed token');
  }

  const now = (policy.now ?? Date.now)();
  if (typeof claims.exp !== 'number' || claims.exp * 1000 <= now) throw unauthorized('Token expired');
  if (typeof claims.sub !== 'string' || typeof claims.email !== 'string') throw unauthorized('Missing claims');

  const email = claims.email.toLowerCase();
  const domain = email.split('@')[1] ?? '';
  const allowed = policy.invitedEmails.includes(email) || policy.allowedEmailDomains.includes(domain);
  if (!allowed) throw forbidden('Account is not invited');
  return { sub: claims.sub, email };
}

export function signToken(payload: Record<string, unknown>, secret: string): string {
  const enc = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
  const h = enc({ alg: 'HS256', typ: 'JWT' });
  const p = enc(payload);
  return `${h}.${p}.${createHmac('sha256', secret).update(`${h}.${p}`).digest('base64url')}`;
}

export function verifySignature(secret: string, rawBody: string, header: string | undefined): boolean {
  if (!header) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest();
  const given = Buffer.from(header, 'hex');
  return given.length === expected.length && timingSafeEqual(given, expected);
}
