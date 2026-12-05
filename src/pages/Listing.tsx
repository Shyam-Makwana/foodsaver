import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { CATEGORIES, EVENT_TYPES, ORG_TYPES, REPORT_REASONS, SAFETY } from '../../shared/schema';
import { api, ApiError } from '../lib/api';
import { clock, firstName, fromLocalInput, toLocalInput, when } from '../lib/format';
import { useSession } from '../lib/session';
import { useDemoStart } from '../lib/guard';
import { Button, Empty, Field, Fuse, Photo, Sheet, StatusBadge, VegMark, useNow } from '../components/ui';
import { Icon } from '../components/Icon';
import './listing.css';

const FoodMap = lazy(() => import('../components/FoodMap'));

type Req = { id: string; status: string; pickup_at: number; note: string | null; reason: string | null; receiver_name: string; org_type: string; org_name: string | null; phone: string | null; created_at: number };
type Detail = {
  id: string; title: string; event_type: keyof typeof EVENT_TYPES; description: string; diet: 'veg' | 'non_veg'; category: keyof typeof CATEGORIES; servings: number;
  cooked_at: number; expires_at: number; status: string; photo_id: string | null; area: string; city: string; created_at: number; hidden: number;
  lat: number; lng: number; exact: boolean; address?: string; contact_phone?: string; pickup_notes?: string;
  donor: { first_name: string; org_type: keyof typeof ORG_TYPES; org_name: string | null; since: number };
  is_donor: boolean; my_request: { id: string; status: string; pickup_at: number; reason: string | null } | null; requests?: Req[];
};

