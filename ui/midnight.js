/* Midnight: dark navy look (now the default), a 5-button bar with a raised +, a quick-log sheet,
   a new Home (score orb, today's insight, today's food, calories gauge, medicines, body signals, score calendar)
   and a score breakdown in Insights (pulling it down / holding steady, medicines analysis). */
'use strict';
THEMES.unshift(['midnight', 'Midnight', 'Dark navy with glowing scores', 1, '#0B0F1C', '#3A63FF', PAL.ok, 'new', 1]);
(function () { var o = themeOf; themeOf = function () { if (!DB.settings.themeV4) { DB.settings.themeV4 = 1; DB.settings.themeV3 = 1; DB.settings.theme = 'midnight'; DB.settings.themeRotate = false; } return o(); }; })();
IC.plus2 = '<path d="M12 5v14M5 12h14"/>';
NAV.length = 0;
[['home', 'Home', 'home'], ['food', 'Food', 'food'], ['+', '', ''], ['ex', 'Exercise', 'dumb'], ['ins', 'Insights', 'chart']].forEach(function (n) { NAV.push(n); });
/* screens that used to have their own tab keep the bar, with Home lit */
Object.keys(TABOF).forEach(function (k) { if (['vitals', 'coach', 'more'].indexOf(TABOF[k]) >= 0) TABOF[k] = 'home'; });
['vitals', 'coach', 'more', 'meds', 'med', 'bp', 'sugar', 'weight', 'settings', 'rewards', 'hp', 'yoga'].forEach(function (k) { if (ROUTES[k] && !TABOF[k]) TABOF[k] = 'home'; });
(function () {
  var r0 = render;
  render = function () {
    r0();
    var nav = document.getElementById('nav'), tab = TABOF[cur.name];
    nav.className = 'n5';
    nav.innerHTML = NAV.map(function (n) { return n[0] === '+' ? '<button class="nplus" data-act="quickLog" aria-label="Quick log">' + icon('plus2', 30) + '</button>' : '<a href="#' + n[0] + '" class="ni' + (tab === n[0] ? ' on' : '') + '">' + icon(n[2]) + n[1] + '</a>'; }).join('');
  };
})();

/* ---------- quick log (the + button) ---------- */
ACT.quickLog = function () {
  var g = [['drop', 'Water', 'qWater'], ['bp', 'BP', 'logBp'], ['pulse', 'Sugar', 'logSugar'], ['scale', 'Weight', 'qWeight'], ['moon', 'Sleep', 'logSleep'], ['steps', 'Activity', 'logAct'], ['pill', 'Medicine', 'qMeds'], ['yoga', 'Pranayama', 'qPrana']];
  sheet('<div class="qlh">Quick log</div>' +
    '<button class="qlbig" data-act="qlGo" data-a="qFood"><span class="qli">' + icon('food', 24) + '</span><span class="f1"><b>Add meal</b><small>Search, photo or screenshot</small></span><span class="qlgo">' + icon('plus2', 22) + '</span></button>' +
    '<button class="qlbig ins" data-act="qlTo" data-to="ins"><span class="qli">' + icon('chart', 24) + '</span><span class="f1"><b>Score breakdown</b><small>Where you stand today</small></span><span class="qlgo w">' + icon('chev', 22) + '</span></button>' +
    '<div class="mk mt">TRACK YOUR DAY</div><div class="qlg">' + g.map(function (x) { return '<button data-act="qlGo" data-a="' + x[2] + '">' + icon(x[0], 26) + '<span>' + x[1] + '</span></button>'; }).join('') + '</div>' +
    '<button class="qlbig" data-act="qlTo" data-to="medEdit/new"><span class="qli">' + icon('pill', 22) + '</span><span class="f1"><b>Add a new medicine</b><small>Name, dose, times and reminders</small></span><span class="qlgo">' + icon('plus2', 20) + '</span></button>' +
    '<button class="btn big qlstart" data-act="qlTo" data-to="ex">START A WORKOUT</button>');
};
ACT.qPrana = function () { go('exy'); };
ACT.qlGo = function (el) { var a = el.getAttribute('data-a'); sheet(null); setTimeout(function () { ACT[a](el); }, 30); };
ACT.qlTo = function (el) { sheet(null); go(el.getAttribute('data-to')); };

