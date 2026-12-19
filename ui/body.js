/* Body: what the watch (or the phone, on days without it) says about recovery, sleep and heart,
   plus phone steps, the finger check (camera pulse) and phone sleep. */
'use strict';
IC.watch = '<rect x="7" y="6" width="10" height="12" rx="3"/><path d="M9 6l1-3h4l1 3M9 18l1 3h4l1-3M12 10v2.5l1.5 1"/>';

/* ================= phone steps ================= */
function ensureBody() { if (!DB.phone) DB.phone = { on: false, hours: {} }; if (!DB.bodyHist) DB.bodyHist = {}; if (!DB.workHist) DB.workHist = {}; if (!DB.finger) DB.finger = []; }
ensureBody();
(function () { var r0 = render; render = function () { ensureBody(); return r0.apply(this, arguments); }; })();
window.onPhoneSteps = function (json) {
  ensureBody();
  try { var r = JSON.parse(json); } catch (e) { return; }
  DB.phone = { on: !!r.on, hours: r.hours || {}, lastT: r.lastT || 0, sensor: r.sensor !== false, nudge: r.nudge !== false };
  save(); if (['home', 'body', 'yoga', 'settings', 'nowatch'].indexOf(cur.name) >= 0) rerender();
};
function phoneHours(k) { var h = (DB.phone && DB.phone.hours) || {}; return h[k] || null; }
function phoneStepsFor(k) { var a = phoneHours(k); return a ? a.reduce(function (s, x) { return s + x; }, 0) : null; }
function watchStepsFor(k) { var h = DB.health; return h && h.steps && h.steps[k] != null ? Math.round(h.steps[k]) : null; }
/* the higher of the two, so steps are never counted twice when both were with you */
stepsFor = function (k) {
  var w = watchStepsFor(k), p = phoneStepsFor(k);
  if (w == null && p == null) return DB.health && DB.health.steps ? 0 : null;
  return Math.max(w || 0, p || 0);
};
function stepsSrc(k) { var w = watchStepsFor(k) || 0, p = phoneStepsFor(k) || 0; return p > w ? 'phone' : 'watch'; }
function hourlySteps(k) {
  var w = DB.health && DB.health.stepsHr && DB.health.stepsHr[k], p = phoneHours(k);
  if (!w && !p) return null; if (!w) return p; if (!p) return w;
  return w.map(function (x, i) { return Math.max(x, p[i] || 0); });
}

/* ================= no watch ================= */
function watchWorn(k) {
  var h = DB.health; if (!h || h.status !== 'ok') return false;
  if (k === today()) { var r = h.hrRecent || [], last = r.length ? r[r.length - 1].t : 0; return Date.now() - last < 3 * 3600000 || (h.hr && h.hr[k] && h.hr[k].n >= 20 && new Date().getHours() < 10); }
  return !!(h.hr && h.hr[k] && h.hr[k].n >= 20) || !!(DB.bodyHist && DB.bodyHist[k] && DB.bodyHist[k].worn);
}
function noWatchToday() { return DB.settings.noWatchMode !== false && new Date().getHours() >= 9 && !watchWorn(today()); }

/* ================= phone sleep (screen off at night) ================= */
var SCR = { at: 0, v: [] };
function screenOn() {
  if (!AND || !AND.screenOn || !DB.settings.phoneSleep) return [];
  if (Date.now() - SCR.at > 10 * 60000) { try { SCR.v = JSON.parse(AND.screenOn(4)) || []; } catch (e) { SCR.v = []; } SCR.at = Date.now(); }
  return SCR.v;
}
/* longest dark stretch between 8 pm and noon; screen-on blips under 5 minutes (checking the time) don't end it */
function sleepGuessFrom(on, k) {
  var w0 = fromKey(k).getTime() - 4 * 3600000, w1 = fromKey(k).getTime() + 12 * 3600000;
  if (Date.now() < w0 + 6 * 3600000) return null;
  var ivs = on.filter(function (x) { return x[1] > w0 && x[0] < w1; }).map(function (x) { return [Math.max(w0, x[0]), Math.min(w1, x[1])]; }).sort(function (a, b) { return a[0] - b[0]; });
  var long = ivs.filter(function (x) { return x[1] - x[0] >= 5 * 60000; }), best = null, prev = w0;
  long.concat([[Math.min(w1, Date.now()), w1]]).forEach(function (x) { var gap = x[0] - prev; if (!best || gap > best.end - best.start) best = { start: prev, end: x[0] }; prev = Math.max(prev, x[1]); });
  if (!best || best.end - best.start < 3 * 3600000) return null;
  if (best.start === w0 && !ivs.length) return null; // no screen data at all
  var blips = ivs.filter(function (x) { return x[0] > best.start && x[1] < best.end; });
  return { start: best.start, end: best.end, woke: blips.length, awakeMin: Math.round(blips.reduce(function (a, x) { return a + (x[1] - x[0]); }, 0) / 60000) };
}
function phoneSleepGuess(k) { var on = screenOn(); return on.length ? sleepGuessFrom(on, k) : null; }
(function () {
  var s0 = sleepFor;
  sleepFor = function (k) {
    var s = s0(k); if (s) return s;
    var g = phoneSleepGuess(k); if (!g) return null;
    var asleep = Math.max(0, (g.end - g.start) / 60000 - g.awakeMin);
    return { start: g.start, end: g.end, total: (g.end - g.start) / 60000, asleep: asleep, m: { awake: g.awakeMin, rem: 0, light: 0, deep: 0 }, staged: asleep || 1, score: ownSleepScore(asleep, 0.15, 0.2, g.awakeMin / Math.max(1, asleep)), scoreSrc: 'Phone', stages: [], manual: true, est: true, q: 3, note: '' };
  };
})();
function watchSleepFor(k) { var s = sleepFor(k); return s && !s.manual ? s : null; }
ACT.slOk = function (el) {
  var k = el.getAttribute('data-k'), g = phoneSleepGuess(k); if (!g) return;
  DB.sleepLog = DB.sleepLog || {}; DB.sleepLog[k] = { start: g.start, end: g.end, q: 3, awake: g.awakeMin, src: 'phone' };
  save(); feel('done'); toast('Sleep saved'); rerender();
};
ACT.slEdit = function (el) { ACT.slOk(el); ACT.logSleep(el); };
function sleepConfirmCard() {
  var k = today(); if (!DB.settings.phoneSleep || (DB.sleepLog || {})[k] || watchSleepFor(k) && !watchSleepFor(k).est) return '';
  var g = phoneSleepGuess(k); if (!g) return '';
  var s0 = (DB.health && DB.health.sleep || []).some(function (s) { return s.end > fromKey(k).getTime() - 6 * 3600000 && s.end <= fromKey(k).getTime() + 18 * 3600000; });
  if (s0) return '';
  return '<section class="c msl"><span class="mk">LAST NIGHT · FROM YOUR PHONE</span><div class="mh2">Slept ' + hm(g.start) + ' – ' + hm(g.end) + '?</div><div class="l">' + hmin((g.end - g.start) / 60000 - g.awakeMin) + ' asleep' + (g.woke ? ' · phone used ' + g.woke + '× in the night' : '') + '</div>' +
    '<div class="row g10 mt"><button class="mbtn sm" data-act="slOk" data-k="' + k + '">' + icon('check', 16) + ' Yes</button><button class="mbtn sm ghost" data-act="slEdit" data-k="' + k + '">Change</button></div></section>';
}

