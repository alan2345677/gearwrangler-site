// board-notify: emails a trip's crew when someone posts on its trip board.
//
// Supabase calls this through a Database Webhook on new rows in public.messages (see
// SUPABASE-SETUP.md, "Emails about new trip board posts"). It doesn't trust what the webhook
// sends: it asks the database (board_email_batch in setup.sql) for the post and who to email.
// The database answers once per post, and only for trip board posts under an hour old, so
// retries and repeat calls don't send twice. Private messages are never emailed.
//
// Secrets (Supabase > Edge Functions > Secrets):
//   RESEND_API_KEY  from resend.com > API Keys
//   NOTIFY_FROM     e.g. WLV Handbook <handbook@wlvhandbook.com> (a domain verified in Resend)
//   SITE_URL        optional; defaults to https://wlvhandbook.com
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') ?? '';
const NOTIFY_FROM = Deno.env.get('NOTIFY_FROM') ?? '';
const SITE_URL = (Deno.env.get('SITE_URL') ?? 'https://wlvhandbook.com').replace(/\/+$/, '');

type Batch = { tripId: string; tripName: string; author: string; text: string; to: string[] } | null;

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async req => {
  if (req.method !== 'POST') return reply(405, { error: 'POST only' });
  if (!RESEND_API_KEY || !NOTIFY_FROM) return reply(500, { error: 'Set RESEND_API_KEY and NOTIFY_FROM in Edge Function secrets.' });

  let id = '';
  try {
    const body = await req.json();
    id = String(body?.record?.id ?? '');
  } catch { /* handled below */ }
  if (!/^[0-9a-f-]{36}$/i.test(id)) return reply(400, { error: 'No message id' });

  // Who to email, from the database. Empty when it's not a new trip board post.
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/board_email_batch`, {
    method: 'POST',
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_message: id }),
  });
  if (!r.ok) return reply(502, { error: 'Database: ' + (await r.text()).slice(0, 300) });
  const batch = (await r.json()) as Batch;
  if (!batch || !batch.to?.length) return reply(200, { sent: 0 });

  const link = `${SITE_URL}/#trip&open=${encodeURIComponent(batch.tripId)}&view=messages`;
  const preview = batch.text.length > 600 ? batch.text.slice(0, 600) + '…' : batch.text;
  const subject = `New post on the ${batch.tripName} trip board`;
  const text = `${batch.author} posted on the ${batch.tripName} trip board:\n\n${preview}\n\nOpen the trip board: ${link}\n\n` +
    `You're getting this because you're on this trip in the WLV Handbook. To stop these emails, untick "Email me when someone posts here" on the trip board.`;
  const html = `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1B211C;max-width:560px">
  <p><strong>${esc(batch.author)}</strong> posted on the <strong>${esc(batch.tripName)}</strong> trip board:</p>
  <blockquote style="margin:0 0 18px;padding:10px 14px;border-left:4px solid #A3422B;background:#FBF1EC;white-space:pre-line">${esc(preview)}</blockquote>
  <p><a href="${esc(link)}" style="display:inline-block;background:#1B211C;color:#fff;text-decoration:none;padding:10px 18px;border-radius:999px;font-weight:600">Open the trip board</a></p>
  <p style="font-size:12.5px;color:#5B6058">You're getting this because you're on this trip in the WLV Handbook. To stop these emails, untick “Email me when someone posts here” on the trip board.</p>
</div>`;

  // One email per person (nobody sees the others' addresses), up to 100 per request.
  let sent = 0;
  for (let i = 0; i < batch.to.length; i += 100) {
    const emails = batch.to.slice(i, i + 100).map(to => ({ from: NOTIFY_FROM, to: [to], subject, text, html }));
    const s = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(emails),
    });
    if (!s.ok) return reply(502, { error: 'Resend: ' + (await s.text()).slice(0, 300), sent });
    sent += emails.length;
  }
  return reply(200, { sent });
});
