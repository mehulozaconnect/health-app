/* Coach: a weekly split (bands + bodyweight, 5 days, ~25 min, mornings), set-by-set logging with band progression,
   recovery- and BP-aware swaps, catch-up for missed days, and a weekly check-in (measurements + fitness tests) compared with week 1. */
'use strict';

/* ---- more exercises for a proper split ---- */
Object.assign(WX, {
  warm: ['Warm-up: march and arm circles', 'cali', 'a-knees', 'time', 1, 120, null, 'March on the spot and circle the arms forward and back. Easy pace; this gets the joints and heart ready.', 'Full body'],
  bfly: ['Band chest fly', 'band', 'b-chest', 'reps', 3, 12, null, 'Band behind the upper back, arms out wide with a slight bend. Bring the hands together in front of the chest, then open slowly.', 'Chest'],
  btri: ['Band triceps extension', 'band', 'b-press', 'reps', 3, 12, null, 'Stand on the band, hands behind the head, elbows pointing up. Straighten the arms overhead, then bend back slowly.', 'Triceps'],
  dips: ['Chair dips', 'cali', 'pushup', 'reps', 3, 10, null, 'Hands on the edge of a sturdy chair behind you, legs forward. Bend the elbows to lower the hips, then push back up.', 'Triceps, chest'],
  blat: ['Band lat pulldown', 'band', 'b-pullapart', 'reps', 3, 12, null, 'Anchor the band high in a door. Kneel, arms up, and pull the handles down to the chest, elbows down and back.', 'Back, biceps'],
  bham: ['Band hammer curl', 'band', 'b-curl', 'reps', 3, 12, null, 'Stand on the band, palms facing each other. Curl the handles up to the shoulders and lower slowly.', 'Biceps, forearms'],
  superman: ['Superman hold', 'cali', 'c-plank', 'time', 3, 20, null, 'Lie face down. Lift the arms, chest and legs a little off the floor and hold, breathing normally.', 'Lower back'],
  blater: ['Band lateral raise', 'band', 'b-press', 'reps', 3, 12, null, 'Stand on the band, handles at the sides. Raise the arms out to shoulder height, then lower slowly.', 'Shoulders'],
  deadbug: ['Dead bug', 'cali', 'c-bridge', 'reps', 3, 10, null, 'On your back, arms up, knees over hips. Lower the opposite arm and leg toward the floor, back flat, then switch.', 'Core', 1]
});
WCAT.band.order = WCAT.band.order.concat(['bfly', 'btri', 'blat', 'bham', 'blater']);
WCAT.cali.order = WCAT.cali.order.concat(['dips', 'superman', 'deadbug']);
WPULL.blat = 1; WPULL.bham = 1; WPULL.btri = 0; WPULL.blater = 1;
Object.assign(ASANA, {
  surya: ['Surya Namaskar', 'Sun salutation, 6 slow rounds', 180, 'tada', 'Twelve steps flowing with the breath: up, fold, lunge, plank, eight-point, cobra, mountain, lunge, fold, up. Move slowly; breathe out on every forward fold.'],
  marjari: ['Marjariasana', 'Cat-cow', 45, 'vajra', 'On hands and knees. Breathe in, drop the belly and lift the head; breathe out, round the back and tuck the chin. Move slowly with the breath.'],
  setu: ['Setu Bandhasana', 'Bridge pose', 30, 'c-bridge', 'On your back, knees bent, feet near the hips. Breathe in and lift the hips; hold, breathing normally; lower on an out-breath.'],
  pavan: ['Pavanmuktasana', 'Knees to chest', 30, 'shava', 'On your back, hug both knees to the chest and rock gently side to side. Good for the lower back and digestion.']
});