/* ================= keep body history (Samsung only sends the last few weeks) ================= */
function mergeBody(h) {
  ensureBody();
  if (!h || h.status !== 'ok') return;
  var H = DB.bodyHist, put = function (k, f, v) { if (v == null || v === '' || (typeof v === 'number' && isNaN(v))) return; (H[k] = H[k] || {})[f] = v; };
  Object.keys(h.restHr2 || h.restingHr || {}).forEach(function (k) { put(k, 'rest', (h.restHr2 || {})[k] || (h.restingHr || {})[k]); });
  Object.keys(h.awakeHr || {}).forEach(function (k) { put(k, 'awakeHr', h.awakeHr[k]); });
  Object.keys(h.hr || {}).forEach(function (k) { if (h.hr[k].n >= 20) put(k, 'worn', 1); });
  Object.keys(h.steps || {}).forEach(function (k) { put(k, 'steps', h.steps[k]); });
  Object.keys(h.floors || {}).forEach(function (k) { put(k, 'floors', h.floors[k]); });
  Object.keys(h.energy || {}).forEach(function (k) { put(k, 'energy', h.energy[k]); });
  (h.sleep || []).forEach(function (s) {
    if (s.end - s.start < 2 * 3600000) return;
    var k = dkey(new Date(s.end + 6 * 3600000 - 6 * 3600000)); // wake-up date
    var cur0 = H[k] && H[k].sleepLen; if (cur0 && cur0 > s.end - s.start) return;
    var m = { awake: 0, rem: 0, light: 0, deep: 0 }; (s.stages || []).forEach(function (g) { m[STG[g.type] || 'light'] += (g.e - g.s) / 60000; });
    var st = m.awake + m.rem + m.light + m.deep, tot = (s.end - s.start) / 60000; if (!st) { m.light = tot; st = tot; }
    put(k, 'sleepLen', s.end - s.start); put(k, 'bed', s.start); put(k, 'wake', s.end); put(k, 'asleep', Math.round(st - m.awake));
    put(k, 'deep', Math.round(m.deep)); put(k, 'rem', Math.round(m.rem)); put(k, 'light', Math.round(m.light)); put(k, 'awake', Math.round(m.awake));
    put(k, 'sScore', s.score > 0 ? s.score : ownSleepScore(st - m.awake, m.deep / st, m.rem / st, m.awake / st));
    put(k, 'nightHr', s.hrAvg); put(k, 'nightMin', s.hrMin); put(k, 'skin', s.skin);
    if (s.spo2) put(k, 'spo2', s.spo2);
  });
  (h.exercise || []).forEach(function (e) { if (e.sec > 300 || e.end - e.start > 300000) DB.workHist[e.start] = e; });
  /* trim to 400 days */
  var cut = addDays(today(), -400); Object.keys(H).forEach(function (k) { if (k < cut) delete H[k]; });
  var wc = Date.now() - 400 * 86400000; Object.keys(DB.workHist).forEach(function (t) { if (+t < wc) delete DB.workHist[t]; });
}
(function () {
  var o = window.onHealth;
  window.onHealth = function (json) { o(json); try { mergeBody(DB.health); save(); if (cur.name === 'body') rerender(); } catch (e) { } };
  var r0 = refreshHealth;
  refreshHealth = function (force) {
    /* first time after this update: fetch a whole month so trends start full */
    if (AND && AND.healthRead && !DB.settings.bodyBackfill && DB.healthAt) { DB.settings.bodyBackfill = 1; save(); hcRefresh(force); native('healthRead', 31); return; }
    r0(force);
  };
})();
try { mergeBody(DB.health); } catch (e) { }

/* ================= finger check: pulse from the camera ================= */
function movAvg(a, w) { var o = [], s = 0, q = []; for (var i = 0; i < a.length; i++) { q.push(a[i]); s += a[i]; if (q.length > w) s -= q.shift(); o.push(s / q.length); } return o; }
function centred(a, w) { var h = Math.floor(w / 2), o = []; for (var i = 0; i < a.length; i++) { var s = 0, n = 0; for (var j = Math.max(0, i - h); j <= Math.min(a.length - 1, i + h); j++) { s += a[j]; n++; } o.push(s / n); } return o; }
function median(a) { var b = a.slice().sort(function (x, y) { return x - y; }); return b.length ? (b.length % 2 ? b[(b.length - 1) / 2] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2) : null; }
/* samples: [[ms, red, green], …] → { hr, hrv (RMSSD ms), br (breaths/min), q (0–1), ibi } */
function ppgAnalyze(S, ch) {
  ch = ch || 1;
  if (S.length < 60) return null;
  var t0 = S[0][0], t1 = S[S.length - 1][0], FS = 30, n = Math.floor((t1 - t0) / 1000 * FS), x = [], j = 0;
  for (var i = 0; i < n; i++) { var t = t0 + i * 1000 / FS; while (j < S.length - 2 && S[j + 1][0] < t) j++; var a = S[j], b = S[j + 1], f = b[0] === a[0] ? 0 : (t - a[0]) / (b[0] - a[0]); x.push(a[ch] + (b[ch] - a[ch]) * Math.max(0, Math.min(1, f))); }
  var base = centred(x, FS), d = x.map(function (v, i) { return -(v - base[i]); }), sm = centred(d, 5);
  /* peaks: highest point within ±0.27 s, above a share of the local swing */
  var W = 8, amp = [], peaks = [];
  for (i = 0; i < sm.length; i++) { var lo = Math.max(0, i - 45), hi = Math.min(sm.length, i + 45), mx = -1e9, mn = 1e9; for (var q = lo; q < hi; q++) { if (sm[q] > mx) mx = sm[q]; if (sm[q] < mn) mn = sm[q]; } amp.push(mx - mn); }
  for (i = W; i < sm.length - W; i++) {
    var isMax = true; for (q = i - W; q <= i + W; q++) if (sm[q] > sm[i]) { isMax = false; break; }
    if (!isMax || sm[i] <= 0 || sm[i] < amp[i] * 0.25) continue;
    if (peaks.length && i - peaks[peaks.length - 1] < 10) continue;
    peaks.push(i);
  }
  /* sub-sample peak timing (parabola) for better HRV */
  /* beat time = steepest point of the upstroke (more stable than the rounded top), refined between samples */
  var dv = d.map(function (v, i) { return i ? v - d[i - 1] : 0; }), dvs = centred(dv, 3);
  var pt = peaks.map(function (p) {
    var b = p; for (var q = Math.max(1, p - 12); q <= p; q++) if (dvs[q] > dvs[b]) b = q;
    if (b <= 0 || b >= dvs.length - 1) return p * 1000 / FS;
    var y0 = dvs[b - 1], y1 = dvs[b], y2 = dvs[b + 1], den = y0 - 2 * y1 + y2, off = den ? 0.5 * (y0 - y2) / den : 0;
    return (b + Math.max(-0.5, Math.min(0.5, off))) * 1000 / FS;
  });
  var ibi = []; for (i = 1; i < pt.length; i++) ibi.push(pt[i] - pt[i - 1]);
  ibi = ibi.filter(function (v) { return v >= 330 && v <= 1500; });
  if (ibi.length < 5) return { q: 0 };
  var md = median(ibi), ok = ibi.map(function (v) { return Math.abs(v - md) <= md * 0.2; });
  var good = ibi.filter(function (v, i) { return ok[i]; }), dif = [];
  for (i = 1; i < ibi.length; i++) if (ok[i] && ok[i - 1] && Math.abs(ibi[i] - ibi[i - 1]) < md * 0.15) dif.push(ibi[i] - ibi[i - 1]);
  var hr = Math.round(60000 / (good.reduce(function (a, b) { return a + b; }, 0) / good.length));
  var hrv = dif.length >= 20 ? Math.round(Math.sqrt(dif.reduce(function (a, b) { return a + b * b; }, 0) / dif.length)) : null;
  /* breathing: the heart speeds up as you breathe in, so the beat-to-beat rhythm rises and falls with each breath */
  var br = null;
  if (good.length >= 20) {
    var cum = 0, ts = [], vs = []; for (i = 0; i < ibi.length; i++) { cum += ibi[i]; if (ok[i]) { ts.push(cum); vs.push(ibi[i]); } }
    var g = [], T = ts[ts.length - 1]; j = 0;
    for (var tt = ts[0]; tt <= T; tt += 250) { while (j < ts.length - 2 && ts[j + 1] < tt) j++; var ff = (tt - ts[j]) / Math.max(1, ts[j + 1] - ts[j]); g.push(vs[j] + (vs[j + 1] - vs[j]) * Math.max(0, Math.min(1, ff))); }
    var gb = centred(g, 41), gd = centred(g.map(function (v, i) { return v - gb[i]; }), 5), cnt = 0, lastP = -99;
    for (i = 1; i < gd.length - 1; i++) if (gd[i] > gd[i - 1] && gd[i] >= gd[i + 1] && gd[i] > 2 && i - lastP >= 10) { cnt++; lastP = i; }
    var mins = (T - ts[0]) / 60000; if (mins > 0.5) { br = Math.round(cnt / mins); if (br < 6 || br > 26) br = null; }
  }
  return { hr: hr, hrv: hrv, br: br, q: Math.round(good.length / ibi.length * 100) / 100, n: ibi.length, ibi: ibi };
}
/* heart rate from how the wave repeats itself: works even when single beats are hard to pick out */
function ppgAuto(S, ch) {
  if (S.length < 150) return null;
  var t0 = S[0][0], t1 = S[S.length - 1][0], FS = 30, n = Math.floor((t1 - t0) / 1000 * FS), x = [], j = 0;
  for (var i = 0; i < n; i++) { var t = t0 + i * 1000 / FS; while (j < S.length - 2 && S[j + 1][0] < t) j++; var a = S[j], b = S[j + 1], f = b[0] === a[0] ? 0 : (t - a[0]) / (b[0] - a[0]); x.push(a[ch] + (b[ch] - a[ch]) * Math.max(0, Math.min(1, f))); }
  var base = centred(x, 45), d = centred(x.map(function (v, i) { return v - base[i]; }), 5), e0 = d.reduce(function (s, v) { return s + v * v; }, 0);
  if (!e0) return null;
  var best = 0, bl = 0, R = [];
  for (var L = 0; L <= 46; L++) { var s2 = 0; for (i = 0; i + L < d.length; i++) s2 += d[i] * d[i + L]; R[L] = s2 / e0 * d.length / (d.length - L); }
  for (L = 9; L <= 45; L++) if (R[L] > R[L - 1] && R[L] >= R[L + 1] && R[L] > best) { best = R[L]; bl = L; }
  if (!bl) return null;
  var den = R[bl - 1] - 2 * R[bl] + R[bl + 1], off = den ? 0.5 * (R[bl - 1] - R[bl + 1]) / den : 0;
  return { hr: Math.round(60 * FS / (bl + off)), conf: Math.round(best * 100) / 100, swing: Math.round(Math.sqrt(e0 / d.length) * 100) / 100 };
}
function ppgBest(S) {
  var c = [1, 2].map(function (ch) { var r = ppgAnalyze(S, ch) || { q: 0 }, a = ppgAuto(S, ch); r.ch = ch; r.auto = a; return r; });
  c.sort(function (a, b) { return (b.q || 0) - (a.q || 0) || ((b.auto && b.auto.conf) || 0) - ((a.auto && a.auto.conf) || 0); });
  var r = c[0];
  /* beats agree with the repeating pattern: trust them; otherwise fall back to the pattern alone (heart rate, no HRV) */
  if (r.hr && r.q >= 0.6 && (!r.auto || r.auto.conf < 0.3 || Math.abs(r.auto.hr - r.hr) <= 8)) { if (!r.auto || r.auto.conf < 0.5) r.hrv = null; return r; } /* HRV only from a clean, regular wave: a noisy one makes it read far too high */
  var au = c.map(function (x) { return x.auto; }).filter(function (a) { return a && a.conf >= 0.35 && a.hr >= 40 && a.hr <= 180; }).sort(function (a, b) { return b.conf - a.conf; })[0];
  if (au) return { hr: au.hr, hrv: null, br: null, q: 0.6, autoOnly: true };
  return { q: 0, diag: c };
}
function ppgDiag(S, r) {
  if (!S || S.length < 2) return 'no frames received';
  var secs = (S[S.length - 1][0] - S[0][0]) / 1000, fps = Math.round(S.length / Math.max(1, secs)), mr = Math.round(avgOf(S.map(function (s) { return s[1]; }))), mg = Math.round(avgOf(S.map(function (s) { return s[2]; })));
  var a = (r && r.diag) ? r.diag.map(function (x) { return x.auto ? x.auto.conf + '/' + x.auto.swing : '–'; }).join(' ') : '';
  return fps + ' fps · red ' + mr + ' · green ' + mg + ' · ' + S.length + ' frames' + (a ? ' · ' + a : '');
}
function isFinger(s) { return s[1] > 60 && s[1] > s[2] * 1.6; }