export default function Listing() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user, toast } = useSession();
  const now = useNow();
  const startDemo = useDemoStart();
  const [l, setL] = useState<Detail | null | undefined>(undefined);
  const [sheet, setSheet] = useState<'request' | 'login' | 'report' | 'reject' | 'remove' | null>(null);
  const [rejecting, setRejecting] = useState<Req | null>(null);
  const [busy, setBusy] = useState('');

  const load = useCallback(() => {
    api<Detail>(`/listings/${id}`).then((d) => { setL(d); document.title = `${d.title} | FoodSaver`; }).catch(() => setL(null));
  }, [id]);
  useEffect(load, [load, user?.id]);

  if (l === undefined) return <div className="wrap page"><div className="skel" style={{ height: 320 }} /></div>;
  if (l === null) return <div className="wrap page"><Empty icon="bowl" text="This food is no longer available."><Link to="/browse" className="btn btn-primary">Find other food nearby</Link></Empty></div>;

  const live = l.status === 'available' && l.expires_at > now;
  const share = async () => {
    const url = location.href;
    if (navigator.share) await navigator.share({ title: l.title, text: `${l.servings} servings of ${l.title} on FoodSaver`, url }).catch(() => {});
    else { await navigator.clipboard.writeText(url); toast('Link copied'); }
  };
  const act = async (key: string, path: string, body?: unknown, done?: string) => {
    setBusy(key);
    try { await api(path, { method: 'POST', body: body ?? {} }); if (done) toast(done); load(); }
    catch (e) { toast((e as Error).message); }
    finally { setBusy(''); }
  };

  return (
    <div className="wrap page listing">
      <Link to="/browse" className="btn btn-link small back"><Icon name="back" />All food</Link>
      <div className="listing-grid">
        <div className="listing-media card">
          <Photo id={l.photo_id} category={l.category} alt={l.title} eager />
        </div>

        <div className="listing-main stack">
          <div className="row"><VegMark diet={l.diet} /><span className="badge">{CATEGORIES[l.category]}</span><span className="badge">{EVENT_TYPES[l.event_type]}</span>
            {l.status !== 'available' && <StatusBadge status={l.status} />}{l.hidden ? <span className="badge badge-chilli">Hidden for review</span> : null}</div>
          <h1 className="listing-title">{l.title}</h1>
          <p className="big-servings"><span className="num">{l.servings}</span> servings</p>
          {l.status === 'available' && <Fuse cookedAt={l.cooked_at} expiresAt={l.expires_at} now={now} />}
          <dl className="facts">
            <div><dt>Cooked</dt><dd>{when(l.cooked_at)}</dd></div>
            <div><dt>Good until</dt><dd>{when(l.expires_at)}</dd></div>
            <div><dt>Area</dt><dd>{l.area ? `${l.area}, ${l.city}` : l.city}</dd></div>
          </dl>

          <CTA l={l} live={live} user={!!user} onRequest={() => setSheet(user ? 'request' : 'login')} onRemove={() => setSheet('remove')} />

          {l.description && <p className="desc">{l.description}</p>}

          <section className="card pad stack" aria-labelledby="safety">
            <h2 id="safety" className="h-sm">Food safety</h2>
            <ul className="checks">{SAFETY.map((s) => <li key={s}><Icon name="check" />{s}</li>)}</ul>
            <p className="small muted">The donor confirmed these when posting. Please check the food yourself at pickup.</p>
          </section>

          {l.exact && l.address && (
            <section className="card pad stack" aria-labelledby="pickup">
              <h2 id="pickup" className="h-sm">Pickup details</h2>
              <p>{l.address}</p>
              {l.pickup_notes && <p className="muted">{l.pickup_notes}</p>}
              <div className="row">
                {!l.is_donor && l.contact_phone && <a className="btn btn-ghost btn-sm" href={`tel:${l.contact_phone}`}><Icon name="phone" />Call donor</a>}
                <a className="btn btn-ghost btn-sm" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/directions?to=${l.lat},${l.lng}`}><Icon name="directions" />Directions</a>
              </div>
            </section>
          )}

          <div className="listing-map">
            <Suspense fallback={<div className="map skel" />}>
              <FoodMap pins={[{ id: l.id, lat: l.lat, lng: l.lng, title: l.title }]} center={[l.lat, l.lng]} zoom={14} label="Pickup area" />
            </Suspense>
            {!l.exact && <p className="small muted">Approximate area. The exact address is shared once the donor accepts.</p>}
          </div>

          <div className="donor row between">
            <div className="row"><span className="avatar">{l.donor.first_name[0]}</span>
              <div><p><strong>{l.donor.first_name}</strong>{l.donor.org_name ? `, ${l.donor.org_name}` : ''}</p>
                <p className="small muted">{ORG_TYPES[l.donor.org_type]}, member since {new Date(l.donor.since).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</p></div></div>
            <div className="row">
              <button className="btn btn-ghost btn-sm" onClick={share}><Icon name="share" />Share</button>
              {!l.is_donor && user && <button className="btn btn-ghost btn-sm" onClick={() => setSheet('report')}><Icon name="flag" />Report</button>}
            </div>
          </div>
        </div>
      </div>

      {l.is_donor && (
        <section className="section-sm" aria-labelledby="reqs">
          <h2 id="reqs">Requests</h2>
          {!l.requests?.length ? <Empty icon="users" text="No requests yet. Share the link to reach people faster."><button className="btn btn-ghost" onClick={share}><Icon name="share" />Share listing</button></Empty> : (
            <ul className="req-list">
              {l.requests.map((r) => (
                <li key={r.id} className="card pad">
                  <div className="row between">
                    <div><p><strong>{r.receiver_name}</strong>{r.org_name ? `, ${r.org_name}` : ''}</p>
                      <p className="small muted">{ORG_TYPES[r.org_type as keyof typeof ORG_TYPES]}, asked {when(r.created_at)}</p></div>
                    {r.status === 'requested' ? <span className="badge badge-haldi">Needs your reply</span> : <StatusBadge status={r.status} />}
                  </div>
                  <p className="small"><Icon name="clock" /> Pickup around <strong>{clock(r.pickup_at)}</strong></p>
                  {r.note && <p className="note">"{r.note}"</p>}
                  {r.reason && <p className="small muted">Reason: {r.reason}</p>}
                  <div className="row">
                    {r.status === 'requested' && l.status === 'available' && <>
                      <Button busy={busy === 'a' + r.id} onClick={() => act('a' + r.id, `/requests/${r.id}/accept`, {}, `Accepted. ${firstName(r.receiver_name)} can now see the pickup details.`)}>Accept</Button>
                      <button className="btn btn-ghost" onClick={() => { setRejecting(r); setSheet('reject'); }}>Decline</button>
                    </>}
                    {(r.status === 'accepted' || r.status === 'picked_up') && <Link className="btn btn-dark" to={`/requests/${r.id}`}>{r.status === 'accepted' ? 'Open pickup' : 'View'}<Icon name="arrow" /></Link>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {sheet === 'login' && (
        <Sheet title="Log in to request food" onClose={() => setSheet(null)}>
          <p className="muted">Donors need to know who is coming. It takes a minute, or try the demo with one tap.</p>
          <Link className="btn btn-dark btn-block" to={`/signup?next=/food/${l.id}`}>Create an account</Link>
          <Link className="btn btn-ghost btn-block" to={`/login?next=/food/${l.id}`}>Log in</Link>
          <button className="btn btn-primary btn-block" onClick={() => startDemo('receiver', `/food/${l.id}`)}>Try the demo as an NGO</button>
        </Sheet>
      )}
      {sheet === 'request' && <RequestSheet l={l} onClose={() => setSheet(null)} onDone={(rid) => { setSheet(null); toast('Request sent. The donor has been told.'); nav(`/requests/${rid}`); }} />}
      {sheet === 'report' && <ReportSheet id={l.id} onClose={() => setSheet(null)} />}
      {sheet === 'reject' && rejecting && (
        <ReasonSheet title={`Decline ${firstName(rejecting.receiver_name)}?`} label="Reason (they will see this)" min={5} cta="Decline request" danger
          onClose={() => setSheet(null)} onSubmit={async (reason) => { await api(`/requests/${rejecting.id}/reject`, { body: { reason } }); toast('Request declined'); setSheet(null); load(); }} />
      )}
      {sheet === 'remove' && (
        <ReasonSheet title="Remove this listing?" label="Reason (optional)" min={0} cta="Remove listing" danger
          onClose={() => setSheet(null)} onSubmit={async () => { await api(`/listings/${l.id}`, { method: 'DELETE' }); toast('Listing removed'); nav('/activity/donations'); }} />
      )}
    </div>
  );
}

function CTA({ l, live, user, onRequest, onRemove }: { l: Detail; live: boolean; user: boolean; onRequest: () => void; onRemove: () => void }) {
  if (l.is_donor) {
    return (
      <div className="row">
        {l.status === 'available' && <Link className="btn btn-ghost" to={`/food/${l.id}/edit`}><Icon name="edit" />Edit</Link>}
        {['available', 'reserved', 'expired'].includes(l.status) && <button className="btn btn-danger" onClick={onRemove}><Icon name="trash" />Remove</button>}
      </div>
    );
  }
  const r = l.my_request;
  if (r && ['requested', 'accepted', 'picked_up'].includes(r.status)) {
    return <Link className="btn btn-dark" to={`/requests/${r.id}`}>{r.status === 'requested' ? 'Your request is waiting' : r.status === 'accepted' ? 'Accepted. See pickup details' : 'You picked this up'}<Icon name="arrow" /></Link>;
  }
  if (!live) return <p className="alert alert-info">This food is no longer available. <Link to="/browse">See what is near you</Link>.</p>;
  return (
    <div className="stack request-cta" style={{ gap: 8 }}>
      {r?.status === 'rejected' && <p className="small muted">Your last request was declined{r.reason ? `: ${r.reason}` : ''}.</p>}
      <button className="btn btn-primary btn-block" onClick={onRequest}>Request pickup</button>
      {!user && <p className="small muted">You will be asked to log in or try the demo.</p>}
    </div>
  );
}

function RequestSheet({ l, onClose, onDone }: { l: Detail; onClose: () => void; onDone: (id: string) => void }) {
  const { user } = useSession();
  const soonest = Math.min(Date.now() + 30 * 60_000, l.expires_at - 5 * 60_000);
  const [pickup, setPickup] = useState(toLocalInput(soonest));
  const [phone, setPhone] = useState(user?.phone.replace('+91', '') ?? '');
  const [note, setNote] = useState('');
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { const r = await api<{ id: string }>(`/listings/${l.id}/requests`, { body: { pickup_at: fromLocalInput(pickup), phone, note } }); onDone(r.id); }
    catch (x) { setErr(x as ApiError); setBusy(false); }
  };
  return (
    <Sheet title="Request pickup" onClose={onClose}>
      <form className="stack" onSubmit={submit} noValidate>
        <p className="muted">{l.title}, {l.servings} servings. Good until {clock(l.expires_at)}.</p>
        {err && !Object.keys(err.fields).length && <p className="alert" role="alert">{err.message}</p>}
        <Field id="pickup" label="When can you pick it up?" error={err?.fields.pickup_at} hint={`Before ${clock(l.expires_at)}`}>
          <input id="pickup" className="input" type="datetime-local" value={pickup} min={toLocalInput(Date.now() + 10 * 60_000)} max={toLocalInput(l.expires_at)} onChange={(e) => setPickup(e.target.value)} required />
        </Field>
        <Field id="phone" label="Your mobile number" error={err?.fields.phone} hint="Shared with the donor only if they accept">
          <input id="phone" className="input" inputMode="numeric" autoComplete="tel-national" value={phone} onChange={(e) => setPhone(e.target.value)} required />
        </Field>
        <Field id="note" label="Note for the donor (optional)" error={err?.fields.note}>
          <textarea id="note" className="input" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: we will bring our own vessels" />
        </Field>
        <Button busy={busy} type="submit" className="btn btn-primary btn-block">Send request</Button>
      </form>
    </Sheet>
  );
}

function ReportSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { toast } = useSession();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try { await api(`/listings/${id}/report`, { body: { reason } }); toast('Thanks. We will take a look.'); onClose(); }
    catch (e) { toast((e as Error).message); setBusy(false); }
  };
  return (
    <Sheet title="Report this listing" onClose={onClose}>
      <div className="stack" role="radiogroup" aria-label="Reason">
        {Object.entries(REPORT_REASONS).map(([k, v]) => (
          <label key={k} className="check"><input type="radio" name="reason" checked={reason === k} onChange={() => setReason(k)} />{v}</label>
        ))}
      </div>
      <Button busy={busy} disabled={!reason} onClick={send} className="btn btn-dark btn-block">Send report</Button>
    </Sheet>
  );
}

export function ReasonSheet({ title, label, min, cta, danger, onClose, onSubmit }: {
  title: string; label: string; min: number; cta: string; danger?: boolean; onClose: () => void; onSubmit: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < min) return setErr(`Please write at least ${min} characters.`);
    setBusy(true);
    try { await onSubmit(reason.trim()); } catch (x) { setErr((x as Error).message); setBusy(false); }
  };
  return (
    <Sheet title={title} onClose={onClose}>
      <form className="stack" onSubmit={go}>
        <Field id="reason" label={label} error={err}>
          <textarea id="reason" className="input" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
        </Field>
        <Button busy={busy} type="submit" className={`btn btn-block ${danger ? 'btn-danger' : 'btn-dark'}`}>{cta}</Button>
      </form>
    </Sheet>
  );
}
