const TZ = 'Asia/Kolkata';

export function timeLeft(expiresAt: number, now = Date.now()) {
  const ms = expiresAt - now;
  if (ms <= 0) return { text: 'Expired', mins: 0 };
  const mins = Math.floor(ms / 60_000);
  const h = Math.floor(mins / 60), m = mins % 60;
  if (h >= 24) return { text: `${Math.floor(h / 24)} d ${h % 24} h left`, mins };
  return { text: h ? `${h} h ${m} m left` : `${m} min left`, mins };
}

export const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: TZ });

export function when(ms: number) {
  const d = new Date(ms);
  const today = new Date().toLocaleDateString('en-IN', { timeZone: TZ });
  const yday = new Date(Date.now() - 86400_000).toLocaleDateString('en-IN', { timeZone: TZ });
  const day = d.toLocaleDateString('en-IN', { timeZone: TZ });
  if (day === today) return `Today, ${clock(ms)}`;
  if (day === yday) return `Yesterday, ${clock(ms)}`;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: TZ }) + `, ${clock(ms)}`;
}

export function ago(ms: number) {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export const n = (v: number) => v.toLocaleString('en-IN');
export const firstName = (s: string) => s.split(' ')[0];
export const initials = (s: string) => s.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();

// For <input type="datetime-local">, which wants local wall time without a zone.
export function toLocalInput(ms: number) {
  const d = new Date(ms - new Date().getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
}
export const fromLocalInput = (s: string) => (s ? new Date(s).getTime() : NaN);
