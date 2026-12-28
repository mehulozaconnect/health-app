/* BP at a glance: today, 7-day and 30-day averages, judged on the top and bottom numbers separately (the higher category wins),
   plus mean arterial pressure and pulse pressure. Adding the two numbers together is not used: it hides a high top number. */
'use strict';
function bpCat(s, d) {
  if (s >= 180 || d >= 120) return ['Very high', 'bad', 4];
  if (s >= 140 || d >= 90) return ['Stage 2', 'bad', 3];
  if (s >= 130 || d >= 80) return ['Stage 1', 'warn', 2];
  if (s >= 120) return ['Elevated', 'warn', 1];
  return ['Normal', 'ok', 0];
}
function bpSpan(from, to) {
  var r = merged('bp').filter(function (x) { return x.t >= from && x.t < to; });
  if (!r.length) return null;
  var s = Math.round(avgOf(r.map(function (x) { return x.sys; }))), d = Math.round(avgOf(r.map(function (x) { return x.dia; })));
  return { s: s, d: d, n: r.length, map: Math.round(d + (s - d) / 3), pp: s - d, cat: bpCat(s, d) };
}
function bpSummary() {
  var now = Date.now(), t0 = fromKey(today()).getTime(), D = 86400000;
  return { today: bpSpan(t0, now + 1), w: bpSpan(now - 7 * D, now + 1), wP: bpSpan(now - 14 * D, now - 7 * D), m: bpSpan(now - 30 * D, now + 1), mP: bpSpan(now - 60 * D, now - 30 * D) };
}
function bpTrend(a, b) { if (!a || !b) return ''; var d = a.s - b.s; return Math.abs(d) < 2 ? '<em class="bpt">steady</em>' : '<em class="bpt" style="color:' + (d < 0 ? PAL.ok : PAL.warn) + '">' + (d < 0 ? '↓ ' : '↑ ') + Math.abs(d) + '</em>'; }
function bpCol(c) { return PAL[c[1]]; }
function bpGlance() {
  var S = bpSummary(), goal = DB.settings.bpGoal || [130, 80];
  if (!S.m) return '';
  var col = function (lab, x, tr) {
    if (!x) return '<div class="bpc"><span class="l">' + lab + '</span><b class="num">—</b><small>no reading</small></div>';
    return '<div class="bpc"><span class="l">' + lab + '</span><b class="num" style="color:' + bpCol(x.cat) + '">' + x.s + '/' + x.d + '</b><span class="chip ' + (x.cat[1] === 'ok' ? 'g' : x.cat[1] === 'warn' ? 'w' : 'r') + '">' + x.cat[0] + '</span><small>' + x.n + ' reading' + (x.n > 1 ? 's' : '') + (tr || '') + '</small></div>';
  };
  var ref = S.w || S.m, mapOk = ref.map < 100, ppOk = ref.pp <= 60, atGoal = ref.s < goal[0] && ref.d < goal[1];
  return '<section class="c bpg"><div class="row sb"><span class="mk">BP AT A GLANCE</span><button class="lnk" data-act="bpGoalSet">Target ' + goal[0] + '/' + goal[1] + '</button></div>' +
    '<div class="bpcols">' + col('Today', S.today) + col('7 days', S.w, S.wP ? ' · ' + bpTrend(S.w, S.wP) : '') + col('30 days', S.m, S.mP ? ' · ' + bpTrend(S.m, S.mP) : '') + '</div>' +
    '<div class="bprow"><span class="f1"><b>Average arterial pressure</b><small>bottom + (top − bottom) ÷ 3 · under 100 is generally fine</small></span><b class="num" style="color:' + (mapOk ? PAL.ok : PAL.warn) + '">' + ref.map + '</b></div>' +
    '<div class="bprow"><span class="f1"><b>Pulse pressure</b><small>top − bottom · often over 60 is worth mentioning to your doctor</small></span><b class="num" style="color:' + (ppOk ? PAL.ok : PAL.warn) + '">' + ref.pp + '</b></div>' +
    '<p class="p mt6">' + (atGoal ? 'Your ' + (S.w ? '7-day' : '30-day') + ' average is <b style="color:' + PAL.ok + '">at your target</b> of under ' + goal[0] + '/' + goal[1] + '.' : 'Your ' + (S.w ? '7-day' : '30-day') + ' average is <b style="color:' + PAL.warn + '">above your target</b> of under ' + goal[0] + '/' + goal[1] + (ref.s >= goal[0] && ref.d < goal[1] ? ': the top number is the one to bring down.' : ref.d >= goal[1] && ref.s < goal[0] ? ': the bottom number is the one to bring down.' : '.')) + ' Each number is judged on its own, and the higher category counts.</p></section>';
}
ACT.bpGoalSet = function () {
  var opts = [[120, 80], [130, 80], [135, 85], [140, 90]];
  sheet('<h2>Your BP target</h2><p class="p">Under 130/80 is the guideline goal for most adults on treatment. Use the target your doctor gave you if it\'s different.</p>' + opts.map(function (o) { var on = (DB.settings.bpGoal || [130, 80])[0] === o[0]; return '<button class="btn ' + (on ? '' : 'sec') + ' mt" data-act="bpGoalPick" data-s="' + o[0] + '" data-d="' + o[1] + '">Under ' + o[0] + '/' + o[1] + '</button>'; }).join(''));
};
ACT.bpGoalPick = function (el) { DB.settings.bpGoal = [+el.getAttribute('data-s'), +el.getAttribute('data-d')]; save(); sheet(null); rerender(); };
(function () {
  var b0 = ROUTES.bp;
  ROUTES.bp = function () { var h = b0.apply(this, arguments), g = bpGlance(); var i = h.indexOf('<button class="gt w2 bpcta"'); return i > 0 ? h.slice(0, i) + g + h.slice(i) : h + g; };
  var h0 = ROUTES.home;
  ROUTES.home = function () {
    var h = h0.apply(this, arguments), S = bpSummary(); if (!S.m) return h;
    var cell = function (lab, x) { return '<span><small>' + lab + '</small><b class="num" style="color:' + (x ? bpCol(x.cat) : 'var(--mute)') + '">' + (x ? x.s + '/' + x.d : '—') + '</b></span>'; };
    var ref = S.w || S.m;
    var card = '<button class="c bphome" data-act="go" data-to="bp"><div class="row sb"><span class="mk">BLOOD PRESSURE</span><span class="chip ' + (ref.cat[1] === 'ok' ? 'g' : ref.cat[1] === 'warn' ? 'w' : 'r') + '">' + (S.w ? '7-day: ' : '30-day: ') + ref.cat[0] + '</span></div><div class="bph">' + cell('Today', S.today) + cell('7 days', S.w) + cell('30 days', S.m) + '</div></button>';
    var at = h.indexOf('<button class="c mins"'); return at > 0 ? h.slice(0, at) + card + h.slice(at) : h;
  };
})();
