/* Health report: heart, BP, sleep, body, activity and food read together, doctor flags first,
   then 3–5 recommendations, each tied to the readings behind it. Plus ECG results imported from Samsung Health Monitor. */
'use strict';
function ensureRep() { if (!DB.ecg) DB.ecg = []; if (!DB.compHist) DB.compHist = {}; }
ensureRep();
(function () { var r0 = render; render = function () { ensureRep(); return r0.apply(this, arguments); }; })();
/* keep body composition beyond Samsung's 120-day window */
(function () {
  var m0 = mergeBody;
  mergeBody = function (h) { m0(h); ensureRep(); ((h && h.body) || []).forEach(function (b) { if (b.kg) DB.compHist[b.t] = b; }); };
})();
function compList(days) { ensureRep(); var c = Date.now() - days * 86400000; return Object.keys(DB.compHist).map(function (t) { return DB.compHist[t]; }).filter(function (b) { return b.t >= c; }).sort(function (a, b) { return a.t - b.t; }); }

/* ---------- ECG from Samsung Health Monitor (PDF or screenshot) ---------- */
var ECGL = { normal: ['Normal (sinus rhythm)', 'ok'], afib: ['Signs of AFib', 'bad'], inconclusive: ['Inconclusive', 'warn'], other: ['Other result', 'warn'] };
ACT.ecgAdd = function () {
  sheet('<h2>Add an ECG</h2><p class="p">In <b>Samsung Health Monitor</b>, open the ECG, tap <b>Share</b> or <b>Export PDF</b>, and pick that PDF here. A screenshot of the result also works.</p><button class="btn mt" data-act="ecgPick">Pick PDF or screenshot</button><button class="btn sec mt" data-act="ecgManual">Type the result myself</button>');
};
ACT.ecgPick = function () {
  if (!DB.settings.gkey) return aiErr(new Error('NOKEY'));
  pickImages('application/pdf,image/*', false).then(function (fs) {
    if (!fs.length) return;
    sheet('<h2>Reading your ECG…</h2><div class="spin"></div>');
    return (/pdf/.test(fs[0].mime) ? Promise.resolve(fs[0]) : shrink(fs[0])).then(function (f) {
      var prompt = 'This is an ECG report from Samsung Health Monitor (a PDF or a screenshot of the result). Read what it says; do not interpret the waveform yourself. Return JSON only: {"is_ecg": true|false, "date_time": "YYYY-MM-DD HH:MM" or "", "result_text": "the classification exactly as printed, e.g. Sinus rhythm", "classification": "normal"|"afib"|"inconclusive"|"other", "avg_hr": number or null, "symptoms": "symptoms noted on the report, or empty"}. Sinus rhythm = normal. Atrial fibrillation / AFib = afib. Inconclusive, poor recording, high or low heart rate = inconclusive.';
      return gQuick([{ inline_data: { mime_type: f.mime, data: f.data } }, { text: prompt }], { json: true, temp: 0 }, 45000, 2);
    }).then(function (j) {
      if (Array.isArray(j)) j = j[0] || {};
      if (!j || j.is_ecg === false) return sheet('<h2>That doesn\'t look like an ECG report</h2><p class="p">Pick the PDF that Samsung Health Monitor exports, or a screenshot of the ECG result screen.</p><button class="btn mt" data-act="ecgPick">Try another</button>');
      ECGD = { t: j.date_time ? new Date(j.date_time.replace(' ', 'T')).getTime() || Date.now() : Date.now(), cls: ECGL[j.classification] ? j.classification : 'other', text: j.result_text || '', hr: +j.avg_hr || null, sym: j.symptoms || '', src: 'Samsung Health Monitor' };
      ecgConfirm();
    });
  }).catch(function (e) { sheet(null); aiErr(e); });
};
var ECGD = null;
function ecgConfirm() {
  var d = new Date(ECGD.t);
  sheet('<h2>Save this ECG?</h2><div class="c" style="margin:10px 0"><div class="mk">' + niceDate(dkey(d)).toUpperCase() + ' · ' + hm(ECGD.t) + '</div><div class="mh2" style="color:' + PAL[ECGL[ECGD.cls][1]] + '">' + esc(ECGD.text || ECGL[ECGD.cls][0]) + '</div>' + (ECGD.hr ? '<div class="l">Average heart rate ' + ECGD.hr + '</div>' : '') + (ECGD.sym ? '<div class="l">Symptoms: ' + esc(ECGD.sym) + '</div>' : '') + '</div>' +
    '<div class="mchips">' + Object.keys(ECGL).map(function (c) { return '<button class="' + (ECGD.cls === c ? 'on' : '') + '" data-act="ecgCls" data-c="' + c + '">' + ECGL[c][0].replace(' (sinus rhythm)', '') + '</button>'; }).join('') + '</div>' +
    '<button class="btn mt" data-act="ecgSave">Save</button>');
}
ACT.ecgCls = function (el) { ECGD.cls = el.getAttribute('data-c'); if (!ECGD.text || ECGD.manual) ECGD.text = ECGL[ECGD.cls][0]; ecgConfirm(); };
ACT.ecgManual = function () { ECGD = { t: Date.now(), cls: 'normal', text: 'Normal (sinus rhythm)', hr: null, sym: '', src: 'You', manual: true }; ecgConfirm(); };
ACT.ecgSave = function () { ensureRep(); DB.ecg.push(ECGD); DB.ecg.sort(function (a, b) { return a.t - b.t; }); save(); sheet(null); feel('done'); toast('ECG saved'); ECGD = null; rerender(); };
ACT.ecgDel = function (el) { var t = +el.getAttribute('data-t'); DB.ecg = DB.ecg.filter(function (e) { return e.t !== t; }); save(); rerender(); };

