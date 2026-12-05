import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../lib/api';
import { ago } from '../lib/format';
import { useRequireUser } from '../lib/guard';
import { useSession } from '../lib/session';
import { Empty } from '../components/ui';

type N = { id: string; type: string; title: string; body: string; link: string; read_at: number | null; created_at: number };

export default function Inbox() {
  const user = useRequireUser();
  const { refreshUnread } = useSession();
  const [items, setItems] = useState<N[] | null>(null);
  useEffect(() => { document.title = 'Inbox | FoodSaver'; }, []);
  useEffect(() => { if (user) api<{ items: N[] }>('/notifications').then((r) => setItems(r.items)).catch(() => setItems([])); }, [user]);
  if (!user) return null;

  const markAll = async () => {
    setItems((xs) => xs?.map((x) => ({ ...x, read_at: x.read_at ?? Date.now() })) ?? null);
    await api('/notifications/read', { body: { all: true } }).catch(() => {});
    refreshUnread();
  };
  const open = (n: N) => {
    if (!n.read_at) api('/notifications/read', { body: { ids: [n.id] } }).then(refreshUnread).catch(() => {});
  };
  const today = new Date().toDateString();
  const groups = [
    ['Today', items?.filter((n) => new Date(n.created_at).toDateString() === today) ?? []],
    ['Earlier', items?.filter((n) => new Date(n.created_at).toDateString() !== today) ?? []],
  ] as const;

  return (
    <div className="wrap page" style={{ maxWidth: 760 }}>
      <div className="row between page-head">
        <h1 style={{ fontSize: 'clamp(1.8rem, 4vw, 2.4rem)' }}>Inbox</h1>
        {items?.some((n) => !n.read_at) && <button className="btn btn-ghost btn-sm" onClick={markAll}>Mark all read</button>}
      </div>
      {items === null ? <div className="skel" style={{ height: 200 }} /> : !items.length ? <Empty icon="bell" text="All caught up." /> : groups.map(([label, list]) => list.length > 0 && (
        <section key={label} style={{ marginBottom: 24 }}>
          <h2 className="small muted" style={{ fontFamily: 'var(--body)', fontWeight: 600, marginBottom: 8 }}>{label}</h2>
          <ul className="inbox card">
            {list.map((n) => (
              <li key={n.id}>
                <Link to={n.link} onClick={() => open(n)} className={n.read_at ? '' : 'unread'}>
                  <span className="dot" aria-hidden="true" />
                  <span className="stack" style={{ gap: 2 }}>
                    <strong>{n.title}{!n.read_at && <span className="sr-only"> (unread)</span>}</strong>
                    <span className="small" style={{ color: 'var(--ink-2)' }}>{n.body}</span>
                    <span className="small muted">{ago(n.created_at)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
