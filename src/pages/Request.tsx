import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { api } from '../lib/api';
import { firstName, when } from '../lib/format';
import { useRequireUser } from '../lib/guard';
import { useSession } from '../lib/session';
import { Button, Empty, Photo, StatusBadge, VegMark } from '../components/ui';
import { Icon } from '../components/Icon';
import { ReasonSheet } from './Listing';

const FoodMap = lazy(() => import('../components/FoodMap'));

type R = {
  id: string; status: string; pickup_at: number; note: string | null; reason: string | null; cancelled_by: string | null; created_at: number; role: 'donor' | 'receiver';
  listing: { id: string; title: string; photo_id: string | null; servings: number; diet: 'veg' | 'non_veg'; expires_at: number; status: string; lat: number; lng: number; exact: boolean; address: string | null; pickup_notes: string | null };
  donor: { name: string; org: string | null; phone: string | null };
  receiver: { name: string; org: string | null; phone: string | null };
  events: { to_status: string; note: string | null; actor_id: string | null; created_at: number }[];
};

const LABEL: Record<string, string> = { requested: 'Requested', accepted: 'Accepted by donor', rejected: 'Declined', cancelled: 'Cancelled', picked_up: 'Picked up', expired: 'Expired' };

export default function RequestPage() {
  const user = useRequireUser();
  const { id } = useParams();
  const { toast } = useSession();
  const [r, setR] = useState<R | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [cancel, setCancel] = useState(false);
  const load = useCallback(() => { api<R>(`/requests/${id}`).then((d) => { setR(d); document.title = `${d.listing.title} | FoodSaver`; }).catch(() => setR(null)); }, [id]);
  useEffect(() => { if (user) load(); }, [user, load]);

  if (!user || r === undefined) return <div className="wrap page"><div className="skel" style={{ height: 300 }} /></div>;
  if (r === null) return <div className="wrap page"><Empty text="We could not find this request."><Link to="/activity" className="btn btn-primary">Go to your activity</Link></Empty></div>;

  const other = r.role === 'donor' ? r.receiver : r.donor;
  const pickedUp = async () => {
    setBusy(true);
    try { await api(`/requests/${r.id}/picked-up`, { body: {} }); toast(`Thank you. ${r.listing.servings} meals rescued.`); load(); }
    catch (e) { toast((e as Error).message); }
    finally { setBusy(false); }
  };
  const canCancel = r.status === 'accepted' || (r.status === 'requested' && r.role === 'receiver');

  return (
    <div className="wrap page" style={{ maxWidth: 820 }}>
      <Link to={r.role === 'donor' ? `/food/${r.listing.id}` : '/activity/requests'} className="btn btn-link small back"><Icon name="back" />{r.role === 'donor' ? 'Back to listing' : 'Your requests'}</Link>
      <div className="card pad stack">
        <div className="req-head">
          <div className="req-thumb"><Photo id={r.listing.photo_id} category="meal" alt="" /></div>
          <div className="stack" style={{ gap: 6 }}>
            <div className="row"><VegMark diet={r.listing.diet} /><StatusBadge status={r.status} /></div>
            <h1 style={{ fontSize: 'clamp(1.4rem, 3vw, 1.9rem)' }}><Link to={`/food/${r.listing.id}`} style={{ textDecoration: 'none' }}>{r.listing.title}</Link></h1>
            <p className="muted">{r.listing.servings} servings. Pickup {when(r.pickup_at)}</p>
          </div>
        </div>

        {r.status === 'requested' && <p className="alert alert-info">{r.role === 'receiver' ? 'Waiting for the donor to answer. You will get a notification here.' : 'Waiting for you to answer.'}</p>}
        {r.reason && ['rejected', 'cancelled', 'expired'].includes(r.status) && <p className="alert alert-info">{r.reason}</p>}

        <section className="stack" aria-labelledby="who">
          <h2 id="who" className="h-sm">{r.role === 'donor' ? 'Picking up' : 'Donor'}</h2>
          <div className="row between">
            <div className="row"><span className="avatar">{other.name[0]}</span><div><strong>{other.name}</strong>{other.org && <p className="small muted">{other.org}</p>}</div></div>
            {other.phone && <a className="btn btn-ghost btn-sm" href={`tel:${other.phone}`}><Icon name="phone" />{other.phone.replace('+91', '+91 ')}</a>}
          </div>
          {r.note && <p className="note">"{r.note}"</p>}
        </section>

        {r.listing.exact && r.listing.address && (
          <section className="stack" aria-labelledby="where">
            <h2 id="where" className="h-sm">Pickup address</h2>
            <p>{r.listing.address}</p>
            {r.listing.pickup_notes && <p className="muted">{r.listing.pickup_notes}</p>}
            <a className="btn btn-ghost btn-sm" style={{ justifySelf: 'start' }} target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/directions?to=${r.listing.lat},${r.listing.lng}`}><Icon name="directions" />Get directions</a>
          </section>
        )}
        <div style={{ height: 220 }}>
          <Suspense fallback={<div className="map skel" />}>
            <FoodMap pins={[{ id: r.id, lat: r.listing.lat, lng: r.listing.lng, title: r.listing.title }]} center={[r.listing.lat, r.listing.lng]} zoom={r.listing.exact ? 16 : 14} label="Pickup location" />
          </Suspense>
        </div>

        <section aria-labelledby="tl">
          <h2 id="tl" className="h-sm" style={{ marginBottom: 12 }}>Timeline</h2>
          <ol className="timeline">
            {r.events.map((e, i) => (
              <li key={i} className={`t-${e.to_status}`}>
                <strong>{LABEL[e.to_status] ?? e.to_status}</strong>
                <span className="small muted">{when(e.created_at)}{e.actor_id === null ? ', automatic' : ''}</span>
                {e.note && e.to_status !== 'requested' && <span className="small">{e.note}</span>}
              </li>
            ))}
          </ol>
        </section>

        <div className="row">
          {r.role === 'donor' && r.status === 'accepted' && <Button busy={busy} onClick={pickedUp}><Icon name="check" />Confirm pickup</Button>}
          {canCancel && <button className="btn btn-danger" onClick={() => setCancel(true)}>{r.role === 'receiver' && r.status === 'requested' ? 'Withdraw request' : 'Cancel pickup'}</button>}
        </div>
      </div>

      {cancel && (
        <ReasonSheet title={r.status === 'requested' ? 'Withdraw your request?' : 'Cancel this pickup?'} label={`Tell ${firstName(other.name)} why${r.status === 'requested' ? ' (optional)' : ''}`}
          min={r.status === 'accepted' ? 5 : 0} cta={r.status === 'requested' ? 'Withdraw' : 'Cancel pickup'} danger
          onClose={() => setCancel(false)} onSubmit={async (reason) => { await api(`/requests/${r.id}/cancel`, { body: reason ? { reason } : {} }); setCancel(false); toast('Done'); load(); }} />
      )}
    </div>
  );
}