var FG = null; // the live check
ROUTES.finger = function () {
  var h = '<div class="row sb mhd"><h1 class="big" style="margin:0">Finger check</h1>' + (noWatchToday() ? '<span class="mpill">' + icon('watch', 14) + ' No watch today</span>' : '') + '</div>';
  var run = FG && FG.run, el = FG ? Math.max(0, FG.goodMs) : 0, left = Math.max(0, Math.ceil((60000 - el) / 1000));
  h += '<p class="l" style="margin:4px 2px 0">' + (run ? (FG.finger ? 'Keep still and breathe normally.' : '<b style="color:' + PAL.warn + '">Cover the camera and the flash fully with your fingertip.</b>') : 'Cover the back camera and flash with your fingertip. Sit still and breathe normally for 60 seconds.') + '</p>';
  var C = 2 * Math.PI * 118, pc = Math.min(1, el / 60000);
  h += '<div class="fing' + (run ? ' on' : '') + '"><svg viewBox="0 0 250 250"><circle cx="125" cy="125" r="118" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="6"/><circle id="fgArc" cx="125" cy="125" r="118" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-dasharray="' + (C * pc).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 125 125)"/></svg><div><b class="num" id="fgHr">' + (run && FG.hr ? FG.hr : run ? '··' : icon('heart', 44)) + '</b><small id="fgLeft">' + (run ? 'bpm · ' + left + ' s left' : '60 seconds') + '</small></div></div>';
  h += '<svg id="fgWave" viewBox="0 0 358 60" class="fgw"><polyline fill="none" stroke="#FF6B75" stroke-width="2.5" points=""/></svg>';
  var L = DB.finger.slice(-1)[0];
  if (L && !run) {
    var base = fingerBase(L.t);
    h += '<section class="c"><span class="mk">LAST RESULT · ' + (dkey(new Date(L.t)) === today() ? hm(L.t) : niceDate(dkey(new Date(L.t))).toUpperCase() + ' ' + hm(L.t)) + '</span><div class="row sb mt"><div><span class="l">Heart rate</span><div class="num" style="font-size:22px">' + L.hr + '</div></div><div><span class="l">HRV</span><div class="num" style="font-size:22px;color:' + (L.hrv && base ? (L.hrv >= base * 0.95 ? PAL.ok : L.hrv >= base * 0.8 ? PAL.warn : PAL.bad) : 'inherit') + '">' + (L.hrv || '—') + '<small class="l"> ms</small></div></div><div><span class="l">Breathing</span><div class="num" style="font-size:22px">' + (L.br || '—') + '</div></div></div>' +
      '<p class="p mt6">' + fingerText(L, base) + '</p></section>';
  }
  if (!run) {
    var nw = noWatchToday();
    h += '<section class="c"><span class="mk">' + (nw ? 'TODAY WITHOUT THE WATCH' : 'TODAY') + '</span>' +
      '<div class="mrow">' + icon('steps', 18) + '<span>Steps' + (stepsSrc(today()) === 'phone' ? ' from your phone' : '') + ': <b>' + n0(stepsFor(today()) || 0) + '</b> so far' + (!DB.phone.on ? ' · <button class="lnk" data-act="go" data-to="nowatch">count with phone</button>' : '') + '</span></div>' +
      (function () { var s = sleepFor(today()); return '<div class="mrow">' + icon('moon', 18) + '<span>' + (s ? 'Slept <b>' + hm(s.start) + ' – ' + hm(s.end) + '</b>' + (s.scoreSrc === 'Phone' ? ' (from your phone, not confirmed)' : s.scoreSrc === 'You' ? ' (you logged)' : '') : 'No sleep recorded for last night · <button class="lnk" data-act="logSleep">log it</button>') + '</span></div>'; })() +
      '<div class="mrow">' + icon('bp', 18) + '<span>BP is not measured by the camera: use your Omron cuff · <button class="lnk" data-act="logBp">log BP</button></span></div></section>';
    if (DB.finger.length >= 2) h += fingerTrend();
  }
  h += run ? '<button class="btn big mt" data-act="fgStop">STOP</button>' : '<button class="btn big mt" data-act="fgStart" style="letter-spacing:.12em;font-weight:700">' + (L ? 'START AGAIN' : 'START 60-SECOND CHECK') + '</button>';
  h += '<p class="l mt">Best first thing in the morning, sitting, before tea. Phone cameras measure heart rate well when you keep still; HRV is good for following your own trend, not for diagnosis.</p>';
  return h;
};
TABOF.finger = 'home';
function fingerBase(before) { var v = DB.finger.filter(function (f) { return f.hrv && f.t < before && f.t > before - 15 * 86400000; }).map(function (f) { return f.hrv; }); return v.length >= 3 ? Math.round(median(v)) : null; }
function fingerText(L, base) {
  if (!L.hrv) return 'Heart rate ' + L.hr + '. The rhythm wasn\'t steady enough to read HRV; next time rest your hand on a table and keep the fingertip light on the lens.';
  if (!base) return 'HRV ' + L.hrv + ' ms. After 3 morning checks Arogya can tell you how this compares with your normal.';
  var r = L.hrv / base;
  return 'HRV is ' + (r >= 1.05 ? 'above' : r >= 0.95 ? 'at' : 'below') + ' your 2-week usual of ' + base + ': ' + (r >= 0.95 ? '<b style="color:' + PAL.ok + '">well recovered</b>.' : r >= 0.8 ? '<b style="color:' + PAL.warn + '">a little strained</b>. Keep today moderate.' : '<b style="color:' + PAL.bad + '">your body is under strain</b> (poor sleep, illness or stress). Keep today easy.');
}
function fingerTrend() {
  var L = DB.finger.filter(function (f) { return f.hrv; }).slice(-14);
  if (L.length < 2) return '';
  return '<section class="c"><span class="mk">HRV · LAST ' + L.length + ' CHECKS</span>' + sparkLine(L.map(function (f) { return f.hrv; }), PAL.ok).replace('class="bsp"', 'class="bsp big"') + '<div class="l">' + L.map(function (f) { return f.hrv; }).join(' · ') + ' ms</div></section>';
}
ACT.fingerOpen = function () { sheet(null); go('finger'); };
ACT.fgStart = function () {
  if (!AND || !AND.ppgStart) return toast('Works in the phone app');
  FG = { run: true, S: [], goodMs: 0, lastT: 0, finger: false, hr: null, startAt: Date.now() };
  feel('tap'); rerender(); native('ppgStart');
};
ACT.fgStop = function () { if (AND && AND.ppgStop) native('ppgStop'); FG = null; rerender(); };
window.onPpgFail = function (why) {
  FG = null; if (cur.name === 'finger') rerender();
  toast(why === 'permission' ? 'Allow the camera to measure your pulse' : why === 'no_flash' ? 'This phone has no flash on the back camera' : 'Camera busy. Close other camera apps and try again', 3500);
};
window.onPpgStop = function () { if (FG && FG.run) { FG = null; if (cur.name === 'finger') rerender(); } };
window.onPpg = function (batch) {
  if (!FG || !FG.run) return;
  if (cur.name !== 'finger') return ACT.fgStop();
  batch.forEach(function (s) {
    var fin = isFinger(s);
    if (FG.lastT && fin && FG.finger) FG.goodMs += Math.min(200, s[0] - FG.lastT);
    if (fin !== FG.finger) { FG.finger = fin; if (!fin) FG.S = []; var p = document.querySelector('.fing'); if (p) p.classList.toggle('off', !fin); }
    FG.lastT = s[0];
    if (fin && Date.now() - FG.startAt > 2500) FG.S.push(s);
  });
  if (FG.S.length > 30 * 75) FG.S = FG.S.slice(-30 * 75);
  /* draw the last 4 seconds */
  var W = FG.S.slice(-120), el = document.querySelector('#fgWave polyline');
  if (el && W.length > 10) {
    var v = W.map(function (s) { return -s[1]; }), b = centred(v, 30), d = v.map(function (x, i) { return x - b[i]; }), mn = Math.min.apply(null, d), mx = Math.max.apply(null, d), rg = mx - mn || 1;
    el.setAttribute('points', d.map(function (x, i) { return (i / (d.length - 1) * 358).toFixed(1) + ',' + (54 - (x - mn) / rg * 48).toFixed(1); }).join(' '));
  }
  if (FG.S.length >= 300 && FG.S.length % 30 < batch.length) { var r = ppgBest(FG.S.slice(-300)); if (r && r.hr) FG.hr = r.hr; }
  var hrEl = document.getElementById('fgHr'), lf = document.getElementById('fgLeft'), arc = document.getElementById('fgArc');
  if (hrEl) hrEl.textContent = FG.hr || '··';
  if (lf) lf.textContent = FG.finger ? 'bpm · ' + Math.max(0, Math.ceil((60000 - FG.goodMs) / 1000)) + ' s left' : 'cover the camera';
  if (arc) { var C = 2 * Math.PI * 118; arc.setAttribute('stroke-dasharray', (C * Math.min(1, FG.goodMs / 60000)).toFixed(1) + ' ' + C.toFixed(1)); }
  var tip = document.querySelector('.fing + svg + p, .mhd + p'); if (tip) tip.innerHTML = FG.finger ? 'Keep still and breathe normally.' : '<b style="color:' + PAL.warn + '">Cover the camera and the flash fully with your fingertip.</b>';
  if (FG.goodMs >= 60000) fgDone();
};
function fgDone() {
  var S = FG.S; native('ppgStop'); FG.run = false;
  var r = ppgBest(S), dg = ppgDiag(S, r);
  if (!r || !r.hr) { FG = null; rerender(); var mr = avgOf(S.map(function (s) { return s[1]; })) || 0; sheet('<h2>That reading wasn\'t steady</h2><p class="p">' + (mr > 245 ? 'The picture was too bright to see the pulse. Rest the finger lightly on the lens without pressing.' : mr < 90 ? 'Too little light came through. Make sure the fingertip covers the flash as well as the lens.' : 'The pulse was hard to see. Rest your hand on a table, cover the lens and flash with the pad of your finger without pressing hard, and stay still.') + '</p><button class="btn mt" data-act="fgAgain">Try again</button><p class="l mt" style="font-size:11px">' + esc(dg) + '</p>'); return; }
  DB.finger.push({ t: Date.now(), hr: r.hr, hrv: !r.autoOnly && r.q >= 0.8 ? r.hrv : null, br: r.br, q: r.q, d: dg });
  if (DB.finger.length > 500) DB.finger = DB.finger.slice(-500);
  save(); feel('done'); FG = null; rerender();
}
ACT.fgAgain = function () { sheet(null); ACT.fgStart(); };
(function () { var g0 = go; go = function (r) { if (FG && FG.run && r !== 'finger') ACT.fgStop(); return g0.apply(this, arguments); }; })();

