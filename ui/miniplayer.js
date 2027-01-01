/* While a pranayama, yoga or workout session plays, every screen shows a bar above the menu:
   what's playing now, time left in this step, Pause/Resume and Stop. Tap it to open the player. */
'use strict';
var MPI = null;
function mpPaint() {
  var el = document.getElementById('mini');
  if (!XS && AND && AND.sessionState) { try { if (JSON.parse(native('sessionState') || '{}').run) { XS = xsLoad(); if (XS) XS.nat = true; } } catch (e) { } }
  var st = XS && !XS.done ? xsState() : { run: false };
  if (!st.run || cur.name === 'exrun') { if (el) el.style.display = 'none'; document.body.classList.remove('hasmini'); return; }
  if (!el) { el = document.createElement('div'); el.id = 'mini'; document.body.appendChild(el); }
  var s = XS.steps[Math.max(0, st.i)] || {}, it = s.item ? exName(s.item) : XS.name;
  var left = s.wait ? '' : Math.max(0, Math.ceil(s.sec - st.ms / 1000)), total = 0;
  for (var i = Math.max(0, st.i); i < XS.steps.length; i++) total += XS.steps[i].sec || 0;
  total = Math.max(0, Math.round(total - st.ms / 1000));
  var ph = s.title && s.title !== it ? s.title : (s.sub || '');
  el.style.display = 'flex'; document.body.classList.add('hasmini');
  el.innerHTML = '<button class="mpmain" data-act="go" data-to="exrun"><span class="mpdot' + (st.paused ? ' p' : '') + '"></span><span class="f1"><b>' + esc(it) + (ph ? ' · ' + esc(ph) : '') + '</b><small>' + (st.paused ? 'Paused' : left !== '' ? left + ' s in this step' : 'Tap Done when the set is finished') + ' · ' + mmss(total) + ' left</small></span></button>' +
    '<button class="mpb" data-act="xsCtl" data-a="pause" aria-label="' + (st.paused ? 'Resume' : 'Pause') + '">' + icon(st.paused ? 'play' : 'pause', 20) + '</button>' +
    '<button class="mpb st" data-act="xsCtl" data-a="stop" aria-label="Stop">■</button>';
}
(function () {
  var r0 = render;
  render = function () { var x = r0.apply(this, arguments); mpPaint(); return x; };
  clearInterval(MPI); MPI = setInterval(mpPaint, 1000);
})();