/* ---------- the numbers behind the report ---------- */
function repData(days) {
  var keys = bodyKeys(days), prevK = []; for (var i = 1; i <= days; i++) prevK.push(addDays(keys[0], -i));
  var t0 = fromKey(keys[0]).getTime(), p0 = fromKey(prevK[prevK.length - 1]).getTime(), H = DB.health || {};
  var bpAll = merged('bp'), bp = bpAll.filter(function (x) { return x.t >= t0; }), bpP = bpAll.filter(function (x) { return x.t >= p0 && x.t < t0; });
  var am = bp.filter(function (x) { return new Date(x.t).getHours() < 12; }), pm = bp.filter(function (x) { return new Date(x.t).getHours() >= 12; });
  var mean = function (a, f) { return a.length ? Math.round(avgOf(a.map(f))) : null; };
  var R = periodA(keys), D = {
    days: days, keys: keys, R: R,
    rest: avgOf(keys.map(function (k) { return bh(k).rest; })), restP: avgOf(prevK.map(function (k) { return bh(k).rest; })),
    night: avgOf(keys.map(function (k) { return bh(k).nightHr; })), nightP: avgOf(prevK.map(function (k) { return bh(k).nightHr; })),
    hrv: DB.finger.filter(function (f) { return f.hrv && f.t >= t0; }).map(function (f) { return f.hrv; }), hrvP: DB.finger.filter(function (f) { return f.hrv && f.t >= p0 && f.t < t0; }).map(function (f) { return f.hrv; }),
    irr: (H.irregular || []).filter(function (x) { return /DETECT/i.test(x.status) && x.t >= Date.now() - 90 * 86400000; }),
    ecg: (DB.ecg || []).filter(function (e) { return e.t >= Date.now() - 365 * 86400000; }),
    apnea: (H.apnea || []).slice().sort(function (a, b) { return b.t - a.t; })[0] || null,
    bp: bp, bpS: mean(bp, function (x) { return x.sys; }), bpD: mean(bp, function (x) { return x.dia; }), bpSP: mean(bpP, function (x) { return x.sys; }),
    bpAm: mean(am, function (x) { return x.sys; }), bpPm: mean(pm, function (x) { return x.sys; }), bpHi: bp.filter(function (x) { return x.sys >= 180 || x.dia >= 110; }),
    bpLast: bpAll[0] || null, meds: medStats(keys),
    sleep: keys.map(function (k) { return sleepFor(k); }).filter(Boolean), perf: avgOf(keys.map(slPerf)), cons: avgOf(keys.map(function (k) { var c = slConsist(k); return c ? c.pct : null; })),
    ox: keys.map(function (k) { return bh(k).spo2; }).filter(Boolean),
    comp: compList(days + 60), steps: avgOf(keys.map(function (k) { return stepsFor(k); })), work: workouts(keys),
    sugar: merged('sugar').filter(function (x) { return x.t >= t0; }), links: bodyLinks()
  };
  D.oxFlag = D.ox.filter(function (o) { return o.low >= 3 || o.min < 88; });
  D.asleep = avgOf(D.sleep.map(function (s) { return s.asleep; }));
  D.fasting = D.sugar.filter(function (x) { return /fast/i.test(x.type || ''); });
  D.short = keys.filter(function (k) { var s = sleepFor(k); return s && s.asleep < 360; });
  /* BP the morning after a short night vs a full one */
  var aShort = [], aFull = []; keys.forEach(function (k) { var s = sleepFor(k), b = bpOn(k, true); if (!s || !b || new Date(b.t).getHours() >= 12) return; (s.asleep < 360 ? aShort : aFull).push(b.sys); });
  D.bpShort = aShort.length >= 2 && aFull.length >= 2 ? Math.round(avgOf(aShort) - avgOf(aFull)) : null;
  return D;
}
function repFlags(D) {
  var F = [];
  if (D.bpHi.length) F.push(['bad', 'Very high BP reading', D.bpHi[0].sys + '/' + D.bpHi[0].dia + ' on ' + niceDate(dkey(new Date(D.bpHi[0].t))) + '. If you get a reading this high with headache, chest pain or breathlessness, get medical help straight away.']);
  else if (D.bpS && D.bp.length >= 3 && (D.bpS >= 140 || D.bpD >= 90)) F.push(['warn', 'BP above target', 'Averaging ' + D.bpS + '/' + D.bpD + ' over ' + D.bp.length + ' readings. Show this report to your doctor.']);
  if (D.irr.length) F.push(['bad', 'Irregular rhythm alert from the watch', D.irr.length + ' alert' + (D.irr.length > 1 ? 's' : '') + ' in the last 90 days, latest ' + niceDate(dkey(new Date(D.irr[D.irr.length - 1].t))) + '. Take an ECG on the watch and see a doctor.']);
  var af = D.ecg.filter(function (e) { return e.cls === 'afib'; });
  if (af.length) F.push(['bad', 'ECG showed signs of AFib', 'On ' + niceDate(dkey(new Date(af[af.length - 1].t))) + '. Share the ECG PDF with your doctor.']);
  else if (D.ecg.filter(function (e) { return e.cls === 'inconclusive'; }).length >= 2) F.push(['warn', 'Several inconclusive ECGs', 'Sit still with your arm resting when you record. If it keeps happening, ask your doctor for a 12-lead ECG.']);
  if (D.apnea && /^DETECTED/i.test(D.apnea.sign)) F.push(['bad', 'Signs of sleep apnea', 'From the watch\'s check on ' + niceDate(dkey(new Date(D.apnea.t))) + '. Sleep apnea raises BP; ask your doctor about a sleep study.']);
  if (D.oxFlag.length >= 3) F.push(['warn', 'Oxygen dips at night', 'Below 90% on ' + D.oxFlag.length + ' nights. Mention it to your doctor, especially alongside high BP.']);
  if (D.rest && D.rest > 90) F.push(['warn', 'High resting heart rate', 'Averaging ' + Math.round(D.rest) + '.']);
  if (D.fasting.length >= 2 && avgOf(D.fasting.map(function (x) { return x.val; })) >= 126) F.push(['warn', 'High fasting sugar', 'Averaging ' + Math.round(avgOf(D.fasting.map(function (x) { return x.val; }))) + ' mg/dL. Ask your doctor about an HbA1c test.']);
  return F;
}
function repRecs(D) {
  var R = D.R, C = [], salt = D.links.filter(function (l) { return l.chip === 'Salty day'; })[0], miss = D.links.filter(function (l) { return l.chip === 'Missed BP tablet'; })[0];
  if (R.logged.length >= 3 && R.na > 2000) C.push([90 + (R.na - 2000) / 50, 'Bring salt under 2,000 mg a day', 'You average ' + n0(R.na) + ' mg' + (R.topNa[0] ? ', most from ' + R.topNa[0][0] : '') + '.' + (salt ? ' ' + salt.txt.replace(/<[^>]+>/g, '') + '.' : '') + ' Swap papad, pickle and namkeen for roasted chana, and ask for less salt in dal and sabzi.']);
  if (D.meds.due && D.meds.pct < 92) C.push([85 + (92 - D.meds.pct), 'Take BP tablets at one fixed time', D.meds.taken + ' of ' + D.meds.due + ' doses taken (' + D.meds.pct + '%).' + (miss ? ' ' + miss.txt.replace(/<[^>]+>/g, '') + '.' : '') + ' Keep the strip next to your toothbrush and tick it in Arogya.']);
  if (D.asleep && D.asleep < 400) C.push([70 + (400 - D.asleep) / 3, 'Sleep 7 hours or more', 'You average ' + hmin(D.asleep) + (D.short.length ? ', with ' + D.short.length + ' nights under 6 hours' : '') + '.' + (D.bpShort && D.bpShort >= 3 ? ' Morning BP is ' + D.bpShort + ' higher after short nights.' : '') + ' Aim to be in bed by 11 pm.']);
  var bc = bodyComp(); if (bc && bc.mus != null && bc.mus < -0.2 && R.p < 85) C.push([70, 'Protect your muscle', 'Muscle is down ' + n1(-bc.mus) + ' kg in ' + bc.days + ' days, and protein is ' + Math.round(R.p) + '% of your need. Add dal, paneer, chana or sprouts to lunch and dinner, and 2 band sessions a week.']);
  else if (R.logged.length >= 3 && R.p < 75) C.push([55, 'Eat more protein', 'Protein is ' + Math.round(R.p) + '% of your need. Add a katori of dal, paneer or chana to two meals.']);
  if (D.steps != null && D.steps < 6000) C.push([60 + (6000 - D.steps) / 200, 'Walk 10 minutes after meals', 'You average ' + n0(D.steps) + ' steps. Short walks after lunch and dinner help BP and sugar more than one long walk.']);
  if (R.late >= Math.max(3, R.logged.length / 3)) C.push([58, 'Finish dinner by 9 pm', 'Dinner was after 10 pm on ' + R.late + ' days.' + (D.links.some(function (l) { return l.chip === 'Late dinner'; }) ? ' Your sleep and night heart rate are worse on those nights.' : '')]);
  if (D.rest && D.restP && D.rest - D.restP >= 3) C.push([62, 'Ease off for a few days', 'Resting heart rate is up ' + Math.round(D.rest - D.restP) + ' on the period before: a sign of poor recovery, stress or a cold coming on. Prioritise sleep and swap the gym for yoga or a walk.']);
  if (!D.bp.length || Date.now() - (D.bpLast ? D.bpLast.t : 0) > 7 * 86400000) C.push([65, 'Measure BP twice a week', 'No BP reading in the last week. Morning, before tea, seated for 5 minutes, two readings a minute apart.']);
  if (D.irr.length && !D.ecg.filter(function (e) { return e.t > D.irr[D.irr.length - 1].t; }).length) C.push([95, 'Take an ECG on the watch', 'After the irregular rhythm alert, record an ECG in Samsung Health Monitor and add it here.']);
  if (R.dash != null && R.dash < 50 && R.logged.length >= 5) C.push([50, 'Add fruit and vegetables', 'DASH score ' + Math.round(R.dash) + '. A fruit mid-morning and a second sabzi at dinner lift it most.']);
  return C.sort(function (a, b) { return b[0] - a[0]; }).slice(0, 5);
}
function repStatus(good, warn) { return good ? ['GOOD', 'g'] : warn ? ['WATCH', 'w'] : ['ACT', 'r']; }
function repRow(lab, val, sub) { return '<div class="rpr"><span class="f1">' + lab + (sub ? '<small>' + sub + '</small>' : '') + '</span><b class="num">' + val + '</b></div>'; }
function trend(a, b, unit, lowerGood) { if (a == null || b == null) return ''; var d = Math.round(a - b); if (!d) return 'same as before'; return (d > 0 ? '↑ ' : '↓ ') + Math.abs(d) + (unit || '') + ' vs before'; }

