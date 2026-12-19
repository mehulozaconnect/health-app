/* Prakriti: light sage and saffron, soft serif numbers. The default look from build 82. */
'use strict';
THEMES.unshift(['prakriti', 'Prakriti', 'Light sage and saffron, calm', 0, '#EEF1E8', '#2E7D4F', '#E2892B', 'new', 1]);
(function () { var o = themeOf; themeOf = function () { if (!DB.settings.themeV5) { DB.settings.themeV5 = 1; DB.settings.themeV4 = 1; DB.settings.themeV3 = 1; DB.settings.theme = 'prakriti'; DB.settings.themeRotate = false; } return o(); }; })();

/* Home: the day card (score, how far the day has gone, the four areas) */
function praHero(A, bp, sl, k, isT) {
  var y = dayA(addDays(k, -1)), d = A.score != null && y && y.score != null ? A.score - y.score : null;
  var now = new Date(), m = now.getHours() * 60 + now.getMinutes(), f = isT ? clamp((m - 360) / (22 * 60 - 360), 0, 1) : 1;
  var early = dayEarly(k);
  var g = A.score == null ? 'Log your first meal' : early ? 'Day in progress' : A.score >= 80 ? 'Great day' : A.score >= 70 ? 'Good day' : A.score >= 55 ? 'Fair day' : 'Tough day';
  /* compare with yesterday only once today is nearly over (8 pm), or for a past day: earlier it would set half a day against a whole one */
  if (isT && now.getHours() < 20) d = null;
  var q = function (lab, to, val, col, sub) { return '<button class="pq" data-act="go" data-to="' + to + '"><small>' + lab + '</small><b class="num"' + (col ? ' style="color:' + col + '"' : '') + '>' + val + '</b><em>' + sub + '</em></button>'; };
  var bpc = bp ? (bp.sys < 130 && bp.dia < 85 ? '' : bp.sys < 140 ? PAL.warn : PAL.bad) : '';
  return '<section class="pday"><span class="mk">' + (isT ? 'TODAY\'S HABITS · SO FAR' : 'HABITS THIS DAY') + '</span><button class="psc" data-act="go" data-to="ins"><b class="num" style="color:' + (early ? '#8A958D' : hscol(A.score)) + '">' + (A.score == null ? '—' : A.score) + '</b><span>' + g + (isT && !early ? ' so far' : '') + (early && A.score != null ? '<br>Builds up as you eat, move and drink water' : '') + (d != null ? '<br>' + (d > 0 ? 'up ' + d : d < 0 ? 'down ' + -d : 'same as') + ' on ' + (isT ? 'yesterday' : 'the day before') : '') + '</span></button>' +
    (isT ? '<div class="ppath"><i style="width:' + (f * 100).toFixed(1) + '%"></i><s style="left:' + (f * 100).toFixed(1) + '%"></s></div><div class="ppl"><span>6 am</span><span>now · ' + hm(Date.now()) + '</span><span>10 pm</span></div>' : '') +
    '<div class="pqs">' +
    q('Food', 'food', A.food == null ? '—' : A.food, '', A.n ? n0(A.kcal) + ' kcal' : 'not logged') +
    q('Sleep', 'sleep', A.sleep == null ? '—' : A.sleep, '', sl && (sl.asleep || sl.min) ? hmin(sl.asleep || sl.min) : 'no data') +
    q('Move', 'yoga', A.move == null ? '—' : A.move, '', (A.steps ? n0(A.steps) + ' steps' : A.actMin + ' active min')) +
    q('BP', 'bp', bp ? bp.sys + '/' + bp.dia : '—', bpc, bp ? (dkey(new Date(bp.t)) === k ? hm(bp.t) : ago(bp.t)) : 'log a reading') + '</div></section>';
}
