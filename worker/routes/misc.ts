import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { contactSchema, KG_PER_SERVING, type ListingCard } from '../../shared/schema';
import { rateLimit, requireUser } from '../lib/auth';
import { newId } from '../lib/crypto';
import { ApiError, body, now } from '../lib/http';
import { readPhoto, storePhoto } from '../lib/image';
import { esc, layout, sendMail } from '../lib/mail';
import { CARD_SQL } from './listings';

const misc = new Hono<AppEnv>();
const UA = 'FoodSaver/1.0 (https://foodsaver.shyammakwana.com)';

misc.post('/photos', async (c) => {
  const u = requireUser(c);
  await rateLimit(c, 'photo', 30, 3600_000, u.id);
  const kind = c.req.query('kind') === 'avatar' ? 'avatar' : 'listing';
  const id = newId();
  await storePhoto(c.env, id, u.id, kind, await c.req.arrayBuffer());
  return c.json({ id }, 201);
});

misc.get('/photos/:id', async (c) => {
  const data = await readPhoto(c.env, c.req.param('id'));
  if (!data) return c.json({ error: { code: 'NOT_FOUND', message: 'Photo not found.' } }, 404);
  return c.body(data, 200, { 'content-type': 'image/webp', 'cache-control': 'public, max-age=31536000, immutable' });
});

misc.get('/me/listings', async (c) => {
  const u = requireUser(c);
  const { results } = await c.env.DB.prepare(
    `${CARD_SQL} WHERE l.donor_id = ? AND l.status != 'removed' ORDER BY l.created_at DESC LIMIT 100`,
  ).bind(u.id).all<ListingCard>();
  const counts = await c.env.DB.prepare(
    "SELECT r.listing_id, COUNT(*) AS n FROM requests r JOIN listings l ON l.id = r.listing_id WHERE l.donor_id = ? AND r.status = 'requested' GROUP BY r.listing_id",
  ).bind(u.id).all<{ listing_id: string; n: number }>();
  const map = new Map(counts.results.map((r) => [r.listing_id, r.n]));
  return c.json({ items: results.map((l) => ({ ...l, pending_count: map.get(l.id) ?? 0 })) });
});

misc.get('/me/requests', async (c) => {
  const u = requireUser(c);
  const { results } = await c.env.DB.prepare(
    `SELECT r.id, r.status, r.pickup_at, r.reason, r.created_at, l.id AS listing_id, l.title, l.photo_id, l.servings, l.diet, l.area, l.city, l.expires_at
     FROM requests r JOIN listings l ON l.id = r.listing_id WHERE r.receiver_id = ? ORDER BY r.created_at DESC LIMIT 100`,
  ).bind(u.id).all();
  return c.json({ items: results });
});

misc.get('/notifications', async (c) => {
  const u = requireUser(c);
  const { results } = await c.env.DB.prepare('SELECT id, type, title, body, link, read_at, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 60')
    .bind(u.id).all();
  return c.json({ items: results });
});

misc.get('/notifications/unread-count', async (c) => {
  const u = c.get('user');
  if (!u) return c.json({ count: 0 });
  const r = await c.env.DB.prepare('SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND read_at IS NULL').bind(u.id).first<{ count: number }>();
  return c.json({ count: r?.count ?? 0 });
});

misc.post('/notifications/read', async (c) => {
  const u = requireUser(c);
  const d = await body(c, z.object({ ids: z.array(z.string()).max(100).optional(), all: z.boolean().optional() }));
  if (d.all) await c.env.DB.prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL').bind(now(), u.id).run();
  else if (d.ids?.length) {
    await c.env.DB.prepare(`UPDATE notifications SET read_at = ? WHERE user_id = ? AND id IN (${d.ids.map(() => '?').join(',')})`).bind(now(), u.id, ...d.ids).run();
  }
  return c.body(null, 204);
});

misc.get('/stats', async (c) => {
  const r = await c.env.DB.prepare(
    `SELECT (SELECT COALESCE(SUM(servings), 0) FROM listings WHERE status = 'picked_up') AS meals_saved,
            (SELECT COUNT(*) FROM listings WHERE status = 'available' AND hidden = 0 AND expires_at > ?1) AS live_listings,
            (SELECT COALESCE(SUM(servings), 0) FROM listings WHERE status = 'available' AND hidden = 0 AND expires_at > ?1) AS live_servings,
            (SELECT COUNT(DISTINCT donor_id) FROM listings WHERE status = 'picked_up') AS donors,
            (SELECT COUNT(DISTINCT receiver_id) FROM requests WHERE status = 'picked_up') AS receivers`,
  ).bind(now()).first<Record<string, number>>();
  return c.json({ ...r, kg_saved: Math.round((r?.meals_saved ?? 0) * KG_PER_SERVING) }, 200, { 'cache-control': 'public, max-age=60' });
});