/* latest heart rate: watch or finger, whichever is newer */
(function () {
  var l0 = latestHr;
  latestHr = function () { ensureBody(); var w = l0(), f = DB.finger.slice(-1)[0]; if (f && (!w || f.t > w.t)) return { t: f.t, bpm: f.hr, src: 'finger' }; return w; };
})();

/* ================= the Body page ================= */
var BOD = { p: '7' };
function bh(k) { return DB.bodyHist[k] || {}; }
function avgOf(a) { a = a.filter(function (x) { return x != null && !isNaN(x); }); return a.length ? a.reduce(function (s, x) { return s + x; }, 0) / a.length : null; }
function bodyAge() { return +DB.profile.age || 40; }
function recovery(k) {
  var H = bh(k), prev = []; for (var i = 1; i <= 30; i++) prev.push(addDays(k, -i));
  var nb = median(prev.map(function (x) { return bh(x).nightHr; }).filter(Boolean)), rb = median(prev.map(function (x) { return bh(x).rest; }).filter(Boolean));
  var parts = [], why = [];
  var night = H.nightHr || null;
  if (night && nb) { var dn = night - nb; parts.push([clamp(75 - dn * 7, 0, 100), 35]); why.push(dn >= 3 ? 'sleeping heart rate ' + night + ', up ' + Math.round(dn) + ' from your usual ' + Math.round(nb) : dn <= -2 ? 'sleeping heart rate ' + night + ', lower than your usual ' + Math.round(nb) : 'sleeping heart rate ' + night + ', normal for you'); }
  var s = sleepFor(k); if (s) { parts.push([s.score, 40]); why.push('you slept ' + hmin(s.asleep) + (s.scoreSrc === 'Phone' ? ' (phone)' : '')); }
  var f = DB.finger.filter(function (x) { return dkey(new Date(x.t)) === k && x.hrv; }).slice(-1)[0], fb = f ? fingerBase(f.t) : null;
  /* Samsung's Energy Score already weighs sleep, sleeping HRV, sleeping heart rate and activity: when the watch has one for this morning, it is the recovery score.
     The parts below only explain it; they are not added on top (that would count sleep twice). The finger check is the backup for mornings without one. */
  var en = energyFor(k);
  if (en != null) {
    var eb = median(prev.map(energyFor).filter(function (x) { return x != null; }));
    why.unshift('Samsung Energy Score ' + en + (eb ? (en >= eb + 3 ? ', above your usual ' + Math.round(eb) : en <= eb - 3 ? ', below your usual ' + Math.round(eb) : ', close to your usual ' + Math.round(eb)) : '') + ' (it includes your sleep HRV)');
    parts = [[clamp(en, 0, 100), 1]];
  } else if (f && fb) { parts.push([clamp(75 + (f.hrv - fb) / fb * 120, 0, 100), 25]); why.push('HRV ' + f.hrv + ' vs your usual ' + fb); }
  if (!parts.length) return null;
  var sc = Math.round(parts.reduce(function (a, p) { return a + p[0] * p[1]; }, 0) / parts.reduce(function (a, p) { return a + p[1]; }, 0));
  var adv = sc >= 75 ? 'Good day for the gym or a longer walk.' : sc >= 55 ? 'Keep today\'s workout moderate: a brisk walk or yoga.' : 'Keep today easy: a gentle walk or pranayama, no gym. Sleep early.';
  return { score: sc, label: sc >= 75 ? 'Good' : sc >= 55 ? 'Fair' : 'Low', why: why, adv: adv, restBase: rb, src: en != null ? 'energy' : 'mix' };
}
function bodyKeys(p) { var n = +p, out = []; for (var i = n - 1; i >= 0; i--) out.push(addDays(today(), -i)); return out; }
function sd(a) { var m = avgOf(a); return m == null || a.length < 2 ? null : Math.sqrt(avgOf(a.map(function (x) { return (x - m) * (x - m); }))); }
function minOfDay(t) { var d = new Date(t), m = d.getHours() * 60 + d.getMinutes(); return m < 12 * 60 ? m + 1440 : m; } // bedtimes after midnight count as late
function clock(m) { m = Math.round(m) % 1440; var h = Math.floor(m / 60), mm = m % 60; return (h % 12 || 12) + ':' + pad(mm) + (h < 12 ? ' am' : ' pm'); }

