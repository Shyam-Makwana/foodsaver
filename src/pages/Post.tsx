import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ALL_SAFETY, CATEGORIES, CITIES, DIETS, EVENT_TYPES, SAFETY } from '../../shared/schema';
import { api, ApiError, photoUrl } from '../lib/api';
import { clock, fromLocalInput, toLocalInput } from '../lib/format';
import { toWebp } from '../lib/image';
import { useRequireUser } from '../lib/guard';
import { useSession } from '../lib/session';
import { Button, Field, Spinner } from '../components/ui';
import { Icon } from '../components/Icon';
import './post.css';

const FoodMap = lazy(() => import('../components/FoodMap'));
const H = 3600_000;
const STEPS = ['Photo', 'Food', 'Timing', 'Pickup', 'Review'];
const CITY_CENTER: Record<string, [number, number]> = { Ahmedabad: [23.03, 72.56], Mumbai: [19.08, 72.87] };

type Form = {
  title: string; event_type: string; description: string; diet: string; category: string; servings: string; safety_checks: number;
  cooked_at: string; expires_at: string; photo_id: string; address: string; area: string; city: string; lat: number | null; lng: number | null;
  contact_phone: string; pickup_notes: string;
};
type Place = { label: string; area: string; city: string; lat: number; lng: number };

const STEP_FIELDS: (keyof Form)[][] = [['photo_id'], ['title', 'event_type', 'diet', 'category', 'servings', 'description'], ['cooked_at', 'expires_at', 'safety_checks'], ['address', 'city', 'lat', 'contact_phone', 'pickup_notes'], []];

function check(step: number, f: Form): Record<string, string> {
  const e: Record<string, string> = {};
  if (step === 0 && !f.photo_id) e.photo_id = 'Add a photo so people know what they are getting.';
  if (step === 1) {
    if (f.title.trim().length < 3) e.title = 'Give it a short name, like "Veg biryani and raita".';
    if (!(Number(f.servings) >= 1 && Number(f.servings) <= 2000)) e.servings = 'Enter how many people it can feed (1 to 2000).';
  }
  if (step === 2) {
    const c = fromLocalInput(f.cooked_at), x = fromLocalInput(f.expires_at), t = Date.now();
    if (!(c <= t + 5 * 60_000 && c >= t - 24 * H)) e.cooked_at = 'Cooked time must be within the last 24 hours.';
    if (!(x >= t + 30 * 60_000)) e.expires_at = 'Good until must be at least 30 minutes from now.';
    else if (x > c + 48 * H) e.expires_at = 'Cooked food should not be listed for more than 48 hours after cooking.';
    if (f.safety_checks !== ALL_SAFETY) e.safety_checks = 'Please confirm all three safety checks.';
  }
  if (step === 3) {
    if (f.address.trim().length < 5) e.address = 'Search for the pickup address or type it in.';
    if (f.lat === null) e.lat = 'Place the pin on the map, or use your location.';
    if (!/^[6-9]\d{9}$/.test(f.contact_phone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''))) e.contact_phone = 'Enter a 10 digit mobile number.';
  }
  return e;
}

