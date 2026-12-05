import type { Context, MiddlewareHandler } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { AppEnv } from '../env';
import type { Me } from '../../shared/schema';
import { randomToken, sha256, newId } from './crypto';
import { ApiError, now } from './http';

const COOKIE = 'fs_session';
const TTL = 30 * 24 * 3600 * 1000;
export const USER_COLS = 'id, name, email, phone, org_type, org_name, city, avatar_photo_id, is_demo';

export const loadUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = getCookie(c, COOKIE);
  let user: Me | null = null;
  if (token) {
    user = await c.env.DB.prepare(
      `SELECT ${USER_COLS.split(', ').map((k) => 'u.' + k).join(', ')} FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.expires_at > ?`,
    ).bind(await sha256(token), now()).first<Me>();
  }
  c.set('user', user);
  await next();
};

export function requireUser(c: Context<AppEnv>): Me {
  const u = c.get('user');
  if (!u) throw new ApiError(401, 'UNAUTHENTICATED', 'Please log in first.');
  return u;
}

export async function startSession(c: Context<AppEnv>, userId: string) {
  const token = randomToken();
  await c.env.DB.prepare('INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256(token), userId, now() + TTL, now()).run();
  setCookie(c, COOKIE, token, { httpOnly: true, secure: true, sameSite: 'Lax', path: '/', maxAge: TTL / 1000 });
}

export async function endSession(c: Context<AppEnv>) {
  const token = getCookie(c, COOKIE);
  if (token) await c.env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(await sha256(token)).run();
  deleteCookie(c, COOKIE, { path: '/' });
}

// Cheap fixed window limiter in D1; good enough for a free tier app.
export async function rateLimit(c: Context<AppEnv>, name: string, max: number, windowMs: number, extra = '') {
  const ip = c.req.header('cf-connecting-ip') ?? 'local';
  const key = `${name}:${ip}:${extra}`;
  const t = now();
  const row = await c.env.DB.prepare(
    `INSERT INTO rate_limits (key, count, window_start) VALUES (?1, 1, ?2)
     ON CONFLICT(key) DO UPDATE SET count = CASE WHEN window_start < ?2 - ?3 THEN 1 ELSE count + 1 END,
       window_start = CASE WHEN window_start < ?2 - ?3 THEN ?2 ELSE window_start END
     RETURNING count`,
  ).bind(key, t, windowMs).first<{ count: number }>();
  if ((row?.count ?? 0) > max) throw new ApiError(429, 'RATE_LIMITED', 'Too many tries. Please wait a few minutes and try again.');
}

export { newId };
