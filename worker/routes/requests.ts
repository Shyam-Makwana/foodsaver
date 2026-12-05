import { Hono, type Context } from 'hono';
import type { AppEnv, Env } from '../env';
import { optionalReasonSchema, reasonSchema, requestSchema, type RequestStatus } from '../../shared/schema';
import { rateLimit, requireUser } from '../lib/auth';
import { newId } from '../lib/crypto';
import { ApiError, body, conflict, forbidden, notFound, now } from '../lib/http';
import { notify } from '../lib/notify';

const requests = new Hono<AppEnv>();
const fmtTime = (ms: number) => new Date(ms).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const MOVED = 'This request has already moved on. Refresh to see the latest.';

type Row = {
  id: string; listing_id: string; receiver_id: string; status: RequestStatus; pickup_at: number; donor_id: string;
  title: string; servings: number; listing_status: string; expires_at: number; receiver_name: string;
};

const event = (env: Env, requestId: string, from: string | null, to: string, actor: string | null, note?: string | null) =>
  env.DB.prepare('INSERT INTO request_events (id, request_id, from_status, to_status, actor_id, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(newId(), requestId, from, to, actor, note ?? null, now());

// Closes every open request on a listing and tells each receiver.
export async function closeOpenRequests(
  env: Env, listingId: string, to: 'cancelled' | 'expired' | 'rejected', reason: string, actor: string | null, ctx?: { waitUntil(p: Promise<unknown>): void }, exceptId = '',
) {
  const { results } = await env.DB.prepare(
    "SELECT r.id, r.status, r.receiver_id, l.title FROM requests r JOIN listings l ON l.id = r.listing_id WHERE r.listing_id = ? AND r.status IN ('requested','accepted') AND r.id != ?",
  ).bind(listingId, exceptId).all<{ id: string; status: string; receiver_id: string; title: string }>();
  if (!results.length) return;
  const by = to === 'cancelled' ? 'donor' : 'system';
  await env.DB.batch(results.flatMap((r) => [
    env.DB.prepare('UPDATE requests SET status = ?, reason = ?, cancelled_by = ?, updated_at = ? WHERE id = ? AND status = ?').bind(to, reason, by, now(), r.id, r.status),
    event(env, r.id, r.status, to, actor, reason),
  ]));
  const titles = { cancelled: 'Pickup cancelled', expired: 'Listing expired', rejected: 'This food went to another group' };
  const jobs = Promise.all(results.map((r) => notify(env, r.receiver_id, {
    type: to, title: titles[to], body: `${r.title}: ${reason}`, link: `/requests/${r.id}`, email: to === 'cancelled' && r.status === 'accepted',
  })));
  if (ctx) ctx.waitUntil(jobs);
  else await jobs;
}

const load = (env: Env, id: string) =>
  env.DB.prepare(
    `SELECT r.id, r.listing_id, r.receiver_id, r.status, r.pickup_at, l.donor_id, l.title, l.servings, l.status AS listing_status, l.expires_at, u.name AS receiver_name
     FROM requests r JOIN listings l ON l.id = r.listing_id JOIN users u ON u.id = r.receiver_id WHERE r.id = ?`,
  ).bind(id).first<Row>();

async function loadForParty(c: Context<AppEnv>) {
  const u = requireUser(c);
  const r = await load(c.env, c.req.param('id')!);
  if (!r || (r.receiver_id !== u.id && r.donor_id !== u.id)) throw notFound('This request');
  return { u, r, isDonor: r.donor_id === u.id };
}

// Guarded status change: the WHERE on the old status makes double clicks and races return 409 instead of acting twice.
async function move(c: Context<AppEnv>, r: Row, actorId: string, to: RequestStatus, reason: string | null, cancelledBy: string | null = null) {
  const res = await c.env.DB.prepare('UPDATE requests SET status = ?, reason = COALESCE(?, reason), cancelled_by = ?, updated_at = ? WHERE id = ? AND status = ?')
    .bind(to, reason, cancelledBy, now(), r.id, r.status).run();
  if (!res.meta.changes) throw conflict(MOVED);
  await event(c.env, r.id, r.status, to, actorId, reason).run();
}

export const listingRequests = new Hono<AppEnv>();

listingRequests.post('/:id/requests', async (c) => {
  const u = requireUser(c);
  await rateLimit(c, 'request', 30, 3600_000, u.id);
  const d = await body(c, requestSchema);
  const l = await c.env.DB.prepare('SELECT id, donor_id, title, status, expires_at, hidden FROM listings WHERE id = ?')
    .bind(c.req.param('id')).first<{ id: string; donor_id: string; title: string; status: string; expires_at: number; hidden: number }>();
  if (!l || l.hidden || l.status === 'removed') throw notFound('This listing');
  if (l.donor_id === u.id) throw new ApiError(403, 'FORBIDDEN', 'You cannot request your own food.');
  if (l.status !== 'available' || l.expires_at <= now()) throw conflict('Someone else just got this one, or it has expired.');
  if (d.pickup_at < now() + 10 * 60_000 || d.pickup_at > l.expires_at) {
    throw new ApiError(422, 'VALIDATION', 'Pick a time before the food expires.', { pickup_at: 'Choose a time at least 10 minutes from now and before the food expires.' });
  }
  const n = (await c.env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM requests WHERE listing_id = ?1 AND status = 'requested') AS pending,
            (SELECT COUNT(*) FROM requests WHERE receiver_id = ?2 AND status IN ('requested','accepted')) AS mine,
            (SELECT COUNT(*) FROM requests WHERE listing_id = ?1 AND receiver_id = ?2 AND status IN ('requested','accepted')) AS dup`,
  ).bind(l.id, u.id).first<{ pending: number; mine: number; dup: number }>())!;
  if (n.dup) throw conflict('You already asked for this food.');
  if (n.pending >= 5) throw conflict('This listing already has 5 requests waiting. Try another one nearby.');
  if (n.mine >= 3) throw new ApiError(429, 'RATE_LIMITED', 'You have 3 open requests already. Finish or cancel one first.');
  const id = newId();
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO requests (id, listing_id, receiver_id, pickup_at, note, phone, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, l.id, u.id, d.pickup_at, d.note || null, '+91' + d.phone, now(), now()),
    event(c.env, id, null, 'requested', u.id, d.note),
  ]);
  const who = u.org_name ? `${u.name.split(' ')[0]} from ${u.org_name}` : u.name.split(' ')[0];
  c.executionCtx.waitUntil(Promise.all([
    notify(c.env, l.donor_id, { type: 'new_request', title: `New request for ${l.title}`, body: `${who} asked for it, pickup around ${fmtTime(d.pickup_at)}.`, link: `/food/${l.id}`, email: true }),
    notify(c.env, u.id, { type: 'request_sent', title: 'Request sent', body: `We told the donor of ${l.title}. You will hear back here.`, link: `/requests/${id}` }),
  ]));
  return c.json({ id }, 201);
});

requests.get('/:id', async (c) => {
  const u = requireUser(c);
  const r = await c.env.DB.prepare(
    `SELECT r.*, l.title, l.photo_id, l.servings, l.diet, l.expires_at, l.status AS listing_status, l.donor_id, l.address, l.lat, l.lng, l.approx_lat, l.approx_lng,
      l.contact_phone, l.pickup_notes, d.name AS donor_name, d.org_name AS donor_org, rv.name AS receiver_name, rv.org_name AS receiver_org
     FROM requests r JOIN listings l ON l.id = r.listing_id JOIN users d ON d.id = l.donor_id JOIN users rv ON rv.id = r.receiver_id WHERE r.id = ?`,
  ).bind(c.req.param('id')).first<Record<string, any>>();
  if (!r || (r.receiver_id !== u.id && r.donor_id !== u.id)) throw notFound('This request');
  const open = r.status === 'accepted' || r.status === 'picked_up';
  const isDonor = r.donor_id === u.id;
  const { results: events } = await c.env.DB.prepare('SELECT to_status, note, actor_id, created_at FROM request_events WHERE request_id = ? ORDER BY created_at').bind(r.id).all();
  return c.json({
    id: r.id, status: r.status, pickup_at: r.pickup_at, note: r.note, reason: r.reason, cancelled_by: r.cancelled_by, created_at: r.created_at,
    role: isDonor ? 'donor' : 'receiver',
    listing: {
      id: r.listing_id, title: r.title, photo_id: r.photo_id, servings: r.servings, diet: r.diet, expires_at: r.expires_at, status: r.listing_status,
      lat: open ? r.lat : r.approx_lat, lng: open ? r.lng : r.approx_lng, exact: open, address: open ? r.address : null, pickup_notes: open ? r.pickup_notes : null,
    },
    donor: { name: r.donor_name, org: r.donor_org, phone: open ? r.contact_phone : null },
    receiver: { name: r.receiver_name, org: r.receiver_org, phone: open || isDonor ? r.phone : null },
    events,
  });
});

requests.post('/:id/accept', async (c) => {
  const { u, r, isDonor } = await loadForParty(c);
  if (!isDonor) throw forbidden();
  if (r.status === 'accepted') return c.json({ ok: true });
  if (r.status !== 'requested') throw conflict(MOVED);
  if (r.expires_at <= now()) throw conflict('This food has expired.');
  const lock = await c.env.DB.prepare("UPDATE listings SET status = 'reserved', updated_at = ? WHERE id = ? AND status = 'available'").bind(now(), r.listing_id).run();
  if (!lock.meta.changes) throw conflict('You already accepted another request for this food.');
  await move(c, r, u.id, 'accepted', null);
  await closeOpenRequests(c.env, r.listing_id, 'rejected', 'Another request was accepted.', null, c.executionCtx, r.id);
  c.executionCtx.waitUntil(notify(c.env, r.receiver_id, {
    type: 'accepted', title: `Accepted: ${r.title}`, body: `Pickup details are inside. Please be there around ${fmtTime(r.pickup_at)}.`, link: `/requests/${r.id}`, email: true,
  }));
  return c.json({ ok: true });
});

requests.post('/:id/reject', async (c) => {
  const { u, r, isDonor } = await loadForParty(c);
  if (!isDonor) throw forbidden();
  const { reason } = await body(c, reasonSchema);
  if (r.status === 'rejected') return c.json({ ok: true });
  if (r.status !== 'requested') throw conflict(MOVED);
  await move(c, r, u.id, 'rejected', reason);
  c.executionCtx.waitUntil(notify(c.env, r.receiver_id, { type: 'rejected', title: `Not this time: ${r.title}`, body: `The donor said: ${reason}`, link: `/requests/${r.id}`, email: true }));
  return c.json({ ok: true });
});

requests.post('/:id/cancel', async (c) => {
  const { u, r, isDonor } = await loadForParty(c);
  const { reason } = await body(c, optionalReasonSchema);
  if (r.status === 'cancelled') return c.json({ ok: true });
  const allowed: RequestStatus[] = isDonor ? ['accepted'] : ['requested', 'accepted'];
  if (!allowed.includes(r.status)) throw conflict(MOVED);
  if (r.status === 'accepted' && !reason) throw new ApiError(422, 'VALIDATION', 'Please give a short reason.', { reason: 'Please tell the other person why.' });
  await move(c, r, u.id, 'cancelled', reason || null, isDonor ? 'donor' : 'receiver');
  if (r.status === 'accepted') {
    await c.env.DB.prepare("UPDATE listings SET status = CASE WHEN expires_at > ? THEN 'available' ELSE 'expired' END, updated_at = ? WHERE id = ? AND status = 'reserved'")
      .bind(now(), now(), r.listing_id).run();
  }
  c.executionCtx.waitUntil(notify(c.env, isDonor ? r.receiver_id : r.donor_id, {
    type: 'cancelled',
    title: isDonor ? `Pickup cancelled: ${r.title}` : `Request withdrawn: ${r.title}`,
    body: reason || 'They no longer need it.',
    link: isDonor ? `/requests/${r.id}` : `/food/${r.listing_id}`,
    email: r.status === 'accepted',
  }));
  return c.json({ ok: true });
});

requests.post('/:id/picked-up', async (c) => {
  const { u, r, isDonor } = await loadForParty(c);
  if (!isDonor) throw forbidden();
  if (r.status === 'picked_up') return c.json({ ok: true });
  if (r.status !== 'accepted') throw conflict(MOVED);
  await move(c, r, u.id, 'picked_up', null);
  await c.env.DB.prepare("UPDATE listings SET status = 'picked_up', picked_up_at = ?, updated_at = ? WHERE id = ?").bind(now(), now(), r.listing_id).run();
  c.executionCtx.waitUntil(Promise.all([
    notify(c.env, r.donor_id, { type: 'picked_up', title: `Thank you. ${r.servings} meals rescued`, body: `${r.receiver_name.split(' ')[0]} picked up ${r.title}.`, link: `/requests/${r.id}`, email: true }),
    notify(c.env, r.receiver_id, { type: 'picked_up', title: 'Pickup confirmed', body: `The donor confirmed you picked up ${r.title}.`, link: `/requests/${r.id}`, email: true }),
  ]));
  return c.json({ ok: true });
});

export default requests;
