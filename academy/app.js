/* TD Media Academy — SOP Library. Static SPA on GitHub Pages, data and auth in Supabase. */
(function () {
  'use strict';
  var CFG = window.TDA_CONFIG || {};
  var authType = (function () { var m = /[#&?]type=(invite|recovery|signup|magiclink)/.exec(location.hash + location.search); return m ? m[1] : null; })();
  var sb = window.TDA_MOCK || window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' }
  });
  var root = document.getElementById('root');
  var S = { session: null, profile: null, cats: [], lessons: [], prog: {}, loaded: false, needPw: authType === 'invite' || authType === 'recovery', filter: 'all', media: 0, drawer: null, menu: false };
  var ADMIN_USERS_URL = 'https://supabase.com/dashboard/project/' + ((CFG.supabaseUrl || '').split('//')[1] || '').split('.')[0] + '/auth/users';

  /* ---------- helpers ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(sel, el) { return (el || document).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  function slugify(s) { return String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70); }
  function toast(msg) { var t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove('show'); }, 2600); }
  function md(s) { if (!s) return ''; var h = window.marked ? window.marked.parse(s, { breaks: true }) : '<p>' + esc(s) + '</p>'; return window.DOMPurify ? window.DOMPurify.sanitize(h, { ADD_ATTR: ['target'] }) : h; }
  function host(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }
  function initials(n) { return String(n || '?').split(/[\s@.]+/).filter(Boolean).slice(0, 2).map(function (x) { return x[0].toUpperCase(); }).join(''); }
  function isAdmin() { return S.profile && S.profile.role === 'admin'; }
  function catById(id) { for (var i = 0; i < S.cats.length; i++) if (S.cats[i].id === id) return S.cats[i]; return null; }
  function catBySlug(s) { for (var i = 0; i < S.cats.length; i++) if (S.cats[i].slug === s) return S.cats[i]; return null; }
  function lesBySlug(s) { for (var i = 0; i < S.lessons.length; i++) if (S.lessons[i].slug === s) return S.lessons[i]; return null; }
  function lessonsOf(cid, all) { return S.lessons.filter(function (l) { return l.category_id === cid && (all || l.status !== 'draft' || isAdmin()); }).sort(function (a, b) { return a.sort - b.sort || a.title.localeCompare(b.title); }); }
  function live(l) { return l.status === 'published'; }
  function done(l) { var p = S.prog[l.id]; return !!(p && p.completed_at); }
  function saved(l) { var p = S.prog[l.id]; return !!(p && p.saved); }
  function stats(list) { var pub = list.filter(live); var d = pub.filter(done).length; return { total: pub.length, done: d, pct: pub.length ? Math.round(d / pub.length * 100) : 0 }; }
  function groups() { var g = []; S.cats.slice().sort(function (a, b) { return a.sort - b.sort; }).forEach(function (c) { var x = g.filter(function (y) { return y.name === c.group_name; })[0]; if (!x) { x = { name: c.group_name, cats: [] }; g.push(x); } x.cats.push(c); }); return g; }

  /* ---------- icons ---------- */
  var IC = {
    megaphone: '<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15 9a3 3 0 0 1 0 6M18 6a7 7 0 0 1 0 12"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    thumbs: '<path d="M7 11v9H4v-9z"/><path d="M7 11l4-7c1.5 0 2.5 1 2.5 2.5V10h5a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 17.3 20H7"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>',
    flow: '<rect x="3" y="4" width="7" height="5" rx="1.5"/><rect x="14" y="15" width="7" height="5" rx="1.5"/><path d="M6.5 9v3.5a2 2 0 0 0 2 2H14M17.5 15V11"/><circle cx="17.5" cy="8.5" r="2.5"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 6.5l8.5 6 8.5-6"/>',
    monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    door: '<path d="M14 3H6v18h8"/><path d="M10 12h11M18 9l3 3-3 3"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.5 3.3-5.5 6.5-5.5s5.9 2 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.7c2 .8 3.2 2.6 3.5 5.3"/>',
    cash: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.8"/><path d="M6 9v.01M18 15v.01"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>',
    home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
    bookmark: '<path d="M6 3h12v18l-6-4.5L6 21z"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    logout: '<path d="M15 4h4v16h-4"/><path d="M10 12H3M6 8l-4 4 4 4"/>',
    left: '<path d="M15 6l-6 6 6 6"/>', right: '<path d="M9 6l6 6-6 6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    shield: '<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>',
    up: '<path d="M6 15l6-6 6 6"/>', down: '<path d="M6 9l6 6 6-6"/>'
  };
  function ico(n, cls) { return '<svg class="ico ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC[n] || IC.book) + '</svg>'; }

  /* ---------- embeds ---------- */
  function embed(u) {
    var url; try { url = new URL(u); } catch (e) { return { kind: 'link', src: u, name: 'Link' }; }
    var h = url.hostname.replace(/^www\./, ''), p = url.pathname, m;
    if (h === 'youtu.be') return { kind: 'video', src: 'https://www.youtube-nocookie.com/embed/' + p.slice(1).split('/')[0] + '?rel=0', name: 'YouTube' };
    if (/youtube\.com$/.test(h)) {
      if ((m = /^\/shorts\/([\w-]+)/.exec(p))) return { kind: 'tall', src: 'https://www.youtube-nocookie.com/embed/' + m[1], name: 'YouTube Short' };
      if (url.searchParams.get('v')) return { kind: 'video', src: 'https://www.youtube-nocookie.com/embed/' + url.searchParams.get('v') + '?rel=0', name: 'YouTube' };
      if ((m = /^\/embed\/([\w-]+)/.exec(p))) return { kind: 'video', src: 'https://www.youtube-nocookie.com/embed/' + m[1], name: 'YouTube' };
    }
    if (/loom\.com$/.test(h) && (m = /\/(?:share|embed)\/([\w]+)/.exec(p))) return { kind: 'video', src: 'https://www.loom.com/embed/' + m[1], name: 'Loom' };
    if (/fathom\.video$/.test(h) && (m = /\/(?:share|embed)\/([\w-]+)/.exec(p))) return { kind: 'video', src: 'https://fathom.video/embed/' + m[1], name: 'Fathom' };
    if (/cap\.so$/.test(h) && (m = /\/(?:s|embed)\/([\w]+)/.exec(p))) return { kind: 'video', src: 'https://cap.so/embed/' + m[1], name: 'Cap' };
    if (/vimeo\.com$/.test(h) && (m = /\/(\d+)/.exec(p))) return { kind: 'video', src: 'https://player.vimeo.com/video/' + m[1], name: 'Vimeo' };
    if (/instagram\.com$/.test(h) && (m = /\/(reel|p|tv)\/([\w-]+)/.exec(p))) return { kind: 'tall', src: 'https://www.instagram.com/' + (m[1] === 'tv' ? 'p' : m[1]) + '/' + m[2] + '/embed/', name: 'Instagram' };
    if (/figma\.com$/.test(h)) return { kind: 'video', src: 'https://www.figma.com/embed?embed_host=share&url=' + encodeURIComponent(u), name: 'Figma' };
    if (/drive\.google\.com$/.test(h) && (m = /\/file\/d\/([\w-]+)/.exec(p))) return { kind: 'video', src: 'https://drive.google.com/file/d/' + m[1] + '/preview', name: 'Google Drive' };
    if (/docs\.google\.com$/.test(h)) return { kind: 'video', src: u.replace(/\/(edit|view)(\?.*)?$/, '/preview'), name: 'Google Docs' };
    if (/notion\.(so|com|site)$/.test(h)) return { kind: 'link', src: u, name: 'Notion' };
    if (/facebook\.com$/.test(h)) return { kind: 'link', src: u, name: 'Facebook' };
    return { kind: 'link', src: u, name: h || 'Link' };
  }
  function mediaKind(u) { var e = embed(u); return e.kind === 'link' ? e.name : e.name; }

  /* ---------- data ---------- */
  function loadAll() {
    return Promise.all([
      sb.from('categories').select('*').order('sort'),
      sb.from('lessons').select('*').order('sort'),
      sb.from('progress').select('*'),
      sb.from('profiles').select('*').eq('id', S.session.user.id).maybeSingle()
    ]).then(function (r) {
      for (var i = 0; i < r.length; i++) if (r[i].error) throw r[i].error;
      S.cats = r[0].data || []; S.lessons = r[1].data || [];
      S.prog = {}; (r[2].data || []).forEach(function (p) { S.prog[p.lesson_id] = p; });
      S.profile = r[3].data || { id: S.session.user.id, email: S.session.user.email, role: 'member' };
      S.loaded = true;
    });
  }
  function saveProg(l, patch) {
    var cur = S.prog[l.id] || { user_id: S.session.user.id, lesson_id: l.id, completed_at: null, saved: false };
    var row = Object.assign({}, cur, patch, { user_id: S.session.user.id, lesson_id: l.id, last_opened_at: new Date().toISOString() });
    S.prog[l.id] = row;
    return sb.from('progress').upsert(row, { onConflict: 'user_id,lesson_id' }).then(function (r) { if (r.error) toast('Nu s-a putut salva progresul.'); });
  }

  /* ---------- routing ---------- */
  function route() {
    var h = location.hash.replace(/^#\/?/, '');
    if (/access_token|error_description|type=/.test(h)) return { name: 'home' };
    var p = h.split('?')[0].split('/').filter(Boolean);
    if (!p.length) return { name: 'home' };
    if (p[0] === 'c' && p[1]) return { name: 'cat', slug: decodeURIComponent(p[1]) };
    if (p[0] === 'l' && p[1]) return { name: 'lesson', slug: decodeURIComponent(p[1]) };
    if (p[0] === 'saved') return { name: 'saved' };
    if (p[0] === 'admin') return { name: 'admin' };
    return { name: 'home' };
  }
  function go(h) { if (location.hash === h) render(); else location.hash = h; }

  /* ---------- views: auth ---------- */
  function loginView(mode, msg, err, email) {
    mode = mode || 'login';
    var pub = S.lessons.length;
    var art = '<div class="art"><span class="ring" style="width:420px;height:420px;right:-140px;top:-140px"></span><span class="ring" style="width:220px;height:220px;left:-60px;bottom:120px;opacity:.5"></span>' +
      '<div class="brand"><img src="/favicon-96.png" alt=""><span>TD Media<small>Academy</small></span></div>' +
      '<div><h1 class="h">Sistemele noastre.<br><span class="it">Într-un singur loc.</span></h1><p>SOP-uri, traininguri și framework-uri pentru Meta Ads, Google Ads, tracking, GoHighLevel și website-uri. Pentru echipa TD Media.</p></div>' +
      '<div class="stats"><div><b>12</b><span>categorii</span></div><div><b>40+</b><span>traininguri</span></div><div><b>5</b><span>secțiuni</span></div></div></div>';
    var form;
    if (mode === 'setpw') {
      form = '<form class="card" id="f-setpw"><h2 class="h">' + (authType === 'invite' ? 'Bine ai venit în echipă.' : 'Setează o parolă nouă.') + '</h2><p class="muted">Alege o parolă de minimum 8 caractere. O folosești de acum la fiecare logare.</p>' +
        '<label class="field"><span>Nume complet</span><input class="inp" name="name" autocomplete="name" placeholder="ex. Vanessa Pop"></label>' +
        '<label class="field"><span>Parolă nouă</span><input class="inp" type="password" name="pw" minlength="8" required autocomplete="new-password"></label>' +
        (err ? '<div class="err">' + esc(err) + '</div>' : '') + '<button class="btn p" style="width:100%;margin-top:20px" type="submit">Salvează și intră</button></form>';
    } else if (mode === 'forgot') {
      form = '<form class="card" id="f-forgot"><h2 class="h">Ai uitat parola?</h2><p class="muted">Îți trimitem un link pe email ca să setezi una nouă.</p>' +
        '<label class="field"><span>Email</span><input class="inp" type="email" name="email" required autocomplete="email"></label>' +
        (err ? '<div class="err">' + esc(err) + '</div>' : '') + (msg ? '<div class="ok">' + esc(msg) + '</div>' : '') +
        '<button class="btn p" style="width:100%;margin-top:20px" type="submit">Trimite link-ul</button><p style="margin-top:18px;text-align:center"><a href="#" class="linkb" data-mode="login">Înapoi la logare</a></p></form>';
    } else {
      form = '<form class="card" id="f-login"><h2 class="h">Intră în Academy</h2><p class="muted">Acces doar pentru echipa TD Media. Contul îl primești prin invitație pe email.</p>' +
        '<label class="field"><span>Email</span><input class="inp" type="email" name="email" required autocomplete="username" value="' + esc(email || '') + '"></label>' +
        '<label class="field"><span>Parolă</span><input class="inp" type="password" name="pw" required autocomplete="current-password"></label>' +
        (err ? '<div class="err">' + esc(err) + '</div>' : '') + (msg ? '<div class="ok">' + esc(msg) + '</div>' : '') +
        '<button class="btn p" style="width:100%;margin-top:20px" type="submit">Intră</button>' +
        '<p style="margin-top:18px;display:flex;justify-content:space-between;gap:10px"><a href="#" class="linkb" data-mode="forgot">Am uitat parola</a><a href="/" class="dim" style="font-size:13.5px">tdmedia.io</a></p></form>';
    }
    root.innerHTML = '<div class="login">' + art + '<div class="form">' + form + '</div></div>';
    $$('[data-mode]').forEach(function (a) { a.onclick = function (e) { e.preventDefault(); loginView(a.getAttribute('data-mode')); }; });
    var f = $('#f-login');
    if (f) f.onsubmit = function (e) {
      e.preventDefault(); var b = f.querySelector('button[type=submit]'); b.disabled = true; b.textContent = 'Se verifică…';
      sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.pw.value }).then(function (r) {
        if (r.error) { loginView('login', null, /invalid/i.test(r.error.message) ? 'Email sau parolă greșită.' : r.error.message, f.email.value.trim()); var pw = $('#f-login [name=pw]'); if (pw) pw.focus(); }
      });
    };
    var f2 = $('#f-forgot');
    if (f2) f2.onsubmit = function (e) {
      var f = f2; e.preventDefault(); var b = f.querySelector('button[type=submit]'); b.disabled = true;
      sb.auth.resetPasswordForEmail(f.email.value.trim(), { redirectTo: location.origin + location.pathname }).then(function (r) {
        loginView('forgot', r.error ? null : 'Dacă adresa are cont, link-ul a plecat. Verifică și Spam.', r.error ? r.error.message : null);
      });
    };
    var f3 = $('#f-setpw');
    if (f3) f3.onsubmit = function (e) {
      var f = f3; e.preventDefault(); var b = f.querySelector('button[type=submit]'); b.disabled = true; b.textContent = 'Se salvează…';
      var data = { password: f.pw.value }; if (f.name.value.trim()) data.data = { full_name: f.name.value.trim() };
      sb.auth.updateUser(data).then(function (r) {
        if (r.error) return loginView('setpw', null, r.error.message);
        var n = f.name.value.trim();
        (n ? sb.from('profiles').update({ full_name: n }).eq('id', S.session.user.id) : Promise.resolve()).then(function () {
          S.needPw = false; history.replaceState(null, '', location.pathname + '#/'); boot();
        });
      });
    };
  }

  /* ---------- views: shell ---------- */
  function sidebar(r) {
    var nav = '<a href="#/" class="' + (r.name === 'home' ? 'act' : '') + '">' + ico('home') + 'Acasă</a>' +
      '<a href="#/saved" class="' + (r.name === 'saved' ? 'act' : '') + '">' + ico('bookmark') + 'Salvate<span class="n">' + S.lessons.filter(saved).length + '</span></a>';
    if (isAdmin()) nav += '<a href="#/admin" class="' + (r.name === 'admin' ? 'act' : '') + '">' + ico('shield') + 'Administrare</a>';
    var curCat = r.name === 'cat' ? catBySlug(r.slug) : r.name === 'lesson' ? (function () { var l = lesBySlug(r.slug); return l && catById(l.category_id); })() : null;
    groups().forEach(function (g) {
      nav += '<div class="grp">' + esc(g.name) + '</div>';
      g.cats.forEach(function (c) {
        var st = stats(lessonsOf(c.id));
        nav += '<a href="#/c/' + encodeURIComponent(c.slug) + '" class="' + (curCat && curCat.id === c.id ? 'act' : '') + '">' + ico(c.icon) + '<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(c.name) + '</span><span class="n">' + st.total + '</span></a>';
      });
    });
    var nm = (S.profile && S.profile.full_name) || S.session.user.email;
    return '<aside class="side' + (S.menu ? ' open' : '') + '" id="side"><a class="brand" href="#/"><img src="/favicon-96.png" alt=""><span>TD Media<small>Academy</small></span></a>' +
      '<button class="sbtn" data-act="search">' + ico('search') + 'Caută un training<kbd>⌘K</kbd></button>' +
      '<nav class="nav" aria-label="Categorii">' + nav + '</nav>' +
      '<div class="me"><span class="av">' + esc(initials(nm)) + '</span><span class="who"><b>' + esc(nm) + '</b><span>' + (isAdmin() ? 'Admin' : 'Membru echipă') + '</span></span><button class="iconbtn" data-act="logout" title="Ieși din cont" aria-label="Ieși din cont">' + ico('logout') + '</button></div></aside>' +
      (S.menu ? '<div class="scrim" data-act="menu"></div>' : '');
  }
  function topbar() { return '<div class="top"><button class="iconbtn" data-act="menu" aria-label="Meniu">' + ico('menu') + '</button><a class="brand" href="#/"><img src="/favicon-96.png" alt="" style="width:28px;height:28px">TD Media Academy</a><button class="iconbtn" data-act="search" aria-label="Caută">' + ico('search') + '</button></div>'; }

  function lessonRow(l, i) {
    var p = l.status === 'planned', d = done(l), n = (l.media || []).length;
    var meta = (p ? '<span class="chip y">În curând</span>' : '') + (l.status === 'draft' ? '<span class="chip">Draft</span>' : '') +
      (n ? '<span class="chip">' + ico('play', '') + n + (n === 1 ? ' video' : ' clipuri') + '</span>' : '') +
      '<span class="chip">' + (l.language === 'en' ? 'EN' : 'RO') + '</span>' + (saved(l) ? '<span class="chip b">' + ico('bookmark') + '</span>' : '') + (d ? '<span class="chip c">' + ico('check') + 'Terminat</span>' : '');
    var inner = '<span class="num">' + (d ? ico('check') : String(i + 1).padStart(2, '0')) + '</span><span style="min-width:0"><h3 class="h">' + esc(l.title) + '</h3><p>' + esc(l.summary) + '</p></span><span class="meta">' + meta + '</span>';
    return p && !isAdmin() ? '<div class="les glass planned">' + inner + '</div>' : '<a class="les glass' + (d ? ' done' : '') + (p ? ' planned' : '') + '" href="#/l/' + encodeURIComponent(l.slug) + '">' + inner + '</a>';
  }
  function catCard(c) {
    var ls = lessonsOf(c.id), st = stats(ls);
    return '<a class="cat glass" href="#/c/' + encodeURIComponent(c.slug) + '"><span class="ic">' + ico(c.icon) + '</span><h3 class="h">' + esc(c.name) + '</h3><p>' + esc(c.description) + '</p>' +
      '<span class="ft"><span>' + st.total + ' ' + (st.total === 1 ? 'training' : 'traininguri') + '</span><span class="bar"><i style="width:' + st.pct + '%"></i></span><span>' + st.pct + '%</span></span></a>';
  }
  function resumeCard(l) {
    var c = catById(l.category_id), e = l.media && l.media[0] ? embed(l.media[0].url) : null;
    return '<a class="resume glass" href="#/l/' + encodeURIComponent(l.slug) + '"><span class="thumb"><span class="play">' + ico('play') + '</span>' + (e ? '<span class="pv">' + esc(e.name) + '</span>' : '') + '</span><span style="min-width:0"><span class="tag">' + esc(c ? c.name : '') + '</span><h3 class="h">' + esc(l.title) + '</h3><p>' + (done(l) ? 'Terminat · revezi oricând' : 'Continuă de unde ai rămas') + '</p></span></a>';
  }

  function homeView() {
    var pub = S.lessons.filter(live), st = stats(S.lessons);
    var name = ((S.profile && S.profile.full_name) || '').split(' ')[0];
    var recent = S.lessons.filter(function (l) { return S.prog[l.id] && live(l); }).sort(function (a, b) { return String(S.prog[b.id].last_opened_at).localeCompare(String(S.prog[a.id].last_opened_at)); }).slice(0, 4);
    var next = pub.filter(function (l) { return !done(l); })[0];
    var out = '<div class="wrap"><section class="hero"><span class="ring"></span><h1 class="h">' + (name ? 'Salut, ' + esc(name) + '.' : 'Bine ai revenit.') + '<br><span class="it" style="color:#dfe5ff">Ce înveți azi?</span></h1>' +
      '<p>Toate SOP-urile și trainingurile TD Media, organizate pe secțiuni. Fiecare training are video, pașii principali și resursele de care ai nevoie.</p>' +
      '<div class="row">' + (next ? '<a class="btn p" href="#/l/' + encodeURIComponent(next.slug) + '">' + ico('play') + 'Începe: ' + esc(next.title.length > 34 ? next.title.slice(0, 32) + '…' : next.title) + '</a>' : '') + '<button class="btn s" data-act="search">' + ico('search') + 'Caută</button></div></section>' +
      '<div class="kpis"><div class="kpi glass"><b>' + pub.length + '</b><span>traininguri publicate</span></div><div class="kpi glass"><b>' + st.done + '</b><span>terminate de tine</span></div><div class="kpi glass"><b>' + st.pct + '%</b><span>progres total</span></div><div class="kpi glass"><b>' + S.cats.length + '</b><span>categorii</span></div></div>';
    if (recent.length) out += '<section class="sec"><div class="sech"><div><div class="k">Continuă</div><h2 class="h">Unde ai rămas</h2></div></div><div class="rlist">' + recent.map(resumeCard).join('') + '</div></section>';
    groups().forEach(function (g) {
      out += '<section class="sec"><div class="sech"><div><div class="k">Secțiune</div><h2 class="h">' + esc(g.name) + '</h2></div></div><div class="grid">' + g.cats.map(catCard).join('') + '</div></section>';
    });
    var planned = S.lessons.filter(function (l) { return l.status === 'planned'; });
    if (planned.length) out += '<section class="sec"><div class="sech"><div><div class="k">Roadmap</div><h2 class="h">Traininguri în lucru</h2></div></div><div class="lessons">' + planned.map(lessonRow).join('') + '</div></section>';
    return out + '</div>';
  }

  function catView(c) {
    if (!c) return notFound();
    var ls = lessonsOf(c.id), st = stats(ls), f = S.filter;
    var shown = ls.filter(function (l) { return f === 'all' || (f === 'todo' && live(l) && !done(l)) || (f === 'done' && done(l)) || (f === 'ro' && l.language === 'ro') || (f === 'en' && l.language === 'en'); });
    var R = 36, C2 = 2 * Math.PI * R;
    var fb = function (k, t) { return '<button class="btn sm s' + (f === k ? ' on' : '') + '" data-filter="' + k + '">' + t + '</button>'; };
    return '<div class="wrap"><div class="crumbs"><a href="#/">Acasă</a><span class="sep">/</span><span>' + esc(c.group_name) + '</span></div>' +
      '<div class="chead"><div class="l"><span class="ic">' + ico(c.icon) + '</span><div><h1 class="h">' + esc(c.name) + '</h1><p>' + esc(c.description) + '</p></div></div>' +
      '<div class="ring2"><svg width="86" height="86"><circle cx="43" cy="43" r="' + R + '" stroke="rgba(255,255,255,.1)" stroke-width="7" fill="none"/><circle cx="43" cy="43" r="' + R + '" stroke="url(#g1)" stroke-width="7" fill="none" stroke-linecap="round" stroke-dasharray="' + C2 + '" stroke-dashoffset="' + (C2 * (1 - st.pct / 100)) + '"/><defs><linearGradient id="g1"><stop stop-color="#0047FF"/><stop offset="1" stop-color="#00E5FF"/></linearGradient></defs></svg><b>' + st.pct + '%</b></div></div>' +
      '<div class="filters">' + fb('all', 'Toate · ' + ls.length) + fb('todo', 'De văzut') + fb('done', 'Terminate') + fb('ro', 'Română') + fb('en', 'English') +
      (isAdmin() ? '<span style="flex:1"></span><button class="btn sm s" data-act="newLesson" data-cat="' + c.id + '">' + ico('plus') + 'Training nou</button><button class="btn sm g" data-act="editCat" data-id="' + c.id + '">' + ico('edit') + 'Editează categoria</button>' : '') + '</div>' +
      '<div class="lessons">' + (shown.length ? shown.map(lessonRow).join('') : '<div class="empty glass">Nimic aici încă, pentru filtrul ales.</div>') + '</div></div>';
  }

  function lessonView(l) {
    if (!l || (l.status === 'draft' && !isAdmin())) return notFound();
    var c = catById(l.category_id), ls = lessonsOf(l.category_id).filter(function (x) { return x.status !== 'planned' || isAdmin(); });
    var i = ls.indexOf(l), prev = ls[i - 1], next = ls[i + 1], media = l.media || [], k = Math.min(S.media, Math.max(0, media.length - 1));
    var player = '';
    if (media.length) {
      var e = embed(media[k].url);
      var stage = e.kind === 'link'
        ? '<div class="frame"><div class="linkcard"><span class="big">' + ico(e.name === 'Notion' ? 'book' : 'ext') + '</span><h3 class="h">' + esc(media[k].label || 'Deschide resursa') + '</h3><p>' + (e.name === 'Notion' ? 'Clipul e încărcat direct în Notion și se deschide acolo. Ca să ruleze aici, urcă-l pe Loom sau YouTube (unlisted) și înlocuiește link-ul.' : 'Conținutul se deschide pe ' + esc(e.name) + '.') + '</p><a class="btn p" href="' + esc(media[k].url) + '" target="_blank" rel="noopener">' + ico('ext') + 'Deschide în ' + esc(e.name) + '</a></div></div>'
        : '<div class="frame' + (e.kind === 'tall' ? ' tall' : '') + '"><iframe src="' + esc(e.src) + '" title="' + esc(media[k].label || l.title) + '" allow="autoplay; fullscreen; picture-in-picture; clipboard-write; encrypted-media" allowfullscreen loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>';
      var tabs = media.length > 1 ? '<div class="ptabs" role="tablist">' + media.map(function (m, j) { return '<button class="ptab' + (j === k ? ' act' : '') + '" role="tab" aria-selected="' + (j === k) + '" data-media="' + j + '"><span class="pi">' + String(j + 1).padStart(2, '0') + '</span><span>' + esc(m.label || embed(m.url).name) + '</span></button>'; }).join('') + '</div>' : '';
      player = '<div class="player">' + stage + tabs + '</div>';
    } else if (l.status === 'planned') {
      player = '<div class="player"><div class="frame"><div class="linkcard"><span class="big">' + ico('clock') + '</span><h3 class="h">Training în lucru</h3><p>Apare aici imediat ce e înregistrat.</p></div></div></div>';
    }
    var res = (l.resources || []).filter(function (r) { return r && r.url; });
    var toc = ls.map(function (x, j) { return '<a href="#/l/' + encodeURIComponent(x.slug) + '" class="' + (x.id === l.id ? 'act ' : '') + (done(x) ? 'done' : '') + '"><span class="d">' + (done(x) ? ico('check') : '') + '</span><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(x.title) + '</span></a>'; }).join('');
    var d = done(l), sv = saved(l);
    var actions = '<div class="box glass acts"><button class="btn ' + (d ? 's on' : 'p') + '" style="width:100%" data-act="done" ' + (l.status === 'planned' ? 'disabled' : '') + '>' + ico('check') + (d ? 'Terminat' : 'Marchează ca terminat') + '</button><button class="btn s' + (sv ? ' on' : '') + '" style="width:100%;margin-top:10px" data-act="save">' + ico('bookmark') + (sv ? 'Salvat' : 'Salvează pentru mai târziu') + '</button>' +
      (isAdmin() ? '<button class="btn g" style="width:100%;margin-top:6px" data-act="editLesson" data-id="' + l.id + '">' + ico('edit') + 'Editează trainingul</button>' : '') + '</div>';
    return '<div class="wrap"><div class="crumbs"><a href="#/">Acasă</a><span class="sep">/</span><a href="#/c/' + encodeURIComponent(c.slug) + '">' + esc(c.name) + '</a><span class="sep">/</span><span>' + (i + 1) + ' din ' + ls.length + '</span></div>' +
      '<div class="lgrid"><div style="min-width:0"><h1 class="h ltitle">' + esc(l.title) + '</h1><p class="lsum">' + esc(l.summary) + '</p>' +
      '<div class="lmeta">' + (l.status === 'planned' ? '<span class="chip y">În curând</span>' : '') + (l.status === 'draft' ? '<span class="chip">Draft</span>' : '') + '<span class="chip">' + (l.language === 'en' ? 'English' : 'Română') + '</span>' + (media.length ? '<span class="chip">' + media.length + (media.length === 1 ? ' video' : ' clipuri') + '</span>' : '') + (l.duration_min ? '<span class="chip">' + ico('clock') + l.duration_min + ' min</span>' : '') + (d ? '<span class="chip c">' + ico('check') + 'Terminat</span>' : '') + '</div>' +
      player + actions.replace('box glass acts', 'box glass acts mob') + (l.body ? '<article class="body glass">' + md(l.body) + '</article>' : '') +
      '<div class="pn">' + (prev ? '<a class="glass" href="#/l/' + encodeURIComponent(prev.slug) + '"><small>← Anterior</small><b>' + esc(prev.title) + '</b></a>' : '<span></span>') + (next ? '<a class="glass r" href="#/l/' + encodeURIComponent(next.slug) + '"><small>Următorul →</small><b>' + esc(next.title) + '</b></a>' : '<span></span>') + '</div></div>' +
      '<aside class="aside">' + actions.replace('box glass acts', 'box glass acts desk') +
      (res.length ? '<div class="box glass"><h4>Resurse</h4>' + res.map(function (r) { return '<a class="res" href="' + esc(r.url) + '" target="_blank" rel="noopener">' + ico('link') + '<span>' + esc(r.label || r.url) + '</span><span class="host">' + esc(host(r.url)) + '</span></a>'; }).join('') + '</div>' : '') +
      '<div class="box glass toc"><h4>' + esc(c.name) + '</h4>' + toc + '</div></aside></div></div>';
  }

  function savedView() {
    var ls = S.lessons.filter(saved);
    return '<div class="wrap"><div class="crumbs"><a href="#/">Acasă</a><span class="sep">/</span><span>Salvate</span></div><div class="chead"><div class="l"><span class="ic">' + ico('bookmark') + '</span><div><h1 class="h">Salvate</h1><p>Trainingurile pe care le-ai pus deoparte ca să revii la ele.</p></div></div></div>' +
      '<div class="lessons" style="margin-top:26px">' + (ls.length ? ls.map(lessonRow).join('') : '<div class="empty glass">Încă nu ai salvat nimic. Apasă „Salvează pentru mai târziu” pe orice training.</div>') + '</div></div>';
  }

  function adminView() {
    if (!isAdmin()) return notFound();
    var rows = S.cats.slice().sort(function (a, b) { return a.sort - b.sort; }).map(function (c) {
      var ls = lessonsOf(c.id, true);
      return '<tr><td><b>' + esc(c.name) + '</b><div class="dim" style="font-size:12.5px">' + esc(c.group_name) + '</div></td><td>' + ls.filter(live).length + '</td><td>' + ls.filter(function (l) { return l.status === 'draft'; }).length + '</td><td>' + ls.filter(function (l) { return l.status === 'planned'; }).length + '</td><td style="text-align:right;white-space:nowrap"><button class="btn sm g" data-act="newLesson" data-cat="' + c.id + '">' + ico('plus') + 'Training</button><button class="btn sm g" data-act="editCat" data-id="' + c.id + '">' + ico('edit') + 'Editează</button></td></tr>';
    }).join('');
    var notion = S.lessons.filter(function (l) { return (l.media || []).some(function (m) { return embed(m.url).name === 'Notion'; }); });
    return '<div class="wrap"><div class="crumbs"><a href="#/">Acasă</a><span class="sep">/</span><span>Administrare</span></div>' +
      '<div class="chead"><div class="l"><span class="ic">' + ico('shield') + '</span><div><h1 class="h">Administrare</h1><p>Adaugi și editezi traininguri și categorii. Membrii echipei îi inviți din Supabase; primesc email și își setează singuri parola.</p></div></div>' +
      '<div class="adminbar"><button class="btn p" data-act="newLesson">' + ico('plus') + 'Training nou</button><button class="btn s" data-act="newCat">' + ico('plus') + 'Categorie nouă</button><a class="btn s" href="' + ADMIN_USERS_URL + '" target="_blank" rel="noopener">' + ico('users') + 'Invită un membru</a></div></div>' +
      '<section class="sec"><div class="sech"><h2 class="h">Categorii</h2></div><div class="glass" style="overflow:auto"><table class="tbl"><thead><tr><th>Categorie</th><th>Publicate</th><th>Draft</th><th>În curând</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div></section>' +
      (notion.length ? '<section class="sec"><div class="sech"><div><div class="k">De mutat</div><h2 class="h">Clipuri care stau doar în Notion</h2></div></div><p class="muted" style="margin:-6px 0 14px">Clipurile încărcate direct în Notion nu pot rula aici. Urcă-le pe Loom sau YouTube (unlisted) și înlocuiește link-ul din training.</p><div class="lessons">' + notion.map(lessonRow).join('') + '</div></section>' : '') +
      '<section class="sec" id="members"><div class="sech"><h2 class="h">Echipa</h2></div><div class="glass" style="overflow:auto"><table class="tbl"><thead><tr><th>Nume</th><th>Email</th><th>Rol</th></tr></thead><tbody id="mrows"><tr><td colspan="3" class="dim">Se încarcă…</td></tr></tbody></table></div></section></div>';
  }
  function loadMembers() {
    sb.from('profiles').select('*').order('created_at').then(function (r) {
      var tb = $('#mrows'); if (!tb) return;
      if (r.error) { tb.innerHTML = '<tr><td colspan="3" class="dim">' + esc(r.error.message) + '</td></tr>'; return; }
      tb.innerHTML = (r.data || []).map(function (p) {
        var me = p.id === S.session.user.id;
        return '<tr><td>' + esc(p.full_name || '—') + (me ? ' <span class="chip c" style="margin-left:6px">Tu</span>' : '') + '</td><td class="muted">' + esc(p.email) + '</td><td><select class="inp" style="height:38px;width:150px" data-role="' + p.id + '" ' + (me ? 'disabled' : '') + '><option value="member"' + (p.role === 'member' ? ' selected' : '') + '>Membru</option><option value="admin"' + (p.role === 'admin' ? ' selected' : '') + '>Admin</option></select></td></tr>';
      }).join('');
      $$('[data-role]').forEach(function (s) { s.onchange = function () { sb.from('profiles').update({ role: s.value }).eq('id', s.getAttribute('data-role')).then(function (x) { toast(x.error ? x.error.message : 'Rol actualizat.'); }); }; });
    });
  }
  function notFound() { return '<div class="wrap"><div class="empty glass" style="margin-top:40px"><h2 class="h" style="color:#fff;margin-bottom:8px">Nu am găsit pagina.</h2><p>Poate a fost mutată sau ștearsă.</p><a class="btn p" href="#/" style="margin-top:16px">Înapoi acasă</a></div></div>'; }

  /* ---------- admin drawers ---------- */
  function lessonDrawer(l, catId) {
    var isNew = !l; l = l || { title: '', slug: '', summary: '', body: '', media: [], resources: [], language: 'ro', status: 'published', duration_min: null, sort: 0, category_id: catId || (S.cats[0] && S.cats[0].id) };
    if (isNew) l.sort = (lessonsOf(l.category_id, true).reduce(function (m, x) { return Math.max(m, x.sort); }, -10)) + 10;
    var catOpts = S.cats.map(function (c) { return '<option value="' + c.id + '"' + (c.id === l.category_id ? ' selected' : '') + '>' + esc(c.group_name + ' · ' + c.name) + '</option>'; }).join('');
    var mrow = function (m) { return '<div class="rowi" data-row><input class="inp" placeholder="Etichetă (ex. Partea 1)" data-k="label" value="' + esc(m.label || '') + '"><input class="inp" placeholder="Link Loom, Fathom, YouTube, Instagram, Cap, Drive, Figma…" data-k="url" value="' + esc(m.url || '') + '"><span style="display:flex;gap:6px"><button type="button" class="iconbtn" data-up title="Mută sus">' + ico('up') + '</button><button type="button" class="iconbtn danger" data-del title="Șterge">' + ico('trash') + '</button></span></div>'; };
    var html = '<div class="modal" data-close><form class="drawer" id="f-les"><div style="display:flex;align-items:center;justify-content:space-between;gap:12px"><div><div class="tag">' + (isNew ? 'Training nou' : 'Editează trainingul') + '</div><h2 class="h">' + esc(l.title || 'Fără titlu') + '</h2></div><button type="button" class="iconbtn" data-x aria-label="Închide">' + ico('x') + '</button></div>' +
      '<label class="field"><span>Titlu</span><input class="inp" name="title" required value="' + esc(l.title) + '"></label>' +
      '<div class="two"><label class="field"><span>Categorie</span><select class="inp" name="category_id">' + catOpts + '</select></label><label class="field"><span>Adresă (slug)</span><input class="inp" name="slug" value="' + esc(l.slug) + '" placeholder="se completează din titlu"></label></div>' +
      '<div class="three"><label class="field"><span>Status</span><select class="inp" name="status"><option value="published"' + (l.status === 'published' ? ' selected' : '') + '>Publicat</option><option value="draft"' + (l.status === 'draft' ? ' selected' : '') + '>Draft (doar admin)</option><option value="planned"' + (l.status === 'planned' ? ' selected' : '') + '>În curând</option></select></label>' +
      '<label class="field"><span>Limbă</span><select class="inp" name="language"><option value="ro"' + (l.language === 'ro' ? ' selected' : '') + '>Română</option><option value="en"' + (l.language === 'en' ? ' selected' : '') + '>English</option></select></label>' +
      '<label class="field"><span>Durată (min)</span><input class="inp" type="number" min="0" name="duration_min" value="' + esc(l.duration_min || '') + '"></label></div>' +
      '<label class="field"><span>Descriere scurtă (apare în listă)</span><input class="inp" name="summary" maxlength="220" value="' + esc(l.summary) + '"></label>' +
      '<div class="field"><span>Videoclipuri și embed-uri <small class="dim" style="font-weight:500">· primul se deschide automat</small></span><div class="rows" id="mrowsE">' + (l.media || []).map(mrow).join('') + '</div><button type="button" class="btn sm s" style="margin-top:10px" data-add="media">' + ico('plus') + 'Adaugă video</button></div>' +
      '<label class="field"><span>Conținut (Markdown: ## titlu, - listă, **bold**, > notă)</span><textarea class="inp" name="body" rows="10">' + esc(l.body) + '</textarea></label><div class="prev body" id="mdprev"></div>' +
      '<div class="field"><span>Resurse (link-uri, documente, template-uri)</span><div class="rows" id="rrowsE">' + (l.resources || []).map(mrow).join('') + '</div><button type="button" class="btn sm s" style="margin-top:10px" data-add="res">' + ico('plus') + 'Adaugă resursă</button></div>' +
      '<label class="field"><span>Ordine în categorie</span><input class="inp" type="number" name="sort" value="' + esc(l.sort) + '" style="max-width:160px"></label>' +
      '<div class="dfoot">' + (isNew ? '' : '<button type="button" class="btn s" data-delete style="margin-right:auto">' + ico('trash') + 'Șterge</button>') + '<button type="button" class="btn s" data-x>Renunță</button><button class="btn p" type="submit">' + ico('check') + (isNew ? 'Creează' : 'Salvează') + '</button></div></form></div>';
    openDrawer(html, function (f) {
      var prevBox = $('#mdprev'); var upd = function () { prevBox.innerHTML = f.body.value ? md(f.body.value) : '<span class="dim">Previzualizarea apare aici.</span>'; }; upd(); f.body.oninput = upd;
      f.title.oninput = function () { if (isNew || !l.slug) f.slug.placeholder = slugify(f.title.value) || 'se completează din titlu'; };
      f.onclick = function (e) {
        var t = e.target.closest('button'); if (!t) return;
        if (t.hasAttribute('data-add')) { var box = t.getAttribute('data-add') === 'media' ? $('#mrowsE') : $('#rrowsE'); box.insertAdjacentHTML('beforeend', mrow({})); box.lastElementChild.querySelector('input').focus(); }
        if (t.hasAttribute('data-del')) t.closest('[data-row]').remove();
        if (t.hasAttribute('data-up')) { var r = t.closest('[data-row]'); if (r.previousElementSibling) r.parentNode.insertBefore(r, r.previousElementSibling); }
        if (t.hasAttribute('data-delete')) confirmBox('Ștergi „' + l.title + '”?', 'Trainingul și progresul echipei pe el se șterg definitiv.', function () {
          sb.from('lessons').delete().eq('id', l.id).then(function (r) { if (r.error) return toast(r.error.message); closeDrawer(); toast('Training șters.'); refresh('#/c/' + (catById(l.category_id) || {}).slug); });
        });
      };
      f.onsubmit = function (e) {
        e.preventDefault();
        var rows = function (id) { return $$('#' + id + ' [data-row]').map(function (r) { return { label: r.querySelector('[data-k=label]').value.trim(), url: r.querySelector('[data-k=url]').value.trim() }; }).filter(function (x) { return x.url; }); };
        var data = { title: f.title.value.trim(), slug: slugify(f.slug.value.trim() || f.title.value), category_id: f.category_id.value, status: f.status.value, language: f.language.value,
          duration_min: f.duration_min.value ? parseInt(f.duration_min.value, 10) : null, summary: f.summary.value.trim(), body: f.body.value, media: rows('mrowsE'), resources: rows('rrowsE'), sort: parseInt(f.sort.value || '0', 10) };
        if (!data.title || !data.slug) return toast('Pune un titlu.');
        var b = f.querySelector('button[type=submit]'); b.disabled = true;
        var q = isNew ? sb.from('lessons').insert(data).select().single() : sb.from('lessons').update(data).eq('id', l.id).select().single();
        q.then(function (r) { b.disabled = false; if (r.error) return toast(/duplicate|unique/i.test(r.error.message) ? 'Există deja un training cu adresa asta.' : r.error.message); closeDrawer(); toast(isNew ? 'Training creat.' : 'Salvat.'); refresh('#/l/' + data.slug); });
      };
    });
  }
  function catDrawer(c) {
    var isNew = !c; c = c || { name: '', slug: '', group_name: (S.cats[0] && S.cats[0].group_name) || 'General', icon: 'book', description: '', sort: (S.cats.reduce(function (m, x) { return Math.max(m, x.sort); }, 0) + 10) };
    var gl = groups().map(function (g) { return '<option value="' + esc(g.name) + '">'; }).join('');
    var icons = Object.keys(IC).filter(function (k) { return ['megaphone', 'search', 'pen', 'thumbs', 'target', 'globe', 'flow', 'mail', 'monitor', 'door', 'users', 'cash', 'book', 'spark', 'shield'].indexOf(k) > -1; });
    var html = '<div class="modal" data-close><form class="drawer" id="f-cat"><div style="display:flex;align-items:center;justify-content:space-between"><div><div class="tag">' + (isNew ? 'Categorie nouă' : 'Editează categoria') + '</div><h2 class="h">' + esc(c.name || 'Fără nume') + '</h2></div><button type="button" class="iconbtn" data-x aria-label="Închide">' + ico('x') + '</button></div>' +
      '<label class="field"><span>Nume</span><input class="inp" name="name" required value="' + esc(c.name) + '"></label>' +
      '<div class="two"><label class="field"><span>Secțiune</span><input class="inp" name="group_name" list="grps" required value="' + esc(c.group_name) + '"><datalist id="grps">' + gl + '</datalist></label><label class="field"><span>Ordine</span><input class="inp" type="number" name="sort" value="' + esc(c.sort) + '"></label></div>' +
      '<label class="field"><span>Descriere</span><input class="inp" name="description" maxlength="240" value="' + esc(c.description) + '"></label>' +
      '<div class="field"><span>Iconiță</span><div style="display:flex;flex-wrap:wrap;gap:8px">' + icons.map(function (k) { return '<button type="button" class="iconbtn' + (k === c.icon ? ' on' : '') + '" data-icon="' + k + '" style="' + (k === c.icon ? 'border-color:var(--cyan);color:var(--cyan)' : '') + '">' + ico(k) + '</button>'; }).join('') + '</div><input type="hidden" name="icon" value="' + esc(c.icon) + '"></div>' +
      '<div class="dfoot">' + (isNew ? '' : '<button type="button" class="btn s" data-delete style="margin-right:auto">' + ico('trash') + 'Șterge</button>') + '<button type="button" class="btn s" data-x>Renunță</button><button class="btn p" type="submit">' + ico('check') + (isNew ? 'Creează' : 'Salvează') + '</button></div></form></div>';
    openDrawer(html, function (f) {
      f.onclick = function (e) {
        var t = e.target.closest('button'); if (!t) return;
        if (t.hasAttribute('data-icon')) { f.icon.value = t.getAttribute('data-icon'); $$('[data-icon]', f).forEach(function (x) { x.style.borderColor = ''; x.style.color = ''; }); t.style.borderColor = 'var(--cyan)'; t.style.color = 'var(--cyan)'; }
        if (t.hasAttribute('data-delete')) {
          if (lessonsOf(c.id, true).length) return toast('Mută sau șterge întâi trainingurile din categorie.');
          confirmBox('Ștergi categoria „' + c.name + '”?', 'Categoria e goală și se șterge definitiv.', function () { sb.from('categories').delete().eq('id', c.id).then(function (r) { if (r.error) return toast(r.error.message); closeDrawer(); toast('Categorie ștearsă.'); refresh('#/admin'); }); });
        }
      };
      f.onsubmit = function (e) {
        e.preventDefault();
        var data = { name: f.name.value.trim(), group_name: f.group_name.value.trim(), description: f.description.value.trim(), icon: f.icon.value, sort: parseInt(f.sort.value || '0', 10) };
        if (isNew) data.slug = slugify(data.name);
        var q = isNew ? sb.from('categories').insert(data).select().single() : sb.from('categories').update(data).eq('id', c.id).select().single();
        q.then(function (r) { if (r.error) return toast(r.error.message); closeDrawer(); toast(isNew ? 'Categorie creată.' : 'Salvat.'); refresh('#/c/' + (isNew ? data.slug : c.slug)); });
      };
    });
  }
  function openDrawer(html, wire) {
    closeDrawer(); document.body.insertAdjacentHTML('beforeend', html); var m = document.body.lastElementChild; S.drawer = m;
    m.addEventListener('mousedown', function (e) { if (e.target === m) closeDrawer(); });
    $$('[data-x]', m).forEach(function (b) { b.onclick = closeDrawer; });
    wire(m.querySelector('form')); var first = m.querySelector('input:not([type=hidden]),select,textarea'); if (first) first.focus();
  }
  function closeDrawer() { if (S.drawer) { S.drawer.remove(); S.drawer = null; } }
  function confirmBox(title, text, yes) {
    var html = '<div class="ovl" style="align-items:center;padding-top:16px"><div class="sbox" style="max-width:440px;padding:24px"><h3 class="h" style="font-size:20px">' + esc(title) + '</h3><p class="muted" style="margin:10px 0 20px">' + esc(text) + '</p><div style="display:flex;gap:10px;justify-content:flex-end"><button class="btn s" data-no>Renunță</button><button class="btn p" data-yes>Da, șterge</button></div></div></div>';
    document.body.insertAdjacentHTML('beforeend', html); var o = document.body.lastElementChild;
    o.querySelector('[data-no]').onclick = function () { o.remove(); }; o.querySelector('[data-yes]').onclick = function () { o.remove(); yes(); };
  }
  function refresh(h) { loadAll().then(function () { if (h && location.hash !== h) location.hash = h; else render(); }); }

  /* ---------- search ---------- */
  function openSearch() {
    if ($('#sovl')) return;
    var cats = {}; S.cats.forEach(function (c) { cats[c.id] = c; });
    var items = S.lessons.filter(function (l) { return l.status !== 'draft' || isAdmin(); }).map(function (l) { var c = cats[l.category_id] || {}; return { l: l, c: c, hay: (l.title + ' ' + l.summary + ' ' + (c.name || '') + ' ' + (l.body || '')).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase() }; });
    document.body.insertAdjacentHTML('beforeend', '<div class="ovl" id="sovl"><div class="sbox" role="dialog" aria-label="Caută"><div class="q">' + ico('search') + '<input id="sq" placeholder="Caută: pixel, GHL, landing page, onboarding…" autocomplete="off"><kbd class="chip">Esc</kbd></div><div class="sres" id="sres"></div><div class="shint"><span>↑ ↓ navighează</span><span>↵ deschide</span></div></div></div>');
    var o = $('#sovl'), q = $('#sq'), box = $('#sres'), hi = 0, cur = [];
    var hl = function (s, terms) { var out = esc(s); terms.forEach(function (t) { if (t.length > 1) out = out.replace(new RegExp('(' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<mark>$1</mark>'); }); return out; };
    var draw = function () {
      var raw = q.value.trim(), terms = raw.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/\s+/).filter(Boolean);
      cur = !terms.length ? items.filter(function (x) { return live(x.l); }).slice(0, 8) : items.filter(function (x) { return terms.every(function (t) { return x.hay.indexOf(t) > -1; }); }).slice(0, 30);
      hi = Math.min(hi, Math.max(0, cur.length - 1));
      box.innerHTML = cur.length ? cur.map(function (x, i) { return '<a href="#/l/' + encodeURIComponent(x.l.slug) + '" class="' + (i === hi ? 'hl' : '') + '"><span class="ic" style="width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:rgba(0,71,255,.2);color:var(--cyan);flex:none">' + ico(x.c.icon) + '</span><span style="min-width:0"><b>' + hl(x.l.title, raw.split(/\s+/)) + '</b><span>' + esc(x.c.name || '') + (x.l.status === 'planned' ? ' · în curând' : '') + '</span></span></a>'; }).join('') : '<div class="empty">Niciun rezultat pentru „' + esc(raw) + '”.</div>';
    };
    var close = function () { o.remove(); };
    q.oninput = function () { hi = 0; draw(); };
    q.onkeydown = function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); hi = Math.min(cur.length - 1, hi + 1); draw(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); hi = Math.max(0, hi - 1); draw(); }
      else if (e.key === 'Enter' && cur[hi]) { e.preventDefault(); close(); go('#/l/' + encodeURIComponent(cur[hi].l.slug)); }
      else if (e.key === 'Escape') close();
    };
    o.addEventListener('mousedown', function (e) { if (e.target === o) close(); });
    box.addEventListener('click', function (e) { if (e.target.closest('a')) close(); });
    draw(); q.focus();
  }

  /* ---------- render ---------- */
  function render() {
    if (!S.session) return loginView('login');
    if (S.needPw) return loginView('setpw');
    if (!S.loaded) { root.innerHTML = '<div class="boot"><div class="spin"></div></div>'; return; }
    var r = route(), view;
    if (r.name === 'cat') view = catView(catBySlug(r.slug));
    else if (r.name === 'lesson') { var l = lesBySlug(r.slug); if (render.last !== r.slug) { S.media = 0; render.last = r.slug; } view = lessonView(l); }
    else if (r.name === 'saved') view = savedView();
    else if (r.name === 'admin') view = adminView();
    else view = homeView();
    root.innerHTML = '<div class="shell">' + sidebar(r) + '<main class="main" id="main">' + topbar() + view + '</main></div>';
    document.title = (r.name === 'lesson' && lesBySlug(r.slug) ? lesBySlug(r.slug).title + ' · ' : r.name === 'cat' && catBySlug(r.slug) ? catBySlug(r.slug).name + ' · ' : '') + 'TD Media Academy';
    if (r.name === 'admin' && isAdmin()) loadMembers();
    if (r.name === 'lesson') { var ll = lesBySlug(r.slug); if (ll && live(ll) && S.session) saveProg(ll, {}); }
  }

  // Re-draw everything except the video player, so a playing video keeps going.
  function softRender() {
    var r = route(), l = lesBySlug(r.slug); if (!l) return render();
    var tmp = document.createElement('div'); tmp.innerHTML = '<div>' + sidebar(r) + lessonView(l) + '</div>';
    ['.nav', '.lmeta', '.acts.desk', '.acts.mob', '.toc'].forEach(function (sel) { var a = $(sel), b = tmp.querySelector(sel); if (a && b) a.innerHTML = b.innerHTML; });
  }
  root.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act],[data-filter],[data-media]'); if (!t) { if (S.menu && e.target.closest('.nav a')) { S.menu = false; } return; }
    var a = t.getAttribute('data-act'), r = route(), l = r.name === 'lesson' ? lesBySlug(r.slug) : null;
    if (t.hasAttribute('data-filter')) { S.filter = t.getAttribute('data-filter'); return render(); }
    if (t.hasAttribute('data-media')) { S.media = +t.getAttribute('data-media'); return render(); }
    if (a === 'search') { S.menu = false; return openSearch(); }
    if (a === 'menu') { S.menu = !S.menu; return render(); }
    if (a === 'logout') return sb.auth.signOut().then(function () { S.session = null; S.loaded = false; location.hash = '#/'; render(); });
    if (a === 'done' && l) { var d = !done(l); saveProg(l, { completed_at: d ? new Date().toISOString() : null }); toast(d ? 'Bravo! Marcat ca terminat.' : 'Marcat ca nevăzut.'); return softRender(); }
    if (a === 'save' && l) { var s = !saved(l); saveProg(l, { saved: s }); toast(s ? 'Salvat pentru mai târziu.' : 'Scos din salvate.'); return softRender(); }
    if (a === 'newLesson') return lessonDrawer(null, t.getAttribute('data-cat'));
    if (a === 'editLesson') return lessonDrawer(S.lessons.filter(function (x) { return x.id === t.getAttribute('data-id'); })[0]);
    if (a === 'newCat') return catDrawer(null);
    if (a === 'editCat') return catDrawer(catById(t.getAttribute('data-id')));
  });
  window.addEventListener('hashchange', function () { S.menu = false; if (!/access_token|type=/.test(location.hash)) S.filter = S.filter; render(); var m = $('#main'); window.scrollTo(0, 0); if (m) m.scrollTop = 0; });
  document.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && S.session && S.loaded) { e.preventDefault(); openSearch(); }
    else if (e.key === '/' && S.session && S.loaded && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName)) { e.preventDefault(); openSearch(); }
    else if (e.key === 'Escape' && S.drawer) closeDrawer();
  });

  function boot() {
    sb.auth.getSession().then(function (r) {
      S.session = r.data && r.data.session;
      if (!S.session) return render();
      if (/access_token|type=/.test(location.hash) && !S.needPw) history.replaceState(null, '', location.pathname + '#/');
      render(); loadAll().then(render).catch(function (err) { root.innerHTML = '<div class="wrap" style="padding:60px 20px"><div class="err">Nu am putut încărca datele: ' + esc(err.message || err) + '</div></div>'; });
    });
  }
  sb.auth.onAuthStateChange(function (ev, session) {
    if (ev === 'PASSWORD_RECOVERY') { S.session = session; S.needPw = true; authType = 'recovery'; return render(); }
    if (ev === 'SIGNED_IN' && !S.session) { S.session = session; if (/access_token|type=/.test(location.hash) && !S.needPw) history.replaceState(null, '', location.pathname + '#/'); render(); loadAll().then(render); }
    if (ev === 'SIGNED_OUT') { S.session = null; S.loaded = false; render(); }
  });
  boot();
})();