/* ---------- Home ---------- */
var HK = null, HMEAL = null, HCAL = { m: 'score', ym: null };
/* today before 2 pm: the day has barely started, so its score is shown as "in progress" (grey, no verdict, no comparison with a finished day) */
function dayEarly(k) { return k === today() && new Date().getHours() < 14; }
function hscol(s) { return s == null ? 'var(--mute)' : s >= 70 ? PAL.ok : s >= 55 ? PAL.warn : PAL.bad; }
function hmin(m) { return Math.floor(m / 60) + 'h ' + pad(Math.round(m % 60)) + 'm'; }
/* merged() is newest first: the latest reading of the day by default, the morning one with first=true */
function bpOn(k, first) { var r = merged('bp').filter(function (x) { return dkey(new Date(x.t)) === k; }); return r.length ? (first ? r[r.length - 1] : r[0]) : null; }
function sparkLine(vals, col) {
  var v = vals.filter(function (x) { return x != null; }); if (v.length < 2) return '';
  var mn = Math.min.apply(null, v), mx = Math.max.apply(null, v), rg = mx - mn || 1, n = vals.length, pts = [];
  vals.forEach(function (x, i) { if (x != null) pts.push((i / Math.max(1, n - 1) * 66 + 2).toFixed(1) + ',' + (26 - (x - mn) / rg * 22).toFixed(1)); });
  return '<svg viewBox="0 0 70 30" class="bsp" aria-hidden="true"><polyline points="' + pts.join(' ') + '" fill="none" stroke="' + col + '" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}
ROUTES.home = function () {
  var k = HK && HK <= today() ? HK : today(), isT = k === today(), A = dayA(k), hr0 = new Date().getHours();
  var first = DB.profile.name ? esc(DB.profile.name.split(' ')[0]) : 'there';
  var h = '<header class="mhd"><button class="mhi" data-act="go" data-to="more"><small>Good ' + (hr0 < 12 ? 'morning' : hr0 < 17 ? 'afternoon' : 'evening') + ',</small><b>' + first + ' ' + icon('chev', 18) + '</b></button><div class="row g10"><button class="mic" data-act="go" data-to="vitals" aria-label="Vitals">' + icon('pulse', 20) + '</button><button class="mic" data-act="go" data-to="meds" aria-label="Medicines">' + icon('pill', 20) + '</button></div></header>';
  h += '<div class="msync">' + liveChip() + '</div>';
  h += '<div class="mdate"><button data-act="hDay" data-d="-1" aria-label="Previous day">‹</button><span>' + (isT ? 'TODAY' : niceDate(k).toUpperCase()) + '</span><button data-act="hDay" data-d="1" aria-label="Next day"' + (isT ? ' disabled' : '') + '>›</button></div>';
  /* the orb */
  var bp = bpOn(k) || (isT ? merged('bp')[0] : null), sl = sleepFor(k), C = 2 * Math.PI * 65, pct = (A.score || 0) / 100;
  var q = function (pos, lab, to, val, col, sub) { return '<button class="mq ' + pos + '" data-act="go" data-to="' + to + '"><span class="mk">' + lab + ' ›</span><b class="num" style="color:' + col + '">' + val + '</b><small>' + sub + '</small></button>'; };
  h += (typeof praHero === 'function' && themeOf()[0] === 'prakriti') ? praHero(A, bp, sl, k, isT) : '<section class="mhero"><div class="mlogo">AROGYA</div>' +
    q('tl', 'FOOD', 'food', A.food == null ? '—' : A.food, hscol(A.food), A.n ? n0(A.kcal) + ' kcal' : 'not logged') +
    q('tr', 'SLEEP', 'sleep', A.sleep == null ? '—' : A.sleep, hscol(A.sleep), sl && (sl.asleep || sl.min) ? hmin(sl.asleep || sl.min) : 'no data') +
    q('bl', 'MOVE', 'yoga', A.move == null ? '—' : A.move, hscol(A.move), A.actMin + ' min' + (A.steps ? ' · ' + n0(A.steps) + ' steps' : '')) +
    q('br', 'BP', 'bp', bp ? bp.sys + '/' + bp.dia : '—', bp ? (bp.sys < 130 && bp.dia < 85 ? PAL.ok : bp.sys < 140 ? PAL.warn : PAL.bad) : 'var(--mute)', bp ? (dkey(new Date(bp.t)) === k ? hm(bp.t) : ago(bp.t)) : 'log a reading') +
    '<button class="morb" data-act="go" data-to="ins" aria-label="Score breakdown"><svg viewBox="0 0 140 140"><circle cx="70" cy="70" r="65" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="5"/><circle cx="70" cy="70" r="65" fill="none" stroke="' + (dayEarly(k) ? 'var(--mute)' : hscol(A.score)) + '" stroke-width="5" stroke-linecap="round" stroke-dasharray="' + (C * pct).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 70 70)"/></svg><b class="num">' + (A.score == null ? '—' : A.score) + '</b></button></section>';
  /* today's insight */
  if (isT) {
    var R7 = periodA(periodDays('7')), F = focusFor(R7, drags(R7)); todayCard(F); var T = todayCard.last || { good: [], bad: [], next: '' };
    var txt = (T.bad[0] ? 'Watch: ' + lc1(T.bad[0]) + '. ' : '') + (T.good[0] ? 'Going well: ' + lc1(T.good[0]) + '. ' : '') + (T.next ? 'Next: ' + T.next : '');
    if (!txt.trim()) txt = 'Log breakfast and a glass of water to get your day started.';
    h += '<button class="c mins" data-act="go" data-to="coach"><span class="mk">TODAY\'S INSIGHT</span><p>' + txt.replace(/<[^>]+>/g, '') + '</p><small>Tap for your coach ›</small></button>';
  }
  /* today's food */
  var d = dayIf(k) || {}, mm = HMEAL || (isT ? mealFor() : 'breakfast');
  var tabs = MEALS.filter(function (m) { return ['breakfast', 'lunch', 'evening', 'dinner'].indexOf(m[0]) >= 0 || ((d.meals || {})[m[0]] || []).length; });
  if (!tabs.some(function (m) { return m[0] === mm; })) mm = tabs[0][0];
  var its = ((d.meals || {})[mm] || []);
  h += '<section class="c"><div class="row sb"><span class="mk">' + (isT ? 'TODAY\'S' : niceDate(k).toUpperCase() + ' ·') + ' FOOD</span><button class="mbtn sm" data-act="go" data-to="add/' + mm + '">' + icon('plus2', 16) + ' Log meal</button></div>' +
    '<div class="mtabs">' + tabs.map(function (m) { var n = ((d.meals || {})[m[0]] || []).length; return '<button class="' + (m[0] === mm ? 'on' : '') + '" data-act="hMeal" data-m="' + m[0] + '">' + m[1].replace(' snack', '') + (n ? ' ·' + n : '') + '</button>'; }).join('') + '</div>' +
    (its.length ? its.map(function (it) { return '<button class="mfi" data-act="go" data-to="food">' + dishPic(it.n, 44) + '<span class="f1"><b>' + esc(it.n) + '</b><small>' + esc((it.q || 1) + ' ' + (it.u || '')) + (it.t ? ' · ' + hm(it.t) : '') + ' · ' + n0(iv(it, 'k')) + ' kcal</small></span></button>'; }).join('') : '<p class="l mt6">Nothing logged for ' + MEALS.filter(function (m) { return m[0] === mm; })[0][1].toLowerCase() + ' yet.</p>') + '</section>';
  /* calories gauge */
  var b = budgetFor(k), t = dayTotals(k), tg = macroTargets(), bud = A.bud, f = clamp(t.kcal / Math.max(1, bud), 0, 1), arcL = Math.PI * 120;
  var mc = function (lab, v, tv, col) { var p = Math.round(v / Math.max(1, tv) * 100); return '<div><span>' + lab + ' <em style="color:' + col + '">' + p + '%</em></span><i><i style="width:' + Math.min(100, p) + '%;background:' + col + '"></i></i></div>'; };
  h += '<section class="c" data-act="go" data-to="food"><span class="mk">CALORIES</span><div class="l">' + ({ lose: 'Lose weight', gain: 'Gain weight' }[DB.profile.goal] || 'Maintain weight') + ' · budget ' + n0(bud) + (b.earned ? ' (half of the ' + n0(b.earned) + ' you burned added)' : '') + '</div>' +
    '<div class="mgauge"><svg viewBox="0 0 300 165"><path d="M30 150 A120 120 0 0 1 270 150" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="16" stroke-linecap="round"/><path d="M30 150 A120 120 0 0 1 270 150" fill="none" stroke="' + (t.kcal > bud * 1.05 ? PAL.bad : PAL.ok) + '" stroke-width="16" stroke-linecap="round" stroke-dasharray="' + (arcL * f).toFixed(1) + ' ' + arcL.toFixed(1) + '"/></svg><b class="num">' + n0(t.kcal) + '<small> kcal</small></b><span class="num">/ ' + n0(b.total) + '</span></div>' +
    '<div class="mmac">' + mc('Protein', t.p, tg.p, PAL.warn) + mc('Carbs', t.c, tg.c, PAL.acc) + mc('Fats', t.f, tg.f, PAL.bad) + '</div></section>';
  /* medicines */
  if (isT) {
    var mcard = medsCard();
    h += mcard ? mcard.replace('</section>', '<button class="lnk mt" data-act="go" data-to="medEdit/new">+ Add a new medicine</button></section>') : '<section class="c"><span class="mk">MEDICINES</span><p class="l mt6">No medicines yet.</p><button class="mbtn sm mt" data-act="go" data-to="medEdit/new">' + icon('plus2', 16) + ' Add a medicine</button></section>';
  }
  /* body signals */
  var hr = latestHr(), bps = merged('bp'), sug = merged('sugar'), w = merged('weight'), st7 = [], sl7 = [];
  for (var i = 6; i >= 0; i--) { var kk = addDays(k, -i), x = stepsFor(kk); st7.push(x); var s = sleepFor(kk); sl7.push(s ? s.score : null); }
  var tile = function (to, lab, val, unit, sub, sp) { return '<button class="mtile" data-act="go" data-to="' + to + '"><span class="mk">' + lab + '</span><b class="num">' + val + (unit ? '<small>' + unit + '</small>' : '') + '</b><em>' + sub + '</em>' + (sp || '') + '</button>'; };
  h += '<div class="msec"><span class="mk">BODY SIGNALS</span><small>Latest readings · from your watch and logs</small></div><div class="mtiles">' +
    tile('vitals', 'HEART RATE', hr ? hr.bpm || hr.v || hr.hr || '—' : '—', 'bpm', hr ? ago(hr.t) : 'no data', '') +
    tile('bp', 'BP', bps[0] ? bps[0].sys + '/' + bps[0].dia : '—', '', bps[0] ? ago(bps[0].t) : 'tap to log', sparkLine(bps.slice(0, 10).reverse().map(function (x) { return x.sys; }), bps[0] && bps[0].sys < 130 ? PAL.ok : PAL.warn)) +
    tile('sugar', 'SUGAR', sug[0] ? sug[0].val : '—', 'mg/dL', sug[0] ? (sug[0].type || '') + ' · ' + ago(sug[0].t) : 'tap to log', sparkLine(sug.slice(0, 10).reverse().map(function (x) { return x.val; }), PAL.acc)) +
    tile('weight', 'WEIGHT', w[0] ? n1(w[0].kg) : '—', 'kg', w[1] ? (w[0].kg - w[1].kg > 0 ? '+' : '') + n1(w[0].kg - w[1].kg) + ' since last' : w[0] ? ago(w[0].t) : 'tap to log', sparkLine(w.slice(0, 10).reverse().map(function (x) { return x.kg; }), PAL.ok)) +
    tile('sleep', 'SLEEP', sl && (sl.asleep || sl.min) ? hmin(sl.asleep || sl.min) : '—', '', sl ? 'score ' + sl.score : 'no data', sparkLine(sl7, PAL.rem)) +
    tile('yoga', 'STEPS', A.steps != null ? n0(A.steps) : '—', '', A.actMin + ' active min', sparkLine(st7, PAL.acc)) + '</div>';
  /* score calendar */
  var ym = HCAL.ym || today().slice(0, 7), y = +ym.slice(0, 4), mo = +ym.slice(5, 7) - 1, f1 = new Date(y, mo, 1), nd = new Date(y, mo + 1, 0).getDate(), lead = (f1.getDay() + 6) % 7;
  var metric = { score: ['Health', 'score'], food: ['Food', 'food'], sleep: ['Sleep', 'sleep'], move: ['Move', 'move'] }, cnt = { g: 0, o: 0, l: 0 }, logged = 0;
  var cal = '';
  for (i = 0; i < lead; i++) cal += '<span></span>';
  for (i = 1; i <= nd; i++) {
    var dk = dkey(new Date(y, mo, i)), fut = dk > today(), v = fut || (HCAL.m !== 'sleep' && dayEarly(dk)) ? null : dayA(dk)[metric[HCAL.m][1]];
    if (v != null) { logged++; if (v >= 70) cnt.g++; else if (v >= 55) cnt.o++; else cnt.l++; }
    cal += '<button class="mcd' + (dk === today() ? ' td' : '') + '"' + (fut ? ' disabled' : ' data-act="go" data-to="insday/' + dk + '"') + ' style="' + (v != null ? '--c:' + hscol(v) : '') + '"><b>' + i + '</b>' + (v != null ? '<i></i>' : '') + '</button>';
  }
  var pm = dkey(new Date(y, mo - 1, 1)).slice(0, 7), nm = dkey(new Date(y, mo + 1, 1)).slice(0, 7);
  h += '<section class="c"><div class="row sb"><div><span class="mk">YOUR HEALTH</span><div class="mh2">Score calendar</div></div><div class="mdate sm"><button data-act="hCal" data-ym="' + pm + '">‹</button><span>' + MON[mo] + ' ' + y + '</span><button data-act="hCal" data-ym="' + nm + '"' + (nm > today().slice(0, 7) ? ' disabled' : '') + '>›</button></div></div>' +
    '<div class="mchips">' + Object.keys(metric).map(function (m) { return '<button class="' + (HCAL.m === m ? 'on' : '') + '" data-act="hCalM" data-m="' + m + '">' + metric[m][0] + '</button>'; }).join('') + '</div>' +
    '<div class="mcal">' + ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(function (x) { return '<span class="l">' + x + '</span>'; }).join('') + cal + '</div>' +
    '<div class="mleg"><span><i style="background:' + PAL.ok + '"></i>Good ' + cnt.g + '</span><span><i style="background:' + PAL.warn + '"></i>Fair ' + cnt.o + '</span><span><i style="background:' + PAL.bad + '"></i>Low ' + cnt.l + '</span><span>' + logged + ' days with data</span></div></section>';
  return h;
};
ACT.hDay = function (el) { var k = HK || today(); k = addDays(k, +el.getAttribute('data-d')); HK = k > today() ? today() : k; HMEAL = null; rerender(); };
ACT.hMeal = function (el) { HMEAL = el.getAttribute('data-m'); rerender(); };
ACT.hCal = function (el) { HCAL.ym = el.getAttribute('data-ym'); rerender(); };
ACT.hCalM = function (el) { HCAL.m = el.getAttribute('data-m'); rerender(); };
TABOF.home = 'home';