/* body part of each exercise, for "sets per body part" */
var CPART = { bchest: 'Chest', pushup: 'Chest', bfly: 'Chest', btri: 'Arms', dips: 'Arms', bcurl: 'Arms', bham: 'Arms', brow: 'Back', bpull: 'Back', blat: 'Back', superman: 'Back', bsquat: 'Legs', lunge: 'Legs', bridge: 'Legs', csquat: 'Legs', bpress: 'Shoulders', blater: 'Shoulders', plank: 'Core', deadbug: 'Core' };
var CTPL = {
  chest: { name: 'Chest + Triceps', type: 's', items: ['w:warm', 'w:bchest', 'w:pushup', 'w:bfly', 'w:btri', 'w:dips'] },
  back: { name: 'Back + Biceps', type: 's', items: ['w:warm', 'w:brow', 'w:blat', 'w:bpull', 'w:bcurl', 'w:bham', 'w:superman'] },
  legs: { name: 'Legs + Shoulders + Core', type: 's', items: ['w:warm', 'w:bsquat', 'w:lunge', 'w:bridge', 'w:bpress', 'w:blater', 'w:deadbug'] },
  full: { name: 'Full body', type: 's', items: ['w:warm', 'w:bsquat', 'w:pushup', 'w:brow', 'w:bpress', 'w:bridge', 'w:plank'] },
  yoga1: { name: 'Yoga + Pranayama', type: 'y', items: ['a:surya', 'a:tada', 'a:vriksha', 'a:kona', 'a:bhujanga', 'a:vajra', 'anulom', 'bhramari', 'a:shava'] },
  yoga2: { name: 'Yoga: hips and spine', type: 'y', items: ['a:marjari', 'a:bhujanga', 'a:setu', 'a:pavan', 'a:vajra', 'anulom', 'a:shava'] },
  walk: { name: 'Walk 30 min', type: 'w', items: [] },
  rest: { name: 'Rest', type: 'r', items: [] }
};
var CDOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function cplan() {
  if (!DB.cplan) DB.cplan = { 0: 'rest', 1: 'chest', 2: 'yoga1', 3: 'back', 4: 'yoga2', 5: 'legs', 6: 'walk' };
  if (!DB.clog) DB.clog = {}; if (!DB.cband) DB.cband = {}; if (!DB.checkin) DB.checkin = [];
  return DB.cplan;
}
function cdayTpl(k) { var p = cplan(), id = (DB.cmove || {})[k] || p[fromKey(k).getDay()]; return CTPL[id] ? Object.assign({ id: id }, CTPL[id]) : Object.assign({ id: 'rest' }, CTPL.rest); }
function cItems(t) { var off = (DB.coff || {})[t.id] || {}; return t.items.filter(function (k) { return exValid(k) && !off[k]; }); }
function weekStart(k) { var d = fromKey(k).getDay(); return addDays(k, -((d + 6) % 7)); }
function cDone(k) {
  var L = (DB.clog || {})[k]; if (L && (L.done || L.ran)) return true;
  var t = cdayTpl(k); if (t.type === 'w') return (stepsFor(k) || 0) >= 7000 || dayActs(k).some(function (y) { return /walk/i.test(y.act || y.name || ''); });
  if (t.type === 'y') return dayActs(k).some(function (y) { return y.kind === 'yoga' && y.min >= 8; });
  return false;
}
function cWeek(k) { var s = weekStart(k), o = []; for (var i = 0; i < 7; i++) o.push(addDays(s, i)); return o; }
function cMissed(k) { return cWeek(k).filter(function (d) { return d < k && cdayTpl(d).type === 's' && !cDone(d); }); }
/* bands */
var BANDS = [['light', 'Light', '#FDECC8'], ['medium', 'Medium', '#F9D7C9'], ['heavy', 'Heavy', '#F3C2C2'], ['xheavy', 'X-heavy', '#E6C9E8']];
function cBand(ek) { return (DB.cband || {})[ek] || (ek === 'bpull' || ek === 'blater' ? 'light' : 'medium'); }
function bandName(b) { return (BANDS.filter(function (x) { return x[0] === b; })[0] || BANDS[1])[1]; }
function isBand(ek) { return WX[ek] && WX[ek][1] === 'band'; }
function cLastLog(ek, before) {
  var ks = Object.keys(DB.clog || {}).filter(function (k) { return k < before && DB.clog[k].ex && DB.clog[k].ex[ek]; }).sort();
  return ks.length ? Object.assign({ k: ks[ks.length - 1] }, DB.clog[ks[ks.length - 1]].ex[ek]) : null;
}
function cAim(ek, k) {
  var c = wx(ek), L = cLastLog(ek, k), W = WX[ek];
  if (!L) return 'First time: find a band where the last reps feel hard';
  var hit = L.sets.length && L.sets.every(function (r) { return r >= L.target; });
  var last = 'Last ' + CDOW[fromKey(L.k).getDay()] + ' ' + L.sets.length + '×' + Math.min.apply(null, L.sets) + (W[3] === 'time' ? 's' : '') + (L.band && isBand(ek) ? ', ' + bandName(L.band).toLowerCase() : '');
  return last + (hit ? ' ✓' : ' → aim ' + c.n);
}

