import type { Env } from './env';
import { notify } from './lib/notify';
import { closeOpenRequests } from './routes/requests';
import { seedDemo, ensureDemo } from './seed';

const H = 3600_000;

export async function runCron(env: Env, cron: string) {
  if (cron === '30 20 * * *') return seedDemo(env);
  const t = Date.now();

  const expired = await env.DB.prepare("UPDATE listings SET status = 'expired', updated_at = ?1 WHERE status = 'available' AND expires_at <= ?1 RETURNING id, donor_id, title, is_demo")
    .bind(t).all<{ id: string; donor_id: string; title: string; is_demo: number }>();
  for (const l of expired.results) {
    await closeOpenRequests(env, l.id, 'expired', 'The food passed its good until time.', null);
    if (!l.is_demo) await notify(env, l.donor_id, { type: 'expired', title: 'Your listing expired', body: `"${l.title}" passed its good until time without a pickup.`, link: `/food/${l.id}` });
  }

  await env.DB.prepare("UPDATE requests SET status = 'expired', reason = 'The pickup time passed without an answer.', cancelled_by = 'system', updated_at = ?1 WHERE status = 'requested' AND pickup_at < ?1 - ?2")
    .bind(t, H).run();

  const due = await env.DB.prepare(
    "SELECT r.id, l.donor_id, l.title FROM requests r JOIN listings l ON l.id = r.listing_id WHERE r.status = 'accepted' AND r.reminded = 0 AND r.pickup_at < ?",
  ).bind(t - 2 * H).all<{ id: string; donor_id: string; title: string }>();
  for (const r of due.results) {
    await env.DB.prepare('UPDATE requests SET reminded = 1 WHERE id = ?').bind(r.id).run();
    await notify(env, r.donor_id, { type: 'reminder', title: 'Did the pickup happen?', body: `Confirm the pickup of "${r.title}" so it counts toward your city's total.`, link: `/requests/${r.id}`, email: true });
  }

  const stale = await env.DB.prepare("SELECT id, listing_id FROM requests WHERE status = 'accepted' AND pickup_at < ?").bind(t - 48 * H).all<{ id: string; listing_id: string }>();
  for (const r of stale.results) {
    await env.DB.batch([
      env.DB.prepare("UPDATE requests SET status = 'expired', reason = 'The pickup was never confirmed.', cancelled_by = 'system', updated_at = ? WHERE id = ?").bind(t, r.id),
      env.DB.prepare("UPDATE listings SET status = 'expired', updated_at = ? WHERE id = ? AND status = 'reserved'").bind(t, r.listing_id),
    ]);
  }

  await env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(t).run();
  await env.DB.prepare('DELETE FROM rate_limits WHERE window_start < ?').bind(t - 24 * H).run();
  await ensureDemo(env);
}
