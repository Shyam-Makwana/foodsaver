import { useEffect, useState } from 'react';
import { KG_PER_SERVING } from '../../shared/schema';
import { api, ApiError } from '../lib/api';
import { useSession } from '../lib/session';
import { Button, Field } from '../components/ui';

const FAQ = [
  ['Is FoodSaver free?', 'Yes, for everyone. There are no fees for donors or receivers.'],
  ['What food can I post?', 'Cooked or packed food that is still safe to eat: leftovers from weddings, parties, restaurants, canteens and homes. Please do not post food that has been served on plates or left uncovered.'],
  ['Who can pick up food?', 'NGOs, shelters, community kitchens and individuals. The donor sees who is asking and chooses who gets it.'],
  ['Why is the map pin not exact?', 'To keep donors safe, the public map shows an area about 300 metres around the pickup spot. The exact address and phone number are shared only with the person the donor accepts.'],
  ['How do you count kg saved?', `We count the servings that were actually picked up and assume about ${KG_PER_SERVING * 1000} grams of food per serving.`],
  ['What happens when food expires?', 'Listings close on their own at the good until time, and any open requests are closed with a note.'],
];

export default function About() {
  useEffect(() => {
    document.title = 'How it works | FoodSaver';
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
  }, []);
  return (
    <div className="wrap page" style={{ maxWidth: 860 }}>
      <div className="page-head">
        <h1 style={{ fontSize: 'clamp(1.8rem, 4vw, 2.6rem)' }}>How FoodSaver works</h1>
        <p>Every day in India, good food from weddings, events and kitchens goes in the bin a few streets away from people who need a meal. FoodSaver is a simple way to move it in time.</p>
      </div>
      <div className="boards" style={{ marginBottom: 40 }}>
        <section className="card pad stack">
          <h2 className="h-sm">If you have extra food</h2>
          <ol className="plain-steps">
            <li>Post a photo, how many it feeds and when it is good until.</li>
            <li>People nearby ask for a pickup time. You see who they are.</li>
            <li>Accept one. They get your address and number.</li>
            <li>Confirm when it is picked up. That is it.</li>
          </ol>
        </section>
        <section className="card pad stack">
          <h2 className="h-sm">If you need food</h2>
          <ol className="plain-steps">
            <li>Find food near you on the map or list.</li>
            <li>Ask for a pickup time and add a short note.</li>
            <li>Once accepted, you see the address and can call the donor.</li>
            <li>Pick it up before it expires.</li>
          </ol>
        </section>
      </div>

      <section className="stack" style={{ marginBottom: 40 }}>
        <h2>Food safety</h2>
        <p className="muted">Donors confirm three checks for every listing: the food was kept covered and clean, it was cooked within the time they gave, and any allergens are listed. Receivers should still look and smell before taking food, and serve it soon.</p>
      </section>

      <section className="stack" style={{ marginBottom: 40 }}>
        <h2>Questions</h2>
        <div className="faq">
          {FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
        </div>
      </section>

      <section className="stack" style={{ marginBottom: 40 }}>
        <h2>About this project</h2>
        <p className="muted">FoodSaver started as a student project. It is free to use and open source on GitHub.</p>
      </section>

      <Contact />
    </div>
  );
}

function Contact() {
  const { user, toast } = useSession();
  const [f, setF] = useState({ name: user?.name ?? '', email: user?.email ?? '', topic: 'General', message: '' });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErrs({});
    try { await api('/contact', { body: f }); setSent(true); }
    catch (x) { setErrs((x as ApiError).fields); if (!Object.keys((x as ApiError).fields).length) toast((x as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <section id="contact" className="card pad stack">
      <h2 className="h-sm">Contact us</h2>
      {sent ? <p className="alert alert-info" role="status">Thanks, we got your message and will reply by email.</p> : (
        <form className="form-2" onSubmit={send} noValidate>
          <Field id="cname" label="Name" error={errs.name}><input id="cname" className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" /></Field>
          <Field id="cemail" label="Email" error={errs.email}><input id="cemail" type="email" className="input" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" /></Field>
          <Field id="ctopic" label="Topic"><select id="ctopic" className="input" value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })}>{['General', 'NGO partnership', 'Report a problem', 'Other'].map((t) => <option key={t}>{t}</option>)}</select></Field>
          <div className="full"><Field id="cmsg" label="Message" error={errs.message}><textarea id="cmsg" className="input" value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></Field></div>
          <div className="full"><Button busy={busy} type="submit" className="btn btn-dark">Send message</Button></div>
        </form>
      )}
    </section>
  );
}