/* ---- the plan screen ---- */
ROUTES.cplan = function () {
  cplan(); var k = today(), t = cdayTpl(k), miss = cMissed(k), wk = cWeek(k), done = wk.filter(function (d) { return cdayTpl(d).type !== 'r' && cDone(d); }).length, planned = wk.filter(function (d) { return cdayTpl(d).type !== 'r'; }).length;
  var h = '<h1 class="big">My plan</h1><div class="l" style="margin:-4px 2px 12px">Bands + bodyweight · 5 days · about 25 min · mornings</div>';
  h += cStrip(k, done, planned);
  /* today, with swaps */
  var rc = typeof recovery === 'function' ? recovery(k) : null, bp = bpOn(k, true), warn = t.type === 's' && ((rc && rc.score < 55) || (bp && bp.sys >= 160));
  var catchUp = (t.type === 'w' || t.type === 'r') && miss.length ? miss[miss.length - 1] : null;
  var show = catchUp ? cdayTpl(catchUp) : t, items = cItems(show), mins = Math.round(items.reduce(function (a, x) { return a + exSec(x); }, 0) / 60);
  h += '<section class="c ctoday"><div class="mk">' + (catchUp ? 'CATCH UP · ' + CDOW[fromKey(catchUp).getDay()].toUpperCase() + '\'S SESSION' : 'TODAY · ' + fromKey(k).toLocaleDateString('en-IN', { weekday: 'long' }).toUpperCase()) + '</div><div class="ct">' + esc(show.name) + '</div>' +
    '<p>' + (show.type === 's' || show.type === 'y' ? items.length + ' exercises · about ' + mins + ' min' : show.type === 'w' ? 'A brisk 30-minute walk, or 7,000 steps through the day' : 'Rest and recover. A gentle walk is fine.') + '</p>' +
    '<div class="row g10" style="flex-wrap:wrap;margin-top:8px">' + (rc ? '<span class="cpill">Recovery ' + rc.score + ' · ' + rc.label + '</span>' : '') + (bp ? '<span class="cpill">BP ' + bp.sys + '/' + bp.dia + (bp.sys >= 160 ? ' ⚠' : ' ✓') + '</span>' : '') + '</div>' +
    (warn ? '<div class="cwarn">' + (bp && bp.sys >= 160 ? 'BP is ' + bp.sys + '/' + bp.dia + ' this morning. Skip strength work today: do the yoga session or a gentle walk, and recheck BP after resting.' : 'Recovery is low today. A lighter yoga session will do you more good than strength work.') + '<button class="mbtn sm mt" data-act="cpSwap" data-to="yoga1">Swap to yoga today</button></div>' : '') +
    (cDone(catchUp || k) ? '<div class="cdone">' + icon('check', 18) + ' Done' + ((DB.clog[catchUp || k] || {}).done ? '' : show.type === 's' ? ' · <button class="lnk" data-act="go" data-to="cplog/' + (catchUp || k) + '">log your sets</button>' : '') + '</div>' : items.length ? '<button class="btn big mt" data-act="cpStart" data-k="' + (catchUp || k) + '">' + icon('play', 20) + ' Start ' + (catchUp ? 'catch-up' : 'today\'s') + ' workout</button>' + (show.type === 's' ? '<button class="lnk mt" data-act="go" data-to="cplog/' + (catchUp || k) + '">Did it without the guide? Log sets</button>' : '') : '') + '</section>';
  if (items.length) h += '<section class="c">' + items.map(function (x) {
    var ek = x.slice(2), sub = exIsW(x) ? wxPlan(ek) + (isBand(ek) ? ' · ' + bandName(cBand(ek)).toLowerCase() + ' band' : '') : exIsA(x) ? ASANA[ek][1] : PRANA[x][1];
    return '<button class="cex" data-act="cpEx" data-x="' + x + '" data-t="' + show.id + '"><img src="' + exImg(exPhoto(x)) + '" alt=""><span class="f1"><b>' + esc(exName(x)) + '</b><small>' + esc(sub) + '</small>' + (exIsW(x) && ek !== 'warm' ? '<em>' + esc(cAim(ek, k)) + '</em>' : '') + '</span></button>';
  }).join('') + '</section>';
  /* check-in due */
  var lastCi = DB.checkin[DB.checkin.length - 1];
  if (!lastCi || Date.now() - lastCi.t > 6 * 86400000) h += '<button class="qlbig" data-act="go" data-to="checkin"><span class="qli">' + icon('scale', 22) + '</span><span class="f1"><b>' + (lastCi ? 'Weekly check-in due' : 'Take your starting measurements') + '</b><small>' + (lastCi ? 'Measurements and 4 quick tests, about 6 min' : 'Week 1: measurements and 4 quick tests, so you can see before and after') + '</small></span><span class="qlgo">' + icon('chev', 20) + '</span></button>';
  /* the rest of the week */
  h += '<section class="c"><div class="row sb"><span class="mk">THIS WEEK</span><button class="lnk" data-act="go" data-to="cedit">Edit plan ›</button></div>' + wk.filter(function (d) { return d > k; }).map(function (d) { var tt = cdayTpl(d); return '<div class="cnext"><b>' + CDOW[fromKey(d).getDay()] + ' · ' + esc(tt.name) + '</b><small>' + (tt.items.length ? cItems(tt).filter(function (x) { return x !== 'w:warm'; }).map(exName).join(' · ') : tt.type === 'w' ? '30 min brisk' : 'Recover') + '</small></div>'; }).join('') + '</section>';
  h += '<div class="row g10" style="justify-content:center"><button class="mbtn" data-act="go" data-to="cprog">Progress</button><button class="mbtn ghost" data-act="go" data-to="checkin">Check-in</button></div>';
  return h;
};
TABOF.cplan = 'ex';
function cStrip(k, done, planned) {
  return '<section class="c"><div class="row sb"><span class="mk">THIS WEEK</span><span class="l">' + done + ' of ' + planned + ' done</span></div><div class="cstrip">' + cWeek(k).map(function (d) {
    var t = cdayTpl(d), dn = cDone(d), on = d === k, miss = d < k && t.type === 's' && !dn;
    return '<div class="cd' + (on ? ' on' : '') + '"><small>' + CDOW[fromKey(d).getDay()] + '</small><i class="' + t.type + (dn ? ' dn' : '') + (miss ? ' ms' : '') + '">' + (dn ? '✓' : miss ? '!' : on ? '●' : '') + '</i><span>' + esc(t.type === 'r' ? 'Rest' : t.type === 'w' ? 'Walk' : t.type === 'y' ? 'Yoga' : t.name.split(' ')[0]) + '</span></div>';
  }).join('') + '</div></section>';
}
ACT.cpStart = function (el) {
  var k = el.getAttribute('data-k'), t = cdayTpl(k), items = cItems(t);
  if (!items.length) return;
  (DB.clog[k] = DB.clog[k] || {}).tpl = t.id; save();
  WX_SETS = true; try { exStart(items, 'cp-' + k, t.name); } finally { WX_SETS = false; }
};
ACT.cpSwap = function (el) { DB.cmove = DB.cmove || {}; DB.cmove[today()] = el.getAttribute('data-to'); save(); toast('Swapped to yoga for today'); rerender(); };
ACT.cpEx = function (el) {
  var x = el.getAttribute('data-x'), tid = el.getAttribute('data-t'), ek = x.slice(2);
  var bandRow = exIsW(x) && isBand(ek) ? '<div class="mk mt">BAND</div><div class="cbands">' + BANDS.map(function (b) { return '<button style="background:' + b[2] + '" class="' + (cBand(ek) === b[0] ? 'on' : '') + '" data-act="cpBand" data-k="' + ek + '" data-b="' + b[0] + '">' + b[1] + '</button>'; }).join('') + '</div>' : '';
  sheet('<h2>' + esc(exName(x)) + '</h2><p class="p">' + esc(exIsW(x) ? WX[ek][7] : exIsA(x) ? ASANA[ek][4] : PRANA[x][8] || '') + '</p>' + bandRow +
    (exIsW(x) ? '<button class="btn sec mt" data-act="go" data-to="exw/' + ek + '">Change sets and reps</button>' : '') +
    '<button class="btn sec mt" data-act="cpOff" data-x="' + x + '" data-t="' + tid + '">Remove from ' + esc(CTPL[tid].name) + '</button>');
};
ACT.cpBand = function (el) { DB.cband[el.getAttribute('data-k')] = el.getAttribute('data-b'); save(); ACT.cpEx({ getAttribute: function (a) { return a === 'data-x' ? 'w:' + el.getAttribute('data-k') : document.querySelector('[data-act=cpOff]').getAttribute('data-t'); } }); rerender(); };
ACT.cpOff = function (el) { var x = el.getAttribute('data-x'), t = el.getAttribute('data-t'); DB.coff = DB.coff || {}; (DB.coff[t] = DB.coff[t] || {})[x] = 1; save(); sheet(null); toast('Removed. Edit plan brings it back'); rerender(); };

