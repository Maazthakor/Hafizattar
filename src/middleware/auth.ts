import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

// Store admin sign-in: one username and password, read only from the environment
// (ADMIN_USERNAME and ADMIN_PASSWORD). Nothing about them is stored in the code.

export const ADMIN_COOKIE_NAME = 'al_hafiz_admin_session';
const ADMIN_SESSION_TTL_SECONDS = 12 * 60 * 60;
const ADMIN_COOKIE_KEY_LABEL = 'al-hafiz-admin-session-v1';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export interface AdminSession {
  username: string;
  iat: number;
  exp: number;
}

export interface AuthRequest extends Request {
  adminSession?: AdminSession;
}

interface AdminCredentials {
  username: string;
  password: string;
}

/** Returns the admin credentials from the environment, or null until both are set. */
export function getAdminCredentials(): AdminCredentials | null {
  const username = (process.env.ADMIN_USERNAME ?? '').trim();
  const password = process.env.ADMIN_PASSWORD ?? '';
  if (!username || !password.trim()) {
    return null;
  }
  return { username, password };
}

export function isAdminAuthConfigured(): boolean {
  return getAdminCredentials() !== null;
}

/** Constant-time string comparison. Both values are hashed first, so the lengths always match. */
export function safeEqualHashed(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function verifyAdminCredentials(username: string, password: string): boolean {
  const creds = getAdminCredentials();
  if (!creds) return false;
  const userMatches = safeEqualHashed(username, creds.username);
  const passMatches = safeEqualHashed(password, creds.password);
  return userMatches && passMatches;
}

// Sessions are signed with a key derived from the admin password, so changing the
// password (or username) signs every session out.
function sessionSigningKey(password: string): Buffer {
  return crypto.createHmac('sha256', password).update(ADMIN_COOKIE_KEY_LABEL, 'utf8').digest();
}

function signBody(body: string, password: string): Buffer {
  return crypto.createHmac('sha256', sessionSigningKey(password)).update(body, 'utf8').digest();
}

/** Token format: base64url(payload) + '.' + base64url(HMAC-SHA256 of the payload). */
export function createAdminSessionToken(username: string, nowMs: number = Date.now()): string {
  const creds = getAdminCredentials();
  if (!creds) {
    throw new Error('Admin sign-in is not configured.');
  }
  const iat = Math.floor(nowMs / 1000);
  const payload = { u: username, iat, exp: iat + ADMIN_SESSION_TTL_SECONDS };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return `${body}.${signBody(body, creds.password).toString('base64url')}`;
}

export function verifyAdminSessionToken(token: string, nowMs: number = Date.now()): AdminSession | null {
  const creds = getAdminCredentials();
  if (!creds) return null;

  const dot = token.indexOf('.');
  if (dot <= 0 || dot === token.length - 1) return null;
  const body = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1), 'base64url');
  const expected = signBody(body, creds.password);
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;

  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!payload || typeof payload !== 'object') return null;
  const { u, iat, exp } = payload as { u?: unknown; iat?: unknown; exp?: unknown };
  if (typeof u !== 'string' || typeof iat !== 'number' || typeof exp !== 'number') return null;
  if (exp <= Math.floor(nowMs / 1000)) return null;
  if (!safeEqualHashed(u, creds.username)) return null;
  return { username: u, iat, exp };
}

function readCookie(header: string | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() === name) {
      return part.slice(eq + 1).trim();
    }
  }
  return null;
}

/** Returns the signed-in admin session for this request, or null. */
export function readAdminSession(req: Request, nowMs: number = Date.now()): AdminSession | null {
  const token = readCookie(req.headers.cookie, ADMIN_COOKIE_NAME);
  return token ? verifyAdminSessionToken(token, nowMs) : null;
}

/** A request with an Origin header must come from this site's own host (blocks cross-site writes). */
export function isSameSiteOrigin(req: Request): boolean {
  const origin = req.get('origin');
  if (!origin) return true;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }
  const forwardedHost = req.get('x-forwarded-host')?.split(',')[0]?.trim();
  return originHost === req.get('host') || (Boolean(forwardedHost) && originHost === forwardedHost);
}

function buildSessionCookie(value: string, maxAgeSeconds: number, secure: boolean): string {
  const attributes = [
    `${ADMIN_COOKIE_NAME}=${value}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (secure) attributes.push('Secure');
  return attributes.join('; ');
}

export function setAdminSessionCookie(res: Response, token: string, secure: boolean): void {
  res.append('Set-Cookie', buildSessionCookie(token, ADMIN_SESSION_TTL_SECONDS, secure));
}

export function clearAdminSessionCookie(res: Response, secure: boolean): void {
  res.append('Set-Cookie', buildSessionCookie('', 0, secure));
}

/** Lets a request through only with a valid admin session cookie. Sets req.adminSession. */
export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!isAdminAuthConfigured()) {
    res.status(503).json({
      error: 'Admin sign-in is not set up yet. Add ADMIN_USERNAME and ADMIN_PASSWORD in your environment settings.',
    });
    return;
  }
  if (!SAFE_METHODS.has(req.method.toUpperCase()) && !isSameSiteOrigin(req)) {
    res.status(403).json({ error: 'Blocked: this request did not come from this site.' });
    return;
  }
  const session = readAdminSession(req);
  if (!session) {
    res.status(401).json({ error: 'Admin sign-in required.' });
    return;
  }
  req.adminSession = session;
  next();
}
