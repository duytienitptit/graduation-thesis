import type { IncomingHttpHeaders } from 'node:http';
import type { Response } from 'express';

export const SESSION_COOKIE = 'session';
export const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function readCookie(header: string | undefined, name: string) {
  for (const part of header?.split(';') ?? []) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) {
      try {
        return decodeURIComponent(value.join('='));
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** The browser sends the login as a cookie; tests and other clients may send a Bearer token. */
export function sessionToken(headers: IncomingHttpHeaders) {
  const [scheme, token] = (headers.authorization ?? '').split(' ');
  if (scheme === 'Bearer' && token) return token;
  return readCookie(headers.cookie, SESSION_COOKIE);
}

const cookieOptions = (production: boolean) => ({
  // Page scripts cannot read it, so an injected script cannot take the login away.
  httpOnly: true,
  secure: production,
  sameSite: 'lax' as const,
  path: '/',
});

export function setSessionCookie(res: Response, token: string, production: boolean) {
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions(production), maxAge: SESSION_MAX_AGE_MS });
}

export function clearSessionCookie(res: Response, production: boolean) {
  res.clearCookie(SESSION_COOKIE, cookieOptions(production));
}