/* ---- logging sets (after the guided session, or on its own) ---- */
var CPL = null;
var CPLT = null;
ROUTES.cplog = function (k) {
  k = k || today(); var t = CPLT && CTPL[CPLT] ? Object.assign({ id: CPLT }, CTPL[CPLT]) : DB.clog[k] && DB.clog[k].tpl && CTPL[DB.clog[k].tpl].type === 's' ? Object.assign({ id: DB.clog[k].tpl }, CTPL[DB.clog[k].tpl]) : cdayTpl(k);
  if (t.type !== 's') { var m = cMissed(k); t = Object.assign({ id: m.length ? cdayTpl(m[m.length - 1]).id : 'full' }, CTPL[m.length ? cdayTpl(m[m.length - 1]).id : 'full']); }
  if (CPL && CPL.k === k && CPL.tpl !== t.id) CPL = null;
  var pick = '<div class="mchips" style="flex-wrap:wrap">' + ['chest', 'back', 'legs', 'full'].map(function (id) { return '<button class="' + (t.id === id ? 'on' : '') + '" data-act="clTpl" data-id="' + id + '">' + CTPL[id].name + '</button>'; }).join('') + '</div>';
  var ex = cItems(t).filter(function (x) { return exIsW(x) && x !== 'w:warm'; }).map(function (x) { return x.slice(2); });
  if (!CPL || CPL.k !== k) {
    var prev = (DB.clog[k] || {}).ex || {};
    CPL = { k: k, tpl: t.id, ex: {} };
    ex.forEach(function (ek) { var c = wx(ek), p = prev[ek]; CPL.ex[ek] = p ? JSON.parse(JSON.stringify(p)) : { band: isBand(ek) ? cBand(ek) : null, target: c.n, sets: Array.apply(null, Array(c.sets)).map(function () { return c.n; }) }; });
  }
  var h = head('Log your sets', esc(t.name) + ' · ' + niceDate(k)) + pick;
  h += '<p class="l" style="margin:0 2px 10px">Reps are filled in with your target. Change any set you didn\'t finish, then save.</p>';
  h += ex.map(function (ek) {
    var L = CPL.ex[ek], W = WX[ek];
    return '<section class="c"><div class="row g10"><img class="clogi" src="' + exImg(W[2]) + '" alt=""><div class="f1"><b>' + esc(W[0]) + '</b><div class="l">' + esc(cAim(ek, k)) + '</div></div></div>' +
      (L.band ? '<div class="cbands mt">' + BANDS.map(function (b) { return '<button style="background:' + b[2] + '" class="' + (L.band === b[0] ? 'on' : '') + '" data-act="clBand" data-k="' + ek + '" data-b="' + b[0] + '">' + b[1] + '</button>'; }).join('') + '</div>' : '') +
      L.sets.map(function (r, i) { return '<div class="cset"><span class="n">' + (i + 1) + '</span><span class="l">target ' + L.target + (W[3] === 'time' ? ' s' : '') + '</span><button class="sb2" data-act="clAdj" data-k="' + ek + '" data-i="' + i + '" data-d="-1">−</button><b class="num">' + r + '</b><button class="sb2" data-act="clAdj" data-k="' + ek + '" data-i="' + i + '" data-d="1">+</button></div>'; }).join('') + '</section>';
  }).join('');
  h += '<div class="cwarn" style="margin-bottom:12px">Breathe out on every effort and never hold your breath: that keeps BP from spiking during strength work.</div>';
  h += '<button class="btn big" data-act="clSave">Save workout</button>';
  return h;
};
TABOF.cplog = 'ex';
ACT.clAdj = function (el) { var L = CPL.ex[el.getAttribute('data-k')], i = +el.getAttribute('data-i'), st = WX[el.getAttribute('data-k')][3] === 'time' ? 5 : 1; L.sets[i] = Math.max(0, L.sets[i] + +el.getAttribute('data-d') * st); rerender(); };
ACT.clTpl = function (el) { CPLT = el.getAttribute('data-id'); CPL = null; rerender(); };
ACT.clBand = function (el) { CPL.ex[el.getAttribute('data-k')].band = el.getAttribute('data-b'); rerender(); };
ACT.clSave = function () {
  var k = CPL.k, ups = [];
  DB.clog[k] = Object.assign(DB.clog[k] || {}, { tpl: CPL.tpl, ex: CPL.ex, done: true, t: Date.now() });
  /* progression: every set at target → next time is harder */
  Object.keys(CPL.ex).forEach(function (ek) {
    var L = CPL.ex[ek], W = WX[ek], c = wx(ek); if (!L.sets.length || !L.sets.every(function (r) { return r >= L.target; })) return;
    if (W[3] === 'time') { wxSet(ek, { n: c.n + 5 }); ups.push(W[0] + ': ' + (c.n + 5) + ' s next time'); return; }
    if (L.band) {
      DB.cband[ek] = L.band;
      if (c.n >= 15) { var bi = BANDS.map(function (b) { return b[0]; }).indexOf(L.band); if (bi < BANDS.length - 1) { DB.cband[ek] = BANDS[bi + 1][0]; wxSet(ek, { n: 10 }); ups.push(W[0] + ': ' + BANDS[bi + 1][1].toLowerCase() + ' band, 10 reps'); } else { wxSet(ek, { n: c.n + 2 }); ups.push(W[0] + ': ' + (c.n + 2) + ' reps'); } }
      else { wxSet(ek, { n: c.n + 1 }); ups.push(W[0] + ': ' + (c.n + 1) + ' reps next time'); }
    } else { wxSet(ek, { n: c.n + 1 }); ups.push(W[0] + ': ' + (c.n + 1) + ' reps next time'); }
  });
  /* log as activity if the guided session didn't */
  if (!DB.clog[k].ran) {
    var mins = Object.keys(CPL.ex).reduce(function (a, ek) { return a + wxSec(ek); }, 0) / 60, d = day(k);
    var rec = { t: Date.now(), min: Math.round(mins), sec: Math.round(mins * 60), kind: actOf('band')[2], act: 'band', int: 'mod', name: CTPL[CPL.tpl].name + ' (logged)', src: 'coach' };
    d.yoga.push(rec);
  }
  save(); CPL = null; CPLT = null; feel('done');
  sheet('<h2>Workout saved</h2>' + (ups.length ? '<p class="p">You hit every set, so next time is a step harder:</p>' + ups.map(function (u) { return '<div class="mrow">' + icon('check', 18) + '<span>' + esc(u) + '</span></div>'; }).join('') : '<p class="p">Same targets next time: finish every set to move up.</p>') + '<button class="btn mt" data-act="cpDone">Done</button>');
};
ACT.cpDone = function () { sheet(null); go('cplan'); };
/* guided session finished → mark it, and offer to log sets */
(function () {
  var e0 = exLogResults;
  exLogResults = function (list) {
    e0(list);
    (list || []).forEach(function (r) { if (r.tag && /^cp-/.test(r.tag)) { var k = r.tag.slice(3); cplan(); (DB.clog[k] = DB.clog[k] || {}).ran = true; save(); } });
  };
  var r0 = ROUTES.exrun;
  ROUTES.exrun = function () {
    var h = r0.apply(this, arguments);
    if (XS && !XS.done) h = h.replace('<div class="xr-ctl">', '<div class="xr-dock"><div class="xr-ctl">').replace('<button class="lnk ctr" data-act="xsCtl" data-a="stop">Stop and save</button>', '<button class="xr-stop" data-act="xsCtl" data-a="stop">■ Stop and save</button></div>');
    if (XS && XS.done && XS.tag && /^cp-/.test(XS.tag)) { var k = XS.tag.slice(3); if (cdayTpl(k).type === 's' || (DB.clog[k] && CTPL[DB.clog[k].tpl] && CTPL[DB.clog[k].tpl].type === 's')) h = h.replace('<button class="btn big" data-act="xsClose">Done</button>', '<button class="btn big" data-act="cpLogNow" data-k="' + k + '">Log your sets</button><button class="lnk ctr" data-act="xsClose">Skip</button>'); }
    return h;
  };
  ROUTES.exrun.after = r0.after;
})();
ACT.cpLogNow = function (el) { var k = el.getAttribute('data-k'); XS = null; go('cplog/' + k); };

