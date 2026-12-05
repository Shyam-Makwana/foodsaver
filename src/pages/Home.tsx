import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { ListingCard as Card } from '../../shared/schema';
import { api } from '../lib/api';
import { n } from '../lib/format';
import { useDemoStart } from '../lib/guard';
import { CardSkeletons, ListingCard, useNow } from '../components/ui';
import { Icon } from '../components/Icon';
import './home.css';

type Stats = { meals_saved: number; kg_saved: number; live_listings: number; live_servings: number };

const STEPS = [
  { t: 'Post it.', d: 'Snap a photo, say how many it feeds and when it is good until. Takes under a minute.', i: 'camera' as const },
  { t: 'Pick a match.', d: 'Nearby NGOs and volunteers ask for a pickup time. You choose who gets it.', i: 'users' as const },
  { t: 'Hand it over.', d: 'Confirm the pickup. Every meal adds to your city\'s count.', i: 'check' as const },
];

export default function Home() {
  const [items, setItems] = useState<Card[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const now = useNow();
  const startDemo = useDemoStart();

  useEffect(() => {
    document.title = 'FoodSaver: share extra food with people nearby';
    api<{ items: Card[] }>('/listings?sort=newest&limit=9').then((r) => setItems(r.items)).catch(() => setItems([]));
    api<Stats>('/stats').then(setStats).catch(() => {});
  }, []);

  const hero = items?.slice(0, 3) ?? [];
  return (
    <>
      <section className="hero">
        <div className="wrap hero-grid">
          <div className="hero-copy">
            <p className="live-pill"><span className="dot" aria-hidden="true" />{stats ? `${stats.live_listings} listings live right now` : 'Live food near you'}</p>
            <h1>Extra food tonight? Someone nearby needs it.</h1>
            <p className="lede">FoodSaver connects leftover food from weddings, events, restaurants and homes with NGOs and people close by, before it goes bad.</p>
            <div className="row">
              <Link to="/post" className="btn btn-primary"><Icon name="plus" />Post food</Link>
              <Link to="/browse?near=1" className="btn btn-ghost"><Icon name="locate" />Find food near me</Link>
            </div>
          </div>
          <div className="hero-cards" aria-label="Food available right now">
            {items === null
              ? [0, 1, 2].map((i) => <div key={i} className="card skel hero-skel" />)
              : hero.map((l, i) => <div key={l.id} className={`hero-card c${i}`}><ListingCard l={l} now={now} /></div>)}
          </div>
        </div>
      </section>

      <section className="wrap">
        <dl className="stats">
          <div><dt>Meals saved</dt><dd className="num">{stats ? n(stats.meals_saved) : '...'}</dd></div>
          <div><dt>Kept out of the bin</dt><dd className="num">{stats ? `${n(stats.kg_saved)} kg` : '...'}</dd></div>
          <div><dt>Servings up for grabs</dt><dd className="num">{stats ? n(stats.live_servings) : '...'}</dd></div>
        </dl>
      </section>

      <section className="wrap section">
        <h2>How it works</h2>
        <ol className="steps">
          {STEPS.map((s, i) => (
            <li key={s.t} className="card pad">
              <span className="step-n num">{i + 1}</span>
              <h3><Icon name={s.i} />{s.t}</h3>
              <p>{s.d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="wrap section">
        <div className="row between" style={{ marginBottom: 20 }}>
          <h2>Fresh near Ahmedabad and Mumbai</h2>
          <Link to="/browse" className="btn btn-ghost btn-sm">See all<Icon name="arrow" /></Link>
        </div>
        {items === null ? <CardSkeletons count={6} /> : (
          <div className="grid-cards home-grid">{items.slice(3, 9).map((l) => <ListingCard key={l.id} l={l} now={now} />)}</div>
        )}
      </section>

      <section className="wrap section">
        <div className="demo card">
          <div>
            <h2>Just looking?</h2>
            <p>Try it as a donor or an NGO. No signup. Everything you see is sample data.</p>
          </div>
          <div className="row">
            <button className="btn btn-primary" onClick={() => startDemo('donor')}>Try as donor</button>
            <button className="btn btn-ghost" onClick={() => startDemo('receiver')}>Try as NGO</button>
          </div>
        </div>
      </section>
    </>
  );
}
