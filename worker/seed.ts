import type { Env } from './env';
import { ALL_SAFETY } from '../shared/schema';
import { hashPassword, newId, randomToken } from './lib/crypto';
import { approx } from './lib/geo';

export const DEMO_EMAILS = { donor: 'demo.donor@foodsaver.demo', receiver: 'demo.ngo@foodsaver.demo' } as const;

const H = 3600_000;
type U = { key: string; name: string; email: string; org_type: string; org_name: string | null; city: string; phone: string };

const USERS: U[] = [
  { key: 'donor', name: 'Meera Shah', email: DEMO_EMAILS.donor, org_type: 'caterer', org_name: 'Shah Caterers', city: 'Ahmedabad', phone: '+919825011122' },
  { key: 'ngo', name: 'Arjun Patel', email: DEMO_EMAILS.receiver, org_type: 'ngo', org_name: 'Roti Bank Ahmedabad', city: 'Ahmedabad', phone: '+919898022233' },
  { key: 'd2', name: 'Kavya Iyer', email: 'kavya@foodsaver.demo', org_type: 'restaurant', org_name: 'Green Leaf Kitchen', city: 'Mumbai', phone: '+919820033344' },
  { key: 'd3', name: 'Rohan Desai', email: 'rohan@foodsaver.demo', org_type: 'individual', org_name: null, city: 'Ahmedabad', phone: '+919824044455' },
  { key: 'd4', name: 'Farah Khan', email: 'farah@foodsaver.demo', org_type: 'canteen', org_name: 'Sunrise Hostel Mess', city: 'Mumbai', phone: '+919819055566' },
  { key: 'r2', name: 'Sneha Joshi', email: 'sneha@foodsaver.demo', org_type: 'ngo', org_name: 'Annapurna Seva Trust', city: 'Mumbai', phone: '+919833066677' },
  { key: 'r3', name: 'Vikram Rao', email: 'vikram@foodsaver.demo', org_type: 'ngo', org_name: 'Hope Shelter', city: 'Ahmedabad', phone: '+919879077788' },
];

type L = {
  donor: string; title: string; event_type: string; diet: string; category: string; servings: number; desc: string;
  area: string; city: string; lat: number; lng: number; cookedAgoH: number; expiresInH: number; photo?: string;
};

const LIVE: L[] = [
  { donor: 'donor', photo: 'paneer', title: 'Paneer butter masala, jeera rice and rotis', event_type: 'wedding', diet: 'veg', category: 'meal', servings: 120, desc: 'Packed in clean steel containers after a wedding lunch. Bring your own vessels if you can.', area: 'Navrangpura', city: 'Ahmedabad', lat: 23.0365, lng: 72.5611, cookedAgoH: 2, expiresInH: 5 },
  { donor: 'donor', photo: 'thali', title: 'Gujarati thali sabzi and dal', event_type: 'caterer', diet: 'veg', category: 'meal', servings: 45, desc: 'Extra from an office order. Dal and two sabzis, no onion or garlic.', area: 'Satellite', city: 'Ahmedabad', lat: 23.03, lng: 72.517, cookedAgoH: 1, expiresInH: 0.75 },
  { donor: 'd3', photo: 'biryani', title: 'Veg biryani with raita', event_type: 'party', diet: 'veg', category: 'meal', servings: 30, desc: 'Birthday party leftovers, kept covered in the fridge.', area: 'Bodakdev', city: 'Ahmedabad', lat: 23.039, lng: 72.507, cookedAgoH: 3, expiresInH: 4 },
  { donor: 'd3', photo: 'khaman', title: 'Khaman and sev khamani', event_type: 'home', diet: 'veg', category: 'snacks', servings: 15, desc: 'Fresh from a family function this morning.', area: 'Paldi', city: 'Ahmedabad', lat: 23.012, lng: 72.564, cookedAgoH: 4, expiresInH: 2.5 },
  { donor: 'donor', photo: 'sweets', title: 'Gulab jamun and kaju katli boxes', event_type: 'wedding', diet: 'veg', category: 'sweets', servings: 80, desc: 'Sealed sweet boxes left after the reception.', area: 'Vastrapur', city: 'Ahmedabad', lat: 23.037, lng: 72.529, cookedAgoH: 6, expiresInH: 20 },
  { donor: 'd3', photo: 'chicken', title: 'Chicken curry and steamed rice', event_type: 'party', diet: 'non_veg', category: 'meal', servings: 25, desc: 'Cooked this afternoon. Medium spicy.', area: 'Maninagar', city: 'Ahmedabad', lat: 22.996, lng: 72.603, cookedAgoH: 2, expiresInH: 3 },
  { donor: 'd2', photo: 'pavbhaji', title: 'Pav bhaji with extra pav', event_type: 'restaurant', diet: 'veg', category: 'meal', servings: 40, desc: 'End of day surplus from the kitchen. Bhaji in sealed tubs.', area: 'Andheri West', city: 'Mumbai', lat: 19.136, lng: 72.8296, cookedAgoH: 1, expiresInH: 3.5 },
  { donor: 'd2', photo: 'bread', title: 'Fresh bread loaves and buns', event_type: 'restaurant', diet: 'veg', category: 'bakery', servings: 60, desc: 'Baked today, unsold at closing.', area: 'Bandra West', city: 'Mumbai', lat: 19.0596, lng: 72.8295, cookedAgoH: 8, expiresInH: 14 },
  { donor: 'd4', photo: 'khichdi', title: 'Dal khichdi and kadhi', event_type: 'canteen', diet: 'veg', category: 'meal', servings: 70, desc: 'Hostel dinner made extra. Ready in large vessels.', area: 'Powai', city: 'Mumbai', lat: 19.1176, lng: 72.906, cookedAgoH: 1, expiresInH: 0.6 },
  { donor: 'd4', photo: 'egg', title: 'Egg curry and chapatis', event_type: 'canteen', diet: 'non_veg', category: 'meal', servings: 35, desc: 'Lunch surplus from the mess.', area: 'Chembur', city: 'Mumbai', lat: 19.0522, lng: 72.9005, cookedAgoH: 3, expiresInH: 2 },
  { donor: 'd2', photo: 'chai', title: 'Masala chai flasks and biscuits', event_type: 'party', diet: 'veg', category: 'beverages', servings: 50, desc: 'From a corporate event, flasks need to be returned.', area: 'Dadar', city: 'Mumbai', lat: 19.0178, lng: 72.8478, cookedAgoH: 1, expiresInH: 1.5 },
  { donor: 'd4', photo: 'poha', title: 'Poha and upma', event_type: 'canteen', diet: 'veg', category: 'snacks', servings: 40, desc: 'Breakfast extra, packed in boxes.', area: 'Borivali', city: 'Mumbai', lat: 19.2307, lng: 72.8567, cookedAgoH: 2, expiresInH: 6 },
];

