import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { ListingCard as Card } from '../../shared/schema';
import { DIETS } from '../../shared/schema';
import { photoUrl } from '../lib/api';
import { timeLeft } from '../lib/format';
import { Icon, type IconName } from './Icon';

export function useNow(ms = 60_000) {
  const [t, setT] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setT(Date.now()), ms); return () => clearInterval(i); }, [ms]);
  return t;
}

export function Fuse({ cookedAt, expiresAt, now }: { cookedAt: number; expiresAt: number; now: number }) {
  const { text, mins } = timeLeft(expiresAt, now);
  const total = Math.max(1, expiresAt - Math.min(cookedAt, now));
  const pct = Math.max(0, Math.min(100, ((expiresAt - now) / total) * 100));
  const urgent = mins > 0 && mins < 60;
  return (
    <div className={`fuse${urgent || mins === 0 ? ' urgent' : ''}`}>
      <div className="fuse-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></div>
      <span className="fuse-label num" aria-label={mins ? `Expires in ${text.replace(' left', '')}` : 'Expired'}>{text}</span>
    </div>
  );
}

export const VegMark = ({ diet }: { diet: keyof typeof DIETS }) => (
  <span className={`veg veg-${diet}`}><i aria-hidden="true" />{DIETS[diet]}</span>
);

const CAT_ICON: Record<string, IconName> = { meal: 'bowl', snacks: 'snack', sweets: 'sweet', bakery: 'bread', beverages: 'cup', other: 'bowl' };

export function Photo({ id, category, alt, eager }: { id: string | null; category: string; alt: string; eager?: boolean }) {
  if (id) return <img src={photoUrl(id)} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" />;
  return <div className={`tile tile-${category}`} role="img" aria-label={alt}><Icon name={CAT_ICON[category] ?? 'bowl'} /></div>;
}

export function ListingCard({ l, now, to }: { l: Card; now: number; to?: string }) {
  return (
    <Link to={to ?? `/food/${l.id}`} className="card lcard">
      <div className="thumb">
        <Photo id={l.photo_id} category={l.category} alt={l.title} />
        {l.pending_count ? <span className="badge badge-haldi">{l.pending_count} waiting</span> : null}
      </div>
      <div className="body">
        <div className="row between"><VegMark diet={l.diet} /><span className="small muted num">{l.servings} servings</span></div>
        <h3>{l.title}</h3>
        <div className="meta">
          <span>{l.area ? `${l.area}, ${l.city}` : l.city}</span>
          {l.distance_km !== undefined && <span className="num">{l.distance_km} km away</span>}
        </div>
        {l.status === 'available' ? <Fuse cookedAt={l.cooked_at} expiresAt={l.expires_at} now={now} /> : <StatusBadge status={l.status} />}
      </div>
    </Link>
  );
}

const STATUS: Record<string, [string, string]> = {
  available: ['Live', 'badge-haldi'], reserved: ['Reserved', 'badge-haldi'], picked_up: ['Picked up', 'badge-leaf'], expired: ['Expired', ''], removed: ['Removed', ''],
  requested: ['Waiting for donor', 'badge-haldi'], accepted: ['Accepted', 'badge-leaf'], rejected: ['Not accepted', 'badge-chilli'], cancelled: ['Cancelled', ''],
};
export const StatusBadge = ({ status }: { status: string }) => {
  const [label, cls] = STATUS[status] ?? [status, ''];
  return <span className={`badge ${cls}`}>{label}</span>;
};

export function CardSkeletons({ count = 6 }: { count?: number }) {
  return (
    <div className="grid-cards" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card lcard">
          <div className="thumb skel" style={{ borderRadius: 0 }} />
          <div className="body"><div className="skel" style={{ height: 14, width: '40%' }} /><div className="skel" style={{ height: 18 }} /><div className="skel" style={{ height: 4 }} /></div>
        </div>
      ))}
    </div>
  );
}

export function Empty({ icon = 'bowl', text, children }: { icon?: IconName; text: string; children?: ReactNode }) {
  return <div className="empty"><Icon name={icon} /><p>{text}</p>{children}</div>;
}

export function Spinner() {
  return <span className="spinner" aria-hidden="true" />;
}

export function Button({ busy, children, className = 'btn btn-primary', ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean }) {
  return <button className={className} disabled={busy || p.disabled} aria-busy={busy || undefined} {...p}>{busy ? <Spinner /> : null}{children}</button>;
}

export function Field({ label, error, hint, id, children }: { label: string; error?: string; hint?: string; id: string; children: ReactNode }) {
  return (
    <div className={`field${error ? ' invalid' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && !error && <span className="hint" id={`${id}-hint`}>{hint}</span>}
      {error && <span className="err" id={`${id}-err`} role="alert">{error}</span>}
    </div>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [onClose]);
  return (
    <div className="scrim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <div className="row between"><h2 id="sheet-title" style={{ fontSize: '1.35rem' }}>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" /></button></div>
        {children}
      </div>
    </div>
  );
}
