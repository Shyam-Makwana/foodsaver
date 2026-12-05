import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { loginSchema, passwordSchema, profileSchema, resetSchema, signupSchema, type Me } from '../../shared/schema';
import { USER_COLS, endSession, rateLimit, requireUser, startSession } from '../lib/auth';
import { hashPassword, newId, randomToken, sha256, verifyPassword } from '../lib/crypto';
import { ApiError, body, now } from '../lib/http';
import { layout, sendMail } from '../lib/mail';
import { notify } from '../lib/notify';
import { DEMO_EMAILS, seedDemo } from '../seed';

const auth = new Hono<AppEnv>();
const getMe = (db: D1Database, id: string) => db.prepare(`SELECT ${USER_COLS} FROM users WHERE id = ?`).bind(id).first<Me>();

auth.get('/me', (c) => c.json(c.get('user')));

auth.post('/signup', async (c) => {
  await rateLimit(c, 'signup', 10, 3600_000);
  const d = await body(c, signupSchema);
  const exists = await c.env.DB.prepare('SELECT 1 FROM users WHERE email = ?').bind(d.email).first();
  if (exists) throw new ApiError(409, 'CONFLICT', 'An account with this email already exists.', { email: 'This email is already registered. Try logging in.' });
  const id = newId();
  await c.env.DB.prepare(
    'INSERT INTO users (id, email, password_hash, name, phone, org_type, org_name, city, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  ).bind(id, d.email, await hashPassword(d.password), d.name, '+91' + d.phone, d.org_type, d.org_name || null, d.city, now(), now()).run();
  await startSession(c, id);
  c.executionCtx.waitUntil(notify(c.env, id, { type: 'welcome', title: 'Welcome to FoodSaver', body: 'Post extra food in under a minute, or find food near you.', link: '/browse', email: true }));
  return c.json(await getMe(c.env.DB, id), 201);
});

auth.post('/login', async (c) => {
  const d = await body(c, loginSchema);
  await rateLimit(c, 'login', 10, 15 * 60_000, d.email);
  const row = await c.env.DB.prepare('SELECT id, password_hash FROM users WHERE email = ?').bind(d.email).first<{ id: string; password_hash: string }>();
  if (!row || !(await verifyPassword(d.password, row.password_hash))) throw new ApiError(401, 'UNAUTHENTICATED', 'That email and password do not match.');
  await startSession(c, row.id);
  return c.json(await getMe(c.env.DB, row.id));
});

auth.post('/demo', async (c) => {
  await rateLimit(c, 'demo', 30, 3600_000);
  const { role } = await body(c, z.object({ role: z.enum(['donor', 'receiver']) }));
  const find = () => c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(DEMO_EMAILS[role]).first<{ id: string }>();
  let row = await find();
  if (!row) {
    await seedDemo(c.env);
    row = await find();
  }
  if (!row) throw new ApiError(503, 'UNAVAILABLE', 'The demo is being reset. Please try again in a minute.');
  await startSession(c, row.id);
  return c.json(await getMe(c.env.DB, row.id));
});

auth.post('/logout', async (c) => {
  await endSession(c);
  return c.body(null, 204);
});

auth.post('/forgot', async (c) => {
  const { email } = await body(c, z.object({ email: z.string().trim().toLowerCase().email('Enter a valid email') }));
  await rateLimit(c, 'forgot', 5, 3600_000, email);
  if (!c.env.BREVO_API_KEY) throw new ApiError(503, 'EMAIL_DISABLED', 'Password reset by email is not switched on yet. Please use the contact form and we will help.');
  const user = await c.env.DB.prepare('SELECT id, is_demo FROM users WHERE email = ?').bind(email).first<{ id: string; is_demo: number }>();
  if (user && !user.is_demo) {
    const token = randomToken();
    await c.env.DB.prepare('INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(await sha256(token), user.id, now() + 3600_000).run();
    const url = `${new URL(c.req.url).origin}/reset/${token}`;
    await sendMail(c.env, { to: email, subject: 'Reset your FoodSaver password', html: layout('Reset your password', '<p>This link works once and expires in 1 hour. If you did not ask for it, you can ignore this email.</p>', { label: 'Choose a new password', url }) });
  }
  return c.json({ ok: true });
});

auth.post('/reset', async (c) => {
  const d = await body(c, resetSchema);
  const hash = await sha256(d.token);
  const row = await c.env.DB.prepare('SELECT user_id FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?').bind(hash, now()).first<{ user_id: string }>();
  if (!row) throw new ApiError(400, 'BAD_REQUEST', 'This reset link has expired or was already used. Please ask for a new one.');
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').bind(await hashPassword(d.password), now(), row.user_id),
    c.env.DB.prepare('UPDATE password_resets SET used_at = ? WHERE token_hash = ?').bind(now(), hash),
    c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(row.user_id),
  ]);
  return c.body(null, 204);
});

export const me = new Hono<AppEnv>();

me.patch('/', async (c) => {
  const u = requireUser(c);
  const d = await body(c, profileSchema);
  await c.env.DB.prepare('UPDATE users SET name = ?, phone = ?, org_type = ?, org_name = ?, city = ?, avatar_photo_id = ?, updated_at = ? WHERE id = ?')
    .bind(d.name, '+91' + d.phone, d.org_type, d.org_name || null, d.city, d.avatar_photo_id ?? null, now(), u.id).run();
  return c.json(await getMe(c.env.DB, u.id));
});

me.post('/password', async (c) => {
  const u = requireUser(c);
  if (u.is_demo) throw new ApiError(403, 'FORBIDDEN', 'The demo account password cannot be changed.');
  const d = await body(c, passwordSchema);
  const row = await c.env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(u.id).first<{ password_hash: string }>();
  if (!row || !(await verifyPassword(d.current, row.password_hash))) throw new ApiError(401, 'UNAUTHENTICATED', 'Your current password is not right.', { current: 'This is not your current password.' });
  await c.env.DB.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').bind(await hashPassword(d.next), now(), u.id).run();
  return c.body(null, 204);
});

me.get('/impact', async (c) => {
  const u = requireUser(c);
  const r = await c.env.DB.prepare(
    `SELECT (SELECT COALESCE(SUM(servings), 0) FROM listings WHERE donor_id = ?1 AND status = 'picked_up') AS given,
            (SELECT COALESCE(SUM(l.servings), 0) FROM requests r JOIN listings l ON l.id = r.listing_id WHERE r.receiver_id = ?1 AND r.status = 'picked_up') AS received`,
  ).bind(u.id).first<{ given: number; received: number }>();
  return c.json(r);
});

export default auth;