/* food, tablets and yoga set against the night and morning that followed: only shown with 3+ days on each side */
function bodyLinks() {
  var keys = bodyKeys(60).slice(0, -1), L = [];
  var cmp = function (cause, eff, name, effName, unit, thr, goodIfLower, tone) {
    var yes = [], no = [];
    keys.forEach(function (k) { var c = cause(k); if (c == null) return; var e = eff(addDays(k, 1), k); if (e == null) return; (c ? yes : no).push(e); });
    if (yes.length < 3 || no.length < 3) return;
    var d = avgOf(yes) - avgOf(no); if (Math.abs(d) < thr) return;
    var bad = goodIfLower ? d > 0 : d < 0;
    L.push({ chip: name, good: !bad, tone: tone, txt: effName + ' <b style="color:' + (bad ? PAL.bad : PAL.ok) + '">' + (d > 0 ? '+' : '−') + Math.abs(Math.round(d)) + (unit || '') + '</b>', n: yes.length, d: Math.abs(d) / thr });
  };
  var A = function (k) { var a = dayA(k); return a && a.logged ? a : null; };
  cmp(function (k) { var a = A(k); return a && a.last != null ? a.last >= 22 * 60 : null; }, function (k1) { var s = sleepFor(k1); return s && !s.est ? s.score : null; }, 'Late dinner', 'Sleep score', '', 4, false);
  cmp(function (k) { var a = A(k); return a && a.last != null ? a.last >= 22 * 60 : null; }, function (k1) { return bh(k1).nightHr; }, 'Late dinner', 'Sleeping heart rate', '', 2, true);
  cmp(function (k) { var a = A(k); return a ? a.na > 2300 : null; }, function (k1) { var b = bpOn(k1, true); return b ? b.sys : null; }, 'Salty day', 'Next-morning BP', '', 3, true);
  cmp(function (k) { var a = A(k); return a ? a.na > 2300 : null; }, function (k1) { return bh(k1).rest; }, 'Salty day', 'Next-day resting heart rate', '', 2, true);
  var bpm = meds().filter(function (m) { return m.cls === 'bp' || m.cls === 'diuretic'; });
  if (bpm.length) cmp(function (k) { var ds = dosesFor(k).filter(function (d) { return bpm.indexOf(d.m) >= 0; }); return ds.length ? ds.some(function (d) { return d.st !== 'taken'; }) : null; }, function (k1) { return bh(k1).nightHr; }, 'Missed BP tablet', 'Sleeping heart rate that night', '', 2, true);
  cmp(function (k) { var a = A(k); return a ? !!a.prana : null; }, function (k1) { return bh(k1).deep; }, 'Pranayama / yoga', 'Deep sleep', ' min', 8, false);
  cmp(function (k) { var s = stepsFor(k); return s == null ? null : s >= 8000; }, function (k1) { return bh(k1).rest; }, '8k+ steps', 'Next-day resting heart rate', '', 2, true);
  cmp(function (k) { var a = A(k); return a ? a.kcal > a.bud * 1.15 : null; }, function (k1) { var s = sleepFor(k1); return s && !s.est ? s.score : null; }, 'Overate', 'Sleep score', '', 4, false);
  /* group by cause */
  var by = {}; L.forEach(function (x) { (by[x.chip] = by[x.chip] || []).push(x); });
  return Object.keys(by).map(function (c) { var xs = by[c]; return { chip: c, good: xs.every(function (x) { return x.good; }), txt: xs.map(function (x) { return x.txt; }).join(' and ') + ' after ' + (c === '8k+ steps' ? 'days with 8,000+ steps' : c === 'Missed BP tablet' ? 'a missed BP dose' : c === 'Pranayama / yoga' ? 'pranayama days' : c === 'Late dinner' ? 'dinner after 10 pm' : c === 'Salty day' ? 'days over 2,300 mg salt' : 'eating over budget') + ' (' + xs[0].n + ' days)', d: Math.max.apply(null, xs.map(function (x) { return x.d; })) }; })
    .sort(function (a, b) { return (a.good - b.good) || (b.d - a.d); });
}
function bodyComp() {
  var L = ((DB.health && DB.health.body) || []).filter(function (b) { return b.kg && (b.fat || b.fatMass) && Date.now() - b.t < 100 * 86400000; }).sort(function (a, b) { return a.t - b.t; });
  if (L.length < 2) return null;
  var a = L[0], b = L[L.length - 1], fm = function (x) { return x.fatMass || x.kg * x.fat / 100; }, mm = function (x) { return x.skmMass || x.muscle || null; };
  return { days: Math.round((b.t - a.t) / 86400000), kg: b.kg - a.kg, fat: fm(b) - fm(a), mus: mm(a) && mm(b) ? mm(b) - mm(a) : null, fatPct: b.fat, n: L.length };
}
function workouts(keys) {
  var t0 = fromKey(keys[0]).getTime(), mx = 220 - bodyAge(), W = Object.keys(DB.workHist).map(function (t) { return DB.workHist[t]; }).filter(function (e) { return e.start >= t0; });
  if (!W.length) return null;
  var z = [0, 0, 0, 0], rec = [], mins = 0;
  W.forEach(function (e) {
    (e.hrs || []).forEach(function (v) { if (!v) return; mins++; var p = v / mx; z[p < 0.6 ? 0 : p < 0.7 ? 1 : p < 0.8 ? 2 : 3]++; });
    if (e.hrEnd && e.hrAfter) rec.push(e.hrEnd - e.hrAfter);
  });
  return { n: W.length, z: z, mins: mins, rec: rec.length ? Math.round(avgOf(rec)) : null, kcal: W.reduce(function (a, e) { return a + (e.kcal || 0); }, 0) };
}
function officeSit(keys) {
  var runs = [], when = {};
  keys.forEach(function (k) {
    var d = fromKey(k).getDay(); if (d === 0 || d === 6) return;
    var h = hourlySteps(k); if (!h || h.reduce(function (a, x) { return a + x; }, 0) < 1500) return;
    var best = 0, bs = 0, cur0 = 0, cs = 9;
    for (var i = 9; i < 19; i++) { if (h[i] < 250) { if (!cur0) cs = i; cur0++; if (cur0 > best) { best = cur0; bs = cs; } } else cur0 = 0; }
    runs.push(best); if (best >= 2) { var key = bs + '-' + (bs + best); when[key] = (when[key] || 0) + 1; }
  });
  if (runs.length < 2) return null;
  var top = Object.keys(when).sort(function (a, b) { return when[b] - when[a]; })[0];
  return { days: runs.length, long: runs.filter(function (r) { return r >= 2; }).length, avg: avgOf(runs), max: Math.max.apply(null, runs), top: top };
}
ROUTES.body = function () {
  var keys = bodyKeys(BOD.p), K = keys.map(bh), rc = recovery(today()), C = 2 * Math.PI * 31;
  var h = '<div class="iswitch"><button data-act="go" data-to="ins">Score</button><button class="on">Body</button></div>';
  h += '<div class="iseg">' + [['7', 'Week'], ['30', 'Month'], ['90', '3 months'], ['365', 'Year']].map(function (p) { return '<button class="' + (BOD.p === p[0] ? 'on' : '') + '" data-act="bodP" data-p="' + p[0] + '">' + p[1] + '</button>'; }).join('') + '</div>';
  var noData = !Object.keys(DB.bodyHist).length && !DB.finger.length && !(DB.phone && DB.phone.on);
  if (noData) return h + '<section class="c"><p class="p">Connect Samsung Health (More → AI, Samsung Health and backup) or do a finger check to see your recovery, sleep and heart here.</p><button class="mbtn mt" data-act="fingerOpen">Finger check</button></section>';
  if (rc) h += '<section class="c"><div class="row sb"><div><span class="mk">RECOVERY THIS MORNING</span><div class="bgr" style="color:' + hscol(rc.score) + '">' + rc.label + ' · ' + rc.score + '</div></div><svg width="74" height="74" viewBox="0 0 74 74"><circle cx="37" cy="37" r="31" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="7"/><circle cx="37" cy="37" r="31" fill="none" stroke="' + hscol(rc.score) + '" stroke-width="7" stroke-linecap="round" stroke-dasharray="' + (C * rc.score / 100).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 37 37)"/></svg></div><p class="p">' + esc(rc.why.join(', ').replace(/^./, function (c) { return c.toUpperCase(); })) + '. ' + rc.adv + '</p>' + (rc.src === 'energy' || DB.finger.filter(function (f) { return dkey(new Date(f.t)) === today(); }).length ? '' : '<button class="lnk" data-act="fingerOpen">+ Add a finger check for HRV</button>') + '</section>';
  /* tiles */
  var rest = avgOf(K.map(function (x) { return x.rest; })), prevK = []; for (var i = 1; i <= +BOD.p; i++) prevK.push(bh(addDays(keys[0], -i)));
  var restP = avgOf(prevK.map(function (x) { return x.rest; }));
  var dips = K.map(function (x) { return x.nightHr && x.awakeHr ? (x.awakeHr - x.nightHr) / x.awakeHr * 100 : null; }), dip = avgOf(dips);
  var sl = keys.map(function (k) { return sleepFor(k); }).filter(Boolean), asl = avgOf(sl.map(function (s) { return s.asleep; })), debt = sl.reduce(function (a, s) { return a + Math.max(0, 420 - s.asleep); }, 0);
  var beds = sl.map(function (s) { return minOfDay(s.start); }), bedA = avgOf(beds), bedS = sd(beds);
  var tile = function (lab, val, unit, sub, col) { return '<div class="mtile st"><span class="mk">' + lab + '</span><b class="num">' + val + (unit ? '<small>' + unit + '</small>' : '') + '</b><em' + (col ? ' style="color:' + col + '"' : '') + '>' + sub + '</em></div>'; };
  h += '<div class="mtiles">' +
    tile('RESTING HR', rest ? Math.round(rest) : '—', 'bpm', rest && restP ? (Math.round(rest - restP) === 0 ? 'same as before' : (rest > restP ? '↑ ' : '↓ ') + Math.abs(Math.round(rest - restP)) + ' vs the period before') : rest ? 'calm waking minutes' : 'wear the watch', rest && restP ? (rest - restP >= 2 ? PAL.warn : rest - restP <= -2 ? PAL.ok : '') : '') +
    tile('NIGHT HR DROP', dip != null ? Math.round(dip) : '—', '%', dip == null ? 'needs watch at night' : dip >= 10 && dip <= 20 ? 'healthy (10–20%)' : dip < 10 ? 'small drop: aim for 10–20%' : 'large drop: fine', dip == null ? '' : dip >= 10 ? PAL.ok : PAL.warn) +
    tile('SLEEP', asl ? hmin(asl) : '—', '', asl ? 'average · ' + (BOD.p === '7' ? (debt >= 30 ? 'short by ' + hmin(debt) + ' this week' : 'no sleep debt this week') : sl.length + ' nights') : 'no nights yet', asl ? (asl >= 420 ? PAL.ok : asl >= 360 ? '' : PAL.warn) : '') +
    tile('BEDTIME', bedA ? clock(bedA).replace(/ (am|pm)/, '') : '—', bedA ? (Math.round(bedA) % 1440 < 720 ? 'am' : 'pm') : '', bedS != null ? 'varies ±' + Math.round(bedS) + ' min' : 'need 2+ nights', bedS != null ? (bedS <= 30 ? PAL.ok : bedS <= 60 ? PAL.warn : PAL.bad) : '') + '</div>';
  /* sleep stages */
  var st = { deep: 0, light: 0, rem: 0, awake: 0 }; K.forEach(function (x) { if (x.deep != null) { st.deep += x.deep; st.light += x.light; st.rem += x.rem; st.awake += x.awake; } });
  var tot = st.deep + st.light + st.rem + st.awake;
  if (tot > 0) {
    var pc = function (v) { return Math.round(v / tot * 100); }, dp = pc(st.deep);
    var early = [], late = []; bodyKeys(60).forEach(function (k) { var a = dayA(addDays(k, -1)), x = bh(k); if (!a || a.last == null || x.deep == null) return; (a.last <= 21 * 60 ? early : late).push(x.deep / Math.max(1, x.deep + x.light + x.rem) * 100); });
    h += '<section class="c"><span class="mk">SLEEP STAGES</span><div class="sbar"><i style="width:' + pc(st.deep) + '%;background:' + PAL.acc + '"></i><i style="width:' + pc(st.light) + '%;background:' + PAL.lite + '"></i><i style="width:' + pc(st.rem) + '%;background:' + PAL.rem + '"></i><i style="width:' + pc(st.awake) + '%;background:' + PAL.warn + '"></i></div>' +
      '<div class="mleg"><span><i style="background:' + PAL.acc + '"></i>Deep ' + pc(st.deep) + '%</span><span><i style="background:' + PAL.lite + '"></i>Light ' + pc(st.light) + '%</span><span><i style="background:' + PAL.rem + '"></i>REM ' + pc(st.rem) + '%</span><span><i style="background:' + PAL.warn + '"></i>Awake ' + pc(st.awake) + '%</span></div>' +
      '<p class="p mt6">' + (dp < 13 ? 'Deep sleep is low (healthy is 13–23%).' : dp > 23 ? 'Plenty of deep sleep.' : 'Deep sleep is in the healthy range.') + (early.length >= 3 && late.length >= 3 && avgOf(early) - avgOf(late) >= 2 ? ' Your deep sleep is ' + Math.round(avgOf(early) - avgOf(late)) + ' points higher after dinner by 9 pm.' : '') + (pc(st.awake) > 12 ? ' You spend a lot of the night awake.' : '') + '</p></section>';
  }
  /* night oxygen */
  var ox = K.map(function (x) { return x.spo2; }).filter(Boolean), flag = ox.filter(function (o) { return o.low >= 3 || o.min < 88; });
  if (ox.length) h += '<section class="c' + (flag.length >= 2 ? ' flag' : '') + '"><div class="row sb"><span class="mk">NIGHT OXYGEN</span>' + (flag.length >= 2 ? '<span class="chip w">WORTH A CHECK</span>' : '<span class="chip g">NORMAL</span>') + '</div><p class="p">' +
    (flag.length ? 'SpO₂ dipped below 90% on ' + flag.length + ' of ' + ox.length + ' nights, lowest ' + Math.min.apply(null, ox.map(function (o) { return o.min; })) + '%.' + (flag.length >= 2 ? ' Repeated dips at night can raise BP. Show this to your doctor if it keeps happening.' : '') : 'Average ' + Math.round(avgOf(ox.map(function (o) { return o.avg; }))) + '% across ' + ox.length + ' nights, no worrying dips.') + '</p></section>';
  /* skin temperature */
  var skn = keys.map(function (k) { return bh(k).skin; }), lastSk = skn.filter(Boolean).slice(-1)[0], skB = median(bodyKeys(30).slice(0, -1).map(function (k) { return bh(k).skin; }).filter(Boolean));
  if (lastSk && skB) { var dsk = lastSk - skB; h += '<section class="c' + (dsk >= 0.5 ? ' flag' : '') + '"><span class="mk">SKIN TEMPERATURE AT NIGHT</span><p class="p">' + (dsk >= 0.5 ? 'Last night was <b style="color:' + PAL.warn + '">' + dsk.toFixed(1) + '° warmer</b> than your usual. That often comes a day before a cold or fever, or after a heavy late meal or alcohol. Rest and drink water.' : 'Last night was ' + (dsk >= 0 ? '+' : '') + dsk.toFixed(1) + '° from your usual. Normal.') + '</p></section>'; }
  else if (DB.health && DB.health.errors && DB.health.errors.some(function (e) { return /skin/i.test(e); })) h += '<section class="c"><span class="mk">SKIN TEMPERATURE</span><p class="p">Allow Arogya to read skin temperature and floors in Samsung Health.</p><button class="mbtn sm mt" data-act="shConnect">Allow</button></section>';
  /* links */
  var LK = bodyLinks();
  h += '<section class="c"><span class="mk">HOW YOUR DAY SHOWS UP IN YOUR BODY</span>' + (LK.length ? LK.slice(0, 6).map(function (x) { return '<div class="link"><span class="chip ' + (x.good ? 'g' : 'r') + '">' + esc(x.chip) + '</span><span>' + x.txt + '</span></div>'; }).join('') + '<div class="l mt6">From the last 60 days. A link shows once there are 3+ days on each side.</div>' : '<p class="p">Links between your food, tablets, yoga and your sleep, heart rate and BP appear here once there are a few weeks of watch data next to your logs.</p>') + '</section>';
  /* body composition */
  var bc = bodyComp();
  if (bc) {
    var cc = function (v, goodDown) { return v == null ? 'var(--mute)' : Math.abs(v) < 0.2 ? 'var(--ink)' : (v < 0) === goodDown ? PAL.ok : PAL.warn; };
    h += '<section class="c"><span class="mk">BODY COMPOSITION · ' + bc.days + ' DAYS</span><div class="row sb mt"><div><span class="l">Weight</span><div class="num" style="font-size:19px;color:' + cc(bc.kg, true) + '">' + (bc.kg > 0 ? '+' : '') + n1(bc.kg) + '<small class="l"> kg</small></div></div><div><span class="l">Body fat</span><div class="num" style="font-size:19px;color:' + cc(bc.fat, true) + '">' + (bc.fat > 0 ? '+' : '') + n1(bc.fat) + '</div></div><div><span class="l">Muscle</span><div class="num" style="font-size:19px;color:' + cc(bc.mus, false) + '">' + (bc.mus == null ? '—' : (bc.mus > 0 ? '+' : '') + n1(bc.mus)) + '</div></div></div>' +
      '<p class="p">' + (bc.kg < -0.3 ? (bc.fat < 0 && (bc.mus == null || bc.mus > -0.3 * Math.abs(bc.kg)) ? 'Most of what you lost is fat. ' : 'Part of what you lost is muscle. ') : bc.kg > 0.3 ? 'Weight is up. ' : 'Weight is steady. ') + (bc.mus != null && bc.mus < -0.2 ? 'Muscle dipped: protein is ' + Math.round(periodA(bodyKeys(30)).p) + '% of your need on average. Add dal, paneer or chana to lunch and dinner, and 2 band sessions a week.' : bc.mus != null && bc.mus > 0.2 ? 'Muscle is up: your protein and strength work are paying off.' : '') + (bc.fatPct ? ' Body fat now ' + n1(bc.fatPct) + '%.' : '') + '</p></section>';
  }
  /* workouts */
  var wk = workouts(keys);
  if (wk && wk.mins) {
    var zt = wk.z.reduce(function (a, b) { return a + b; }, 0) || 1, zp = wk.z.map(function (v) { return Math.round(v / zt * 100); });
    h += '<section class="c"><span class="mk">WORKOUTS · HEART-RATE ZONES</span><div class="l">' + wk.n + ' workouts · ' + wk.mins + ' min with heart rate · ' + n0(wk.kcal) + ' kcal</div><div class="sbar" style="height:14px"><i style="width:' + zp[0] + '%;background:' + PAL.lite + '"></i><i style="width:' + zp[1] + '%;background:' + PAL.ok + '"></i><i style="width:' + zp[2] + '%;background:' + PAL.warn + '"></i><i style="width:' + zp[3] + '%;background:' + PAL.bad + '"></i></div>' +
      '<div class="mleg"><span><i style="background:' + PAL.lite + '"></i>Easy ' + zp[0] + '%</span><span><i style="background:' + PAL.ok + '"></i>Fat-burn ' + zp[1] + '%</span><span><i style="background:' + PAL.warn + '"></i>Cardio ' + zp[2] + '%</span><span><i style="background:' + PAL.bad + '"></i>Peak ' + zp[3] + '%</span></div>' +
      '<p class="p mt6">' + (zp[1] + zp[2] >= 50 ? 'Most of your workout time is in the zones that help BP and weight.' : 'Most workout time is easy effort. Walk a little faster, enough that talking gets harder, to help BP.') + (wk.rec != null ? ' Heart rate drops by ' + wk.rec + ' in the first minute after a workout' + (wk.rec >= 20 ? ': a sign of good fitness.' : wk.rec >= 12 ? ': normal.' : ': on the slow side; regular brisk walks improve it.') : '') + '</p></section>';
  }
  /* office */
  var of = officeSit(keys);
  if (of) h += '<section class="c"><span class="mk">AT THE OFFICE</span><p class="p">' + (of.long ? 'A stretch of 2+ hours sitting on <b>' + of.long + ' of ' + of.days + ' weekdays</b>' + (of.top ? ', most often ' + clock(+of.top.split('-')[0] * 60) + ' – ' + clock(+of.top.split('-')[1] * 60) : '') + '. Longest: ' + of.max + ' hours.' : 'No long sitting stretches on weekdays. Good.') + '</p>' + (DB.phone && DB.phone.on ? '<div class="l">' + (DB.phone.nudge !== false ? 'Arogya nudges you after an hour of sitting (weekdays, 10 am – 7 pm). <button class="lnk" data-act="go" data-to="nowatch">Change</button>' : 'Sitting nudges are off. <button class="lnk" data-act="go" data-to="nowatch">Turn on</button>') + '</div>' : '<button class="lnk" data-act="go" data-to="nowatch">Get a nudge after an hour of sitting</button>') + '</section>';
  /* finger HRV trend */
  if (DB.finger.length >= 2) h += fingerTrend();
  h += '<button class="qlbig mt" data-act="go" data-to="nowatch"><span class="qli">' + icon('watch', 22) + '</span><span class="f1"><b>Days without the watch</b><small>' + (DB.phone && DB.phone.on ? 'Phone steps on' : 'Phone steps off') + ' · ' + (DB.settings.phoneSleep ? 'phone sleep on' : 'phone sleep off') + '</small></span><span class="qlgo w">' + icon('chev', 20) + '</span></button>';
  return h;
};
TABOF.body = 'ins';
ACT.bodP = function (el) { BOD.p = el.getAttribute('data-p'); rerender(); };
ACT.shConnect = function () { native('healthConnect'); };

