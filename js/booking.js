/* TD Media — live booking: open times and bookings via the GHL proxy (Cloudflare Worker). */
(function () {
  var API = 'https://tdmedia-booking.tudorache44.workers.dev';
  var TZ = 'Europe/Bucharest';
  var RO = (document.documentElement.lang || '').indexOf('ro') === 0;
  var cache = {}, loading = {}, comps = [];
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function mkey(y, m) { return y + '-' + pad(m + 1); }
  function dkey(y, m, d) { return y + '-' + pad(m + 1) + '-' + pad(d); }
  function fromStateKey(k) { var p = String(k).split('-').map(Number); return dkey(p[0], p[1], p[2]); }
  function refresh() { comps.forEach(function (c) { c.setState({ __tdb: Date.now() }); }); }
  function load(y, m, force) {
    var k = mkey(y, m);
    if (!force && (cache[k] || loading[k])) return;
    loading[k] = true;
    var last = new Date(y, m + 1, 0).getDate();
    fetch(API + '/slots?start=' + dkey(y, m, 1) + '&end=' + dkey(y, m, last) + '&tz=' + encodeURIComponent(TZ), { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (j) { cache[k] = (j && j.days) || {}; })
      .catch(function () { cache[k] = {}; })
      .then(function () { loading[k] = false; refresh(); });
  }
  window.TDB = {
    ensure: function (comp, y, m) { if (comps.indexOf(comp) < 0) comps.push(comp); load(y, m); },
    days: function (comp, y, m) { if (comps.indexOf(comp) < 0) comps.push(comp); load(y, m); var c = cache[mkey(y, m)]; return c === undefined ? null : c; },
    submit: function (f) {
      return fetch(API + '/book', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: f.name, email: f.email, phone: f.phone, startTime: f.iso, tz: TZ, website: '' })
      })
        .then(function (r) { return r.json().catch(function () { return {}; }); })
        .then(function (j) {
          if (j && j.ok) { try { (window.dataLayer = window.dataLayer || []).push({ event: 'booking_confirmed', booking_source: window.location.pathname.indexOf('/book') >= 0 ? 'book_page' : 'website', booking_time: f.iso }); if (window.gtag) gtag('event', 'generate_lead', { method: 'website_booking' }); if (window.fbq) fbq('track', 'Schedule'); } catch (e) {} }
          if (j && (j.ok || j.error === 'slot_taken')) load(f.y, f.m, true);
          return j || {};
        })
        .catch(function () { return { ok: false, error: 'network' }; });
    },
    has: function (y, m, d) { var c = cache[mkey(y, m)]; var s = c && c[dkey(y, m, d)]; return !!(s && s.length); },
    loadingMonth: function (y, m) { return !cache[mkey(y, m)]; },
    times: function (stateDay) {
      if (!stateDay) return [];
      var dk = fromStateKey(stateDay), c = cache[dk.slice(0, 7)] || {};
      return (c[dk] || []).map(function (iso) { return iso.slice(11, 16); });
    },
    iso: function (stateDay, label) {
      var dk = fromStateKey(stateDay), c = cache[dk.slice(0, 7)] || {};
      var list = c[dk] || [];
      for (var i = 0; i < list.length; i++) if (list[i].slice(11, 16) === label) return list[i];
      return null;
    },
    busy: false,
    msg: '',
    book: function (comp, f, okState, slotKey) {
      if (TDB.busy) return;
      var iso = TDB.iso(f.day, f.slot);
      if (!iso) return;
      TDB.busy = true; TDB.msg = RO ? 'Se trimite programarea…' : 'Booking your call…'; refresh();
      fetch(API + '/book', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: f.name, email: f.email, phone: f.phone, startTime: iso, tz: TZ, website: '' })
      })
        .then(function (r) { return r.json().then(function (j) { return { s: r.status, j: j }; }); })
        .then(function (res) {
          TDB.busy = false;
          if (res.j && res.j.ok) {
            TDB.msg = ''; var p = String(f.day).split('-').map(Number); load(p[0], p[1], true);
            var st = {}; st[okState] = true; comp.setState(st);
            try { if (window.gtag) gtag('event', 'generate_lead', { method: 'website_booking' }); if (window.fbq) fbq('track', 'Schedule'); } catch (e) {}
          } else if (res.j && res.j.error === 'slot_taken') {
            TDB.msg = RO ? 'Ora tocmai s-a ocupat. Te rugăm să alegi altă oră.' : 'That time was just taken. Please pick another one.';
            var q = String(f.day).split('-').map(Number); load(q[0], q[1], true);
            var s2 = {}; s2[slotKey] = null; comp.setState(s2);
          } else {
            TDB.msg = RO ? 'Nu am putut face programarea. Încearcă din nou sau scrie-ne pe WhatsApp: +44 7427 583601.' : 'We could not book the call. Please try again or message us on WhatsApp: +44 7427 583601.';
            refresh();
          }
        })
        .catch(function () {
          TDB.busy = false;
          TDB.msg = RO ? 'Conexiunea a eșuat. Încearcă din nou.' : 'Connection failed. Please try again.';
          refresh();
        });
    }
  };
})();
