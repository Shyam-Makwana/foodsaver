import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { CATEGORIES, CITIES, type ListingCard as Card } from '../../shared/schema';
import { api } from '../lib/api';
import { timeLeft } from '../lib/format';
import { useSession } from '../lib/session';
import { CardSkeletons, Empty, ListingCard, useNow } from '../components/ui';
import { Icon } from '../components/Icon';
import './browse.css';

const FoodMap = lazy(() => import('../components/FoodMap'));

const CITY_CENTER: Record<string, [number, number]> = {
  Ahmedabad: [23.03, 72.56], Mumbai: [19.08, 72.87], Delhi: [28.61, 77.21], Bengaluru: [12.97, 77.59], Pune: [18.52, 73.86], Hyderabad: [17.39, 78.49],
  Chennai: [13.08, 80.27], Kolkata: [22.57, 88.36], Jaipur: [26.91, 75.79], Surat: [21.17, 72.83], Vadodara: [22.31, 73.18], Other: [22.5, 78.9],
};
const RADII = [2, 5, 10, 25];
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export default function Browse() {
  const [sp, setSp] = useSearchParams();
  const { user } = useSession();
  const now = useNow();
  const [items, setItems] = useState<Card[] | null>(null);
  const [error, setError] = useState('');
  const [me, setMe] = useState<[number, number] | null>(null);
  const [locating, setLocating] = useState(false);
  const [view, setView] = useState<'list' | 'map'>('list');
  const city = sp.get('city') ?? user?.city ?? 'Ahmedabad';
  const radius = Number(sp.get('r') ?? 10);
  const diet = sp.get('diet') ?? '';
  const category = sp.get('cat') ?? '';
  const sort = sp.get('sort') ?? (me ? 'closest' : 'expiring');

  const set = (k: string, v: string) => { const next = new URLSearchParams(sp); if (v) next.set(k, v); else next.delete(k); setSp(next, { replace: true }); };

  const locate = () => {
    if (!navigator.geolocation) return setError('Your browser cannot share location. Pick a city instead.');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setMe([+p.coords.latitude.toFixed(4), +p.coords.longitude.toFixed(4)]); setLocating(false); setError(''); },
      () => { setLocating(false); setError('Location is off, so we are showing a city instead. You can pick one below.'); },
      { timeout: 10000, maximumAge: 300000 },
    );
  };
  useEffect(() => { if (sp.get('near')) locate(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    document.title = 'Find food near you | FoodSaver';
    const q = new URLSearchParams({ sort });
    if (me) { q.set('lat', String(me[0])); q.set('lng', String(me[1])); q.set('radius_km', String(radius)); } else q.set('city', city);
    if (diet) q.set('diet', diet);
    if (category) q.set('category', category);
    setItems(null);
    api<{ items: Card[] }>('/listings?' + q).then((r) => setItems(r.items)).catch((e) => { setError(e.message); setItems([]); });
  }, [me, city, radius, diet, category, sort]);

  const pins = useMemo(() => (items ?? []).map((l) => ({
    id: l.id, lat: l.lat, lng: l.lng, title: l.title, urgent: timeLeft(l.expires_at).mins < 60,
    html: `<a href="/food/${l.id}" style="font-weight:700;color:inherit">${esc(l.title)}</a><br><span>${l.servings} servings, ${timeLeft(l.expires_at).text}</span>`,
  })), [items]);

  return (
    <div className="wrap page">
      <div className="page-head">
        <h1 style={{ fontSize: 'clamp(1.8rem, 4vw, 2.6rem)' }}>Find food near you</h1>
        <p>Pins are approximate. You get the exact address once the donor accepts.</p>
      </div>

      <div className="filters">
        <div className="row">
          <button className="btn btn-dark btn-sm" onClick={locate} disabled={locating}><Icon name="locate" />{me ? 'Near me' : locating ? 'Finding you...' : 'Use my location'}</button>
          {me ? (
            <div className="seg" role="group" aria-label="Distance">
              {RADII.map((r) => <button key={r} aria-pressed={radius === r} onClick={() => set('r', String(r))}>{r} km</button>)}
            </div>
          ) : (
            <select className="input select-sm" aria-label="City" value={city} onChange={(e) => set('city', e.target.value)}>
              {CITIES.filter((c) => c !== 'Other').map((c) => <option key={c}>{c}</option>)}
            </select>
          )}
          {me && <button className="btn btn-link small" onClick={() => setMe(null)}>Pick a city instead</button>}
        </div>
        <div className="row chips" role="group" aria-label="Filters">
          <button className="chip" aria-pressed={diet === 'veg'} onClick={() => set('diet', diet === 'veg' ? '' : 'veg')}><span className="veg veg-veg"><i /></span>Veg only</button>
          <button className="chip" aria-pressed={diet === 'non_veg'} onClick={() => set('diet', diet === 'non_veg' ? '' : 'non_veg')}><span className="veg veg-non_veg"><i /></span>Non veg</button>
          {Object.entries(CATEGORIES).filter(([k]) => k !== 'other').map(([k, v]) => (
            <button key={k} className="chip" aria-pressed={category === k} onClick={() => set('cat', category === k ? '' : k)}>{v}</button>
          ))}
        </div>
        <div className="row between">
          <label className="row small muted">Sort
            <select className="input select-sm" value={sort} onChange={(e) => set('sort', e.target.value)}>
              {me && <option value="closest">Closest</option>}
              <option value="expiring">Expiring soon</option>
              <option value="newest">Newest</option>
            </select>
          </label>
          <div className="seg hide-desk" role="group" aria-label="View">
            <button aria-pressed={view === 'list'} onClick={() => setView('list')}><Icon name="list" /> List</button>
            <button aria-pressed={view === 'map'} onClick={() => setView('map')}><Icon name="map" /> Map</button>
          </div>
        </div>
      </div>

      {error && <p className="alert alert-info" role="status">{error}</p>}

      <div className={`browse view-${view}`}>
        <div className="browse-list">
          {items === null ? <CardSkeletons count={4} /> : items.length ? (
            <>
              <p className="small muted" aria-live="polite">{items.length} {items.length === 1 ? 'listing' : 'listings'} {me ? `within ${radius} km` : `in ${city}`}</p>
              <div className="grid-cards">{items.map((l) => <ListingCard key={l.id} l={l} now={now} />)}</div>
            </>
          ) : (
            <Empty icon="search" text={me ? 'No food nearby right now. Try a bigger radius.' : `No food listed in ${city} right now.`}>
              {me && radius < 25 ? <button className="btn btn-ghost" onClick={() => set('r', '25')}>Widen to 25 km</button>
                : <button className="btn btn-ghost" onClick={() => set('city', city === 'Ahmedabad' ? 'Mumbai' : 'Ahmedabad')}>See {city === 'Ahmedabad' ? 'Mumbai' : 'Ahmedabad'}</button>}
            </Empty>
          )}
        </div>
        <div className="browse-map">
          <Suspense fallback={<div className="map skel" />}>
            <FoodMap pins={pins} center={me ?? CITY_CENTER[city] ?? CITY_CENTER.Ahmedabad} zoom={me ? 13 : 12} me={me} label="Map of food listings" />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
