/* Arogya core: state, storage, native bridge, helpers, router */
'use strict';
var AND = window.Android || null;
var APP_VERSION = '1.0';

/* ---------- dates ---------- */
function pad(n) { return (n < 10 ? '0' : '') + n; }
function dkey(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function fromKey(k) { var p = k.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function addDays(k, n) { var d = fromKey(k); d.setDate(d.getDate() + n); return dkey(d); }
function today() { return dkey(new Date()); }
var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
var DOWL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function niceDate(k) { var d = fromKey(k); return DOW[d.getDay()] + ', ' + d.getDate() + ' ' + MON[d.getMonth()]; }
function hm(t) { var d = new Date(t), h = d.getHours(), m = d.getMinutes(); return (h % 12 || 12) + ':' + pad(m) + (h < 12 ? ' am' : ' pm'); }
function dur(min) { min = Math.round(min); var h = Math.floor(min / 60), m = min % 60; return h ? h + ' h ' + pad(m) + ' m' : m + ' m'; }
function ago(t) { var s = (Date.now() - t) / 1000; if (s < 90) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago'; return Math.round(s / 86400) + ' d ago'; }

/* ---------- formatting ---------- */
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function n0(x) { return Math.round(x || 0).toLocaleString('en-IN'); }
function n1(x) { x = Math.round((x || 0) * 10) / 10; return (x % 1 ? x.toFixed(1) : String(x)); }
function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
function frac(q) { var m = { 0.25: '¼', 0.5: '½', 0.75: '¾', 1.25: '1¼', 1.5: '1½', 1.75: '1¾', 2.5: '2½', 3.5: '3½' }; return m[q] || n1(q); }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

/* ---------- state ---------- */
var MEALS = [['breakfast', 'Breakfast', 0.22, '08:30'], ['morning', 'Morning snack', 0.08, '11:00'], ['lunch', 'Lunch', 0.32, '13:30'], ['evening', 'Evening snack', 0.12, '17:30'], ['dinner', 'Dinner', 0.26, '20:30']];
function blank() {
  return {
    v: 1, finger: [], bodyHist: {}, workHist: {}, phone: { on: false, hours: {} },
    profile: { name: '', sex: 'm', age: 40, height: 170, weight: 75, goal: 70, pace: 0.5, activity: 1.3, budget: 0, protein: 20, carb: 50, fat: 30, fibre: 30, vegOnly: true, onboarded: false },
    settings: { gkey: '', gmodel: '', gmodels: [], water: { goal: 2500, glass: 250, remind: true, from: '08:00', to: '22:00', every: 60, onlyBehind: true }, carry: true },
    days: {},
    bp: [], sugar: [], weight: [], reports: [],
    chat: [], coach: {},
    recent: [], usual: {}, custom: [],
    health: null, healthAt: 0,
    meds: [], medLog: {}
  };
}
var DB = blank();
function load() {
  var raw = null;
  try { raw = AND && AND.loadState ? AND.loadState() : null; } catch (e) { }
  if (!raw) try { raw = localStorage.getItem('arogya'); } catch (e) { }
  if (raw) try { var d = JSON.parse(raw), b = blank(); DB = Object.assign(b, d); DB.profile = Object.assign(b.profile, d.profile || {}); DB.settings = Object.assign(b.settings, d.settings || {}); DB.settings.water = Object.assign(blank().settings.water, (d.settings || {}).water || {}); } catch (e) { }
}
var saveT = 0, MV = 0;
function save() {
  MV++;
  clearTimeout(saveT);
  saveT = setTimeout(function () {
    var s = JSON.stringify(DB);
    try { if (AND && AND.saveState) AND.saveState(s); } catch (e) { }
    try { localStorage.setItem('arogya', s); } catch (e) { }
    syncNative();
  }, 120);
}
function day(k) {
  k = k || today();
  var d = DB.days[k];
  if (!d) d = DB.days[k] = { meals: {}, water: [], yoga: [], over: 0 };
  MEALS.forEach(function (m) { if (!d.meals[m[0]]) d.meals[m[0]] = []; });
  return d;
}
function dayIf(k) { return DB.days[k] || null; }

/* ---------- native bridge ---------- */
var HTTP = {}, httpN = 0;
window.__httpCb = function (id, st, tx) { var f = HTTP[id]; delete HTTP[id]; if (f) f(st, tx); };
function http(method, url, headers, body) {
  return new Promise(function (res, rej) {
    if (AND && AND.http) { var id = 'h' + (++httpN); HTTP[id] = function (st, tx) { if (st === 0) rej(new Error(tx || 'Network error')); else res({ status: st, text: tx }); }; AND.http(id, method, url, JSON.stringify(headers || {}), body || ''); return; }
    fetch(url, { method: method, headers: headers, body: body || undefined }).then(function (r) { return r.text().then(function (t) { res({ status: r.status, text: t }); }); }).catch(rej);
  });
}
function native(fn) { try { if (AND && AND[fn]) return AND[fn].apply(AND, [].slice.call(arguments, 1)); } catch (e) { console.log('native ' + fn + ' failed', e); } return null; }
/* ---------- themes ---------- */
var THEMES = [['glass', 'Glass', 'Frosted glass on bright colours', 0, '#FCE3D8', '#7A4DFF', '#FF3D8B', 'soft'],
  ['gnight', 'Night glass', 'Dark, with neon glow', 1, '#0E0B1F', '#9B6BFF', '#FF4FA3', 'new', 1], ['gsunset', 'Sunset', 'Warm orange and coral', 0, '#FFE2CF', '#FF5A36', '#FFB13D', 'new', 1],
  ['gocean', 'Ocean', 'Aqua and deep blue', 0, '#D8F3F7', '#0E8FB7', '#38D6C9', 'new', 1], ['gmint', 'Fresh mint', 'Lime, mint and sky', 0, '#E3F8EC', '#13A57A', '#9BE15D', 'new', 1], ['mist', 'Soft sage', 'Light and calm', 0, '#F3F6F4', '#4E8B76', '#BFE2D3', 'soft'], ['lavender', 'Soft lavender', 'Light lilac', 0, '#F5F4FA', '#7768AE', '#D6CFF0', 'soft'], ['peach', 'Soft peach', 'Warm and light', 0, '#FAF6F2', '#C07A57', '#F2D3C2', 'soft'], ['sky', 'Soft sky', 'Light blue', 0, '#F2F6FA', '#4C7DB0', '#C9DCF0', 'soft'], ['aurora', 'Aurora', 'Deep violet and teal glow', 1, '#0B0A14', '#8B6CFF', '#00C2D1'], ['neon', 'Neon mint', 'Dark with electric mint', 1, '#05110E', '#2BF5B4', '#3DA9FC'],
  ['sunrise', 'Sunrise', 'Warm coral and pink', 0, '#FFF3EB', '#FF8A3D', '#FF2E7E'], ['ocean', 'Ocean', 'Fresh blue and aqua', 0, '#EDF3FF', '#2563EB', '#06B6D4'], ['classic', 'Classic', 'Calm green, the original', 0, '#EEF2EF', '#0F6E56', '#9FE0C6']];
function katoriMigrate() { if (!DB.settings.katoriV2) { DB.settings.katoriV2 = 1; DB.settings.katoriG = 150; } }
function themeOf() { katoriMigrate(); if (DB.settings.themeRotate) { var wkn = Math.floor((Date.now() / 86400000 + 3) / 7), pool = ['glass', 'gnight', 'gsunset', 'gocean', 'gmint']; DB.settings.theme = pool[wkn % pool.length]; } if (!DB.settings.themeV3) { DB.settings.themeV2 = 1; DB.settings.themeV3 = 1; DB.settings.theme = 'glass'; } var k = DB.settings.theme || 'glass'; return THEMES.filter(function (t) { return t[0] === k; })[0] || THEMES[0]; }
function themeAccent() { return themeOf()[5]; }
/* colours that change with light or dark themes (used inside page strings) */
var PAL = { ok: '#3DD68C', warn: '#F5B544', bad: '#FF5A5F', acc: '#8FA6FF', rem: '#9B8CFF', lite: '#3a4a8f' };
function setPal(dark) {
  PAL = dark ? { ok: '#3DD68C', warn: '#F5B544', bad: '#FF5A5F', acc: '#8FA6FF', rem: '#9B8CFF', lite: '#3a4a8f' } : { ok: '#2E7D4F', warn: '#C0660F', bad: '#C23B3B', acc: '#3F6EA8', rem: '#7A5AA6', lite: '#A8C3D8' };
  window.SC_OK = PAL.ok; window.SC_WARN = PAL.warn; window.SC_BAD = PAL.bad;
}
function applyTheme() {
  var t = themeOf(), d = document.documentElement;
  setPal(!!t[3]);
  d.setAttribute('data-theme', t[8] ? 'glass' : t[0]); if (t[8]) d.setAttribute('data-skin', t[0]); else d.removeAttribute('data-skin'); if (t[3]) d.setAttribute('data-dark', ''); else d.removeAttribute('data-dark');
  var m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', t[4]);
  native('setBars', t[4], !!t[3]);
}
function syncNative() {
  var w = DB.settings.water, t = today(), wl = day(t).water;
  native('setWater', JSON.stringify({ date: t, ml: waterMl(t), lastLog: wl.length ? wl[wl.length - 1].t : 0, goal: w.goal, glass: w.glass, remind: !!w.remind, from: w.from, to: w.to, every: +w.every, onlyBehind: !!w.onlyBehind }));
  if (typeof syncMeds === 'function') syncMeds();
}

/* ---------- toast / sheet ---------- */
function toast(msg, ms) {
  var t = document.getElementById('toast');
  t.textContent = msg; t.className = 'toast on';
  clearTimeout(toast.t); toast.t = setTimeout(function () { t.className = 'toast'; }, ms || 2200);
}
function sheet(html) {
  var s = document.getElementById('sheet');
  if (!html) { s.className = 'sheetwrap'; s.innerHTML = ''; return; }
  s.innerHTML = '<div class="scrim" data-act="closeSheet"></div><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>' + html + '</div>';
  s.className = 'sheetwrap on';
}

/* ---------- icons (stroke) ---------- */
var IC = {
  home: '<path d="M3 11l9-7 9 7v9H3z"/>', food: '<path d="M3 11h18a9 9 0 0 1-18 0zM8 7c0-2 2-2 2-4M13 7c0-2 2-2 2-4"/>',
  pulse: '<path d="M3 12h4l2-5 4 10 2-5h6"/>', spark: '<path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>',
  doc: '<path d="M6 3h9l4 4v14H6zM9 12h7M9 16h7"/>', back: '<path d="M15 5l-7 7 7 7"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>', cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  drop: '<path d="M12 3s7 7.5 7 12a7 7 0 0 1-14 0c0-4.5 7-12 7-12z"/>', scale: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M8 9a5 5 0 0 1 8 0l-3 3"/>',
  yoga: '<circle cx="12" cy="5" r="2"/><path d="M12 7v6M6 10l6 3 6-3M8 21l4-8 4 8"/>', trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  send: '<path d="M4 12l16-8-6 16-2-6z"/>', warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>', check: '<path d="M5 12l5 5 9-10"/>',
  heart: '<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z"/>', moon: '<path d="M20 14A8 8 0 1 1 10 4a6.5 6.5 0 0 0 10 10z"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>', steps: '<path d="M8 3c2 0 3 2 3 5s-1 5-3 5-3-2-3-5 1-5 3-5zM16 9c2 0 3 2 3 5s-1 5-3 5-3-2-3-5 1-5 3-5zM6 15h4M14 21h4"/>',
  play: '<path d="M7 4l13 8-13 8z"/>', pause: '<path d="M8 4v16M16 4v16"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
  chev: '<path d="M9 5l7 7-7 7"/>', bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0"/>', pill: '<rect x="3" y="9" width="18" height="7" rx="3.5" transform="rotate(-35 12 12.5)"/><path d="M9.5 8.5l5 8"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', bp: '<path d="M4 12h3l2-4 3 8 2-4h6"/><rect x="2" y="4" width="20" height="16" rx="4"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v4M8 21h8M9 18h6"/>', crown: '<path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>', flame: '<path d="M12 21a7 7 0 0 0 7-7c0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-3 3-5 5-5 8a7 7 0 0 0 7 7z"/>',
  cloud: '<path d="M7 18a5 5 0 0 1-.6-10A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z"/>', shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>', grid: '<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/>'
};
function icon(n, s) { s = s || 22; return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC[n] || '') + '</svg>'; }

/* ---------- router ---------- */
var ROUTES = {}, ACT = {}, INP = {}, CHG = {};
var cur = { name: 'home', arg: '' };
function go(hash) { if (location.hash === '#' + hash) { cur = parseHash(); sheet(null); render(); } else location.hash = hash; }
function parseHash() { var h = (location.hash || '#home').slice(1).split('/'); return { name: h[0] || 'home', arg: decodeURIComponent(h.slice(1).join('/')) }; }
var NAV = [['home', 'Home', 'home'], ['food', 'Food', 'food'], ['vitals', 'Vitals', 'pulse'], ['coach', 'Coach', 'spark'], ['more', 'More', 'gear']];
var TABOF = { home: 'home', food: 'food', add: 'food', vitals: 'vitals', bp: 'vitals', sugar: 'vitals', coach: 'coach', more: 'more', reports: 'more', report: 'more', weight: 'more', yoga: 'more', routine: 'more', poses: 'more', breaths: 'more', shdata: 'more', breath: 'more', breathlog: 'more', water: 'home', settings: 'more', profile: 'more', flow: 'more' };
function render() {
  if (!DB.profile.onboarded && cur.name !== 'onboard') { cur = { name: 'onboard', arg: '' }; }
  var f = ROUTES[cur.name] || ROUTES.home;
  var app = document.getElementById('app');
  var y = app.scrollTop;
  var body;
  try { body = f(cur.arg); }
  catch (e) { body = '<header class="hd"><button class="ib" data-act="back" aria-label="Back">' + icon('back') + '</button><div class="hdt"><h1>Something went wrong</h1></div></header><section class="c"><p class="p">This screen hit a problem. Please send a screenshot of this so it can be fixed.</p><p class="l mt6" style="word-break:break-word">' + esc(cur.name + ': ' + (e && e.message || e)) + '<br>' + esc(String(e && e.stack || '').split('\n').slice(1, 3).join(' · ')) + '</p><button class="btn mt" data-act="go" data-to="home">Back to Home</button></section>'; }
  var tab = TABOF[cur.name];
  app.innerHTML = '<main class="pg">' + body + '</main>';
  var nav = document.getElementById('nav');
  nav.style.display = tab ? '' : 'none';
  nav.innerHTML = NAV.map(function (n) { return '<a href="#' + n[0] + '" class="ni' + (tab === n[0] ? ' on' : '') + '">' + icon(n[2]) + n[1] + '</a>'; }).join('');
  if (render.keep) app.scrollTop = y; else app.scrollTop = 0;
  render.keep = false;
  if (ROUTES[cur.name] && ROUTES[cur.name].after) ROUTES[cur.name].after(cur.arg);
}
function rerender() { render.keep = true; render(); }
window.addEventListener('hashchange', function () { cur = parseHash(); sheet(null); render(); });
window.arogyaBack = function () {
  if (document.getElementById('sheet').className.indexOf('on') >= 0) { sheet(null); return 'true'; }
  if (cur.name !== 'home' && cur.name !== 'onboard') { history.back(); return 'true'; }
  return 'false';
};

/* ---------- event delegation ---------- */
document.addEventListener('click', function (e) {
  var el = e.target.closest('[data-act]');
  if (!el) return;
  var a = el.getAttribute('data-act');
  if (ACT[a]) { e.preventDefault(); ACT[a](el, e); }
});
document.addEventListener('input', function (e) { var a = e.target.getAttribute('data-inp'); if (a && INP[a]) INP[a](e.target, e); });
document.addEventListener('change', function (e) { var a = e.target.getAttribute('data-chg'); if (a && CHG[a]) CHG[a](e.target, e); });
ACT.closeSheet = function () { sheet(null); };
ACT.back = function () { if (history.length > 1) history.back(); else go('home'); };
ACT.go = function (el) { go(el.getAttribute('data-to')); };

/* ---------- small UI parts ---------- */
var HERO = { 'BP plan': ['heart', '#E0245E'], 'DASH diet': ['food', '#16C79A'], 'Wall sit': ['bolt', '#F5A60B'], 'Doctor report': ['doc', '#5B8CC0'], 'Water': ['drop', '#4E8FD0'], 'Medicines': ['pill', '#8B6CC9'], 'Medicine': ['pill', '#8B6CC9'], 'Sleep': ['moon', '#5A5FC2'], 'Blood pressure': ['bp', '#D0566B'], 'Blood sugar': ['pulse', '#C9773A'], 'Weight': ['scale', '#3E9C86'],
  'Yoga & pranayama': ['yoga', '#4E9B6B'], 'Pranayama': ['yoga', '#4E9B6B'], 'Routine': ['yoga', '#4E9B6B'], 'Pose library': ['yoga', '#4E9B6B'], 'My schedule': ['bell', '#4E9B6B'], 'Schedule': ['bell', '#4E9B6B'], 'Your plan': ['spark', '#4E9B6B'],
  'Settings': ['gear', '#6A7972'], 'Rewards': ['trophy', '#D9A21B'], 'Your food guide': ['food', '#E58A3A'], 'Trends': ['pulse', '#4E8FD0'], 'Me and my budget': ['heart', '#C2629A'], 'Medical reports': ['doc', '#5B8CC0'], 'Report': ['doc', '#5B8CC0'], 'Look and colours': ['spark', '#C2629A'], 'Samsung Health data': ['heart', '#5B8CC0'], 'Pranayama report': ['yoga', '#4E9B6B'] };
function head(title, sub, right) {
  var hr = HERO[title];
  if (hr) return '<header class="hd hero" style="--sc:' + hr[1] + '"><button class="ib" data-act="back" aria-label="Back">' + icon('back') + '</button><span class="heroi">' + icon(hr[0], 22) + '</span><div class="hdt"><h1>' + esc(title) + '</h1>' + (sub ? '<div class="l">' + esc(sub) + '</div>' : '') + '</div>' + (right || '') + '<span class="herow">' + icon(hr[0], 92) + '</span></header>';
  return '<header class="hd"><button class="ib" data-act="back" aria-label="Back">' + icon('back') + '</button><div class="hdt"><h1>' + esc(title) + '</h1>' + (sub ? '<div class="l">' + esc(sub) + '</div>' : '') + '</div>' + (right || '') + '</header>';
}
function bar(pct, color) { return '<div class="bar"><div style="width:' + clamp(pct, 0, 100) + '%;background:' + (!color || color === 'var(--g)' ? 'var(--grad)' : color) + '"></div></div>'; }
function ring(pct, size, stroke, color, inner) {
  var r = (size - stroke) / 2, c = 2 * Math.PI * r, v = clamp(pct, 0, 100) / 100 * c, gid = 'rg' + (ring.n = (ring.n || 0) + 1), defs = '';
  if (color === 'var(--g)') { defs = '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--g)"/><stop offset="1" style="stop-color:var(--g3)"/></linearGradient></defs>'; color = 'url(#' + gid + ')'; }
  return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" aria-hidden="true">' + defs + '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="var(--track)" stroke-width="' + stroke + '"/><circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="' + stroke + '" stroke-linecap="round" stroke-dasharray="' + v.toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 ' + size / 2 + ' ' + size / 2 + ')"/>' + (inner || '') + '</svg>';
}
function spark(vals, w, h, color, ref) {
  vals = vals.filter(function (v) { return v != null && !isNaN(v); });
  if (vals.length < 2) return '';
  var lo = Math.min.apply(null, vals.concat(ref != null ? [ref] : [])), hi = Math.max.apply(null, vals.concat(ref != null ? [ref] : []));
  if (hi === lo) { hi += 1; lo -= 1; }
  var y = function (v) { return (h - 6 - (v - lo) / (hi - lo) * (h - 12)).toFixed(1); };
  var pts = vals.map(function (v, i) { return (i / (vals.length - 1) * (w - 8) + 4).toFixed(1) + ',' + y(v); }).join(' ');
  var last = pts.split(' ').pop().split(',');
  return '<svg width="100%" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true">' + (ref != null ? '<line x1="0" x2="' + w + '" y1="' + y(ref) + '" y2="' + y(ref) + '" stroke="var(--warn)" stroke-dasharray="4 4" stroke-width="1"/>' : '') + '<polyline points="' + pts + '" fill="none" stroke="' + color + '" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/><circle cx="' + last[0] + '" cy="' + last[1] + '" r="4" fill="' + color + '"/></svg>';
}

/* keep the field you are typing in visible above the keyboard */
document.addEventListener('focusin', function (e) { var t = e.target; if (!/INPUT|TEXTAREA|SELECT/.test(t.tagName)) return; setTimeout(function () { try { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (x) { } }, 350); });