/* ---- edit plan ---- */
ROUTES.cedit = function () {
  cplan();
  var h = head('Edit plan', 'Pick what each day is for');
  h += '<section class="c">' + [1, 2, 3, 4, 5, 6, 0].map(function (d) { var t = CTPL[DB.cplan[d]]; return '<button class="cnext btnrow" data-act="ceDay" data-d="' + d + '"><b>' + CDOW[d] + '</b><span class="f1">' + esc(t.name) + '</span>' + icon('chev', 16) + '</button>'; }).join('') + '</section>';
  var offs = Object.keys(DB.coff || {}).filter(function (t) { return Object.keys(DB.coff[t]).length; });
  if (offs.length) h += '<section class="c"><span class="mk">REMOVED EXERCISES</span>' + offs.map(function (t) { return Object.keys(DB.coff[t]).map(function (x) { return '<div class="cnext row sb"><span>' + esc(exName(x)) + ' <small class="l">from ' + esc(CTPL[t].name) + '</small></span><button class="lnk" data-act="ceBack" data-t="' + t + '" data-x="' + x + '">Add back</button></div>'; }).join(''); }).join('') + '</section>';
  return h;
};
TABOF.cedit = 'ex';
ACT.ceDay = function (el) { var d = el.getAttribute('data-d'); sheet('<h2>' + CDOW[d] + '</h2>' + Object.keys(CTPL).map(function (id) { return '<button class="btn ' + (DB.cplan[d] === id ? '' : 'sec') + ' mt" data-act="cePick" data-d="' + d + '" data-id="' + id + '">' + esc(CTPL[id].name) + '</button>'; }).join('')); };
ACT.cePick = function (el) { DB.cplan[el.getAttribute('data-d')] = el.getAttribute('data-id'); save(); sheet(null); rerender(); };
ACT.ceBack = function (el) { delete DB.coff[el.getAttribute('data-t')][el.getAttribute('data-x')]; save(); rerender(); };

