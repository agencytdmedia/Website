/**
 * TD Media – GHL booking proxy (Cloudflare Worker)
 *
 * The website (GitHub Pages) calls this Worker. The Worker holds the
 * GoHighLevel Private Integration Token, so the token never reaches the browser.
 *
 *   GET  /slots?start=2026-12-01&end=2026-12-31&tz=Europe/Bucharest
 *        -> { days: { "2026-12-23": ["2026-12-23T09:30:00+02:00", ...], ... } }
 *
 *   POST /book   { name, email, phone, startTime, tz, company? , website? (honeypot) }
 *        -> { ok: true, appointmentId, startTime }
 *
 * Secrets / vars (set in Cloudflare, see README):
 *   GHL_TOKEN       secret  – Private Integration Token (scopes: calendars.readonly,
 *                             calendars/events.write, contacts.write)
 *   GHL_LOCATION_ID var     – 6iUjZTn2Jm3L7uVvbf8z  (TD Media Agency)
 *   GHL_CALENDAR_ID var     – the calendar used for "Book a FREE call"
 *   ALLOWED_ORIGINS var     – comma list, e.g. "https://tdmedia.io,https://www.tdmedia.io"
 *   BOOKING_TAG     var     – optional, default "website-booking"
 */

const API = 'https://services.leadconnectorhq.com';

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
    const cors = {
      'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0] || '',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Vary': 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (allowed.length && origin && !allowed.includes(origin)) return json({ error: 'origin_not_allowed' }, 403, cors);

    const url = new URL(request.url);
    try {
      if (request.method === 'GET' && url.pathname === '/slots') return await slots(url, env, cors);
      if (request.method === 'POST' && url.pathname === '/book') return await book(request, env, cors);
      return json({ error: 'not_found' }, 404, cors);
    } catch (err) {
      console.error(err);
      return json({ error: 'server_error' }, 500, cors);
    }
  },
};

/* ---------- GET /slots ---------- */
async function slots(url, env, cors) {
  const tz = url.searchParams.get('tz') || 'Europe/Bucharest';
  const start = Date.parse((url.searchParams.get('start') || '') + 'T00:00:00Z');
  const endDay = Date.parse((url.searchParams.get('end') || '') + 'T00:00:00Z');
  if (!start || !endDay || endDay < start) return json({ error: 'bad_range' }, 400, cors);
  // GHL: range max 31 days, endDate exclusive -> add one day
  const end = Math.min(endDay + 86400000, start + 31 * 86400000);

  const q = new URLSearchParams({ startDate: String(start), endDate: String(end), timezone: tz });
  const r = await ghl(env, `/calendars/${env.GHL_CALENDAR_ID}/free-slots?${q}`, { version: '2021-04-15' });
  if (!r.ok) return json({ error: 'ghl_slots_failed', status: r.status }, 502, cors);
  const data = await r.json();

  const days = {};
  for (const [key, val] of Object.entries(data)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) continue; // skip traceId etc.
    const list = Array.isArray(val) ? val : (val && val.slots) || [];
    if (list.length) days[key] = list;
  }
  return json({ days, tz }, 200, { ...cors, 'Cache-Control': 'public, max-age=60' });
}

/* ---------- POST /book ---------- */
async function book(request, env, cors) {
  let b;
  try { b = await request.json(); } catch { return json({ error: 'bad_json' }, 400, cors); }

  if (b.website) return json({ ok: true }, 200, cors); // honeypot filled -> bot, pretend success
  const name = String(b.name || '').trim().slice(0, 120);
  const email = String(b.email || '').trim().slice(0, 160);
  const phone = String(b.phone || '').trim().slice(0, 40);
  const startTime = String(b.startTime || '');
  if (name.length < 2) return json({ error: 'name' }, 422, cors);
  if (!/^\S+@\S+\.\S+$/.test(email)) return json({ error: 'email' }, 422, cors);
  if (phone.replace(/\D/g, '').length < 9) return json({ error: 'phone' }, 422, cors);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(startTime)) return json({ error: 'startTime' }, 422, cors);

  const [firstName, ...rest] = name.split(/\s+/);

  // 1) create or update the contact (matched on email / phone)
  //    NOTE: no "tags" here – on update GHL would REPLACE all existing tags.
  const up = await ghl(env, '/contacts/upsert', {
    method: 'POST', version: '2021-07-28',
    body: {
      locationId: env.GHL_LOCATION_ID, firstName, lastName: rest.join(' ') || undefined,
      email, phone, companyName: b.company || undefined, source: 'tdmedia.io booking calendar',
    },
  });
  if (!up.ok) return json({ error: 'ghl_contact_failed', status: up.status }, 502, cors);
  const contactId = (await up.json()).contact?.id;
  if (!contactId) return json({ error: 'ghl_contact_missing' }, 502, cors);

  // 2) add a tag without touching the contact's other tags
  await ghl(env, `/contacts/${contactId}/tags`, {
    method: 'POST', version: '2021-07-28', body: { tags: [env.BOOKING_TAG || 'website-booking'] },
  });

  // 3) book the appointment (GHL re-checks that the slot is still free)
  const ap = await ghl(env, '/calendars/events/appointments', {
    method: 'POST', version: '2021-04-15',
    body: {
      calendarId: env.GHL_CALENDAR_ID, locationId: env.GHL_LOCATION_ID, contactId, startTime,
      title: `${name}: Free growth call (website)`, appointmentStatus: 'confirmed', toNotify: true,
    },
  });
  if (ap.status === 400 || ap.status === 422) return json({ error: 'slot_taken' }, 409, cors);
  if (!ap.ok) return json({ error: 'ghl_appointment_failed', status: ap.status }, 502, cors);
  const appt = await ap.json();
  return json({ ok: true, appointmentId: appt.id, startTime: appt.startTime || startTime }, 200, cors);
}

/* ---------- helpers ---------- */
function ghl(env, path, { method = 'GET', version = '2021-07-28', body } = {}) {
  return fetch(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${env.GHL_TOKEN}`,
      Version: version,
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}
function json(obj, status, headers) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}