/* the Score / Body switch at the top of Insights */
(function () {
  var i0 = ROUTES.ins;
  ROUTES.ins = function () { return '<div class="iswitch"><button class="on">Score</button><button data-act="go" data-to="body">Body</button></div>' + i0().replace('<h1 class="big">Score breakdown</h1>', ''); };
})();

/* ================= settings: days without the watch ================= */
ROUTES.nowatch = function () {
  var P = DB.phone || {}, us = AND && AND.usageAllowed ? AND.usageAllowed() : false;
  var h = head('Days without the watch', 'Arogya fills in from your phone');
  var tg = function (act, on, t, s) { return '<button class="res" data-act="' + act + '"><span class="row g12"><span class="f1">' + t + '<small>' + s + '</small></span><span class="tgl' + (on ? ' on' : '') + '"><i></i></span></span></button>'; };
  h += '<section class="c">' +
    tg('nwSteps', P.on, 'Count steps with the phone', P.on ? n0(phoneStepsFor(today()) || 0) + ' phone steps today · Arogya uses whichever is higher, phone or watch' : 'Uses the phone\'s step sensor. Almost no battery.') +
    tg('nwSleep', DB.settings.phoneSleep && us, 'Guess sleep from the phone', DB.settings.phoneSleep && !us ? 'Needs Usage access: tap and allow Arogya' : 'When the screen stays off at night. You confirm it each morning.') +
    tg('nwNudge', P.on && P.nudge !== false, 'Nudge after an hour of sitting', 'Weekdays 10 am – 7 pm, uses phone steps') +
    tg('nwMode', DB.settings.noWatchMode !== false, 'Switch on by itself', 'When no heart rate comes from the watch for 3 hours') + '</section>';
  h += '<section class="c"><span class="mk">WHAT COMES FROM WHERE</span>' +
    '<div class="mrow">' + icon('steps', 18) + '<span><b>Steps</b>: phone sensor (when it\'s in your pocket)</span></div>' +
    '<div class="mrow">' + icon('heart', 18) + '<span><b>Heart rate, HRV, breathing</b>: <button class="lnk" data-act="fingerOpen">finger check</button>, 60 seconds</span></div>' +
    '<div class="mrow">' + icon('moon', 18) + '<span><b>Sleep</b>: screen-off time at night, confirmed by you (no deep/REM)</span></div>' +
    '<div class="mrow">' + icon('bp', 18) + '<span><b>BP, sugar, weight</b>: your Omron cuff, glucometer and scale</span></div></section>';
  return h;
};
TABOF.nowatch = 'home';
ACT.nwSteps = function () { if (!AND || !AND.phoneStepsOn) return toast('Works in the phone app'); var on = !(DB.phone && DB.phone.on); DB.phone.on = on; save(); native('phoneStepsOn', on); rerender(); };
ACT.nwSleep = function () {
  if (!AND || !AND.usageAllowed) return toast('Works in the phone app');
  if (DB.settings.phoneSleep && AND.usageAllowed()) { DB.settings.phoneSleep = false; save(); return rerender(); }
  DB.settings.phoneSleep = true; save(); SCR.at = 0;
  if (!AND.usageAllowed()) { toast('Find Arogya and allow Usage access', 3500); native('usageAsk'); }
  rerender();
};
ACT.nwNudge = function () { if (!DB.phone.on) return toast('Turn on phone steps first'); DB.phone.nudge = DB.phone.nudge === false; save(); native('sitNudge', DB.phone.nudge); rerender(); };
ACT.nwMode = function () { DB.settings.noWatchMode = DB.settings.noWatchMode === false; save(); rerender(); };