/* ---- weekly check-in: measurements + fitness tests ---- */
var CIM = [
  ['waist', 'Waist', 'cm', 'At the navel, relaxed, not sucking in', -1, 0.5],
  ['chest', 'Chest', 'cm', 'Across the nipples, arms down', 0, 0.5],
  ['arm', 'Upper arm', 'cm', 'Right arm, around the biceps, relaxed', 1, 0.5],
  ['hip', 'Hips', 'cm', 'Widest part of the seat', -1, 0.5],
  ['thigh', 'Thigh', 'cm', 'Right thigh, halfway between hip and knee', 0, 0.5]
];
var CIT = [
  ['pushups', 'Push-ups', 'reps', 'As many good push-ups as you can in one go (knees down is fine; use the same style every week)', 1, 1],
  ['plank', 'Plank hold', 's', 'Forearm plank, body in one line, breathe normally. Stop when the hips sag', 1, 5, 'timer'],
  ['squats', 'Squats in 60 s', 'reps', 'Bodyweight squats to chair height for one minute', 1, 1, 'count'],
  ['tree', 'Tree pose balance', 's', 'Vrikshasana on your weaker leg, eyes open. Stop when the foot touches down (max 60 s)', 1, 5, 'timer']
];
var CI = null;
function ciAuto() {
  var w = merged('weight')[0], cl = compList(30), c = cl[cl.length - 1], k = today(), rest = avgOf(bodyKeys(7).map(function (x) { return bh(x).rest; }));
  var bp = merged('bp').filter(function (x) { return x.t > Date.now() - 7 * 86400000; });
  return { kg: c ? c.kg : w ? w.kg : null, fat: c ? c.fat : null, muscle: c ? (c.skmMass || c.muscle) : null, rhr: rest ? Math.round(rest) : null, bpS: bp.length ? Math.round(avgOf(bp.map(function (x) { return x.sys; }))) : null, bpD: bp.length ? Math.round(avgOf(bp.map(function (x) { return x.dia; }))) : null };
}
ROUTES.checkin = function () {
  cplan();
  var last = DB.checkin[DB.checkin.length - 1];
  if (!CI) { CI = {}; CIM.concat(CIT).forEach(function (m) { CI[m[0]] = last && last[m[0]] != null ? last[m[0]] : null; }); }
  var A = ciAuto(), wkn = DB.checkin.length + (last && last.k === today() ? 0 : 1);
  var h = head(DB.checkin.length ? 'Week ' + wkn + ' check-in' : 'Starting measurements', 'Same time each week: Sunday morning, before breakfast');
  h += '<section class="c"><span class="mk">FROM YOUR WATCH AND LOGS</span>' +
    repRow('Weight', A.kg ? n1(A.kg) + ' kg' : '—', A.kg ? '' : 'weigh on the watch or log it') + (A.fat ? repRow('Body fat', n1(A.fat) + '%', '') : '') + (A.muscle ? repRow('Skeletal muscle', n1(A.muscle) + ' kg', '') : '') +
    repRow('Resting heart rate', A.rhr || '—', '7-day average') + repRow('BP', A.bpS ? A.bpS + '/' + A.bpD : '—', '7-day average') + '</section>';
  var field = function (m) { var v = CI[m[0]]; return '<div class="cifield"><div class="f1"><b>' + m[1] + '</b><small>' + esc(m[3]) + '</small></div><div class="ciin"><button class="sb2" data-act="ciAdj" data-f="' + m[0] + '" data-d="-1">−</button><input id="ci_' + m[0] + '" type="number" inputmode="decimal" value="' + (v == null ? '' : v) + '" placeholder="—" data-inp="ciSet" data-chg="ciSet" data-f="' + m[0] + '"><button class="sb2" data-act="ciAdj" data-f="' + m[0] + '" data-d="1">+</button><span class="l">' + m[2] + '</span></div>' + (m[6] ? '<button class="mbtn sm ghost" data-act="ciTimer" data-f="' + m[0] + '" data-m="' + m[6] + '">' + (m[6] === 'timer' ? 'Stopwatch' : '60 s timer') + '</button>' : '') + '</div>'; };
  h += '<section class="c"><span class="mk">MEASUREMENTS · TAPE</span>' + CIM.map(field).join('') + '</section>';
  h += '<section class="c"><span class="mk">FITNESS TESTS</span>' + CIT.map(field).join('') + '<div class="l mt6">Skip any test on a day BP is 160 or more.</div></section>';
  h += '<section class="c"><span class="mk">PHOTO (OPTIONAL)</span><p class="p">A front photo each week shows change the tape misses. Kept only on this phone.</p>' + (CI.photo ? '<img class="ciph" src="data:image/jpeg;base64,' + CI.photo + '" alt="">' : '') + '<button class="mbtn sm ghost mt" data-act="ciPhoto">' + (CI.photo ? 'Retake' : 'Add photo') + '</button></section>';
  h += '<button class="btn big" data-act="ciSave">Save check-in</button>';
  return h;
};
TABOF.checkin = 'ex';
INP.ciSet = CHG.ciSet = function (el) { var v = el.value.trim(); CI[el.getAttribute('data-f')] = v === '' ? null : +v; };
ACT.ciAdj = function (el) { var f = el.getAttribute('data-f'), m = CIM.concat(CIT).filter(function (x) { return x[0] === f; })[0], v = CI[f]; CI[f] = Math.max(0, Math.round(((v == null ? (m[2] === 'cm' ? (f === 'waist' ? 90 : f === 'arm' ? 32 : f === 'thigh' ? 55 : 100) : 0) : v) + +el.getAttribute('data-d') * m[5]) * 10) / 10); rerender(); };
ACT.ciPhoto = function () { pickImages('image/*', false, true).then(function (f) { if (!f.length) return; var im = new Image(); im.onload = function () { var s = Math.min(1, 480 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = im.width * s; c.height = im.height * s; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); CI.photo = c.toDataURL('image/jpeg', 0.7).split(',')[1]; rerender(); }; im.src = 'data:' + f[0].mime + ';base64,' + f[0].data; }); };
var CIW = null;
ACT.ciTimer = function (el) {
  var f = el.getAttribute('data-f'), mode = el.getAttribute('data-m');
  CIW = { f: f, mode: mode, t0: 0, run: false, n: 0 };
  sheet('<h2>' + (mode === 'timer' ? 'Stopwatch' : '60 seconds') + '</h2><div class="ciw num" id="ciw">' + (mode === 'timer' ? '0' : '60') + '</div>' + (mode === 'count' ? '<p class="p ctrtxt">Count your squats; type the number when the beep sounds.</p>' : '<p class="p ctrtxt">Tap Start when you\'re in position, Stop when you have to come out.</p>') + '<button class="btn big" id="ciwb" data-act="ciTick">Start</button>');
};
ACT.ciTick = function () {
  var b = document.getElementById('ciwb');
  if (!CIW.run) {
    CIW.run = true; CIW.t0 = Date.now(); b.textContent = CIW.mode === 'timer' ? 'Stop' : 'Stop early'; feel('tick');
    CIW.iv = setInterval(function () { var s = (Date.now() - CIW.t0) / 1000, e = document.getElementById('ciw'); if (!e) return clearInterval(CIW.iv); if (CIW.mode === 'timer') e.textContent = Math.floor(s); else { e.textContent = Math.max(0, 60 - Math.floor(s)); if (s >= 60) { clearInterval(CIW.iv); feel('done'); try { native('beep'); } catch (x) { } CIW.run = false; sheet(null); toast('Time! Type how many squats'); setTimeout(function () { var i = document.getElementById('ci_squats'); if (i) i.focus(); }, 300); } } }, 200);
  } else {
    clearInterval(CIW.iv); CIW.run = false; var s = Math.floor((Date.now() - CIW.t0) / 1000); feel('done');
    if (CIW.mode === 'timer') { CI[CIW.f] = s; sheet(null); rerender(); } else sheet(null);
  }
};
ACT.ciSave = function () {
  CIM.concat(CIT).forEach(function (m) { var e = document.getElementById('ci_' + m[0]); if (e && e.value.trim() !== '') CI[m[0]] = +e.value; });
  var any = CIM.concat(CIT).some(function (m) { return CI[m[0]] != null; }); if (!any) return toast('Add at least one measurement or test');
  var A = ciAuto(), rec = Object.assign({ t: Date.now(), k: today() }, A, CI);
  var last = DB.checkin[DB.checkin.length - 1];
  if (last && last.k === today()) DB.checkin[DB.checkin.length - 1] = rec; else DB.checkin.push(rec);
  save(); CI = null; feel('done'); go('cprog');
};

