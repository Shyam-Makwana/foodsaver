import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { CITIES, KG_PER_SERVING, ORG_TYPES, type Me } from '../../shared/schema';
import { api, ApiError, photoUrl } from '../lib/api';
import { initials, n } from '../lib/format';
import { toWebp } from '../lib/image';
import { useRequireUser } from '../lib/guard';
import { useSession } from '../lib/session';
import { Button, Field } from '../components/ui';
import { Icon } from '../components/Icon';

export default function Profile() {
  const user = useRequireUser();
  const { setUser, logout, toast } = useSession();
  const nav = useNavigate();
  const [impact, setImpact] = useState<{ given: number; received: number } | null>(null);
  const [f, setF] = useState({ name: '', phone: '', org_type: 'individual', org_name: '', city: 'Ahmedabad', avatar_photo_id: null as string | null });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [pw, setPw] = useState({ current: '', next: '' });
  const [pwErr, setPwErr] = useState<Record<string, string>>({});

  useEffect(() => { document.title = 'Your profile | FoodSaver'; }, []);
  useEffect(() => {
    if (!user) return;
    setF({ name: user.name, phone: user.phone.replace('+91', ''), org_type: user.org_type, org_name: user.org_name ?? '', city: user.city, avatar_photo_id: user.avatar_photo_id });
    api('/me/impact').then(setImpact).catch(() => {});
  }, [user]);
  if (!user) return null;

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErrs({});
    try { setUser(await api<Me>('/me', { method: 'PATCH', body: f })); toast('Profile saved'); }
    catch (x) { setErrs((x as ApiError).fields); toast((x as Error).message); }
    finally { setBusy(false); }
  };
  const avatar = async (file?: File) => {
    if (!file) return;
    try {
      const blob = await toWebp(file, 256, 80_000);
      const r = await api<{ id: string }>('/photos?kind=avatar', { raw: blob, type: 'image/webp', method: 'POST' });
      setF((p) => ({ ...p, avatar_photo_id: r.id }));
    } catch (x) { toast((x as Error).message); }
  };
  const changePw = async (e: React.FormEvent) => {
    e.preventDefault(); setPwErr({});
    try { await api('/me/password', { body: pw }); setPw({ current: '', next: '' }); toast('Password changed'); }
    catch (x) { const er = x as ApiError; setPwErr(Object.keys(er.fields).length ? er.fields : { next: er.message }); }
  };

  return (
    <div className="wrap page" style={{ maxWidth: 760 }}>
      <div className="row page-head" style={{ gap: 16 }}>
        <label className="avatar" style={{ width: 72, height: 72, fontSize: '1.4rem', cursor: 'pointer' }} title="Change photo">
          {f.avatar_photo_id ? <img src={photoUrl(f.avatar_photo_id)} alt="" /> : initials(user.name)}
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => avatar(e.target.files?.[0])} aria-label="Change profile photo" />
        </label>
        <div><h1 style={{ fontSize: 'clamp(1.6rem, 4vw, 2.2rem)' }}>{user.name}</h1><p className="muted">{user.email}{user.is_demo ? ' (demo account)' : ''}</p></div>
      </div>

      <dl className="kpis card pad">
        <div><dt>Meals given</dt><dd className="num">{impact ? n(impact.given) : '...'}</dd></div>
        <div><dt>Meals picked up</dt><dd className="num">{impact ? n(impact.received) : '...'}</dd></div>
        <div><dt>Food saved</dt><dd className="num">{impact ? `${n(Math.round((impact.given + impact.received) * KG_PER_SERVING))} kg` : '...'}</dd></div>
      </dl>

      <form className="card pad form-2" onSubmit={save} noValidate>
        <h2 className="h-sm full">Your details</h2>
        <Field id="name" label="Name" error={errs.name}><input id="name" className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" /></Field>
        <Field id="phone" label="Mobile" error={errs.phone}><input id="phone" className="input" inputMode="numeric" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} autoComplete="tel-national" /></Field>
        <Field id="org" label="You are"><select id="org" className="input" value={f.org_type} onChange={(e) => setF({ ...f, org_type: e.target.value })}>{Object.entries(ORG_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field id="orgname" label="Organisation name (optional)" error={errs.org_name}><input id="orgname" className="input" value={f.org_name} onChange={(e) => setF({ ...f, org_name: e.target.value })} /></Field>
        <Field id="city" label="City"><select id="city" className="input" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <div className="full"><Button busy={busy} type="submit">Save</Button></div>
      </form>

      {!user.is_demo && (
        <form className="card pad form-2" onSubmit={changePw} style={{ marginTop: 16 }} noValidate>
          <h2 className="h-sm full">Change password</h2>
          <Field id="cur" label="Current password" error={pwErr.current}><input id="cur" type="password" className="input" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" /></Field>
          <Field id="new" label="New password" error={pwErr.next} hint="At least 8 characters"><input id="new" type="password" className="input" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" /></Field>
          <div className="full"><button className="btn btn-ghost" type="submit">Change password</button></div>
        </form>
      )}

      <button className="btn btn-ghost" style={{ marginTop: 24 }} onClick={async () => { await logout(); nav('/'); }}><Icon name="logout" />Log out</button>
    </div>
  );
}