export default function Post() {
  const user = useRequireUser();
  const { id } = useParams();
  const nav = useNavigate();
  const { toast } = useSession();
  const [step, setStep] = useState(0);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState<Form>(() => ({
    title: '', event_type: 'home', description: '', diet: 'veg', category: 'meal', servings: '', safety_checks: 0,
    cooked_at: toLocalInput(Date.now() - H), expires_at: toLocalInput(Date.now() + 4 * H), photo_id: '', address: '', area: '', city: 'Ahmedabad', lat: null, lng: null,
    contact_phone: '', pickup_notes: '',
  }));
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));
  const head = useRef<HTMLHeadingElement>(null);

  useEffect(() => { document.title = `${id ? 'Edit' : 'Post'} food | FoodSaver`; }, [id]);
  useEffect(() => { if (user && !id) setF((p) => ({ ...p, contact_phone: p.contact_phone || user.phone.replace('+91', ''), city: (CITIES as readonly string[]).includes(user.city) ? user.city : 'Ahmedabad' })); }, [user, id]);
  useEffect(() => {
    if (!id) return;
    api(`/listings/${id}`).then((l) => {
      if (!l.is_donor) return nav(`/food/${id}`, { replace: true });
      setF({ title: l.title, event_type: l.event_type, description: l.description, diet: l.diet, category: l.category, servings: String(l.servings), safety_checks: ALL_SAFETY,
        cooked_at: toLocalInput(l.cooked_at), expires_at: toLocalInput(l.expires_at), photo_id: l.photo_id ?? '', address: l.address ?? '', area: l.area, city: l.city,
        lat: l.lat, lng: l.lng, contact_phone: (l.contact_phone ?? '').replace('+91', ''), pickup_notes: l.pickup_notes ?? '' });
    }).catch(() => nav('/activity/donations'));
  }, [id, nav]);
  useEffect(() => { head.current?.focus(); }, [step]);

  if (!user) return <div className="wrap page"><div className="skel" style={{ height: 300 }} /></div>;

  const next = () => {
    const e = check(step, f);
    setErrs(e);
    if (!Object.keys(e).length) setStep((s) => s + 1);
  };
  const publish = async () => {
    setBusy(true);
    const payload = { ...f, servings: Number(f.servings), cooked_at: fromLocalInput(f.cooked_at), expires_at: fromLocalInput(f.expires_at), lat: f.lat, lng: f.lng };
    try {
      const r = await api<{ id: string }>(id ? `/listings/${id}` : '/listings', { method: id ? 'PATCH' : 'POST', body: payload });
      toast(id ? 'Listing updated' : 'Your food is live. We will tell you when someone asks for it.');
      nav(`/food/${r.id}`);
    } catch (x) {
      const e = x as ApiError;
      setErrs(e.fields ?? {});
      const back = STEP_FIELDS.findIndex((fs) => fs.some((k) => e.fields?.[k]));
      if (back >= 0) setStep(back); else toast(e.message);
      setBusy(false);
    }
  };

  return (
    <div className="wrap page post">
      <div className="page-head">
        <h1 style={{ fontSize: 'clamp(1.8rem, 4vw, 2.4rem)' }}>{id ? 'Edit listing' : 'Post extra food'}</h1>
        <ol className="progress" aria-label="Steps">
          {STEPS.map((s, i) => <li key={s} className={i === step ? 'on' : i < step ? 'done' : ''} aria-current={i === step ? 'step' : undefined}><span>{s}</span></li>)}
        </ol>
      </div>

      <div className="card pad post-card">
        <h2 ref={head} tabIndex={-1} className="step-title">{['Add a photo', 'What is it?', 'Timing and safety', 'Where to pick up', 'Check and publish'][step]}</h2>
        {step === 0 && <PhotoStep id={f.photo_id} error={errs.photo_id} onChange={(v) => set('photo_id', v)} />}
        {step === 1 && (
          <div className="form-2">
            <Field id="title" label="Name of the food" error={errs.title}>
              <input id="title" className="input full" maxLength={80} value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="Veg biryani and raita" />
            </Field>
            <Field id="servings" label="How many people can it feed?" error={errs.servings}>
              <input id="servings" className="input" inputMode="numeric" value={f.servings} onChange={(e) => set('servings', e.target.value.replace(/\D/g, ''))} placeholder="40" />
            </Field>
            <div className="field full"><span className="label">Veg or non veg</span>
              <div className="seg" role="group">{Object.entries(DIETS).map(([k, v]) => <button type="button" key={k} aria-pressed={f.diet === k} onClick={() => set('diet', k)}><span className={`veg veg-${k}`}><i /></span> {v}</button>)}</div></div>
            <Field id="category" label="Type of food">
              <select id="category" className="input" value={f.category} onChange={(e) => set('category', e.target.value)}>{Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </Field>
            <Field id="event" label="Where is it from?">
              <select id="event" className="input" value={f.event_type} onChange={(e) => set('event_type', e.target.value)}>{Object.entries(EVENT_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </Field>
            <div className="full"><Field id="desc" label="Anything people should know? (optional)" error={errs.description} hint="Spice level, allergens, packing, vessels to bring">
              <textarea id="desc" className="input" maxLength={500} value={f.description} onChange={(e) => set('description', e.target.value)} />
            </Field></div>
          </div>
        )}
        {step === 2 && (
          <div className="stack">
            <div className="form-2">
              <Field id="cooked" label="Cooked at" error={errs.cooked_at}>
                <input id="cooked" type="datetime-local" className="input" value={f.cooked_at} max={toLocalInput(Date.now())} onChange={(e) => set('cooked_at', e.target.value)} />
              </Field>
              <Field id="expires" label="Good until" error={errs.expires_at} hint="When should people stop picking it up?">
                <input id="expires" type="datetime-local" className="input" value={f.expires_at} min={toLocalInput(Date.now() + 30 * 60_000)} onChange={(e) => set('expires_at', e.target.value)} />
              </Field>
            </div>
            <div className="row">{[2, 4, 8].map((h) => <button type="button" key={h} className="chip" onClick={() => set('expires_at', toLocalInput(Date.now() + h * H))}>{h} hours from now</button>)}</div>
            <fieldset className="stack plain"><legend className="label">Safety checks</legend>
              {SAFETY.map((s, i) => (
                <label key={s} className="check"><input type="checkbox" checked={(f.safety_checks & (1 << i)) !== 0} onChange={(e) => set('safety_checks', e.target.checked ? f.safety_checks | (1 << i) : f.safety_checks & ~(1 << i))} />{s}</label>
              ))}
              {errs.safety_checks && <span className="err" role="alert">{errs.safety_checks}</span>}
            </fieldset>
          </div>
        )}
        {step === 3 && <PickupStep f={f} errs={errs} set={set} />}
        {step === 4 && (
          <dl className="review">
            {f.photo_id && <img src={photoUrl(f.photo_id)} alt="" className="review-img" />}
            <div><dt>Food</dt><dd>{f.title}, {f.servings} servings, {DIETS[f.diet as 'veg']}</dd></div>
            <div><dt>Good until</dt><dd>{clock(fromLocalInput(f.expires_at))}, {new Date(fromLocalInput(f.expires_at)).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</dd></div>
            <div><dt>Pickup</dt><dd>{f.address}</dd></div>
            <div><dt>Phone</dt><dd>+91 {f.contact_phone} <span className="muted small">(shown only to the person you accept)</span></dd></div>
          </dl>
        )}

        <div className="row between post-nav">
          {step > 0 ? <button type="button" className="btn btn-ghost" onClick={() => { setErrs({}); setStep(step - 1); }}><Icon name="back" />Back</button> : <Link to="/" className="btn btn-link">Cancel</Link>}
          {step < 4 ? <button type="button" className="btn btn-primary" onClick={next}>Next<Icon name="arrow" /></button>
            : <Button busy={busy} onClick={publish}>{id ? 'Save changes' : 'Publish'}</Button>}
        </div>
      </div>
    </div>
  );
}

function PhotoStep({ id, error, onChange }: { id: string; error?: string; onChange: (id: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const pick = async (file?: File) => {
    if (!file) return;
    setBusy(true); setErr('');
    try {
      const blob = await toWebp(file);
      const r = await api<{ id: string }>('/photos?kind=listing', { raw: blob, type: 'image/webp', method: 'POST' });
      onChange(r.id);
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <div className="stack">
      <label className={`drop${id ? ' has' : ''}`}>
        {id ? <img src={photoUrl(id)} alt="Your food photo" /> : busy ? <Spinner /> : <><Icon name="camera" /><span>Take a photo or choose one</span><span className="small muted">A clear photo gets picked up faster</span></>}
        <input type="file" accept="image/*" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} aria-describedby="photo-err" />
      </label>
      {id && <p className="small muted">Tap the photo to change it.</p>}
      {(err || error) && <span className="err" id="photo-err" role="alert">{err || error}</span>}
    </div>
  );
}

function PickupStep({ f, errs, set }: { f: Form; errs: Record<string, string>; set: <K extends keyof Form>(k: K, v: Form[K]) => void }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [locating, setLocating] = useState(false);
  useEffect(() => {
    if (q.trim().length < 3) return setResults([]);
    const t = setTimeout(() => {
      const c = f.lat ? `&lat=${f.lat}&lng=${f.lng}` : CITY_CENTER[f.city] ? `&lat=${CITY_CENTER[f.city][0]}&lng=${CITY_CENTER[f.city][1]}` : '';
      api<{ items: Place[] }>(`/geo/search?q=${encodeURIComponent(q)}${c}`).then((r) => setResults(r.items)).catch(() => setResults([]));
    }, 400);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (p: Place) => {
    set('address', p.label); set('area', p.area); set('lat', p.lat); set('lng', p.lng);
    const city = (CITIES as readonly string[]).find((c) => p.city.toLowerCase().includes(c.toLowerCase()));
    set('city', city ?? 'Other');
    setResults([]); setQ('');
  };
  const reverse = useCallback(async (lat: number, lng: number, fill: boolean) => {
    set('lat', +lat.toFixed(6)); set('lng', +lng.toFixed(6));
    const r = await api<{ label: string; area: string; city: string }>(`/geo/reverse?lat=${lat}&lng=${lng}`).catch(() => null);
    if (!r) return;
    if (fill) set('address', r.label);
    set('area', r.area);
    const city = (CITIES as readonly string[]).find((c) => r.city.toLowerCase().includes(c.toLowerCase()));
    set('city', city ?? 'Other');
  }, [set]);
  const locate = () => {
    setLocating(true);
    navigator.geolocation?.getCurrentPosition((p) => { reverse(p.coords.latitude, p.coords.longitude, true); setLocating(false); }, () => setLocating(false), { timeout: 10000 });
  };
  const onMove = useCallback((lat: number, lng: number) => reverse(lat, lng, false), [reverse]);
  const center: [number, number] = f.lat !== null ? [f.lat, f.lng!] : CITY_CENTER[f.city] ?? CITY_CENTER.Ahmedabad;

  return (
    <div className="stack">
      <div className="field search-box">
        <label htmlFor="addr-search">Search the address</label>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input id="addr-search" className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Building, street or area" autoComplete="off" />
          <button type="button" className="btn btn-ghost" onClick={locate} disabled={locating} aria-label="Use my location"><Icon name="locate" /><span className="hide-mob">{locating ? 'Finding...' : 'Use my location'}</span></button>
        </div>
        {results.length > 0 && (
          <ul className="suggest card" role="listbox">{results.map((p) => <li key={p.label + p.lat}><button type="button" role="option" aria-selected="false" onClick={() => choose(p)}><Icon name="pin" />{p.label}</button></li>)}</ul>
        )}
      </div>
      <div className="pick-map">
        <Suspense fallback={<div className="map skel" />}>
          <FoodMap pins={f.lat !== null ? [{ id: 'p', lat: f.lat, lng: f.lng!, title: 'Pickup spot' }] : []} center={center} zoom={f.lat !== null ? 16 : 12} draggable onMove={onMove} label="Pickup location. Click or drag the pin to adjust." />
        </Suspense>
        <p className="small muted">{f.lat === null ? 'Tap the map to drop a pin.' : 'Drag the pin or tap the map to adjust.'} People only see an approximate area until you accept them.</p>
        {errs.lat && <span className="err" role="alert">{errs.lat}</span>}
      </div>
      <div className="form-2">
        <div className="full"><Field id="address" label="Full pickup address" error={errs.address}>
          <input id="address" className="input" value={f.address} onChange={(e) => set('address', e.target.value)} />
        </Field></div>
        <Field id="city" label="City">
          <select id="city" className="input" value={f.city} onChange={(e) => set('city', e.target.value)}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select>
        </Field>
        <Field id="cphone" label="Contact mobile" error={errs.contact_phone}>
          <input id="cphone" className="input" inputMode="numeric" autoComplete="tel-national" value={f.contact_phone} onChange={(e) => set('contact_phone', e.target.value)} />
        </Field>
        <div className="full"><Field id="notes" label="Pickup notes (optional)" hint="Gate number, floor, who to ask for">
          <input id="notes" className="input" maxLength={200} value={f.pickup_notes} onChange={(e) => set('pickup_notes', e.target.value)} />
        </Field></div>
      </div>
    </div>
  );
}