var REP = { p: '30' };
ROUTES.report = function () {
  var D = repData(+REP.p), F = repFlags(D), RC = repRecs(D), R = D.R;
  var h = '<div class="iswitch"><button data-act="go" data-to="ins">Score</button><button data-act="go" data-to="body">Body</button><button class="on">Report</button></div>';
  h += '<div class="iseg">' + [['30', '30 days'], ['90', '3 months'], ['365', 'Year']].map(function (p) { return '<button class="' + (REP.p === p[0] ? 'on' : '') + '" data-act="repP" data-p="' + p[0] + '">' + p[1] + '</button>'; }).join('') + '</div>';
  h += '<div class="msec"><span class="mh2">Health report</span><small>' + niceDate(D.keys[0]) + ' – ' + niceDate(today()) + ' · heart, BP, sleep, body and food together</small></div>';
  /* doctor flags first */
  if (F.length) h += F.map(function (f) { return '<section class="c rflag ' + f[0] + '"><span class="chip ' + (f[0] === 'bad' ? 'r' : 'w') + '">' + (f[0] === 'bad' ? 'SEE A DOCTOR' : 'WORTH A CHECK') + '</span><div class="mh2" style="margin-top:8px">' + esc(f[1]) + '</div><p class="p">' + esc(f[2]) + '</p></section>'; }).join('');
  else h += '<section class="c"><span class="chip g">NOTHING URGENT</span><p class="p mt6">No readings in this period need a doctor\'s attention.</p></section>';
  /* recommendations */
  if (RC.length) h += '<section class="c rrec"><span class="mk">WHAT TO DO NEXT</span>' + RC.map(function (r, i) { return '<div class="rrc"><b class="num">' + (i + 1) + '</b><div><div class="rt">' + esc(r[1]) + '</div><p class="p">' + esc(r[2]) + '</p></div></div>'; }).join('') + '</section>';
  /* AI read */
  var ai = (DB.repAI || {})[REP.p + '|' + today()];
  h += '<section class="c"><span class="mk">IN PLAIN WORDS</span>' + (ai ? '<p class="p mt6">' + esc(ai) + '</p>' : '<p class="p mt6">Ask Gemini to read all of this together and write a short summary.</p><button class="mbtn sm mt" data-act="repAI">Write my summary</button>') + '</section>';
  /* heart */
  var lastE = D.ecg[D.ecg.length - 1], hv = D.hrv.length ? Math.round(median(D.hrv)) : null, hvP = D.hrvP.length ? Math.round(median(D.hrvP)) : null;
  var hs = repStatus(!D.irr.length && !(lastE && lastE.cls === 'afib') && (!D.rest || D.rest < 80), !D.irr.length);
  h += '<section class="c"><div class="row sb"><span class="mk">HEART</span><span class="chip ' + hs[1] + '">' + hs[0] + '</span></div>' +
    repRow('Resting heart rate', D.rest ? Math.round(D.rest) : '—', trend(D.rest, D.restP, '')) +
    repRow('Sleeping heart rate', D.night ? Math.round(D.night) : '—', trend(D.night, D.nightP, '')) +
    repRow('HRV (finger checks)', hv ? hv + ' ms' : '—', hv ? D.hrv.length + ' checks' + (trend(hv, hvP, ' ms') ? ' · ' + trend(hv, hvP, ' ms') : '') : 'do a morning finger check') +
    repRow('Irregular rhythm alerts', D.irr.length || 'None', 'last 90 days, from the watch') +
    repRow('Latest ECG', lastE ? '<span style="color:' + PAL[ECGL[lastE.cls][1]] + '">' + esc(ECGL[lastE.cls][0].replace(' (sinus rhythm)', '')) + '</span>' : '—', lastE ? niceDate(dkey(new Date(lastE.t))) + (lastE.hr ? ' · ' + lastE.hr + ' bpm' : '') : 'none added') +
    (D.ecg.length > 1 ? '<div class="l mt6">' + D.ecg.slice(-5).reverse().map(function (e) { return niceDate(dkey(new Date(e.t))) + ': ' + ECGL[e.cls][0].replace(' (sinus rhythm)', ''); }).join(' · ') + '</div>' : '') +
    '<button class="lnk mt" data-act="ecgAdd">+ Add an ECG from Samsung Health Monitor</button></section>';
  /* BP */
  var bs = repStatus(D.bpS && D.bpS < 130 && D.bpD < 85, D.bpS && D.bpS < 140 && D.bpD < 90);
  h += '<section class="c"><div class="row sb"><span class="mk">BLOOD PRESSURE</span>' + (D.bpS ? '<span class="chip ' + bs[1] + '">' + bs[0] + '</span>' : '') + '</div>' +
    repRow('Average', D.bpS ? D.bpS + '/' + D.bpD : '—', D.bp.length + ' readings · ' + (trend(D.bpS, D.bpSP, '') || 'no earlier readings')) +
    (D.bpAm && D.bpPm ? repRow('Morning vs evening', D.bpAm + ' / ' + D.bpPm, 'top number') : '') +
    (D.meds.due ? repRow('BP tablets taken', D.meds.pct + '%', D.meds.taken + ' of ' + D.meds.due + ' doses' + (D.meds.late ? ' · ' + D.meds.late + ' late' : '')) : '') +
    (D.bpShort != null ? repRow('After a short night', (D.bpShort > 0 ? '+' : '') + D.bpShort, 'morning BP vs a full night') : '') +
    D.links.filter(function (l) { return /Salty|Missed/.test(l.chip); }).map(function (l) { return '<div class="link"><span class="chip ' + (l.good ? 'g' : 'r') + '">' + esc(l.chip) + '</span><span>' + l.txt + '</span></div>'; }).join('') + '</section>';
  /* sleep */
  var ss = repStatus(D.perf >= 85, D.perf >= 70);
  h += '<section class="c"><div class="row sb"><span class="mk">SLEEP</span>' + (D.perf != null ? '<span class="chip ' + ss[1] + '">' + ss[0] + '</span>' : '') + '</div>' +
    repRow('Sleep performance', D.perf != null ? Math.round(D.perf) + '%' : '—', 'hours slept vs needed') +
    repRow('Average sleep', D.asleep ? hmin(D.asleep) : '—', D.short.length ? D.short.length + ' nights under 6 hours' : '') +
    repRow('Consistency', D.cons != null ? Math.round(D.cons) + '%' : '—', 'bed and wake times') +
    repRow('Night oxygen', D.ox.length ? (D.oxFlag.length ? D.oxFlag.length + ' nights with dips' : 'Normal') : '—', D.ox.length ? D.ox.length + ' nights measured' : 'turn on SpO₂ during sleep on the watch') +
    repRow('Sleep apnea check', D.apnea ? (/^DETECTED/i.test(D.apnea.sign) ? '<span style="color:' + PAL.bad + '">Signs found</span>' : /NOT/i.test(D.apnea.sign) ? 'No signs' : '—') : '—', D.apnea ? niceDate(dkey(new Date(D.apnea.t))) : 'not done on the watch') +
    '<button class="lnk mt" data-act="go" data-to="sleep">Open sleep</button></section>';
  /* body */
  var cl = D.comp, a0 = cl[0], a1 = cl[cl.length - 1];
  if (a1) {
    var fm = function (x) { return x.fatMass || (x.fat ? x.kg * x.fat / 100 : null); }, mm = function (x) { return x.skmMass || x.muscle || null; };
    h += '<section class="c"><span class="mk">BODY COMPOSITION</span>' +
      repRow('Weight', n1(a1.kg) + ' kg', a0 !== a1 ? (a1.kg - a0.kg > 0 ? '+' : '') + n1(a1.kg - a0.kg) + ' kg since ' + niceDate(dkey(new Date(a0.t))) : niceDate(dkey(new Date(a1.t)))) +
      (a1.fat ? repRow('Body fat', n1(a1.fat) + '%', a0 !== a1 && fm(a0) && fm(a1) ? (fm(a1) - fm(a0) > 0 ? '+' : '') + n1(fm(a1) - fm(a0)) + ' kg of fat' : '') : '') +
      (mm(a1) ? repRow('Skeletal muscle', n1(mm(a1)) + ' kg', a0 !== a1 && mm(a0) ? (mm(a1) - mm(a0) > 0 ? '+' : '') + n1(mm(a1) - mm(a0)) + ' kg' : '') : '') +
      (a1.water ? repRow('Body water', n1(a1.water) + (a1.water > 100 ? ' kg' : ' L'), '') : '') +
      (a1.bmi ? repRow('BMI', n1(a1.bmi), a1.bmi < 23 ? 'healthy for Indian adults (under 23)' : a1.bmi < 25 ? 'overweight range for Indian adults' : 'obese range for Indian adults (25+)') : '') +
      (a1.bmr ? repRow('Resting calories (BMR)', n0(a1.bmr), 'kcal a day') : '') + '</section>';
  }
  /* activity and food */
  h += '<section class="c"><span class="mk">ACTIVITY AND FOOD</span>' +
    repRow('Steps', D.steps != null ? n0(D.steps) : '—', 'a day on average') +
    (D.work ? repRow('Workouts', D.work.n, D.work.mins + ' min with heart rate') : '') +
    (R.logged.length ? repRow('Calories', n0(R.kcal), 'a day vs budget ' + n0(R.bud)) + repRow('Salt', n0(R.na) + ' mg', 'a day · limit ' + n0(R.nalim)) + repRow('Protein', Math.round(R.p) + '%', 'of your need') + (R.dash != null ? repRow('DASH score', Math.round(R.dash), 'out of 100') : '') : '<p class="p">Log meals to include food in the report.</p>') + '</section>';
  h += '<div class="row g10" style="justify-content:center"><button class="mbtn" data-act="repShare">Share with doctor</button><button class="mbtn ghost" data-act="repSave">Save as page</button></div>';
  h += '<p class="l mt ctrtxt">Arogya reads your logs and watch data. It isn\'t a medical device and doesn\'t diagnose; take the flags above to your doctor.</p>';
  return h;
};
TABOF.report = 'ins';
ACT.repP = function (el) { REP.p = el.getAttribute('data-p'); rerender(); };
function repText() {
  var D = repData(+REP.p), F = repFlags(D), RC = repRecs(D), R = D.R, L = [];
  L.push('Arogya health report — ' + (DB.profile.name || '') + ' — ' + niceDate(D.keys[0]) + ' to ' + niceDate(today()));
  L.push(''); L.push('FLAGS'); (F.length ? F : [['', 'None', 'No readings needing attention']]).forEach(function (f) { L.push('• ' + f[1] + ': ' + f[2]); });
  L.push(''); L.push('BP: average ' + (D.bpS ? D.bpS + '/' + D.bpD : '—') + ' (' + D.bp.length + ' readings)' + (D.meds.due ? '; tablets taken ' + D.meds.pct + '% (' + D.meds.taken + '/' + D.meds.due + ')' : ''));
  D.bp.slice(0, 20).forEach(function (b) { L.push('   ' + niceDate(dkey(new Date(b.t))) + ' ' + hm(b.t) + ': ' + b.sys + '/' + b.dia + (b.pulse ? ' pulse ' + b.pulse : '')); });
  L.push('Heart: resting ' + (D.rest ? Math.round(D.rest) : '—') + ', sleeping ' + (D.night ? Math.round(D.night) : '—') + ', irregular rhythm alerts ' + D.irr.length);
  D.ecg.slice(-5).forEach(function (e) { L.push('   ECG ' + niceDate(dkey(new Date(e.t))) + ': ' + (e.text || ECGL[e.cls][0]) + (e.hr ? ', ' + e.hr + ' bpm' : '')); });
  L.push('Sleep: average ' + (D.asleep ? hmin(D.asleep) : '—') + ', ' + D.short.length + ' nights under 6 h, night oxygen dips on ' + D.oxFlag.length + ' nights' + (D.apnea ? ', apnea check: ' + D.apnea.sign : ''));
  var a1 = D.comp[D.comp.length - 1]; if (a1) L.push('Body: weight ' + n1(a1.kg) + ' kg' + (a1.fat ? ', fat ' + n1(a1.fat) + '%' : '') + (a1.bmi ? ', BMI ' + n1(a1.bmi) : ''));
  if (R.logged.length) L.push('Food: ' + n0(R.kcal) + ' kcal/day, salt ' + n0(R.na) + ' mg/day, protein ' + Math.round(R.p) + '% of need');
  L.push('Steps: ' + (D.steps != null ? n0(D.steps) : '—') + ' a day');
  try { var md = meds(); if (md.length) { L.push(''); L.push('MEDICINES'); md.forEach(function (m) { L.push('• ' + medLabel(m)); }); } } catch (e) { }
  if (RC.length) { L.push(''); L.push('PLAN'); RC.forEach(function (r) { L.push('• ' + r[1] + ' — ' + r[2]); }); }
  return L.join('\n');
}
ACT.repShare = function () { if (!AND) return toast('Works in the phone app'); native('shareText', 'Health report', repText()); };
ACT.repSave = function () {
  var t = esc(repText()).replace(/\n/g, '<br>');
  native('saveFile', 'arogya-report-' + today() + '.html', 'text/html', '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Arogya health report</title><body style="font:15px/1.55 system-ui;max-width:720px;margin:24px auto;padding:0 16px;color:#1E2B22">' + t + '</body>');
};
ACT.repAI = function () {
  if (!DB.settings.gkey) return aiErr(new Error('NOKEY'));
  toast('Writing your summary…');
  var txt = repText();
  gQuick([{ text: 'You are a careful health coach for an Indian adult with high BP who follows Ayurveda. Read this report from his health app and write 4–5 plain sentences: what is going well, what needs attention, and the single most useful change this week, citing his own numbers. Do not diagnose. Never suggest curd or yogurt. If anything is flagged for a doctor, say so first. Return JSON {"summary": "..."}.\n\n' + txt }], { json: true, temp: 0.3 }, 45000, 2).then(function (j) {
    var s = (j && (j.summary || (Array.isArray(j) && j[0] && j[0].summary))) || ''; if (!s) throw new Error('empty');
    DB.repAI = DB.repAI || {}; DB.repAI[REP.p + '|' + today()] = s; save(); rerender();
  }).catch(function (e) { aiErr(e); });
};
/* Score / Body / Report switch on the other two pages */
(function () {
  ['ins', 'body'].forEach(function (r) {
    var f0 = ROUTES[r];
    ROUTES[r] = function () { return f0.apply(this, arguments).replace(/(<div class="iswitch">[\s\S]*?)(<\/div>)/, '$1<button data-act="go" data-to="report">Report</button>$2'); };
  });
})();
(function () { var q0 = ACT.quickLog; ACT.quickLog = function () { q0(); var g = document.querySelector('.qlg'); if (g) g.insertAdjacentHTML('beforeend', '<button data-act="qlGo" data-a="ecgAdd">' + icon('pulse', 26) + '<span>ECG</span></button>'); }; })();