/* ================= Home and Quick log hooks ================= */
(function () {
  var h0 = ROUTES.home;
  ROUTES.home = function () {
    var h = h0(), add = '';
    if (noWatchToday()) add += '<button class="mnw" data-act="go" data-to="nowatch">' + icon('watch', 14) + ' No watch today · using your phone</button>';
    add += sleepConfirmCard();
    var rc = recovery(today()); if (rc && new Date().getHours() < 12) add += '<button class="c mrec" data-act="go" data-to="body"><span class="mk">BODY RECOVERY · LAST NIGHT</span><b style="color:' + hscol(rc.score) + '">' + rc.label + ' · ' + rc.score + '</b><small>' + (rc.src === 'energy' ? 'How rested your body is, from your watch: sleep, HRV and heart rate overnight.' : 'How rested your body is, from your sleep and heart rate overnight.') + ' ' + rc.adv + '</small></button>';
    if (!add) return h;
    /* the Midnight theme's home starts with .mhero, the Prakriti theme's with .pday: put the cards before whichever is there */
    var at = h.indexOf('<section class="mhero">'); if (at < 0) at = h.indexOf('<section class="pday">');
    return at < 0 ? h : h.slice(0, at) + add + h.slice(at);
  };
  var q0 = ACT.quickLog;
  ACT.quickLog = function () {
    q0();
    var g = document.querySelector('.qlg'); if (g) g.insertAdjacentHTML('beforeend', '<button data-act="fingerOpen">' + icon('heart', 26) + '<span>Finger check</span></button>');
  };
})();
if (AND && AND.phoneSteps) { try { window.onPhoneSteps(AND.phoneSteps()); } catch (e) { } }