const HISTORY: [string, string, string, number, string, number, number][] = [
  // donor, receiver, title, servings, city, lat, lng
  ['donor', 'ngo', 'Wedding dinner buffet', 150, 'Ahmedabad', 23.04, 72.55],
  ['donor', 'r3', 'Office lunch thalis', 60, 'Ahmedabad', 23.03, 72.52],
  ['d3', 'ngo', 'Navratri prasad', 90, 'Ahmedabad', 23.0, 72.6],
  ['donor', 'ngo', 'Engagement party food', 110, 'Ahmedabad', 23.05, 72.53],
  ['d2', 'r2', 'Restaurant closing surplus', 45, 'Mumbai', 19.13, 72.83],
  ['d4', 'r2', 'Hostel dinner', 80, 'Mumbai', 19.11, 72.9],
  ['d2', 'r2', 'Bakery end of day', 70, 'Mumbai', 19.06, 72.83],
  ['d4', 'r2', 'Mess lunch', 55, 'Mumbai', 19.05, 72.9],
  ['d3', 'r3', 'Birthday party snacks', 35, 'Ahmedabad', 23.01, 72.56],
  ['donor', 'r3', 'Reception sweets', 200, 'Ahmedabad', 23.03, 72.53],
];

const ins = (env: Env, sql: string, ...args: unknown[]) => env.DB.prepare(sql).bind(...args);

