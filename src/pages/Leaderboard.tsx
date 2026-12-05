import { useEffect, useState } from 'react';
import { ORG_TYPES } from '../../shared/schema';
import { api } from '../lib/api';
import { n } from '../lib/format';
import { Empty } from '../components/ui';

type Row = { name: string; org_name: string | null; org_type: keyof typeof ORG_TYPES; meals: number; pickups: number };

export default function Leaderboard() {
  const [period, setPeriod] = useState<'month' | 'all'>('all');
  const [city, setCity] = useState('');
  const [data, setData] = useState<{ donors: Row[]; receivers: Row[] } | null>(null);
  useEffect(() => { document.title = 'Leaderboard | FoodSaver'; }, []);
  useEffect(() => {
    setData(null);
    api(`/leaderboard?period=${period}${city ? `&city=${city}` : ''}`).then(setData).catch(() => setData({ donors: [], receivers: [] }));
  }, [period, city]);

  const Board = ({ title, rows, unit }: { title: string; rows?: Row[]; unit: string }) => (
    <section className="card pad stack">
      <h2 className="h-sm">{title}</h2>
      {!rows ? <div className="skel" style={{ height: 180 }} /> : !rows.length ? <Empty icon="trophy" text="No pickups yet in this period." /> : (
        <ol className="board">
          {rows.map((r, i) => (
            <li key={i}>
              <span className={`rank num${i < 3 ? ' top' : ''}`}>{i + 1}</span>
              <span className="stack" style={{ gap: 0 }}><strong>{r.org_name ?? r.name}</strong><span className="small muted">{r.org_name ? `${r.name}, ` : ''}{ORG_TYPES[r.org_type]}</span></span>
              <span className="num score">{n(r.meals)}<span className="small muted"> {unit}</span></span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );

  return (
    <div className="wrap page">
      <div className="page-head">
        <h1 style={{ fontSize: 'clamp(1.8rem, 4vw, 2.4rem)' }}>Leaderboard</h1>
        <p>Counted by meals that were actually picked up, not just posted.</p>
      </div>
      <div className="row" style={{ marginBottom: 20 }}>
        <div className="seg" role="group" aria-label="Period">
          <button aria-pressed={period === 'all'} onClick={() => setPeriod('all')}>All time</button>
          <button aria-pressed={period === 'month'} onClick={() => setPeriod('month')}>Last 30 days</button>
        </div>
        <div className="seg" role="group" aria-label="City">
          {['', 'Ahmedabad', 'Mumbai'].map((c) => <button key={c} aria-pressed={city === c} onClick={() => setCity(c)}>{c || 'All cities'}</button>)}
        </div>
      </div>
      <div className="boards">
        <Board title="Top donors" rows={data?.donors} unit="meals given" />
        <Board title="Top receivers" rows={data?.receivers} unit="meals picked up" />
      </div>
    </div>
  );
}