misc.get('/leaderboard', async (c) => {
  const since = c.req.query('period') === 'month' ? now() - 30 * 86400_000 : 0;
  const city = c.req.query('city');
  const cityWhere = city ? 'AND l.city = ?2' : '';
  const args = city ? [since, city] : [since];
  const donors = await c.env.DB.prepare(
    `SELECT u.name, u.org_name, u.org_type, SUM(l.servings) AS meals, COUNT(*) AS pickups FROM listings l JOIN users u ON u.id = l.donor_id
     WHERE l.status = 'picked_up' AND l.picked_up_at >= ?1 ${cityWhere} GROUP BY u.id ORDER BY meals DESC LIMIT 10`,
  ).bind(...args).all();
  const receivers = await c.env.DB.prepare(
    `SELECT u.name, u.org_name, u.org_type, SUM(l.servings) AS meals, COUNT(*) AS pickups FROM requests r JOIN listings l ON l.id = r.listing_id JOIN users u ON u.id = r.receiver_id
     WHERE r.status = 'picked_up' AND l.picked_up_at >= ?1 ${cityWhere} GROUP BY u.id ORDER BY meals DESC LIMIT 10`,
  ).bind(...args).all();
  const first = (rows: any[]) => rows.map((r) => ({ ...r, name: String(r.name).split(' ')[0] }));
  return c.json({ donors: first(donors.results), receivers: first(receivers.results) });
});

// Geocoding goes through us so results are cached and the free services' rate limits are respected.
async function cachedFetch(c: any, url: string) {
  const cache = (caches as unknown as { default: Cache }).default;
  const key = new Request(url);
  const hit = await cache.match(key);
  if (hit) return hit.json();
  const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' } });
  if (!res.ok) throw new ApiError(502, 'UPSTREAM', 'Address search is busy. Please try again.');
  const data = await res.json();
  c.executionCtx.waitUntil(cache.put(key, new Response(JSON.stringify(data), { headers: { 'cache-control': 'public, max-age=86400', 'content-type': 'application/json' } })));
  return data;
}

misc.get('/geo/search', async (c) => {
  const q = (c.req.query('q') ?? '').trim();
  if (q.length < 3) return c.json({ items: [] });
  await rateLimit(c, 'geo', 120, 3600_000);
  const lat = c.req.query('lat'), lng = c.req.query('lng');
  const url = new URL('https://photon.komoot.io/api/');
  url.searchParams.set('q', q);
  url.searchParams.set('limit', '6');
  url.searchParams.set('bbox', '68,6,97.5,37.5');
  if (lat && lng) { url.searchParams.set('lat', lat); url.searchParams.set('lon', lng); }
  const data: any = await cachedFetch(c, url.toString());
  const items = (data.features ?? []).slice(0, 5).map((f: any) => {
    const p = f.properties ?? {};
    const area = p.district || p.locality || p.suburb || p.name || '';
    const line = [p.name, p.street && [p.housenumber, p.street].filter(Boolean).join(' '), p.district || p.locality, p.city, p.state].filter(Boolean);
    return { label: [...new Set(line)].join(', '), area, city: p.city || p.county || '', lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] };
  });
  return c.json({ items });
});

misc.get('/geo/reverse', async (c) => {
  const lat = Number(c.req.query('lat')), lng = Number(c.req.query('lng'));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new ApiError(400, 'BAD_REQUEST', 'Missing location.');
  await rateLimit(c, 'geo', 120, 3600_000);
  const data: any = await cachedFetch(c, `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&lat=${lat.toFixed(5)}&lon=${lng.toFixed(5)}`);
  const a = data.address ?? {};
  return c.json({
    label: data.display_name?.split(', ').slice(0, 5).join(', ') ?? '',
    area: a.suburb || a.neighbourhood || a.city_district || a.village || '',
    city: a.city || a.town || a.county || a.state_district || '',
  });
});

misc.post('/contact', async (c) => {
  await rateLimit(c, 'contact', 5, 3600_000);
  const d = await body(c, contactSchema);
  await c.env.DB.prepare('INSERT INTO contact_messages (id, name, email, topic, message, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(newId(), d.name, d.email, d.topic, d.message, now()).run();
  c.executionCtx.waitUntil(sendMail(c.env, {
    to: c.env.MAIL_REPLY_TO, subject: `FoodSaver contact: ${d.topic}`,
    html: layout(`Message from ${d.name}`, `<p>${esc(d.email)}</p><p>${esc(d.message).replace(/\n/g, '<br>')}</p>`),
  }).catch(() => false));
  return c.json({ ok: true }, 201);
});

export default misc;
