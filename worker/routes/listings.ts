import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { listingSchema, reportSchema, type ListingCard } from '../../shared/schema';
import { rateLimit, requireUser } from '../lib/auth';
import { newId } from '../lib/crypto';
import { approx, distanceKm } from '../lib/geo';
import { ApiError, body, conflict, forbidden, notFound, now } from '../lib/http';
import { notify } from '../lib/notify';
import { closeOpenRequests } from './requests';

const listings = new Hono<AppEnv>();

export const CARD_SQL = `SELECT l.id, l.title, l.diet, l.category, l.event_type, l.servings, l.cooked_at, l.expires_at, l.created_at, l.status, l.photo_id,
  l.area, l.city, l.approx_lat AS lat, l.approx_lng AS lng, substr(u.name, 1, instr(u.name || ' ', ' ') - 1) AS donor_name
  FROM listings l JOIN users u ON u.id = l.donor_id`;

const H = 3600_000;

function validateTimes(d: { cooked_at: number; expires_at: number }) {
  const t = now();
  const fields: Record<string, string> = {};
  if (d.cooked_at > t + 5 * 60_000 || d.cooked_at < t - 24 * H) fields.cooked_at = 'Cooked time must be within the last 24 hours.';
  if (d.expires_at < t + 30 * 60_000) fields.expires_at = 'Good until must be at least 30 minutes from now.';
  else if (d.expires_at > d.cooked_at + 48 * H || d.expires_at > t + 72 * H) fields.expires_at = 'Cooked food should not be listed for more than 48 hours after cooking.';
  if (Object.keys(fields).length) throw new ApiError(422, 'VALIDATION', 'Please check the times.', fields);
}

listings.get('/', async (c) => {
  const q = c.req.query();
  const lat = Number(q.lat), lng = Number(q.lng);
  const near = Number.isFinite(lat) && Number.isFinite(lng) && q.lat !== undefined;
  const radius = Math.min(Number(q.radius_km) || 10, 50);
  const where = ["l.status = 'available'", 'l.expires_at > ?', 'l.hidden = 0'];
  const args: unknown[] = [now()];
  if (near) {
    const dLat = radius / 111, dLng = radius / (111 * Math.cos((lat * Math.PI) / 180));
    where.push('l.approx_lat BETWEEN ? AND ?', 'l.approx_lng BETWEEN ? AND ?');
    args.push(lat - dLat, lat + dLat, lng - dLng, lng + dLng);
  } else if (q.city) { where.push('l.city = ?'); args.push(q.city); }
  if (q.diet) { where.push('l.diet = ?'); args.push(q.diet); }
  if (q.category) { where.push('l.category = ?'); args.push(q.category); }
  if (Number(q.min_servings) > 0) { where.push('l.servings >= ?'); args.push(Number(q.min_servings)); }
  const order = q.sort === 'newest' ? 'l.created_at DESC' : 'l.expires_at ASC';
  const limit = Math.min(Number(q.limit) || 60, 100);
  const { results } = await c.env.DB.prepare(`${CARD_SQL} WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ${near ? 200 : limit}`).bind(...args).all<ListingCard>();
  let items = results;
  if (near) {
    items = items.map((l) => ({ ...l, distance_km: +distanceKm(lat, lng, l.lat, l.lng).toFixed(1) })).filter((l) => l.distance_km! <= radius);
    if (q.sort !== 'newest' && q.sort !== 'expiring') items.sort((a, b) => a.distance_km! - b.distance_km!);
    items = items.slice(0, limit);
  }
  return c.json({ items });
});

listings.get('/:id', async (c) => {
  const user = c.get('user');
  const l = await c.env.DB.prepare(
    `SELECT l.*, u.name AS donor_full_name, u.org_type AS donor_org_type, u.org_name AS donor_org_name, u.created_at AS donor_since
     FROM listings l JOIN users u ON u.id = l.donor_id WHERE l.id = ?`,
  ).bind(c.req.param('id')).first<Record<string, any>>();
  const isDonor = !!user && l?.donor_id === user.id;
  if (!l || ((l.hidden || l.status === 'removed') && !isDonor)) throw notFound('This listing');
  const myRequest = user && !isDonor
    ? await c.env.DB.prepare('SELECT id, status, pickup_at, reason FROM requests WHERE listing_id = ? AND receiver_id = ? ORDER BY created_at DESC LIMIT 1').bind(l.id, user.id).first()
    : null;
  const canSeeExact = isDonor || (myRequest as any)?.status === 'accepted' || (myRequest as any)?.status === 'picked_up';
  const out: Record<string, unknown> = {
    id: l.id, title: l.title, event_type: l.event_type, description: l.description, diet: l.diet, category: l.category, servings: l.servings,
    safety_checks: l.safety_checks, cooked_at: l.cooked_at, expires_at: l.expires_at, status: l.status, photo_id: l.photo_id, area: l.area, city: l.city,
    created_at: l.created_at, picked_up_at: l.picked_up_at, hidden: l.hidden,
    lat: canSeeExact ? l.lat : l.approx_lat, lng: canSeeExact ? l.lng : l.approx_lng, exact: canSeeExact,
    donor: { first_name: String(l.donor_full_name).split(' ')[0], org_type: l.donor_org_type, org_name: l.donor_org_name, since: l.donor_since },
    is_donor: isDonor, my_request: myRequest,
  };
  if (canSeeExact) Object.assign(out, { address: l.address, contact_phone: l.contact_phone, pickup_notes: l.pickup_notes, donor_full_name: l.donor_full_name });
  if (isDonor) {
    const { results } = await c.env.DB.prepare(
      `SELECT r.id, r.status, r.pickup_at, r.note, r.reason, r.created_at, u.name AS receiver_name, u.org_type, u.org_name,
        CASE WHEN r.status IN ('accepted','picked_up') THEN r.phone END AS phone
       FROM requests r JOIN users u ON u.id = r.receiver_id WHERE r.listing_id = ? ORDER BY r.created_at`,
    ).bind(l.id).all();
    out.requests = results;
  }
  return c.json(out);
});

