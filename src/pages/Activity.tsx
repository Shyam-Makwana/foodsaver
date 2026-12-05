import { useEffect, useState } from 'react';
import { Link, NavLink, useParams } from 'react-router';
import type { ListingCard as Card } from '../../shared/schema';
import { api } from '../lib/api';
import { when } from '../lib/format';
import { useRequireUser } from '../lib/guard';
import { CardSkeletons, Empty, ListingCard, Photo, StatusBadge, VegMark, useNow } from '../components/ui';
import { Icon } from '../components/Icon';

type MyReq = { id: string; status: string; pickup_at: number; reason: string | null; created_at: number; listing_id: string; title: string; photo_id: string | null; servings: number; diet: 'veg' | 'non_veg'; area: string; city: string };

const DON_TABS = { live: ['available'], reserved: ['reserved'], completed: ['picked_up'], closed: ['expired', 'removed'] } as const;
const REQ_TABS = { active: ['requested', 'accepted'], completed: ['picked_up'], closed: ['rejected', 'cancelled', 'expired'] } as const;

export default function Activity() {
  const user = useRequireUser();
  const { tab = 'donations' } = useParams();
  useEffect(() => { document.title = 'Your activity | FoodSaver'; }, []);
  if (!user) return null;
  return (
    <div className="wrap page">
      <div className="page-head"><h1 style={{ fontSize: 'clamp(1.8rem, 4vw, 2.4rem)' }}>Your activity</h1></div>
      <nav className="tabs" aria-label="Activity">
        <NavLink to="/activity/donations" className={tab === 'donations' ? 'active' : ''}>Food I posted</NavLink>
        <NavLink to="/activity/requests">Food I asked for</NavLink>
      </nav>
      {tab === 'requests' ? <Requests /> : <Donations />}
    </div>
  );
}

function Donations() {
  const [items, setItems] = useState<Card[] | null>(null);
  const [sub, setSub] = useState<keyof typeof DON_TABS>('live');
  const now = useNow();
  useEffect(() => { api<{ items: Card[] }>('/me/listings').then((r) => setItems(r.items)).catch(() => setItems([])); }, []);
  const shown = items?.filter((l) => (DON_TABS[sub] as readonly string[]).includes(l.status === 'available' && l.expires_at <= now ? 'expired' : l.status));
  return (
    <>
      <div className="seg" role="group" aria-label="Filter" style={{ marginBottom: 16 }}>
        {(['live', 'reserved', 'completed', 'closed'] as const).map((k) => <button key={k} aria-pressed={sub === k} onClick={() => setSub(k)}>{k[0].toUpperCase() + k.slice(1)}</button>)}
      </div>
      {!shown ? <CardSkeletons count={3} /> : shown.length ? <div className="grid-cards">{shown.map((l) => <ListingCard key={l.id} l={l} now={now} />)}</div>
        : <Empty icon="bowl" text={sub === 'live' ? 'You have not posted food yet.' : 'Nothing here yet.'}><Link to="/post" className="btn btn-primary"><Icon name="plus" />Post food</Link></Empty>}
    </>
  );
}

function Requests() {
  const [items, setItems] = useState<MyReq[] | null>(null);
  const [sub, setSub] = useState<keyof typeof REQ_TABS>('active');
  useEffect(() => { api<{ items: MyReq[] }>('/me/requests').then((r) => setItems(r.items)).catch(() => setItems([])); }, []);
  const shown = items?.filter((r) => (REQ_TABS[sub] as readonly string[]).includes(r.status));
  return (
    <>
      <div className="seg" role="group" aria-label="Filter" style={{ marginBottom: 16 }}>
        {(['active', 'completed', 'closed'] as const).map((k) => <button key={k} aria-pressed={sub === k} onClick={() => setSub(k)}>{k[0].toUpperCase() + k.slice(1)}</button>)}
      </div>
      {!shown ? <CardSkeletons count={3} /> : shown.length ? (
        <ul className="stack" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {shown.map((r) => (
            <li key={r.id}>
              <Link to={`/requests/${r.id}`} className="card req-row">
                <div className="req-thumb"><Photo id={r.photo_id} category="meal" alt="" /></div>
                <div className="stack" style={{ gap: 4 }}>
                  <div className="row between"><VegMark diet={r.diet} /><StatusBadge status={r.status} /></div>
                  <strong>{r.title}</strong>
                  <span className="small muted">{r.servings} servings, {r.area || r.city}. Pickup {when(r.pickup_at)}</span>
                  {r.reason && r.status !== 'picked_up' && <span className="small muted">{r.reason}</span>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : <Empty icon="search" text={sub === 'active' ? 'You have no open requests.' : 'Nothing here yet.'}><Link to="/browse" className="btn btn-primary">Find food near you</Link></Empty>}
    </>
  );
}
