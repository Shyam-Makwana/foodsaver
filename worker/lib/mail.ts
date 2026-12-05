export type Mail = { to: string; subject: string; html: string };

// Sends through Brevo when a key is configured; otherwise the in-app notification is the only channel.
export async function sendMail(env: { BREVO_API_KEY?: string; MAIL_FROM: string; MAIL_REPLY_TO: string }, m: Mail) {
  // Reserved test domains never receive mail, and bounces hurt sender reputation.
  if (!env.BREVO_API_KEY || /@(example\.(com|org|net)|[^@]+\.(test|demo|invalid))$/i.test(m.to)) return false;
  const [, name, email] = env.MAIL_FROM.match(/^(.*?)\s*<(.+)>$/) ?? [, 'FoodSaver', env.MAIL_FROM];
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: { name, email }, replyTo: { email: env.MAIL_REPLY_TO }, to: [{ email: m.to }], subject: m.subject, htmlContent: m.html }),
  });
  return res.ok;
}

export const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function layout(title: string, body: string, cta?: { label: string; url: string }) {
  return `<div style="font-family:system-ui,sans-serif;max-width:520px;margin:auto;padding:24px;color:#14231a">
<p style="font-weight:700;color:#11201B;margin:0 0 16px">FoodSaver</p>
<h1 style="font-size:20px;margin:0 0 12px">${esc(title)}</h1>
<div style="font-size:15px;line-height:1.6">${body}</div>
${cta ? `<p style="margin:24px 0"><a href="${cta.url}" style="background:#F2A900;color:#11201B;padding:12px 18px;border-radius:10px;text-decoration:none;font-weight:600">${esc(cta.label)}</a></p>` : ''}
<p style="font-size:12px;color:#6b7c71;margin-top:32px">You get this because you use FoodSaver.</p></div>`;
}