listings.post('/', async (c) => {
  const u = requireUser(c);
  await rateLimit(c, 'post', 20, 3600_000, u.id);
  const d = await body(c, listingSchema);
  validateTimes(d);
  const photo = await c.env.DB.prepare('SELECT 1 FROM photos WHERE id = ? AND owner_id = ?').bind(d.photo_id, u.id).first();
  if (!photo) throw new ApiError(422, 'VALIDATION', 'Please add a photo.', { photo_id: 'Please add a photo.' });
  const id = newId();
  const a = approx(d.lat, d.lng, id);
  await c.env.DB.prepare(
    `INSERT INTO listings (id, donor_id, title, event_type, description, diet, category, servings, safety_checks, cooked_at, expires_at, photo_id,
      address, area, city, lat, lng, approx_lat, approx_lng, contact_phone, pickup_notes, is_demo, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(id, u.id, d.title, d.event_type, d.description, d.diet, d.category, d.servings, d.safety_checks, d.cooked_at, d.expires_at, d.photo_id,
    d.address, d.area, d.city, d.lat, d.lng, a.lat, a.lng, '+91' + d.contact_phone, d.pickup_notes || null, u.is_demo, now(), now()).run();
  return c.json({ id }, 201);
});

async function ownListing(c: any, id: string) {
  const u = requireUser(c);
  const l = await c.env.DB.prepare('SELECT id, donor_id, status, title, hidden FROM listings WHERE id = ?').bind(id).first();
  if (!l || (l.donor_id !== u.id && (l.hidden || l.status === 'removed'))) throw notFound('This listing');
  if (l.donor_id !== u.id) throw forbidden();
  return { u, l: l as { id: string; status: string; title: string } };
}

listings.patch('/:id', async (c) => {
  const { u, l } = await ownListing(c, c.req.param('id'));
  if (l.status !== 'available') throw conflict('This listing can no longer be edited.');
  const d = await body(c, listingSchema);
  validateTimes(d);
  const a = approx(d.lat, d.lng, l.id);
  const r = await c.env.DB.prepare(
    `UPDATE listings SET title=?, event_type=?, description=?, diet=?, category=?, servings=?, safety_checks=?, cooked_at=?, expires_at=?, photo_id=?,
      address=?, area=?, city=?, lat=?, lng=?, approx_lat=?, approx_lng=?, contact_phone=?, pickup_notes=?, updated_at=?
     WHERE id = ? AND donor_id = ? AND status = 'available'`,
  ).bind(d.title, d.event_type, d.description, d.diet, d.category, d.servings, d.safety_checks, d.cooked_at, d.expires_at, d.photo_id,
    d.address, d.area, d.city, d.lat, d.lng, a.lat, a.lng, '+91' + d.contact_phone, d.pickup_notes || null, now(), l.id, u.id).run();
  if (!r.meta.changes) throw conflict('This listing can no longer be edited.');
  return c.json({ id: l.id });
});

listings.delete('/:id', async (c) => {
  const { u, l } = await ownListing(c, c.req.param('id'));
  if (l.status === 'picked_up') throw conflict('Picked up listings stay in your history.');
  const r = await c.env.DB.prepare("UPDATE listings SET status = 'removed', updated_at = ? WHERE id = ? AND status IN ('available','reserved','expired')").bind(now(), l.id).run();
  if (r.meta.changes) await closeOpenRequests(c.env, l.id, 'cancelled', 'The donor removed this listing.', u.id, c.executionCtx);
  return c.body(null, 204);
});

listings.post('/:id/report', async (c) => {
  const u = requireUser(c);
  const d = await body(c, reportSchema);
  const l = await c.env.DB.prepare('SELECT id, donor_id, title, hidden FROM listings WHERE id = ?').bind(c.req.param('id')).first<{ id: string; donor_id: string; title: string; hidden: number }>();
  if (!l) throw notFound('This listing');
  if (l.donor_id === u.id) throw forbidden();
  try {
    await c.env.DB.prepare('INSERT INTO reports (id, listing_id, reporter_id, reason, details, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(newId(), l.id, u.id, d.reason, d.details || null, now()).run();
  } catch {
    throw conflict('You already reported this listing. Thank you.');
  }
  const n = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM reports WHERE listing_id = ?').bind(l.id).first<{ n: number }>();
  if ((n?.n ?? 0) >= 3 && !l.hidden) {
    await c.env.DB.prepare('UPDATE listings SET hidden = 1 WHERE id = ?').bind(l.id).run();
    c.executionCtx.waitUntil(notify(c.env, l.donor_id, { type: 'hidden', title: 'Your listing was hidden for review', body: `"${l.title}" got several reports, so we hid it for now.`, link: `/food/${l.id}`, email: true }));
  }
  return c.json({ ok: true }, 201);
});

export default listings;
