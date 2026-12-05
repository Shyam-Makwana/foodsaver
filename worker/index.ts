import { Hono } from 'hono';
import type { AppEnv, Env } from './env';
import { loadUser } from './lib/auth';
import { ApiError } from './lib/http';
import auth, { me } from './routes/auth';
import listings from './routes/listings';
import requests, { listingRequests } from './routes/requests';
import misc from './routes/misc';
import { runCron } from './cron';

const app = new Hono<AppEnv>().basePath('/api');

// CSRF guard: writes must come from our own pages via fetch.
app.use('*', async (c, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
    const origin = c.req.header('origin');
    const host = new URL(c.req.url).origin;
    if (c.req.header('x-requested-with') !== 'fetch' || (origin && origin !== host)) {
      return c.json({ error: { code: 'FORBIDDEN', message: 'Request blocked.' } }, 403);
    }
  }
  await next();
});
app.use('*', loadUser);

app.route('/auth', auth);
app.route('/me', me);
app.route('/listings', listings);
app.route('/listings', listingRequests);
app.route('/requests', requests);
app.route('/', misc);

app.notFound((c) => c.json({ error: { code: 'NOT_FOUND', message: 'Not found.' } }, 404));
app.onError((err, c) => {
  if (err instanceof ApiError) return c.json({ error: { code: err.code, message: err.message, fields: err.fields } }, err.status as 400);
  console.error(err);
  return c.json({ error: { code: 'SERVER', message: 'Something went wrong on our side. Please try again.' } }, 500);
});

export default {
  fetch: app.fetch,
  scheduled: (event: ScheduledController, env: Env, ctx: ExecutionContext) => ctx.waitUntil(runCron(env, event.cron)),
} satisfies ExportedHandler<Env>;
