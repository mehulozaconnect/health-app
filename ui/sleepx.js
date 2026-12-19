/* Sleep, night by night: performance (hours vs need), consistency, efficiency, night heart rate,
   the night itself (heart rate + stages vs your typical range) and the week (performance, hours vs need, what helps). */
'use strict';
ROUTES.sleeplog = ROUTES.sleep; TABOF.sleeplog = TABOF.sleep || 'home';

function slRaw(s) { if (!s || !DB.health || !DB.health.sleep) return null; return DB.health.sleep.filter(function (r) { return Math.abs(r.start - s.start) < 120000; })[0] || null; }
function slBase() { return +DB.settings.sleepNeed || 450; }
function slPrev(k, n) { var o = []; for (var i = 1; i <= n; i++) { var kk = addDays(k, -i), s = sleepFor(kk); if (s) o.push({ k: kk, s: s }); } return o; }
/* how much sleep you needed: your base, plus half of the recent shortfall, plus a little after an active day */
function slNeed(k) {
  var base = slBase(), prev = slPrev(k, 3), debt = prev.length ? prev.reduce(function (a, p) { return a + Math.max(0, base - p.s.asleep); }, 0) / prev.length : 0;
  var y = addDays(k, -1), st = stepsFor(y) || 0, A = dayA(y), act = (st >= 10000 ? 10 : 0) + (A && A.actMin >= 30 ? 10 : 0);
  return { min: Math.round(base + Math.min(60, debt * 0.5) + act), base: base, debt: Math.round(Math.min(60, debt * 0.5)), act: act };
}
function slPerf(k) { var s = sleepFor(k); if (!s) return null; return Math.min(100, Math.round(s.asleep / slNeed(k).min * 100)); }
function slClockBed(t) { var d = new Date(t), m = d.getHours() * 60 + d.getMinutes(); return m < 720 ? m + 1440 : m; }
function slClock(t) { var d = new Date(t); return d.getHours() * 60 + d.getMinutes(); }
function slConsist(k) {
  var s = sleepFor(k), p = slPrev(k, 4); if (!s || p.length < 2) return null;
  var bb = avgOf(p.map(function (x) { return slClockBed(x.s.start); })), ww = avgOf(p.map(function (x) { return slClock(x.s.end); }));
  var dev = (Math.abs(slClockBed(s.start) - bb) + Math.abs(slClock(s.end) - ww)) / 2;
  return { pct: clamp(Math.round(100 - dev * 0.6), 0, 100), bed: bb, wake: ww, dBed: Math.round(slClockBed(s.start) - bb) };
}
function slNightHr(k) {
  var s = sleepFor(k), r = slRaw(s), v = (r && r.hrAvg) || bh(k).nightHr; if (!v) return null;
  var base = median(slPrev(k, 30).map(function (p) { var rr = slRaw(p.s); return (rr && rr.hrAvg) || bh(p.k).nightHr; }).filter(Boolean));
  return { v: v, base: base ? Math.round(base) : null, min: (r && r.hrMin) || bh(k).nightMin, minT: r && r.hrMinT, hrs: r && r.hrs5 };
}
function slRate(p) { return p == null ? null : p >= 85 ? 'opt' : p >= 70 ? 'suf' : 'poor'; }
function slRow(lab, val, rate) {
  var c = { opt: PAL.ok, suf: 'var(--mute)', poor: PAL.warn }[rate] || 'var(--track)', n = { opt: 3, suf: 2, poor: 1 }[rate] || 0;
  return '<div class="slrow"><span class="f">' + lab + '</span><span class="sg">' + [0, 1, 2].map(function (i) { return '<i' + (i < n ? ' style="background:' + c + '"' : '') + '></i>'; }).join('') + '</span><b class="num">' + val + '</b></div>';
}
function pctile(a, q) { var b = a.slice().sort(function (x, y) { return x - y; }); if (!b.length) return null; var i = (b.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return b[lo] + (b[hi] - b[lo]) * (i - lo); }
function slTip(k, s, need, cons, nh) {
  var short = need.min - s.asleep, bits = [];
  var y = dayA(addDays(k, -1));
  if (y && y.last != null && y.last >= 22 * 60) bits.push('dinner at ' + clock(y.last));
  if (cons && cons.dBed >= 30) bits.push('a bedtime ' + cons.dBed + ' minutes later than usual');
  if (s.m && s.m.awake >= 45) bits.push(Math.round(s.m.awake) + ' minutes awake in the night');
  if (nh && nh.base && nh.v - nh.base >= 4) bits.push('a heart rate ' + Math.round(nh.v - nh.base) + ' higher than usual at night' + (y && y.na > 2300 ? ' after a salty day' : ''));
  var wake = cons ? cons.wake : slClock(s.end), tonight = slNeed(addDays(k, 1)).min, bed = Math.round((wake - tonight - 15) / 15) * 15;
  var bedTxt = clock((bed + 1440) % 1440);
  if (short <= 15) return 'You slept <b>' + hmin(s.asleep) + '</b> and met your need of ' + hmin(need.min) + '. Keep bedtime around <b>' + bedTxt + '</b>.';
  return 'You slept <b>' + hmin(s.asleep) + '</b> of the <b>' + hmin(need.min) + '</b> you needed' + (bits.length ? ': ' + bits.slice(0, 2).join(' and ') + ' cost you' : '') + '. In bed by <b>' + bedTxt + '</b> tonight covers your need.';
}
ROUTES.sleep = function (arg) {
  var k = arg && /^\d{4}-\d\d-\d\d$/.test(arg) ? arg : today(), s = sleepFor(k), isT = k === today();
  var h = '<div class="mdate" style="margin:4px auto 10px"><button data-act="go" data-to="sleep/' + addDays(k, -1) + '">‹</button><span>' + (isT ? 'LAST NIGHT' : niceDate(k).toUpperCase()) + '</span><button data-act="go" data-to="sleep/' + addDays(k, 1) + '"' + (isT ? ' disabled' : '') + '>›</button></div>';
  if (!s) return h + '<section class="c"><p class="p">No sleep recorded for this night.' + (DB.settings.phoneSleep ? '' : ' Wear the watch to bed, or turn on phone sleep in Insights → Body → Days without the watch.') + '</p><button class="mbtn mt" data-act="logSleep" data-k="' + k + '">Log sleep</button></section>' + slWeek(k);
  var need = slNeed(k), perf = slPerf(k), cons = slConsist(k), eff = Math.round(s.asleep / Math.max(1, s.total) * 100), nh = slNightHr(k), C = 2 * Math.PI * 106;
  var pc = perf >= 85 ? PAL.ok : perf >= 70 ? PAL.acc : PAL.warn;
  h += '<div class="slring"><svg viewBox="0 0 240 240"><circle cx="120" cy="120" r="106" fill="none" stroke="var(--track)" stroke-width="14"/><circle cx="120" cy="120" r="106" fill="none" stroke="' + pc + '" stroke-width="14" stroke-linecap="round" stroke-dasharray="' + (C * perf / 100).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 120 120)"/></svg><div><b class="num">' + perf + '<small>%</small></b><span>SLEEP PERFORMANCE</span></div></div>';
  h += '<section class="c">' + slRow('HOURS VS. NEEDED', perf + '%', slRate(perf)) +
    (cons ? slRow('SLEEP CONSISTENCY', cons.pct + '%', slRate(cons.pct)) : '') +
    (s.est ? '' : slRow('SLEEP EFFICIENCY', eff + '%', eff >= 90 ? 'opt' : eff >= 80 ? 'suf' : 'poor')) +
    (nh ? slRow('NIGHT HEART RATE', nh.v, !nh.base ? null : nh.v <= nh.base + 1 ? 'opt' : nh.v <= nh.base + 4 ? 'suf' : 'poor') : '') +
    '<div class="slleg"><span><i style="background:' + PAL.warn + '"></i>Poor</span><span><i style="background:var(--mute)"></i>Sufficient</span><span><i style="background:' + PAL.ok + '"></i>Optimal</span></div></section>';
  h += '<section class="c slins"><p class="p" style="margin:0">' + slTip(k, s, need, cons, nh) + '</p></section>';
  /* the night itself */
  var prev = slPrev(k, 30), usual = prev.length >= 3 ? avgOf(prev.map(function (p) { return p.s.asleep; })) : null, du = usual ? s.asleep - usual : null;
  h += '<div class="msec"><span class="mh2">' + (isT ? 'Last night\'s sleep' : 'Sleep on ' + niceDate(k)) + '</span><small>' + (s.est ? 'From your phone: no stages or heart rate' : 'Compared with your previous ' + prev.length + ' nights') + '</small></div>';
  h += '<section class="c"><div class="row sb"><span class="mk">HOURS OF SLEEP</span><span class="mk">' + hm(s.start) + ' – ' + hm(s.end) + '</span></div><div class="slbig num">' + Math.floor(s.asleep / 60) + ':' + pad(Math.round(s.asleep % 60)) + (du != null && Math.abs(du) >= 5 ? '<small style="color:' + (du < 0 ? PAL.warn : PAL.ok) + '">' + (du < 0 ? '▾ ' : '▴ ') + Math.floor(Math.abs(du) / 60) + ':' + pad(Math.round(Math.abs(du) % 60)) + (du < 0 ? ' below' : ' above') + ' usual</small>' : '') + '</div>';
  if (nh && nh.hrs && nh.hrs.filter(Boolean).length > 4) {
    var v = nh.hrs, vv = v.filter(Boolean), lo = Math.min.apply(null, vv) - 4, hi = Math.max.apply(null, vv) + 4, n = v.length;
    var pts = []; v.forEach(function (x, i) { if (x) pts.push((22 + i / Math.max(1, n - 1) * 330).toFixed(1) + ',' + (8 + (hi - x) / (hi - lo) * 104).toFixed(1)); });
    h += '<svg viewBox="0 0 358 120" style="width:100%;height:120px;margin-top:8px"><text x="0" y="14" class="sltl" style="text-anchor:start;fill:var(--mute)">' + Math.round(hi) + '</text><text x="0" y="114" class="sltl" style="text-anchor:start;fill:var(--mute)">' + Math.round(lo) + '</text><polyline points="' + pts.join(' ') + '" fill="none" stroke="' + PAL.bad + '" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  }
  if ((s.stages || []).length) {
    var lv = { awake: 0, rem: 1, light: 2, deep: 3 }, sc = { awake: PAL.warn, rem: PAL.rem, light: PAL.lite, deep: PAL.acc }, T = s.end - s.start;
    h += '<svg viewBox="0 0 358 80" style="width:100%;height:76px">' + s.stages.map(function (g) { var t = STG[g.type] || 'light'; return '<rect x="' + (22 + (g.s - s.start) / T * 330).toFixed(1) + '" y="' + (4 + lv[t] * 18) + '" width="' + Math.max(1.5, (g.e - g.s) / T * 330).toFixed(1) + '" height="14" rx="3" fill="' + sc[t] + '"/>'; }).join('') + '</svg>';
  }
  h += '<div class="slax"><span>' + hm(s.start) + '</span>' + (nh && nh.min ? '<span>Heart rate lowest ' + nh.min + (nh.minT ? ' at ' + hm(nh.minT) : '') + '</span>' : '<span></span>') + '<span>' + hm(s.end) + '</span></div></section>';
  if (!s.est && s.staged) {
    var hist = bodyKeys(31).slice(0, -1).map(bh).filter(function (x) { return x.deep != null; }), names = [['awake', 'AWAKE', PAL.warn], ['light', 'LIGHT', PAL.lite], ['deep', 'DEEP', PAL.acc], ['rem', 'REM', PAL.rem]];
    h += '<section class="c"><div class="row sb"><span class="mk">' + (hist.length >= 5 ? '▒ YOUR TYPICAL RANGE' : 'STAGES') + '</span><span class="mk">IN BED ' + Math.floor(s.total / 60) + ':' + pad(Math.round(s.total % 60)) + '</span></div>' +
      names.map(function (nm) {
        var mins = s.m[nm[0]], p = Math.round(mins / s.staged * 100), rg = '';
        if (hist.length >= 5) { var ps = hist.map(function (x) { var t = x.deep + x.light + x.rem + x.awake; return t ? x[nm[0]] / t * 100 : null; }).filter(function (x) { return x != null; }), a = pctile(ps, 0.25), b = pctile(ps, 0.75); rg = '<s style="left:' + a.toFixed(1) + '%;width:' + Math.max(1, b - a).toFixed(1) + '%"></s>'; }
        return '<div class="slst"><div class="row sb"><span><b>' + nm[1] + '</b><em style="color:' + nm[2] + '">' + p + '%</em></span><span class="num">' + Math.floor(mins / 60) + ':' + pad(Math.round(mins % 60)) + '</span></div><div class="sltrk"><i style="width:' + p + '%;background:' + nm[2] + '"></i>' + rg + '</div></div>';
      }).join('');
    var rest = s.m.deep + s.m.rem, rh = hist.map(function (x) { return x.deep + x.rem; }), rmed = rh.length >= 5 ? median(rh) : null;
    h += '<div class="row sb" style="margin-top:8px;padding-top:12px;border-top:1px solid var(--line)"><b style="font-size:12px;letter-spacing:.1em">RESTORATIVE (DEEP + REM)</b><span class="num" style="color:' + (rmed == null ? 'inherit' : rest >= rmed ? PAL.ok : PAL.warn) + '">' + Math.floor(rest / 60) + ':' + pad(Math.round(rest % 60)) + (rmed == null ? '' : rest >= rmed ? ' ▴' : ' ▾') + '</span></div></section>';
  }
  h += slWeek(k);
  h += '<section class="c"><div class="row sb"><span><span class="mk">YOUR SLEEP NEED</span><div class="mh2">' + hmin(need.min) + ' last night</div></span><button class="mbtn sm ghost" data-act="slNeedSet">Base ' + hmin(slBase()) + '</button></div><p class="p mt6">Your base of ' + hmin(need.base) + (need.debt ? ', plus ' + need.debt + ' min to catch up on short nights' : '') + (need.act ? ', plus ' + need.act + ' min after an active day' : '') + '.</p></section>';
  h += '<div class="row g10" style="justify-content:center;flex-wrap:wrap"><button class="lnk" data-act="logSleep" data-k="' + k + '">Log or correct this night</button><button class="lnk" data-act="go" data-to="sleeplog/' + k + '">Sleep history and score details</button></div>';
  return h;
};
TABOF.sleep = 'home';
function slWeek(k) {
  var ks = []; for (var i = 6; i >= 0; i--) ks.push(addDays(k, -i));
  var P = ks.map(slPerf), S = ks.map(function (x) { var s = sleepFor(x); return s ? s.asleep : null; }), N = ks.map(function (x) { return slNeed(x).min; });
  if (P.filter(function (x) { return x != null; }).length < 2) return '';
  var h = '<section class="c"><span class="mk">SLEEP PERFORMANCE · 7 NIGHTS</span><div class="slweek">' + ks.map(function (x, i) { var p = P[i]; return '<button class="' + (x === k ? 'on' : '') + '" data-act="go" data-to="sleep/' + x + '"><small>' + (p == null ? '—' : p + '%') + '</small><i style="height:' + (p == null ? 4 : Math.max(6, p * 1.2)) + 'px;background:' + (p == null ? 'var(--track)' : p >= 85 ? PAL.ok : p >= 70 ? PAL.acc : PAL.warn) + '"></i><span>' + DOW[fromKey(x).getDay()].slice(0, 3) + '</span></button>'; }).join('') + '</div></section>';
  var all = S.concat(N).filter(function (x) { return x != null; }), lo = Math.min.apply(null, all) - 30, hi = Math.max.apply(null, all) + 30;
  var X = function (i) { return 24 + i * 52; }, Y = function (m) { return 14 + (hi - m) / (hi - lo) * 120; };
  var line = function (arr, col, above) { var pts = [], dots = ''; arr.forEach(function (m, i) { if (m == null) return; pts.push(X(i) + ',' + Y(m).toFixed(1)); dots += '<circle cx="' + X(i) + '" cy="' + Y(m).toFixed(1) + '" r="4" fill="var(--card)" stroke="' + col + '" stroke-width="2"/><text x="' + X(i) + '" y="' + (Y(m) + (above ? -9 : 17)).toFixed(1) + '" class="sltl" style="fill:' + col + '">' + Math.floor(m / 60) + ':' + pad(Math.round(m % 60)) + '</text>'; }); return '<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + col + '" stroke-width="2"/>' + dots; };
  var short = ks.reduce(function (a, x, i) { return a + (S[i] != null ? Math.max(0, N[i] - S[i]) : 0); }, 0);
  h += '<section class="c"><span class="mk">HOURS VS. NEEDED</span><div class="slleg"><span><i style="background:' + PAL.acc + '"></i>Slept</span><span><i style="background:' + PAL.ok + '"></i>Needed</span></div><svg viewBox="0 0 358 160" style="width:100%;height:165px;margin-top:4px">' + line(N, PAL.ok, true) + line(S, PAL.acc, false) + '</svg><div class="slax" style="padding:0 10px">' + ks.map(function (x) { return '<span>' + DOW[fromKey(x).getDay()].slice(0, 3) + '</span>'; }).join('') + '</div>' +
    '<p class="p mt">' + (short >= 30 ? 'You\'re <b>' + hmin(short) + ' short</b> over these 7 nights.' : 'You covered your need on these nights.') + ' Need goes up after short nights and active days.</p></section>';
  h += slHelps();
  return h;
}
/* what helps your sleep: your own last 60 nights, only shown with 3+ nights on each side */
function slHelps() {
  var ks = bodyKeys(60), L = [];
  var cmp = function (cause, eff, label, unit, thr) {
    var yes = [], no = [];
    ks.forEach(function (k) { var c = cause(k); if (c == null) return; var e = eff(k); if (e == null) return; (c ? yes : no).push(e); });
    if (yes.length < 3 || no.length < 3) return;
    var d = avgOf(yes) - avgOf(no); if (Math.abs(d) < thr) return;
    L.push('<p>• ' + label + ': <b style="color:' + (d > 0 ? PAL.ok : PAL.bad) + '">' + (d > 0 ? '+' : '−') + Math.abs(Math.round(d)) + unit + '</b></p>');
  };
  var yA = function (k) { var a = dayA(addDays(k, -1)); return a && a.logged ? a : null; };
  cmp(function (k) { var a = yA(k); return a && a.last != null ? (a.last <= 21 * 60 ? true : a.last >= 22 * 60 ? false : null) : null; }, slPerf, 'Dinner by 9 pm (vs after 10 pm), sleep performance', '%', 3);
  cmp(function (k) { var a = yA(k); return a ? !!a.prana : null; }, function (k) { var x = bh(k); return x.deep != null ? x.deep : null; }, 'Pranayama that day, deep sleep', ' min', 6);
  cmp(function (k) { var s = sleepFor(k); return s ? slClockBed(s.start) < 1440 : null; }, slPerf, 'In bed before midnight, sleep performance', '%', 3);
  cmp(function (k) { var st = stepsFor(addDays(k, -1)); return st == null ? null : st >= 8000; }, slPerf, '8,000+ steps that day, sleep performance', '%', 3);
  cmp(function (k) { var a = yA(k); return a ? a.na <= 2300 : null; }, function (k) { var n = slNightHr(k); return n ? -n.v : null; }, 'Salt under 2,300 mg, night heart rate lower by', '', 2);
  return '<section class="c slhelp"><span class="mk">WHAT HELPS YOUR SLEEP</span>' + (L.length ? L.join('') + '<div class="l mt6">From your last 60 nights.</div>' : '<p class="p">After a few weeks of nights next to your food and yoga logs, Arogya shows what helps you sleep better.</p>') + '</section>';
}
ACT.slNeedSet = function () {
  var opts = []; for (var m = 390; m <= 540; m += 15) opts.push(m);
  sheet('<h2>Your base sleep need</h2><p class="p">Most adults need 7–9 hours. Arogya adds time after short nights and active days.</p><div class="qlg" style="grid-template-columns:repeat(3,1fr)">' + opts.map(function (m) { return '<button data-act="slNeedPick" data-m="' + m + '"' + (m === slBase() ? ' style="outline:2px solid var(--g)"' : '') + '><span>' + hmin(m) + '</span></button>'; }).join('') + '</div>');
};
ACT.slNeedPick = function (el) { DB.settings.sleepNeed = +el.getAttribute('data-m'); save(); sheet(null); rerender(); };