/* ---------- Insights: score breakdown (Today / Week / Month / Year) ---------- */
PER3.unshift(['1', 'Today', 'day']);
var _insV3 = ROUTES.ins;
function brow(cls, title, sub, val, to) { return '<button class="brow ' + cls + '"' + (to ? ' data-act="go" data-to="' + to + '"' : '') + '><span class="f1"><b>' + title + '</b><small>' + sub + '</small></span>' + (val != null ? '<b class="num">' + val + '</b>' : '') + '</button>'; }
/* score per part for a period, with the numbers behind it */
function pl(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
function parts(R, today1) {
  var L = R.logged, out = [], sc = function (f) { return avg(L, f); }, nm = new Date().getHours() * 60 + new Date().getMinutes();
  var f = today1 ? Math.max(0.2, kPace(nm)) : 1, A0 = L[0];
  var fp = function (name) { return sc(function (a) { var p = (a.fparts || []).filter(function (x) { return x[0] === name; })[0]; return p ? p[1] / p[2] * 100 : null; }); };
  var saltS = function (na, lim) { return na <= lim ? 100 : clamp(100 - (na - lim) / lim * 200, 0, 100); };
  if (today1 && A0) {
    var pb = A0.bud * f, dv = (A0.kcal - pb) / Math.max(1, pb);
    out.push(['Calories', clamp(100 - Math.max(0, Math.abs(dv) - 0.2) * 160, 0, 100), n0(A0.kcal) + ' kcal so far · about ' + n0(pb) + ' is on pace by now (' + n0(A0.bud) + ' for the day)', 'food']);
    out.push(['Protein', clamp(A0.p / Math.max(1, A0.pt * f) * 100, 0, 100), Math.round(A0.p) + ' g so far · ' + Math.round(A0.pt * f) + ' g on pace (' + A0.pt + ' g for the day)', 'food']);
    out.push(['Fibre', clamp(A0.fi / Math.max(1, A0.fit * f) * 100, 0, 100), Math.round(A0.fi) + ' g so far · ' + Math.round(A0.fit * f) + ' g on pace', 'food']);
    out.push(['Salt', saltS(A0.na, A0.nalim), n0(A0.na) + ' mg so far of ' + n0(A0.nalim) + ' for the whole day' + (R.topNa[0] ? ' · most from ' + R.topNa[0][0] : ''), 'food']);
    out.push(['Added sugar', A0.su <= 25 ? 100 : clamp(100 - (A0.su - 25) * 4, 0, 100), Math.round(A0.su) + ' g so far of 25 g', 'food']);
    var q = fp(R.dash != null ? 'DASH balance' : 'Food quality');
    out.push([R.dash != null ? 'DASH balance' : 'Food quality', q, (R.dash != null ? 'DASH score ' + Math.round(R.dash) : 'food quality') + (R.fried ? ' · ' + pl(R.fried, 'fried item') : '') + (R.sweet ? ' · ' + pl(R.sweet, 'sweet') : ''), 'food']);
    if (A0.avoid.length) out.push(['Avoid list', 0, 'Ate ' + A0.avoid.join(', ') + ', on your avoid list', 'food']);
  } else if (L.length) {
    out.push(['Calories', fp('Calories on budget'), n0(R.kcal) + ' kcal a day of ' + n0(R.bud) + (R.over ? ' · over on ' + pl(R.over, 'day') : '') + (R.under ? ' · too low on ' + pl(R.under, 'day') : ''), 'food']);
    out.push(['Protein', fp('Protein'), Math.round(R.p) + '% of your need' + (R.lowP ? ' · low on ' + pl(R.lowP, 'day') : ''), 'food']);
    out.push(['Fibre', fp('Fibre'), Math.round(R.fi) + ' g a day of ' + R.fit + ' g', 'food']);
    out.push(['Salt', avg(L, function (a) { return saltS(a.na, a.nalim); }), n0(R.na) + ' mg a day of ' + n0(R.nalim) + (R.saltOver ? ' · over on ' + pl(R.saltOver, 'day') : '') + (R.topNa[0] ? ' · most from ' + R.topNa[0][0] : ''), 'food']);
    out.push(['Added sugar', fp('Added sugar'), Math.round(R.su) + ' g a day of 25 g' + (R.topSu[0] ? ' · from ' + R.topSu[0][0] : ''), 'food']);
    out.push([R.dash != null ? 'DASH balance' : 'Food quality', fp(R.dash != null ? 'DASH balance' : 'Food quality'), (R.dash != null ? 'DASH score ' + Math.round(R.dash) : 'food quality') + ' · fried ' + R.fried + '× · sweets ' + R.sweet + '×', 'food']);
    if (R.avoid.length) out.push(['Avoid list', clamp(100 - R.avoid.reduce(function (a, x) { return a + x[1]; }, 0) / L.length * 100, 0, 100), R.avoid.slice(0, 3).map(function (x) { return x[0] + (x[1] > 1 ? ' ×' + x[1] : ''); }).join(', '), 'food']);
    if (R.late) out.push(['Late dinners', clamp(100 - R.late / L.length * 150, 0, 100), 'Last meal after 10 pm on ' + pl(R.late, 'day') + ' of ' + L.length, 'food']);
  }
  if (R.move != null) out.push(['Movement', R.move, today1 ? R.actMin + ' active min' + (R.days[0].steps ? ' · ' + n0(R.days[0].steps) + ' steps' : '') : Math.round(R.actMin / R.n) + ' min a day · active ' + R.actDays + ' of ' + pl(R.n, 'day'), 'yoga']);
  if (R.sleep != null) out.push(['Sleep', R.sleep, 'score ' + Math.round(R.sleep), 'sleep']);
  if (R.wat != null) { var wa = avg(R.days.filter(function (a) { return a.wat != null; }), function (a) { return a.water; }), wg = DB.settings.water.goal || 2500; out.push(['Water', today1 ? clamp(wa / Math.max(1, waterPace()) * 100, 0, 100) : R.wat, n0(wa) + ' ml' + (today1 ? ' so far · ' + n0(waterPace()) + ' on pace' : ' a day') + ' of ' + n0(wg), 'water']); }
  var bp = bpOf(R.keys), pb2 = bpOf(prevKeys(R.keys)); if (bp) out.push(['BP', clamp(Math.round(100 - Math.max(0, bp.s - 120) * 2.5 - Math.max(0, bp.d - 80) * 2.5), 0, 100), bp.s + '/' + bp.d + (bp.n > 1 ? ' average of ' + bp.n + ' readings' : '') + (pb2 && !today1 ? (bp.s < pb2.s ? ' · down ' + (pb2.s - bp.s) : bp.s > pb2.s ? ' · up ' + (bp.s - pb2.s) : ' · steady') + ' vs before' : ''), 'bp']);
  var md = medStats(R.keys); if (md.due) out.push(['Medicines', md.pct, md.taken + ' of ' + pl(md.due, 'dose') + ' taken' + (md.late ? ' · ' + md.late + ' late' : ''), 'meds']);
  return out.filter(function (p) { return p[1] != null; }).map(function (p) { p[1] = Math.round(p[1]); return p; });
}
/* medicine adherence over a set of days: taken, missed, late (over 60 min), per medicine */
function medStats(keys) {
  var now = new Date(), nm = now.getHours() * 60 + now.getMinutes(), S = { due: 0, taken: 0, late: 0, per: {} };
  keys.forEach(function (k) {
    if (k > today()) return;
    dosesFor(k).forEach(function (dd) {
      if (k === today() && tmin(dd.tm) > nm - 60 && dd.st !== 'taken') return;
      var P = S.per[dd.m.id] = S.per[dd.m.id] || { m: dd.m, due: 0, taken: 0, late: 0, missedDays: [], tm: {} };
      var TT = P.tm[dd.tm] = P.tm[dd.tm] || [0, 0]; TT[0]++; if (dd.st === 'taken') TT[1]++;
      S.due++; P.due++;
      if (dd.st === 'taken') { S.taken++; P.taken++; if (dd.at) { var at = new Date(dd.at), mins = at.getHours() * 60 + at.getMinutes() - tmin(dd.tm); if (mins > 60) { S.late++; P.late++; } } }
      else P.missedDays.push(k);
    });
  });
  S.pct = S.due ? Math.round(S.taken / S.due * 100) : null;
  return S;
}
function medAnalysis(R) {
  var S = medStats(R.keys); if (!S.due) return '';
  var h = '<div class="mlab">MEDICINES</div><section class="c">';
  h += '<div class="row sb"><div><div class="mh2">' + S.pct + '% of doses taken</div><div class="l">' + S.taken + ' of ' + S.due + ' · ' + (S.late ? S.late + ' taken over an hour late' : 'all on time') + '</div></div><b class="num" style="color:' + hscol(S.pct) + ';font-size:26px">' + S.pct + '</b></div>';
  Object.keys(S.per).forEach(function (id) {
    var P = S.per[id], p = Math.round(P.taken / Math.max(1, P.due) * 100);
    h += '<button class="medr" data-act="go" data-to="med/' + id + '"><span class="f1"><b>' + esc(medLabel(P.m)) + '</b><small>' + P.taken + ' of ' + P.due + (P.late ? ' · ' + P.late + ' late' : '') + (P.missedDays.length ? ' · missed ' + P.missedDays.slice(-3).map(function (k) { return fromKey(k).getDate() + ' ' + MON[fromKey(k).getMonth()]; }).join(', ') : '') + '</small></span><span class="medbar"><i style="width:' + p + '%;background:' + hscol(p) + '"></i></span><b style="color:' + hscol(p) + '">' + p + '%</b></button>' + (Object.keys(P.tm).length > 1 ? '<div class="medtm">' + Object.keys(P.tm).sort(function (a, b) { return tmin(a) - tmin(b); }).map(function (tm) { var x = P.tm[tm], q = Math.round(x[1] / x[0] * 100); return '<span>' + t12(tm) + ' dose <b style="color:' + hscol(q) + '">' + x[1] + '/' + x[0] + '</b></span>'; }).join('') + '</div>' : '');
    var wk = [0, 0, 0, 0, 0, 0, 0]; P.missedDays.forEach(function (k) { wk[fromKey(k).getDay()]++; }); var mx = Math.max.apply(null, wk);
    if (P.missedDays.length >= 3 && mx >= 2 && mx >= P.missedDays.length * 0.4) h += '<div class="insf bad">' + icon('warn', 16) + '<span>Most missed doses of ' + esc(P.m.name) + ' fall on ' + ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'][wk.indexOf(mx)] + '.</span></div>';
  });
  try { var mi = medInsights(false).slice(0, 4); if (mi.length) h += mi.map(function (x) { return '<div class="insf ' + (x.lvl === 'good' ? 'ok' : x.lvl === 'warn' ? 'bad' : 'info') + '">' + icon(x.lvl === 'good' ? 'check' : x.lvl === 'warn' ? 'warn' : 'bp', 16) + '<span>' + esc(x.text) + '</span></div>'; }).join(''); } catch (e) { }
  return h + '<div class="row g10 mt"><button class="mbtn sm" data-act="go" data-to="meds">Open medicines</button><button class="mbtn sm ghost" data-act="go" data-to="medEdit/new">' + icon('plus2', 14) + ' Add medicine</button></div></section>';
}
ROUTES.ins = function () {
  var P3 = PER3.filter(function (p) { return p[0] === INS.p; })[0] || PER3[0];
  var seg = '<div class="iseg">' + PER3.map(function (p) { return '<button class="' + (INS.p === p[0] ? 'on' : '') + '" data-act="insP" data-p="' + p[0] + '">' + p[1] + '</button>'; }).join('') + '</div>';
  var keys = INS.p === '1' ? [today()] : periodDays(INS.p), R = periodA(keys), PT = parts(R, INS.p === '1'), C = 2 * Math.PI * 48;
  var bad = PT.filter(function (p) { return p[1] < 70; }).sort(function (a, b) { return a[1] - b[1]; }), good = PT.filter(function (p) { return p[1] >= 70; }).sort(function (a, b) { return b[1] - a[1]; });
  var score = INS.p === '1' ? dayA(today()).score : R.score, g = grade(score);
  var PRI = ['Movement', 'BP', 'Medicines', 'Sleep', 'Protein', 'Calories', 'Salt', 'Water', 'Fibre', 'DASH balance', 'Food quality', 'Added sugar'], best = good.slice().sort(function (a, b) { return (b[1] - a[1]) || (PRI.indexOf(a[0]) - PRI.indexOf(b[0])); })[0];
  var line = (best ? best[0] + ' is carrying ' + (INS.p === '1' ? 'the day' : 'you') + '. ' : '') + (bad.length ? bad.slice(0, 2).map(function (p) { return p[0]; }).join(' and ') + (bad.length > 1 ? ' are' : ' is') + ' pulling it down.' : 'Nothing is pulling it down.');
  var h = '<h1 class="big">Score breakdown</h1>' + seg;
  h += '<div class="bhero"><div class="bring"><svg viewBox="0 0 110 110"><circle cx="55" cy="55" r="48" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="8"/><circle cx="55" cy="55" r="48" fill="none" stroke="' + hscol(score) + '" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + (C * (score || 0) / 100).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 55 55)"/></svg><b class="num">' + (score == null ? '—' : Math.round(score)) + '<small>/ 100</small></b></div>' +
    '<div class="f1"><span class="mk">' + (INS.p === '1' ? 'TODAY SO FAR · ' + hm(Date.now()) : 'THIS ' + P3[2].toUpperCase()) + '</span><div class="bgr" style="color:' + hscol(score) + '">' + (score == null ? 'No data yet' : g[0]) + '</div><p>' + esc(line) + '</p></div></div>';
  if (INS.p === '1') {
    /* today: the live card, then today's parts */
    var R7 = periodA(periodDays('7')), F = focusFor(R7, drags(R7));
    h += todayCard(F);
    if (bad.length) h += '<div class="mlab bad">PULLING IT DOWN</div>' + bad.map(function (p) { return brow('bad', p[0], p[2], p[1], p[3]); }).join('');
    if (good.length) h += '<div class="mlab ok">HOLDING STEADY</div>' + good.map(function (p) { return brow('ok', p[0], p[2], p[1], p[3]); }).join('');
    h += medAnalysis(R);
    var T = todayCard.last; if (T && T.next) h += '<section class="c breach"><span class="mk">TO REACH ' + Math.min(100, Math.ceil(((score || 0) + 10) / 5) * 5) + ' TODAY</span><p>' + esc(T.next) + '</p></section>';
    return h;
  }
  /* week / month / year: the connected story, then every part, then medicines */
  var story = _insV3().replace(/^[\s\S]*?<section class="c ihero">[\s\S]*?<\/section>/, '');
  story = story.replace(/<section class="c itd">[\s\S]*?<\/section>/, '');
  h += story;
  if (bad.length) h += '<div class="mlab bad">PULLING IT DOWN</div>' + bad.map(function (p) { return brow('bad', p[0], p[2], p[1], p[3]); }).join('');
  if (good.length) h += '<div class="mlab ok">HOLDING STEADY</div>' + good.map(function (p) { return brow('ok', p[0], p[2], p[1], p[3]); }).join('');
  h += medAnalysis(R);
  return h;
};
INS.p = '1';
