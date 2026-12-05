import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { CITIES, ORG_TYPES, type Me } from '../../shared/schema';
import { api, ApiError } from '../lib/api';
import { useSession } from '../lib/session';
import { useDemoStart } from '../lib/guard';
import { Button, Field } from '../components/ui';

type Mode = 'login' | 'signup' | 'forgot' | 'reset';
const TITLES: Record<Mode, string> = { login: 'Welcome back', signup: 'Create your account', forgot: 'Reset your password', reset: 'Choose a new password' };

export default function Auth({ mode }: { mode: Mode }) {
  const [sp] = useSearchParams();
  const { token } = useParams();
  const nav = useNavigate();
  const { user, setUser } = useSession();
  const startDemo = useDemoStart();
  const next = sp.get('next')?.startsWith('/') ? sp.get('next')! : '/browse';
  const [f, setF] = useState({ name: '', email: '', password: '', phone: '', org_type: 'individual', org_name: '', city: 'Ahmedabad' });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { document.title = `${TITLES[mode]} | FoodSaver`; setErrs({}); setMsg(''); setDone(''); }, [mode]);
  useEffect(() => { if (user && (mode === 'login' || mode === 'signup')) nav(next, { replace: true }); }, [user, mode, next, nav]);

  const input = (k: keyof typeof f) => ({ id: k, className: 'input', value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value }),
    'aria-invalid': !!errs[k] || undefined, 'aria-describedby': errs[k] ? `${k}-err` : undefined });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErrs({}); setMsg('');
    try {
      if (mode === 'login') setUser(await api<Me>('/auth/login', { body: { email: f.email, password: f.password } }));
      if (mode === 'signup') setUser(await api<Me>('/auth/signup', { body: f }));
      if (mode === 'forgot') { await api('/auth/forgot', { body: { email: f.email } }); setDone('If that email has an account, a reset link is on its way. It works for 1 hour.'); }
      if (mode === 'reset') { await api('/auth/reset', { body: { token, password: f.password } }); setDone('Your password is changed. Please log in.'); }
    } catch (x) {
      const er = x as ApiError;
      setErrs(er.fields);
      if (!Object.keys(er.fields).length) setMsg(er.message);
    } finally { setBusy(false); }
  };

  return (
    <div className="wrap page" style={{ maxWidth: 520 }}>
      <div className="card pad stack" style={{ padding: 28 }}>
        <h1 style={{ fontSize: '1.9rem' }}>{TITLES[mode]}</h1>
        {mode === 'signup' && <p className="muted">Post extra food or pick it up. Free, and takes a minute.</p>}
        {msg && <p className="alert" role="alert">{msg}</p>}
        {done ? (
          <><p className="alert alert-info" role="status">{done}</p>{mode === 'reset' && <Link to="/login" className="btn btn-primary">Log in</Link>}</>
        ) : (
          <form className="stack" onSubmit={submit} noValidate>
            {mode === 'signup' && <Field id="name" label="Your name" error={errs.name}><input {...input('name')} autoComplete="name" /></Field>}
            {mode !== 'reset' && <Field id="email" label="Email" error={errs.email}><input {...input('email')} type="email" autoComplete="email" /></Field>}
            {mode !== 'forgot' && (
              <Field id="password" label={mode === 'reset' ? 'New password' : 'Password'} error={errs.password} hint={mode === 'login' ? undefined : 'At least 8 characters'}>
                <input {...input('password')} type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
              </Field>
            )}
            {mode === 'signup' && <>
              <Field id="phone" label="Mobile number" error={errs.phone} hint="Shared only with people you accept"><input {...input('phone')} inputMode="numeric" autoComplete="tel-national" /></Field>
              <div className="form-2">
                <Field id="org_type" label="You are"><select {...input('org_type')}>{Object.entries(ORG_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                <Field id="city" label="City"><select {...input('city')}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
              </div>
              {f.org_type !== 'individual' && <Field id="org_name" label="Organisation name" error={errs.org_name}><input {...input('org_name')} autoComplete="organization" /></Field>}
            </>}
            <Button busy={busy} type="submit" className="btn btn-primary btn-block">
              {{ login: 'Log in', signup: 'Create account', forgot: 'Send reset link', reset: 'Save new password' }[mode]}
            </Button>
          </form>
        )}
        {mode === 'login' && <p className="small"><Link to="/forgot">Forgot password?</Link></p>}
        {(mode === 'login' || mode === 'signup') && (
          <>
            <div className="or"><span>or</span></div>
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => startDemo('donor', sp.get('next') ?? undefined)}>Try as donor</button>
              <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => startDemo('receiver', sp.get('next') ?? undefined)}>Try as NGO</button>
            </div>
            <p className="small muted" style={{ textAlign: 'center' }}>
              {mode === 'login' ? <>New here? <Link to={`/signup${sp.toString() ? '?' + sp : ''}`}>Create an account</Link></> : <>Have an account? <Link to={`/login${sp.toString() ? '?' + sp : ''}`}>Log in</Link></>}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