// Rebuilds all demo data with times relative to now, so the map is never empty and the demo flow always works.
export async function seedDemo(env: Env) {
  const t = Date.now();
  const ids = new Map<string, string>();
  const existing = await env.DB.prepare(`SELECT id, email FROM users WHERE email IN (${USERS.map(() => '?').join(',')})`).bind(...USERS.map((u) => u.email)).all<{ id: string; email: string }>();
  const byEmail = new Map(existing.results.map((r) => [r.email, r.id]));
  const stmts: D1PreparedStatement[] = [];
  const pw = await hashPassword(randomToken());
  for (const u of USERS) {
    const id = byEmail.get(u.email) ?? newId();
    ids.set(u.key, id);
    if (!byEmail.has(u.email)) {
      stmts.push(ins(env, 'INSERT INTO users (id, email, password_hash, name, phone, org_type, org_name, city, is_demo, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)',
        id, u.email, pw, u.name, u.phone, u.org_type, u.org_name, u.city, t - 120 * 86400_000, t));
    }
  }
  const demoIds = [...ids.values()];
  const inList = demoIds.map(() => '?').join(',');
  stmts.push(ins(env, `DELETE FROM listings WHERE is_demo = 1 AND donor_id IN (${inList})`, ...demoIds));
  stmts.push(ins(env, `DELETE FROM requests WHERE receiver_id IN (${inList})`, ...demoIds));
  stmts.push(ins(env, `DELETE FROM notifications WHERE user_id IN (${inList})`, ...demoIds));
  stmts.push(ins(env, `DELETE FROM sessions WHERE user_id IN (${inList}) AND created_at < ?`, ...demoIds, t - 86400_000));

  const listing = (id: string, l: L, status: string, extra: { picked?: number } = {}) => {
    const a = approx(l.lat, l.lng, id);
    const u = USERS.find((x) => x.key === l.donor)!;
    return ins(env,
      `INSERT INTO listings (id, donor_id, title, event_type, description, diet, category, servings, safety_checks, cooked_at, expires_at, status, photo_id,
        address, area, city, lat, lng, approx_lat, approx_lng, contact_phone, is_demo, created_at, updated_at, picked_up_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      id, ids.get(l.donor), l.title, l.event_type, l.desc, l.diet, l.category, l.servings, ALL_SAFETY, t - l.cookedAgoH * H, t + l.expiresInH * H, status, l.photo ? `demo:${l.photo}` : null,
      `${l.area}, ${l.city}`, l.area, l.city, l.lat, l.lng, a.lat, a.lng, u.phone, t - l.cookedAgoH * H + 20 * 60_000, t, extra.picked ?? null);
  };
  const request = (id: string, listingId: string, receiver: string, status: string, pickup: number, note: string, created: number) => [
    ins(env, 'INSERT INTO requests (id, listing_id, receiver_id, status, pickup_at, note, phone, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      id, listingId, ids.get(receiver), status, pickup, note, USERS.find((x) => x.key === receiver)!.phone, created, created),
    ins(env, 'INSERT INTO request_events (id, request_id, from_status, to_status, actor_id, note, created_at) VALUES (?, ?, NULL, ?, ?, ?, ?)', newId(), id, 'requested', ids.get(receiver), note, created),
  ];

  const liveIds = LIVE.map(() => newId());
  LIVE.forEach((l, i) => stmts.push(listing(liveIds[i], l, 'available')));
  // The demo donor has two people waiting on the wedding food, so "Accept" works right away.
  stmts.push(...request(newId(), liveIds[0], 'ngo', 'requested', t + 1.5 * H, 'We can bring our van and vessels. 120 people at our shelter tonight.', t - 30 * 60_000));
  stmts.push(...request(newId(), liveIds[0], 'r3', 'requested', t + 2 * H, 'Happy to pick up anytime after 8.', t - 15 * 60_000));

  HISTORY.forEach(([d, r, title, servings, city, lat, lng], i) => {
    const id = newId();
    const picked = t - (i * 3 + 2) * 86400_000;
    const l: L = { donor: d, title, event_type: 'other', diet: 'veg', category: 'meal', servings, desc: '', area: city === 'Mumbai' ? 'Andheri' : 'Navrangpura', city, lat, lng, cookedAgoH: 0, expiresInH: 0 };
    stmts.push(listing(id, { ...l, cookedAgoH: (t - picked) / H + 3, expiresInH: -((t - picked) / H) + 4 }, 'picked_up', { picked }));
    stmts.push(...request(newId(), id, r, 'picked_up', picked - H, '', picked - 3 * H));
  });

  stmts.push(ins(env, 'INSERT INTO notifications (id, user_id, type, title, body, link, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    newId(), ids.get('donor'), 'new_request', `New request for ${LIVE[0].title}`, 'Arjun from Roti Bank Ahmedabad asked for it.', `/food/${liveIds[0]}`, t - 30 * 60_000));
  stmts.push(ins(env, 'INSERT INTO notifications (id, user_id, type, title, body, link, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    newId(), ids.get('ngo'), 'welcome', 'Welcome to the FoodSaver demo', 'Find food near you, ask for a pickup, and see how the donor side works.', '/browse', t - 60 * 60_000));
  await env.DB.batch(stmts);
}

export async function ensureDemo(env: Env) {
  const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM listings WHERE is_demo = 1 AND status = 'available' AND expires_at > ?").bind(Date.now()).first<{ n: number }>();
  if ((r?.n ?? 0) < 4) await seedDemo(env);
}