/* ---- progress: before and after ---- */
function ciDelta(f, dir, first, last, unit, dp) {
  if (!first || !last || first[f] == null || last[f] == null) return null;
  var d = last[f] - first[f], good = dir === 0 ? null : (d * dir > 0), col = dir === 0 || Math.abs(d) < 0.01 ? 'var(--mute)' : good ? PAL.ok : PAL.warn;
  return { d: d, txt: (d > 0 ? '+' : d < 0 ? '−' : '') + (dp ? n1(Math.abs(d)) : Math.round(Math.abs(d))) + (unit || ''), col: col };
}
ROUTES.cprog = function () {
  cplan(); var k = today(), C = DB.checkin, first = C[0], last = C[C.length - 1];
  var h = '<h1 class="big">Progress</h1>';
  /* before and after */
  if (C.length >= 2) {
    var rows = [['kg', 'Weight', ' kg', -1, 1], ['fat', 'Body fat', '%', -1, 1], ['muscle', 'Muscle', ' kg', 1, 1]].concat(CIM.map(function (m) { return [m[0], m[1], ' cm', m[4], 1]; })).concat([['bpS', 'BP (top)', '', -1, 0], ['rhr', 'Resting HR', '', -1, 0]]).concat(CIT.map(function (m) { return [m[0], m[1], m[2] === 's' ? ' s' : '', m[4], 0]; }));
    h += '<section class="c"><div class="row sb"><span class="mk">BEFORE → NOW</span><span class="l">' + niceDate(first.k) + ' → ' + niceDate(last.k) + ' · ' + C.length + ' check-ins</span></div><div class="cba">' +
      rows.map(function (r) { var D = ciDelta(r[0], r[3], first, last, r[2], r[4]); if (!D) return ''; var series = C.map(function (c) { return c[r[0]]; }); return '<div class="cbar"><span class="f1"><b>' + r[1] + '</b><small>' + (r[4] ? n1(first[r[0]]) : first[r[0]]) + r[2] + ' → ' + (r[4] ? n1(last[r[0]]) : last[r[0]]) + r[2] + '</small></span>' + sparkLine(series, D.col).replace('class="bsp"', 'class="bsp inl"') + '<b class="num" style="color:' + D.col + '">' + D.txt + '</b></div>'; }).join('') + '</div>';
    var ph = C.filter(function (c) { return c.photo; });
    if (ph.length >= 2) h += '<div class="cphotos"><div><img src="data:image/jpeg;base64,' + ph[0].photo + '" alt=""><small>' + niceDate(ph[0].k) + '</small></div><div><img src="data:image/jpeg;base64,' + ph[ph.length - 1].photo + '" alt=""><small>' + niceDate(ph[ph.length - 1].k) + '</small></div></div>';
    h += '</section>';
  } else h += '<section class="c"><span class="mk">BEFORE → NOW</span><p class="p mt6">' + (C.length ? 'Your starting point is saved (' + niceDate(first.k) + '). Do the next check-in in a week to see the change.' : 'Take your starting measurements and 4 quick tests. Each week after, Arogya shows the change from week 1.') + '</p><button class="mbtn sm mt" data-act="go" data-to="checkin">' + (C.length ? 'Open check-in' : 'Start week 1') + '</button></section>';
  /* sessions and streak */
  var weeks = []; for (var w = 0; w < 4; w++) weeks.push(addDays(weekStart(k), -7 * w));
  var sess = 0, plan = 0, streak = 0, broke = false;
  weeks.forEach(function (ws, i) { var n = 0, p = 0; for (var d = 0; d < 7; d++) { var dk = addDays(ws, d); if (dk > k) continue; var t = cdayTpl(dk); if (t.type === 'r') continue; p++; if (cDone(dk)) n++; } sess += n; plan += p; if (i > 0 || n >= 4) { if (!broke && n >= 4) streak++; else if (i > 0) broke = true; } });
  h += '<section class="c"><div class="row sb"><div><span class="mk">SESSIONS · 4 WEEKS</span><div class="num" style="font-size:34px">' + sess + '<span class="l" style="font-size:13px"> of ' + plan + ' planned</span></div></div><div style="text-align:right"><span class="mk">STREAK</span><div class="num" style="font-size:34px;color:' + PAL.warn + '">' + streak + ' wk</div><div class="l">weeks with 4+ sessions</div></div></div></section>';
  /* sets per body part this week */
  var parts = { Chest: 0, Back: 0, Arms: 0, Legs: 0, Shoulders: 0, Core: 0 };
  cWeek(k).forEach(function (d) { var L = DB.clog[d]; if (!L || !L.ex) return; Object.keys(L.ex).forEach(function (ek) { if (CPART[ek]) parts[CPART[ek]] += L.ex[ek].sets.filter(function (r) { return r > 0; }).length; }); });
  var mx = Math.max.apply(null, Object.keys(parts).map(function (p) { return parts[p]; })) || 1, low = Object.keys(parts).sort(function (a, b) { return parts[a] - parts[b]; })[0];
  h += '<section class="c"><span class="mk">SETS PER BODY PART · THIS WEEK</span><div class="cbars">' + Object.keys(parts).map(function (p) { return '<div><small>' + parts[p] + '</small><i style="height:' + Math.max(4, parts[p] / mx * 90) + 'px;background:' + (parts[p] >= mx * 0.6 ? PAL.ok : parts[p] ? PAL.acc : 'var(--track)') + '"></i><span>' + p + '</span></div>'; }).join('') + '</div>' +
    (mx > 1 && parts[low] < mx * 0.5 ? '<div class="cwarn mt">' + low + ' got the least work this week.' + (cMissed(k).length ? ' ' + CDOW[fromKey(cMissed(k)[0]).getDay()] + '\'s session was missed: it shows up as a catch-up on your walk day.' : '') + '</div>' : '') + '</section>';
  /* getting stronger */
  var ek = Object.keys(CPART).filter(function (e) { return Object.keys(DB.clog).some(function (d) { return DB.clog[d].ex && DB.clog[d].ex[e]; }); }).slice(0, 8);
  if (ek.length) h += '<section class="c"><span class="mk">GETTING STRONGER</span>' + ek.map(function (e) {
    var ks = Object.keys(DB.clog).filter(function (d) { return DB.clog[d].ex && DB.clog[d].ex[e]; }).sort(), a = DB.clog[ks[0]].ex[e], b = DB.clog[ks[ks.length - 1]].ex[e], W = WX[e];
    var best = function (x) { return Math.max.apply(null, x.sets); }, bandUp = a.band && b.band && a.band !== b.band;
    var stuck = ks.length >= 3 && ks.slice(-3).every(function (d) { var x = DB.clog[d].ex[e]; return !x.sets.every(function (r) { return r >= x.target; }); });
    return '<div class="cnext"><div class="row sb"><b>' + esc(W[0]) + '</b><span class="l">' + (bandUp ? bandName(a.band).toLowerCase() + ' → <b style="color:' + PAL.ok + '">' + bandName(b.band).toLowerCase() + '</b>' : stuck ? 'stuck' : ks.length + ' sessions') + '</span></div><small>' + a.sets.length + '×' + best(a) + ' → ' + b.sets.length + '×' + best(b) + (W[3] === 'time' ? ' s' : '') + (stuck ? ' · try a slower lowering, 3 seconds down' : '') + '</small></div>';
  }).join('') + '</section>';
  /* yoga */
  var ys = [], yMin = 0, surya = 0; bodyKeys(28).forEach(function (d) { dayActs(d).forEach(function (y) { if (y.kind === 'yoga') { ys.push(d); yMin += y.min || 0; if (/Surya/i.test(y.name || '')) surya += 6; } }); });
  var yd = {}; ys.forEach(function (d) { yd[d] = 1; });
  var bpY = [], bpN = []; bodyKeys(28).forEach(function (d) { var b = bpOn(addDays(d, 1), true); if (!b) return; (yd[d] ? bpY : bpN).push(b.sys); });
  var bpd = bpY.length >= 2 && bpN.length >= 2 ? Math.round(avgOf(bpY) - avgOf(bpN)) : null;
  h += '<section class="c"><span class="mk">YOGA · 4 WEEKS</span><div class="row sb mt6"><div><div class="num" style="font-size:30px">' + Math.round(yMin) + '<span class="l" style="font-size:13px"> min</span></div><div class="l">' + Object.keys(yd).length + ' days' + (surya ? ' · Surya namaskar ' + surya + ' rounds' : '') + '</div></div>' + (bpd != null ? '<div style="text-align:right"><div class="num" style="font-size:30px;color:' + (bpd <= 0 ? PAL.ok : PAL.warn) + '">' + (bpd > 0 ? '+' : bpd < 0 ? '−' : '') + Math.abs(bpd) + '</div><div class="l">next-morning BP after yoga days</div></div>' : '') + '</div></section>';
  h += '<button class="lnk ctr" data-act="go" data-to="cplan">Back to my plan</button>';
  return h;
};
TABOF.cprog = 'ex';

/* ---- the plan on the Exercise tab ---- */
(function () {
  var x0 = ROUTES.ex;
  ROUTES.ex = function () {
    cplan(); var k = today(), wk = cWeek(k), done = wk.filter(function (d) { return cdayTpl(d).type !== 'r' && cDone(d); }).length, planned = wk.filter(function (d) { return cdayTpl(d).type !== 'r'; }).length;
    var t = cdayTpl(k), miss = cMissed(k), cu = (t.type === 'w' || t.type === 'r') && miss.length ? cdayTpl(miss[miss.length - 1]) : null;
    var card = cStrip(k, done, planned).replace('<section class="c">', '<section class="c" data-act="go" data-to="cplan">') +
      '<button class="c ctoday sm" data-act="go" data-to="cplan"><span class="mk">TODAY</span><span class="ct">' + esc(cu ? 'Catch up: ' + cu.name : t.name) + '</span><span class="l2">' + (cDone(k) ? '✓ Done' : 'Open my plan ›') + '</span></button>';
    return x0.apply(this, arguments).replace('</header>', '</header>' + card);
  };
})();
/* Sunday reminder on Home */
(function () {
  var h0 = ROUTES.home;
  ROUTES.home = function () {
    var h = h0.apply(this, arguments); cplan();
    var last = DB.checkin[DB.checkin.length - 1], due = fromKey(today()).getDay() === 0 && (!last || Date.now() - last.t > 5 * 86400000);
    return due ? h.replace('<section class="pday">', '<button class="qlbig" data-act="go" data-to="checkin"><span class="qli">' + icon('scale', 22) + '</span><span class="f1"><b>Weekly check-in</b><small>Measurements and 4 quick tests, about 6 min</small></span><span class="qlgo">' + icon('chev', 20) + '</span></button><section class="pday">') : h;
  };
})();
