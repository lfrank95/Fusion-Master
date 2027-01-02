// ================= FIR view: windowing per output, pre-ringing, windows and taps · Phase EQ per output (time view) =================
const FIR_METH_DESC = { opt: 'computes the taps straight onto the target', kaiser: 'soft, little pre-ringing · β sets the width', blackman: 'softest, least pre-ringing', tukey: 'steepest, more pre-ringing · edge sets the taper' };
const firSame = () => !!store.get('firSame', false);
const firLatMs = p => { const N = Math.max(0, ...p.channels.map(c => c.fir ? c.fir.maxtaps || 1500 : 0)); return N ? (N >> 1) / S.fs * 1000 : 0; };
function firMethSel(ch) { const m = ch.fir.meth || 'tukey';
  return `<select class="dd" data-k="firMeth" aria-label="${_t('Method')} ${esc(ch.name)}">${Object.keys(FIR_METH_DESC).map(k => `<option value="${k}" data-ico="w:${k}" data-desc="${esc(_t(FIR_METH_DESC[k]))}" ${k === m ? 'selected' : ''}>${esc(FIR_METHODS[k])}</option>`).join('')}</select>`; }
function firPrCell(g) { // most critical pre-ringing point of one FIR
  if (!g || !g.c || !g.c.length || g.lin === 0) return `<span class="muted">–</span>`;
  const r = preRing(g.key, g.c); if (!r.worst) return `<span class="muted">–</span>`;
  const w = r.worst, lv = prLevel(w.r), cls = lv === 'warn' ? 'wr' : lv === 'hint' ? 'wy' : 'ok';
  return `<span class="fprc"><span class="prv ${cls}">${_t('{p} of the threshold', { p: pct(w.r) })}</span><small>${_t('{t} ms at {f} Hz', { t: show(w.t, 1), f: fShow(roundF(w.fc)) })}</small></span>`; }
function firRowView(p, k) {
  const ch = p.channels[k], fir = ch.fir, col = CH_COL[k % 6], dr = chassisOf(ch);
  const name = `<span class="tn"><i></i><span><b>${esc(ch.name)}</b><small>${esc([_t('Output {n}', { n: ch.group }), dr].filter(Boolean).join(' · '))}</small></span></span>`;
  if (!fir) return `<div class="ch frow" data-c="${k}" style="--c:${col}">${name}<span class="fspan muted">${_t('no FIR block')}</span></div>`;
  const src = `<span class="seg"><button class="sm ${fir.src === 'gen' ? 'on' : ''}" data-act="srcGen" title="${_t('Generate the FIR from the filters marked lin')}">${_t('generated')}</button><button class="sm ${fir.src === 'file' ? 'on' : ''}" data-act="srcFile" title="${_t('FIR from a file (e.g. rePhase)')}">${_t('file')}</button></span>`;
  if (fir.src === 'gen') {
    const g = genFir(p, ch), a = g.lin ? firAccuracy(p, ch) : null, m = fir.meth || 'tukey';
    const par = m === 'kaiser' ? `<label class="fpar">β <input class="n" data-k="firBeta" value="${show(fir.beta || 8, 1)}" inputmode="decimal" aria-label="Kaiser β"></label>`
      : m === 'tukey' ? `<label class="fpar">${_t('Edge')} <input class="n" data-k="firTaper" value="${show(fir.taper, 2)}" inputmode="decimal" aria-label="${_t('Tukey edge')}"></label>` : '<span class="muted">–</span>';
    const acc = !g.lin ? `<span class="facc"><b class="muted">${_t('delay only')}</b><small>${_t('no lin filter')}</small></span>` : `<span class="facc ${a.fok <= 200 ? 'ok' : 'hint'}" title="${_t('Below this frequency the FIR misses the target by more than 0.3 dB (it is too short there).')}"><b>${_t('from {f} Hz', { f: fShow(roundF(a.fok)) })}</b><small>${a.worst < 0.01 ? _t('max. < 0.01 dB') : _t('max. ±{d} dB', { d: show(a.worst, 2) })}</small></span>`;
    return `<div class="ch frow" data-c="${k}" style="--c:${col}">${name}<span>${src}</span><span>${firMethSel(ch)}</span><span>${par}</span>${acc}${firPrCell(g)}
      <span class="fbt"><button class="sm ghost" data-act="firTxt" title="${_t('Save coefficients as .txt')}">.txt</button>${fir.orig ? `<button class="sm ghost" data-act="firOrig" ${S.firData[fir.orig.key] ? '' : 'disabled'} title="${_t('Back to the original FIR file ({f})', { f: esc(fir.orig.file || '') })}">↺</button>` : ''}</span></div>${decHTML(p, ch, k)}`;
  }
  const ld = fir.n && fir.loaded, fc = ld ? { key: fir.key, c: S.firData[fir.key] || [], lin: 1 } : null;
  return `<div class="ch frow" data-c="${k}" style="--c:${col}">${name}<span>${src}</span>
    <span class="fspan2">${ld ? `<span class="file" title="${esc(fir.file)}">${esc(fir.file.split(/[\\/]/).pop())}</span><label><input type="checkbox" data-k="firOn" ${fir.enabled ? 'checked' : ''}>${_t('active')}</label>` : `<span class="warn">${_t('empty – latency missing')}</span>`}</span>
    <span class="muted">${ld ? _t('{n} taps', { n: fir.n }) : ''}</span><span class="muted">–</span>${firPrCell(fc)}
    <span class="fbt">${ld ? `<button class="sm" data-act="firDec" title="${_t('Work the filters back out of the FIR (crossovers, peaks, shelves, phase EQ) so they can be edited')}">${_t('decompose')}</button>` : ''}<button class="sm" data-act="firLoad">${ld ? _t('replace') : _t('load')}</button>${ld ? '<button class="sm ghost" data-act="firClear" aria-label="' + _t('Remove') + '">×</button>' : ''}</span></div>${decHTML(p, ch, k)}`;
}
function firViewHTML(p) {
  const sw = `<section class="firv spv"><div class="fvh"><b>${_t('FIR split')}</b><span class="muted">${_t('applies to preset {n}', { n: esc(p.index) })}</span></div>${splitSwitchHTML(p, typeof AMP !== 'undefined' && AMP.dev ? AMP : null)}</section>`;
  const mode = firSplit(p);
  if (mode === 'iir') return sw + `<section class="firv"><p class="muted" style="margin:0">${_t('Preset {n} runs without FIR: every filter is IIR, no latency. Choose a split above to use linear-phase filters or a phase EQ.', { n: esc(p.index) })}</p></section>`;
  if (mode === 'in') return sw + `<section class="firv" aria-label="${_t('Windowing')}"><div class="fvh"><b>${_t('Input FIR')}</b><span class="muted">${_t('one FIR before the crossover: the ways run as IIR, FIR buttons in the filter list are off')}</span></div>
    <div class="fgrid"><div class="frow fh"><span>FIR</span><span>${_t('Source')}</span><span>${_t('Method')}</span><span>${_t('Parameter')}</span><span>${_t('Content')}</span><span>${_t('Pre-ringing (most critical point)')}</span><span></span></div>${inFirRowHTML(p)}</div>
    <p class="muted">${_t('IN_FIR_NOTE')}</p></section>${firPanesHTML(p)}${firImpHTML(p)}`;
  const I = wayIdx(p), same = firSame();
  return sw + `<section class="firv" aria-label="${_t('Windowing')}"><div class="fvh"><b>${_t('Windowing per output')}</b><span class="muted">${_t('how the linear-phase filters and the phase EQ are computed into the 1500 taps')}</span><span class="sp"></span>
      <label class="swl"><input type="checkbox" data-firsame ${same ? 'checked' : ''}><span class="sw ${same ? 'on' : ''}"><i></i></span>${_t('same for all outputs')}</label>${same && firWinGroups(p).length > 1 ? `<button class="sm warnb" data-firalign title="${_t('The outputs have different windows (e.g. from a loaded file or another preset). Adopt the selected output for all.')}">${_t('not equal · align')}</button>` : ''}</div>
    <div class="fgrid"><div class="frow fh"><span>${_t('Output')}</span><span>${_t('Source')}</span><span>${_t('Method')}</span><span>${_t('Parameter')}</span><span>${_t('exact ±0.3 dB')}</span><span>${_t('Pre-ringing (most critical point)')}</span><span></span></div>
      ${I.map(k => firRowView(p, k)).join('')}</div>
    <p class="muted">${_t('FIR_NOTE')}</p></section>
  ${firPanesHTML(p)}
  ${firImpHTML(p)}`;
}
function firWinGroups(p) { const G = []; if (firSplit(p) === 'in') { const f = p.infir; if (f.src !== 'gen') return G; const m = f.meth || 'tukey'; return [{ key: 'in', label: (FIR_METHODS[m] || m).replace(/^.*· /, '') + (m === 'kaiser' ? ' β ' + show(f.beta || 8, 1) : m === 'tukey' ? ' ' + show(f.taper || 0.3, 2) : ''), m, taper: f.taper || 0.3, beta: f.beta, ks: [], inp: true }]; } wayIdx(p).forEach(k => { const f = p.channels[k].fir; if (!f || f.src !== 'gen') return; const m = f.meth || 'tukey';
    const label = (FIR_METHODS[m] || m).replace(/^.*· /, '') + (m === 'kaiser' ? ' β ' + show(f.beta || 8, 1) : m === 'tukey' ? ' ' + show(f.taper, 2) : ''), key = [m, m === 'kaiser' ? f.beta || 8 : 0, m === 'tukey' ? f.taper : 0].join('|');
    const g = G.find(x => x.key === key); if (g) g.ks.push(k); else G.push({ key, label, m, taper: f.taper, beta: f.beta, ks: [k] }); }); return G; }
function firPanesHTML(p) { const I = wayIdx(p);
  return `<div class="fpanes"><section class="fpane"><div class="fvh"><b>${_t('Pre-ringing per frequency')}</b><span class="muted">${_t('pre-echo vs. the audibility threshold · yellow from 50 %')}</span></div>
      <div class="flgs">${firSplit(p) === 'in' ? `<span class="flg"><i style="background:#e9edf1"></i>${_t('input FIR')}</span>` : I.map(k => `<span class="flg"><i style="background:${CH_COL[k % 6]}"></i>${esc(p.channels[k].name)}</span>`).join('')}<span class="flg"><i class="dash red"></i>${_t('threshold')}</span></div>
      <canvas id="firPr" height="250" aria-label="${_t('Pre-ringing per frequency')}"></canvas><p class="muted">${_t('comes from windowing and phase EQ together · selected output bold')}</p></section>
    <section class="fpane"><div class="fvh"><b>${_t('Windows compared')}</b><span class="muted">${firSplit(p) === 'in' ? _t('weighting across the 4500 taps') : _t('weighting across the 1500 taps')}</span></div>
      <div class="flgs">${firWinGroups(p).length ? '' : `<span class="flg muted">${_t('no generated FIR')}</span>`}${firWinGroups(p).map(g => `<span class="flg">${g.inp ? '<i style="background:#e9edf1"></i>' : g.ks.map(k => `<i style="background:${CH_COL[k % 6]}"></i>`).join('')}${esc(g.label)} · ${g.inp ? _t('input FIR') : g.ks.length === I.length && I.length > 1 ? _t('all outputs') : g.ks.map(k => esc(p.channels[k].name)).join(', ')}</span>`).join('')}</div>
      <canvas id="firWin" height="250" aria-label="${_t('Windows compared')}"></canvas>
      <p class="muted">${_t('Wide window (Tukey): steeper, more pre-ringing. Narrow window (Kaiser, Blackman): softer, less pre-ringing.')}</p></section></div>`; }
// ---- impulse of every way (IIR + FIR together), so the pre-ringing before the peak can be seen ----
function firImpHTML(p) { const m = S.view.fimp === 'lin' ? 'lin' : 'db', sum = !!S.view.fimpSum, I = wayIdx(p);
  return `<section class="fpane fimp"><div class="fvh"><b>${_t('Impulse')}</b><span class="muted" id="firImpT" title="${_t('Every curve is scaled to its own peak.')}">${_t('whole way (IIR and FIR), 0 ms = peak of {w}', { w: sum ? _t('the sum') : esc(p.channels[S.ci].name) })}</span><span class="sp"></span>
    <span class="seg"><button class="sm ${m === 'db' ? 'on' : ''}" data-fimp="db" title="${_t('Envelope in dB: shows even faint pre-ringing')}">dB</button><button class="sm ${m === 'lin' ? 'on' : ''}" data-fimp="lin">${_t('linear')}</button></span>
    <label class="swl"><input type="checkbox" data-fimpsum ${sum ? 'checked' : ''}><span class="sw ${sum ? 'on' : ''}"><i></i></span>${_t('Sum')}</label></div>
    <div class="flgs">${I.map(k => `<span class="flg"><i style="background:${CH_COL[k % 6]}"></i>${esc(p.channels[k].name)}</span>`).join('')}${sum ? `<span class="flg"><i class="dash"></i>${_t('Sum')}</span>` : ''}${m === 'db' ? `<span class="flg"><i class="dash red"></i>${_t('audibility limit (pre-masking)')}</span>` : ''}</div>
    <canvas id="firImp" height="280" aria-label="${_t('Impulse')}"></canvas>
    <p class="muted" id="firImpInfo"></p></section>`; }
const impCache = {};
function firImpData(p) { // per way: impulse and envelope, computed in the time domain so nothing wraps around
  const key = JSON.stringify([p.channels, p.apptype, p.gdelay, p.eq, p.infir && p.infir.key, S.fs, Object.keys(S.firData).length]); if (impCache.key === key) return impCache.d;
  const L = 65536, N = 2 * L, fs = S.fs, I = wayIdx(p);
  const lp = f => { const u = f / 20000, q = c => { const r = 1 - u * u, i = c * u, d = r * r + i * i; return [r / d, -i / d]; }, a = q(0.7654), b = q(1.8478); return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]; }; // causal 4th-order Butterworth at 20 kHz: hides what nobody hears without adding pre-ringing of its own
  const inf = inFirOn(p) ? S.firData[p.infir.key] : null; let infS = null;
  if (inf && inf.length) { const re = new Float64Array(N), im = new Float64Array(N); inf.forEach((v, n) => { re[n] = v; }); fft(re, im, false); infS = [re, im]; }
  const way = ch => { // unit impulse through delay, FIR, biquads and gain, as the amp runs it
    const y = new Float64Array(L), d0 = Math.max(0, Math.round((p.gdelay + ch.delay) * 1e-6 * fs)), fc = firCoefs(p, ch);
    if (fc && fc.c.length) fc.c.forEach((v, n) => { if (d0 + n < L) y[d0 + n] = v; }); else if (d0 < L) y[d0] = 1;
    const ds = effBq(ch).filter(b => b.enabled && !linActive(p, ch, b)).map(b => b.known ? DSP.design(b, fs) : { b: b.raw.b.map(x => x / Math.pow(10, b.rawG / 20)), a: b.raw.a }).concat(eqDesigns(p));
    for (const d of ds) { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; const [b0, b1, b2] = d.b, [a1, a2] = d.a;
      for (let n = 0; n < L; n++) { const x = y[n], v = b0 * x + b1 * x1 + b2 * x2 + a1 * y1 + a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = v; y[n] = v; } }
    const G = Math.pow(10, ch.gain / 20) * (ch.invert ? -1 : 1); for (let n = 0; n < L; n++) y[n] *= G; return y; };
  const finish = y => { const re = new Float64Array(N), im = new Float64Array(N); re.set(y); fft(re, im, false);
    if (infS) for (let k = 0; k < N; k++) { const a = re[k], b = im[k]; re[k] = a * infS[0][k] - b * infS[1][k]; im[k] = a * infS[1][k] + b * infS[0][k]; }
    const hr = new Float64Array(N), hi = new Float64Array(N), ar = new Float64Array(N), ai = new Float64Array(N);
    for (let k = 0; k <= N / 2; k++) { const w = lp(k * fs / N), a = re[k] * w[0] - im[k] * w[1], b = re[k] * w[1] + im[k] * w[0];
      hr[k] = a; hi[k] = b; if (k > 0 && k < N / 2) { hr[N - k] = a; hi[N - k] = -b; ar[k] = 2 * a; ai[k] = 2 * b; } else { ar[k] = a; ai[k] = b; } }
    fft(hr, hi, true); fft(ar, ai, true); const env = new Float64Array(N); for (let n = 0; n < N; n++) env[n] = Math.hypot(ar[n], ai[n]); return { h: hr, env }; };
  const W = {}, raw = {}; I.forEach(k => { raw[k] = way(p.channels[k]); W[k] = finish(raw[k]); });
  const sum = new Float64Array(L); I.forEach(k => { for (let n = 0; n < L; n++) sum[n] += raw[k][n]; });
  impCache.key = key; return impCache.d = { W, Sum: finish(sum), N, I }; }
function firImpDraw(p) {
  const c = fcv('firImp'); if (!c) return; const { x, w, h } = c, D = firImpData(p), db = S.view.fimp !== 'lin', sum = !!S.view.fimpSum;
  const R = sum ? D.Sum : D.W[S.ci] || D.W[D.I[0]]; if (!R) return;
  const M = D.N, at = (a, n) => a[((n % M) + M) % M]; // the impulse is circular: what comes before sample 0 sits at the end
  let P = 0, pm = 0; for (let n = 0; n < M; n++) if (Math.abs(R.h[n]) > pm) { pm = Math.abs(R.h[n]); P = n; } if (P > M / 2) P -= M;
  const pk = r => { if (!r.pk) { let a = 0, b = 0; for (let n = 0; n < M; n++) { a = Math.max(a, Math.abs(r.h[n])); b = Math.max(b, r.env[n]); } r.pk = [a || 1, b || 1]; } return r.pk; }; // each curve against its own peak
  let first = P; { const lim = pk(R)[1] * 0.001; for (let n = P - Math.round(0.02 * S.fs); n < P; n++) if (at(R.env, n) > lim) { first = n; break; } } // as far back as the reference stays above −60 dB, 9 … 20 ms
  const t0 = -Math.min(20, Math.max(9, Math.ceil((P - first) / S.fs * 1000 + 0.5))), t1 = t0 < -12 ? 8 : 5, L = 48, Rr = 12, T = 10, B = 24, n0 = P + Math.round(t0 / 1000 * S.fs), n1 = P + Math.round(t1 / 1000 * S.fs);
  const tx = n => L + (w - L - Rr) * (n - n0) / (n1 - n0), FL = -80, MONO = '10px ui-monospace, Consolas, monospace';
  const ty = db ? v => T + (h - T - B) * Math.min(1, -v / -FL) : v => T + (h - T - B) * (0.5 - v * 0.47);
  // pre-ringing area
  x.fillStyle = 'rgba(240,192,74,.07)'; x.fillRect(L, T, tx(P) - L, h - T - B);
  x.font = MONO; x.fillStyle = '#c9a54c'; x.textAlign = 'left'; x.textBaseline = 'top'; x.fillText(_t('pre-ringing'), L + 6, T + 4);
  x.fillStyle = '#7d8896'; x.textAlign = 'right'; x.fillText(_t('ringing after'), w - Rr - 6, T + 4);
  x.textBaseline = 'middle';
  if (db) for (let v = 0; v >= FL; v -= 20) { const y = Math.round(ty(v)) + .5; x.strokeStyle = v === 0 ? '#2c3540' : '#1c232b'; x.beginPath(); x.moveTo(L, y); x.lineTo(w - Rr, y); x.stroke(); x.fillStyle = '#7d8896'; x.fillText(v + ' dB', L - 4, y); }
  else { [1, 0.5, 0, -0.5, -1].forEach(v => { const y = Math.round(ty(v)) + .5; x.strokeStyle = v === 0 ? '#2c3540' : '#1c232b'; x.beginPath(); x.moveTo(L, y); x.lineTo(w - Rr, y); x.stroke(); x.fillStyle = '#7d8896'; x.fillText(show(v, 1), L - 4, y); }); }
  x.textAlign = 'center'; x.textBaseline = 'top';
  for (let ms = t0, st = t1 - t0 > 16 ? 2 : 1; ms <= t1; ms += (ms % st && st > 1 ? 1 : st)) { if (st > 1 && ms % 2) continue; const X = Math.round(tx(P + ms / 1000 * S.fs)) + .5; x.strokeStyle = ms === 0 ? '#3d4855' : '#1c232b'; x.beginPath(); x.moveTo(X, T); x.lineTo(X, h - B); x.stroke(); x.fillStyle = '#7d8896'; x.textAlign = ms === t0 ? 'left' : ms === t1 ? 'right' : 'center'; x.fillText(ms + ' ms', X, h - B + 6); }
  const plot = (r, col, lw, dash) => { x.save(); x.beginPath(); x.rect(L, T, w - L - Rr, h - T - B); x.clip(); x.strokeStyle = col; x.lineWidth = lw; x.setLineDash(dash || []); x.beginPath();
    for (let n = n0; n <= n1; n++) { const v = db ? 20 * Math.log10(Math.max(1e-9, at(r.env, n) / pk(r)[1])) : at(r.h, n) / pk(r)[0], X = tx(n), Y = ty(v); n === n0 ? x.moveTo(X, Y) : x.lineTo(X, Y); } x.stroke(); x.restore(); };
  D.I.forEach(k => { if (k !== S.ci || sum) plot(D.W[k], CH_COL[k % 6] + (sum ? '70' : '90'), 1.1); });
  if (!sum) plot(D.W[S.ci], CH_COL[S.ci % 6], 1.8); else plot(D.Sum, '#e9edf1', 1.8, [5, 3]);
  // audibility: pre-masking. A loud onset hides what comes shortly before it; the further before, the quieter it must be.
  // Rough model after Zwicker & Fastl (premasking, about 20 ms long), counted from the start of the main pulse, level against its peak.
  const MS = Math.round(0.02 * S.fs), prTh = ms => Math.max(-60, -10 - 35 * Math.log10(1 + ms));
  const mask = r => { if (r.mk) return r.mk; let Pp = 0, a = 0; for (let n = 0; n < M; n++) if (Math.abs(r.h[n]) > a) { a = Math.abs(r.h[n]); Pp = n; } if (Pp > M / 2) Pp -= M;
    const e1 = pk(r)[1]; let zc = Pp; while (zc > Pp - MS && at(r.env, zc - 1) >= e1 * 0.1) zc--; // main pulse: the stretch around the peak that stays within −20 dB
    // what frequency the pre-echo has: the ear's time resolution follows its filter bandwidth (ERB), so a low pre-echo may run longer before it is heard
    const NF = 4096, re = new Float64Array(NF), im = new Float64Array(NF), a0 = Math.max(Pp - MS, zc - NF); for (let n = a0; n < zc; n++) re[n - a0] = at(r.h, n) * (0.5 - 0.5 * Math.cos(Math.PI * 2 * (n - a0 + 0.5) / (zc - a0 + 1)));
    fft(re, im, false); let sw = 0, sl = 0; for (let k = 1; k < NF / 2; k++) { const f = k * S.fs / NF; if (f < 20 || f > 20000) continue; const pw = re[k] * re[k] + im[k] * im[k]; sw += pw; sl += pw * Math.log(f); }
    const fc = sw > 0 ? Math.exp(sl / sw) : 1000, erb = f => 24.7 * (4.37 * f / 1000 + 1), sc = Math.max(1, erb(1000) / erb(fc));
    let mg = 99, mn = null; for (let n = Pp - MS; n < zc; n++) { const e = 20 * Math.log10(Math.max(1e-9, at(r.env, n) / e1)), m = prTh((zc - n) / S.fs * 1000 / sc) - e; if (m < mg) { mg = m; mn = n; } }
    return r.mk = { P: Pp, zc, mg, mn, fc, sc }; };
  const K = mask(R), dz = K.zc - K.P + P, SC = K.sc; // reference onset on the drawing's time axis
  if (db) { x.save(); x.beginPath(); x.rect(L, T, w - L - Rr, h - T - B); x.clip();
    // red where the reference curve rises above the pre-masking line
    x.fillStyle = 'rgba(240,106,90,.35)'; for (let n = n0; n < dz; n++) { const e = 20 * Math.log10(Math.max(1e-9, at(R.env, n) / pk(R)[1])), t = prTh((dz - n) / S.fs * 1000 / SC); if (e > t) { const X = tx(n); x.fillRect(X, ty(e), Math.max(1, tx(n + 1) - X), ty(t) - ty(e)); } }
    x.beginPath(); for (let n = n0, f = true; n <= dz; n++) { const X = tx(n), Y = ty(prTh((dz - n) / S.fs * 1000 / SC)); f ? x.moveTo(X, Y) : x.lineTo(X, Y); f = false; }
    x.strokeStyle = '#f07a6a'; x.setLineDash([5, 3]); x.lineWidth = 1.4; x.stroke(); x.setLineDash([2, 3]); x.lineWidth = 1; x.beginPath(); x.moveTo(Math.round(tx(dz)) + .5, T); x.lineTo(Math.round(tx(dz)) + .5, h - B); x.stroke(); x.restore();
    x.font = MONO; x.fillStyle = '#f07a6a'; x.textAlign = 'right'; x.textBaseline = 'bottom'; x.fillText(_t('audible above'), tx(dz) - 6, ty(prTh(0.15)) - 4); }
  const rate = mk => mk.mg >= 6 ? ['ok', _t('inaudible')] : mk.mg >= 0 ? ['hint', _t('masked, little reserve')] : ['warn', _t('possibly audible')];
  const chip = (nm, col, r) => { const mk = mask(r), [c, t] = rate(mk); return `<span class="imv ${c}"><i style="background:${col}"></i>${esc(nm)}: <b>${t}</b> <small>${mk.mg >= 99 ? '' : mk.mg >= 9.5 ? _t('≥ 10 dB below') : mk.mg >= 0 ? _t('{d} dB below', { d: show(mk.mg, 0) }) : _t('{d} dB above at {t} ms', { d: show(-mk.mg, 0), t: show((mk.mn - mk.P) / S.fs * 1000, 1) })}${mk.mg < 99 ? ' · ' + _t('pre-echo around {f} Hz', { f: fShow(roundF(mk.fc)) }) : ''}</small></span>`; };
  const nm = sum ? _t('Sum') : p.channels[S.ci].name, inf = $('#firImpInfo'), hd = $('#firImpT'); if (hd) hd.textContent = _t('whole way (IIR and FIR), 0 ms = peak of {w}', { w: sum ? _t('the sum') : nm });
  if (inf) inf.innerHTML = `<span class="imh">${_t('Pre-echo vs. pre-masking:')}</span>` + D.I.map(k => chip(p.channels[k].name, CH_COL[k % 6], D.W[k])).join('') + chip(_t('Sum'), '#e9edf1', D.Sum)
    + `<span class="muted imn">${_t('Rough model after Zwicker & Fastl: a loud onset masks what comes up to ~20 ms before it, the further before, the quieter. Red dashed = limit for the selected curve, counted from the start of its main pulse.')}</span>`; }
function fcv(id) { const c = $('#' + id); if (!c) return null; if (!c.dataset.h) c.dataset.h = c.getAttribute('height'); // the canvas height attribute becomes the backing size below, so keep the CSS height apart
  const w = c.clientWidth, h = +c.dataset.h, d = devicePixelRatio || 1;
  if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); c.style.height = h + 'px'; } const x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h); return { x, w, h }; }
function firDraw() {
  if (!S.model || (S.view.sub || 'flt') !== 'fir') return; const p = S.model.presets[S.pi]; if (firSplit(p) === 'iir') return;
  const I = wayIdx(p), MONO = '10px ui-monospace, Consolas, monospace';
  try { firImpDraw(p); } catch (e) { console.error('FIRIMP', e); }
  // pre-ringing per frequency vs. threshold
  { const c = fcv('firPr'); if (c) { const { x, w, h } = c, L = 44, R = 10, T = 8, B = 22, fx = f => L + (w - L - R) * Math.log(f / 100) / Math.log(200), series = [];
    I.forEach(k => { const ch = p.channels[k], g = firCoefs(p, ch); if (!g || !g.c.length || (ch.fir.src === 'gen' && !g.lin)) return; series.push([preRing(g.key, g.c).curve, CH_COL[k % 6], k === S.ci ? 2.2 : 1.2]); }); if (inFirOn(p)) { const c = S.firData[p.infir.key]; series.push([preRing(p.infir.key, c).curve, '#e9edf1', 2.2]); }
    let tmax = 3; series.forEach(([cv]) => cv.forEach(([, t]) => { if (t != null) tmax = Math.max(tmax, t); })); tmax = Math.min(10, Math.ceil(Math.max(tmax, 4.5)));
    const yt = t => T + (h - T - B) * (1 - Math.min(t, tmax) / tmax);
    x.font = MONO; x.fillStyle = '#7d8896'; x.textAlign = 'right'; x.textBaseline = 'middle';
    for (let t = 0; t <= tmax; t += tmax > 6 ? 2 : 1) { const y = Math.round(yt(t)) + .5; x.strokeStyle = t === 0 ? '#3d4855' : '#1c232b'; x.beginPath(); x.moveTo(L, y); x.lineTo(w - R, y); x.stroke(); x.fillText(t + ' ms', L - 4, y); }
    x.textAlign = 'center'; x.textBaseline = 'top'; [100, 200, 500, 1000, 2000, 5000, 10000, 20000].forEach(f => { const X = Math.round(fx(f)) + .5; x.strokeStyle = '#1c232b'; x.beginPath(); x.moveTo(X, T); x.lineTo(X, h - B); x.stroke(); x.textAlign = f === 20000 ? 'right' : 'center'; x.fillText(f >= 1000 ? f / 1000 + 'k' : f, X, h - B + 5); });
    x.beginPath(); for (let f = 100, i = 0; f <= 20000; f *= 1.05, i++) { const X = fx(f), Y = yt(prThresh(f) * 0.5); i ? x.lineTo(X, Y) : x.moveTo(X, Y); }
    for (let f = 20000; f >= 100; f /= 1.05) x.lineTo(fx(f), yt(prThresh(f))); x.closePath(); x.fillStyle = 'rgba(240,192,74,.09)'; x.fill();
    x.beginPath(); for (let f = 100, i = 0; f <= 20000; f *= 1.05, i++) { const X = fx(f), Y = yt(prThresh(f)); i ? x.lineTo(X, Y) : x.moveTo(X, Y); } x.strokeStyle = '#f07a6a'; x.setLineDash([4, 3]); x.lineWidth = 1.2; x.stroke(); x.setLineDash([]);
    
    series.forEach(([cv, col, lw]) => { x.beginPath(); let on = false; cv.forEach(([f, t]) => { if (t == null) { on = false; return; } const X = fx(f), Y = yt(t); on ? x.lineTo(X, Y) : x.moveTo(X, Y); on = true; }); x.strokeStyle = col; x.lineWidth = lw; x.stroke(); });
    x.lineWidth = 1; } }
  // windows: one curve per distinct setting
  { const c = fcv('firWin'); if (c) { const { x, w, h } = c, L = 36, R = 10, T = 8, B = 22, I2 = wayIdx(p);
    const Y = v => T + (h - T - B) * (1 - v); x.font = MONO; x.textBaseline = 'middle'; x.textAlign = 'right';
    [0, 0.5, 1].forEach(v => { const y = Math.round(Y(v)) + .5; x.strokeStyle = v === 0 ? '#2c3540' : '#1c232b'; x.beginPath(); x.moveTo(L, y); x.lineTo(w - R, y); x.stroke(); x.fillStyle = '#7d8896'; x.fillText(show(v, 1), L - 4, y); });
    x.textAlign = 'center'; x.textBaseline = 'top'; const n = firSplit(p) === 'in' ? IN_TAPS : (I2.length && p.channels[I2[0]].fir && p.channels[I2[0]].fir.maxtaps) || 1500;
    [0, 0.25, 0.5, 0.75, 1].forEach(u => { const X = Math.round(L + (w - L - R) * u) + .5; x.strokeStyle = u === 0.5 ? '#2c3540' : '#1c232b'; x.beginPath(); x.moveTo(X, T); x.lineTo(X, h - B); x.stroke(); x.fillStyle = '#7d8896'; x.textAlign = u === 0 ? 'left' : u === 1 ? 'right' : 'center'; x.fillText(u === 0.5 ? _t('centre') : Math.round(n * u), X, h - B + 6); });
    if (!firWinGroups(p).length) { x.fillStyle = '#7d8896'; x.font = '12px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(_t('FIRs from a file: the windowing is already in the file'), (L + w - R) / 2, (T + h - B) / 2); }
    firWinGroups(p).forEach(g => { x.beginPath();
      for (let i = 0; i <= 300; i++) { const u = Math.abs(i / 150 - 1), v = g.m === 'opt' ? 1 : firWin(u, g.m, g.taper, g.beta), X = L + (w - L - R) * i / 300, Yv = Y(v); i ? x.lineTo(X, Yv) : x.moveTo(X, Yv); }
      x.strokeStyle = g.inp || g.ks.length > 1 ? '#e9edf1' : CH_COL[g.ks[0] % 6]; x.lineWidth = g.inp || g.ks.includes(S.ci) ? 2 : 1.3; if (g.m === 'opt') x.setLineDash([4, 3]); x.stroke(); x.setLineDash([]); }); x.lineWidth = 1; } }
}
{ const _d = draw; draw = function (...a) { const r = _d.apply(this, a); try { firDraw(); } catch (e) { console.error('FIRDRAW', e); } return r; }; }
window.addEventListener('resize', () => { if ((S.view && S.view.sub) === 'fir') firDraw(); });
// "same for all outputs": a change of method / β / edge goes to every generated FIR of the preset
function firSameSync(p, k) { const src = p.channels[k] && p.channels[k].fir; if (!src) return; // copy one output's window to every generated FIR of the preset
  p.channels.forEach((c, k2) => { if (k2 === k || !c.fir || c.fir.src !== 'gen') return; c.fir.meth = src.meth; c.fir.taper = src.taper; c.fir.beta = src.beta; }); }
{ const _sf = setField; setField = function (k, i, key, raw, st) { const r = _sf(k, i, key, raw, st);
    if (i == null && /^fir(Meth|Taper|Beta)$/.test(key) && firSame() && S.model) { firSameSync(S.model.presets[S.pi], k); if (key === 'firMeth') renderAll(); } // the original has already redrawn, before the others were changed
    return r; }; }
document.addEventListener('DOMContentLoaded', () => { const chans = $('#chans'); if (!chans) return;
  chans.addEventListener('click', e => { if (e.target.closest('[data-firalign]') && S.model) { const p = S.model.presets[S.pi], I = wayIdx(p), g = [S.ci, ...I].find(k => p.channels[k] && p.channels[k].fir && p.channels[k].fir.src === 'gen'); if (g != null) { firSameSync(p, g); commit(); renderAll(); } return; } });
  chans.addEventListener('click', e => { const b = e.target.closest('[data-fimp]'); if (b) { S.view.fimp = b.dataset.fimp; renderAll(); } });
  chans.addEventListener('change', e => { const t = e.target;
    if (t.hasAttribute('data-fimpsum')) { S.view.fimpSum = t.checked; renderAll(); return; }
    if (t.hasAttribute('data-firsame')) { store.set('firSame', t.checked); if (t.checked && S.model) { const p = S.model.presets[S.pi], I = wayIdx(p), g = [S.ci, ...I].find(k => p.channels[k] && p.channels[k].fir && p.channels[k].fir.src === 'gen'); if (g != null) { firSameSync(p, g); commit(); } } renderAll(); return; }
    if (t.dataset.k === 'firTaper' || t.dataset.k === 'firBeta') requestAnimationFrame(renderAll); }); });

// ---------- Phase EQ per output, in the time view ----------
const PEQ_DESC = { pk: 'turns the phase around f, width via Q', ls: 'turns below f', hs: 'turns above f', ap: 'full 360° around f, shifts the delay' };
function peqTypeSel(i, b) { return `<select class="dd" data-pq="${i}" data-pk="t" aria-label="${_t('Type')}">${Object.keys(PEQ_T).map(t => `<option value="${t}" data-ico="p:${t}" data-desc="${esc(_t(PEQ_DESC[t]))}" ${t === b.t ? 'selected' : ''}>${esc(_t(PEQ_T[t]))}</option>`).join('')}</select>`; }
function peqBandWarn(p, ch, b) { // pre-ringing of this output near the band
  const g = genFir(p, ch); if (!g || !b.on || !b.deg) return null; const pr = preRing(g.key, g.c); let rr = 0, rt = 0;
  (pr.curve || []).forEach(([f, t]) => { if (t == null || f < b.f / 2 || f > b.f * 2) return; const r = t / prThresh(f); if (r > rr) { rr = r; rt = t; } });
  if (rr >= 1) return { lvl: 'r', msg: _t('Pre-ringing ~{t} ms', { t: show(rt, 1) }), tip: _t('Audible around this band. A smaller phase, a higher Q or moving the band up helps; details under “FIR”.') };
  if (rr >= 0.5) return { lvl: 'y', msg: _t('Pre-ringing ~{t} ms', { t: show(rt, 1) }), tip: _t('Can become audible on impulses. A smaller phase or a higher Q helps; details under “FIR”.') };
  return null; }
function peqColHTML(p, k, slots) {
  const ch = p.channels[k], col = CH_COL[k % 6], dr = chassisOf(ch), L = (ch.fir && ch.fir.peq) || [], gen = ch.fir && ch.fir.src === 'gen';
  const head = `<div class="pqh"><i></i><b>${esc(ch.name)}</b><small>${esc([_t('Output {n}', { n: ch.group }), dr].filter(Boolean).join(' · '))}</small><span class="sp"></span>`;
  if (!gen) return `<div class="ch pqc" data-c="${k}" style="--c:${col}">${head}</div><p class="muted pqno">${ch.fir ? _t('only for generated FIRs – switch this output to “generated” under “FIR” or decompose its file there') : _t('no FIR block')}</p></div>`;
  const g = genFir(p, ch), I = g.peq, bad = I && (I.leak > 0.01 || I.dPh > 5 || I.dMag > 0.5);
  const info = bad ? wbadge('y', _t("Doesn't quite fit into 1500 taps"), _t('±{a}° · ±{b} dB from the target, {p} % of the energy outside the taps – use gentler bands or move them higher.', { a: show(I.dPh, 0), b: show(I.dMag, 2), p: show(I.leak * 100, 1) })) : '';
  const rows = L.map((b, i) => { const w = peqBandWarn(p, ch, b);
    return `<div class="pqr ${b.on ? '' : 'off'}"><label class="pqn" title="${_t('Band {n} on/off', { n: i + 1 })}"><input type="checkbox" data-pq="${i}" data-pk="on" ${b.on ? 'checked' : ''}>${i + 1}</label>${peqTypeSel(i, b)}
      <input class="n" data-pq="${i}" data-pk="f" value="${fShow(b.f)}" inputmode="decimal" aria-label="f"><input class="n" data-pq="${i}" data-pk="q" value="${show(b.q, 2)}" inputmode="decimal" aria-label="Q"><input class="n pdeg" data-pq="${i}" data-pk="deg" value="${(b.deg > 0 ? '+' : '') + show(b.deg, 0)}°" inputmode="decimal" aria-label="${_t('Phase')}">
      <span class="pqw">${w ? wbadge(w.lvl, w.msg, w.tip) : ''}</span><button class="pqx" data-act="peqDel" data-pq="${i}" aria-label="${_t('Delete band {n}', { n: i + 1 })}">×</button></div>`; });
  if (L.length < PEQ_MAX) rows.push(`<div class="pqr pqa"><button class="pqadd" data-act="peqAdd">+ Band</button></div>`);
  while (rows.length < slots) rows.push('<div class="pqr pqe"><span></span></div>');
  return `<div class="ch pqc" data-c="${k}" style="--c:${col}">${head}${info}<small class="mono muted">${L.length}/${PEQ_MAX}</small></div>
    <div class="pqr pqhd"><span>#</span><span>${_t('Type')}</span><span>f / Hz</span><span>Q</span><span>${_t('Phase')}</span><span></span><span></span></div>${rows.join('')}</div>`;
}
function peqGridHTML(p) {
  const I = wayIdx(p), hd = `<div class="fvh"><b>${_t('Phase EQ')}</b><span class="muted">${_t('per output · turns the phase only, magnitude stays · runs in the FIR')}</span><span class="sp"></span><span class="muted">${_t('effect above in “Phase” · pre-ringing under “FIR”')}</span></div>`;
  if (p.apptype !== '1') return `<section class="ch peqg" data-c="${S.ci}">${hd}<p class="muted">${_t('The phase EQ runs in the FIR – only in FIR mode.')}</p><button class="sm" data-act="toFirMode">${_t('Switch to FIR mode')}</button></section>`;
  const slots = Math.max(4, ...I.map(k => { const c = p.channels[k], n = (c.fir && c.fir.peq || []).length; return n + (n < PEQ_MAX ? 1 : 0); }));
  return `<section class="peqg" aria-label="${_t('Phase EQ')}">${hd}<div class="pqcols" style="--n:${I.length}">${I.map(k => peqColHTML(p, k, slots)).join('')}</div></section>`;
}

// ---------- Preset names: double-click a preset tab; stored in the XML metadata and in the amp's FPE data ----------
const PN_MAX = 20;
function pnDiff(C, p) { const P = C && C.presets && C.presets[+p.index]; if (!P) return false; // false = unknown (not read yet)
  return P.fpe ? (P.fpe.pn || '') !== (p.name || '') : !!p.name && metaOn(); }
function pnPending(p) { if (typeof WS === 'undefined' || !WS.cur) return false; return wsAmps(WS.cur).some(C => pnDiff(C, p)); }
function pnEdit(b) {
  if (!S.model || b.querySelector('input')) return; const p = S.model.presets[+b.dataset.p]; if (!p) return;
  const inp = document.createElement('input'); inp.className = 'pnin'; inp.maxLength = PN_MAX; inp.value = p.name || ''; inp.placeholder = _t('Name'); inp.setAttribute('aria-label', _t('Name of preset {n}', { n: p.index }));
  const box = document.createElement('span'); box.className = 'pnbox'; box.append(Object.assign(document.createElement('span'), { textContent: p.index + ' ' }), inp);
  const tip = document.createElement('div'); tip.className = 'tipbox down pntip'; tip.setAttribute('role', 'note');
  tip.innerHTML = `<b>${esc(_t('Rename preset'))}</b><span>${esc(_t('Enter keeps it, Esc cancels.'))}</span><span class="muted">${esc(_t('Up to {n} characters · stored with the FPE data in the amp and read back on every sync.', { n: PN_MAX }))}</span>`;
  const w = document.createElement('span'); w.className = 'tab on pned'; w.dataset.p = b.dataset.p; w.append(box); b.replaceWith(w); b = w;
  document.body.appendChild(tip); const r = b.getBoundingClientRect(); tip.style.left = Math.max(6, Math.min(r.left, innerWidth - 290)) + 'px'; tip.style.top = (r.bottom + 8) + 'px'; tip.style.setProperty('--ax', '18px');
  let done = false; const end = ok => { if (done) return; done = true; tip.remove();
    if (ok) { const v = inp.value.replace(/\s+/g, ' ').trim().slice(0, PN_MAX); if (v !== (p.name || '')) { if (v) p.name = v; else delete p.name;
      if (typeof WS !== 'undefined') WS.list.forEach(w => { if (w === WS.cur) return; const M = w.ctx && w.ctx.model, q = M && M.presets.find(x => x.index === p.index); if (q) { if (v) q.name = v; else delete q.name; } }); // the same name in every model of the system
      commit(); } }
    renderAll(); };
  inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); end(true); } else if (e.key === 'Escape') { e.preventDefault(); end(false); } });
  inp.addEventListener('blur', () => end(true)); inp.addEventListener('click', e => e.stopPropagation()); inp.focus(); inp.select();
}
const presetLabel = p => p.name ? `${p.index} · ${p.name}` : 'Preset ' + p.index;

// ---------- German for this module and the new parts of the crossover views ----------
Object.assign(I18N_DE, {
  'whole way (IIR and FIR), 0 ms = peak of {w}': 'ganzer Weg (IIR + FIR) · 0 ms = Spitze von {w}', 'the sum': 'der Summe', 'linear': 'linear', 'Envelope in dB: shows even faint pre-ringing': 'Hüllkurve in dB: zeigt auch leises Vorschwingen',
  'pre-ringing': 'Vorschwingen', 'weighting across the 4500 taps': 'Gewichtung über die 4500 Taps', 'Content': 'Inhalt', 'input FIR': 'Eingangs-FIR',
  'one FIR before the crossover: the ways run as IIR, FIR buttons in the filter list are off': 'ein FIR vor der Weiche: die Wege laufen als IIR, die FIR-Knöpfe in der Filterliste sind aus',
  'Preset {n} runs without FIR: every filter is IIR, no latency. Choose a split above to use linear-phase filters or a phase EQ.': 'Preset {n} läuft ohne FIR: alle Filter sind IIR, keine Latenz. Wähle oben eine Aufteilung, um linearphasige Filter oder einen Phase-EQ zu nutzen.',
  'IN_FIR_NOTE': 'Berechnet aus der Phase der IIR-Weiche (die Summe der Wege wird linearphasig) und den Master-EQ-Bändern, die dort auf FIR stehen. 4500 Taps lösen bis etwa 21 Hz auf. Latenz rund 24 ms.', 'exact ±0.3 dB': 'genau ±0,3 dB', 'Pre-ringing (most critical point)': 'Pre-Ringing (kritischste Stelle)', 'max. < 0.01 dB': 'max. < 0,01 dB', 'max. ±{d} dB': 'max. ±{d} dB', '{n} taps': '{n} Taps', 'no lin filter': 'kein lin-Filter', 'Below this frequency the FIR misses the target by more than 0.3 dB (it is too short there).': 'Unterhalb dieser Frequenz weicht das FIR um mehr als 0,3 dB vom Ziel ab (es ist dort zu kurz).', 'not equal · align': 'ungleich · angleichen', 'The outputs have different windows (e.g. from a loaded file or another preset). Adopt the selected output for all.': 'Die Ausgänge haben unterschiedliche Fenster (z. B. aus einer geladenen Datei oder einem anderen Preset). Übernimmt den gewählten Ausgang für alle.', 'FIRs from a file: the windowing is already in the file': 'FIR aus Datei: die Fensterung steckt schon in der Datei', 'no generated FIR': 'kein berechnetes FIR', 'all outputs': 'alle Ausgänge', 'centre': 'Mitte', 'audibility limit (pre-masking)': 'Hörgrenze (Vorverdeckung)', 'audible above': 'hörbar oberhalb', 'inaudible': 'nicht hörbar', 'masked, little reserve': 'verdeckt, wenig Reserve', 'possibly audible': 'evtl. hörbar',
  '{d} dB below': '{d} dB darunter', '≥ 10 dB below': '≥ 10 dB darunter', '{d} dB above at {t} ms': '{d} dB darüber bei {t} ms', 'Pre-echo vs. pre-masking:': 'Vorschwingen gegen Vorverdeckung:',
  'Rough model after Zwicker & Fastl: a loud onset masks what comes up to ~20 ms before it, the further before, the quieter. Red dashed = limit for the selected curve, counted from the start of its main pulse.': 'Grobes Modell nach Zwicker & Fastl: Ein lauter Einsatz verdeckt, was bis etwa 20 ms davor kommt – je weiter davor, desto leiser muss es sein. Tiefe Vorwellen dürfen länger sein, weil das Gehör dort zeitlich gröber auflöst (Bandbreite der Hörfilter). Rot gestrichelt = Grenze für die gewählte Kurve, gerechnet ab Beginn ihres Hauptimpulses (ab dort durchgehend über −20 dB).', 'pre-echo around {f} Hz': 'Vorwelle um {f} Hz', 'Every curve is scaled to its own peak.': 'Jede Kurve ist auf ihre eigene Spitze bezogen.', 'ringing after': 'Nachschwingen',
  '{w}: pre-ringing above −40 dB from {t} ms before the peak · strongest pre-wave {d} dB at {u} ms': '{w}: Vorschwingen über −40 dB ab {t} ms vor der Spitze · stärkste Vorwelle (vor der Hauptspitze) {d} dB bei {u} ms',
  '{w}: no pre-ringing above −40 dB': '{w}: kein Vorschwingen über −40 dB',
  'Ways': 'Wege', 'Woofer': 'Tieftöner', 'Midrange': 'Mitteltöner', 'Tweeter': 'Hochtöner', 'Subwoofer': 'Subwoofer', 'Full range': 'Breitbänder', 'no driver named': 'kein Chassis eingetragen',
  'Click: open the filter list of {w}': 'Klick: Filterliste von {w} öffnen', 'edited below': 'wird unten bearbeitet', 'Edit filters': 'Filter bearbeiten', 'no corrections': 'keine Korrekturen', 'No corrections.': 'Keine Korrekturen.',
  'From the crossover:': 'Dazu aus der Weiche:', 'edit in the crossover view': 'im Reiter Weiche bearbeiten', 'coupled with {w}': 'gekoppelt mit {w}', 'Low-pass': 'Tiefpass', 'High-pass': 'Hochpass', '{n} of them crossover': '{n} davon Weiche', 'inverted': 'invertiert', 'normal': 'normal',
  'FIR': 'FIR', 'Windowing & pre-ringing': 'Fensterung & Pre-Ringing', 'Delays, phase EQ & impulse': 'Delays, Phase-EQ & Impuls', 'latency {t} ms': 'Latenz {t} ms',
  'Windowing': 'Fensterung', 'Windowing per output': 'Fensterung je Ausgang', 'how the linear-phase filters and the phase EQ are computed into the 1500 taps': 'wie die linearphasigen Filter und der Phase-EQ in die 1500 Taps gerechnet werden',
  'same for all outputs': 'gleich für alle Ausgänge', 'Source': 'Quelle', 'Method': 'Methode', 'Parameter': 'Parameter', 'exact (±0.3 dB)': 'genau ±0,3 dB', 'Pre-ringing · most critical point': 'Pre-Ringing (kritischste Stelle)',
  'Edge': 'Flanke', 'Tukey edge': 'Tukey-Flanke', 'delay only': 'nur Delay', 'from {f} Hz': 'ab {f} Hz', '{p} of the threshold': '{p} der Schwelle', '{t} ms at {f} Hz': '{t} ms bei {f} Hz', 'Remove': 'Entfernen',
  'FIR_NOTE': 'Methoden: Kaiser · Blackman · Tukey (Abtastung mit Fenster) oder „optimiert (WLS)“, das die Taps direkt auf den Sollgang rechnet. Die Länge (1500 Taps, 16 ms) und die Latenz sind für alle Ausgänge gleich.',
  'Pre-ringing per frequency': 'Pre-Ringing je Frequenz', 'pre-echo vs. the audibility threshold · yellow from 50 %': 'Vorschwingen gegen die Hörschwelle · gelb ab 50 %', 'threshold': 'Schwelle',
  'comes from windowing and phase EQ together · selected output bold': 'entsteht aus Fensterung und Phase-EQ zusammen · ausgewählter Ausgang fett',
  'Windows compared': 'Fenster im Vergleich', 'weighting across the 1500 taps': 'Gewichtung über die 1500 Taps', 'Taps': 'Taps', 'Taps · {w}': 'Taps · {w}', 'no FIR': 'kein FIR',
  'impulse response of the FIR, centre at tap {c} = {t} ms': 'Impulsantwort des FIR, Mitte bei Tap {c} = {t} ms',
  'Wide window (Tukey): steeper, more pre-ringing. Narrow window (Kaiser, Blackman): softer, less pre-ringing.': 'Breites Fenster (Tukey): steiler, mehr Vorschwingen. Schmales Fenster (Kaiser, Blackman): weicher, weniger Vorschwingen.',
  'Preset {n} runs in IIR mode: there is no FIR to window. Switch it to FIR mode to use linear-phase filters and the phase EQ (+8 ms latency for all ways).': 'Preset {n} läuft im IIR-Modus: Es gibt keinen FIR zum Fenstern. Im FIR-Modus stehen linearphasige Filter und der Phase-EQ zur Verfügung (+8 ms Latenz für alle Wege).',
  'Switch to FIR mode': 'In den FIR-Modus wechseln',
  'computes the taps straight onto the target': 'rechnet die Taps direkt auf den Sollgang', 'soft, little pre-ringing · β sets the width': 'weich, wenig Vorschwingen · β bestimmt die Breite',
  'softest, least pre-ringing': 'am weichsten, am wenigsten Vorschwingen', 'steepest, more pre-ringing · edge sets the taper': 'am steilsten, mehr Vorschwingen · Flanke bestimmt den Übergang',
  'Phase EQ': 'Phase-EQ', 'per output · turns the phase only, magnitude stays · runs in the FIR': 'je Ausgang · dreht nur die Phase, der Betrag bleibt · läuft im FIR',
  'effect above in “Phase” · pre-ringing under “FIR”': 'Wirkung oben in „Phase“ · Pre-Ringing unter „FIR“', 'The phase EQ runs in the FIR – only in FIR mode.': 'Der Phase-EQ läuft im FIR – nur im FIR-Modus.',
  'only for generated FIRs – switch this output to “generated” under “FIR” or decompose its file there': 'nur für erzeugte FIRs – diesen Ausgang unter „FIR“ auf „erzeugt“ stellen oder seine Datei dort zerlegen',
  'Band {n} on/off': 'Band {n} an/aus', 'Allpass': 'Allpass',
  'turns the phase around f, width via Q': 'dreht die Phase um f, Breite über Q', 'turns below f': 'dreht unterhalb f', 'turns above f': 'dreht oberhalb f', 'full 360° around f, shifts the delay': 'volle 360° um f, verschiebt die Laufzeit',
  "Doesn't quite fit into 1500 taps": 'Passt nicht ganz in 1500 Taps',
  '±{a}° · ±{b} dB from the target, {p} % of the energy outside the taps – use gentler bands or move them higher.': '±{a}° · ±{b} dB vom Ziel, {p} % der Energie außerhalb der Taps – sanftere Bänder nehmen oder sie höher legen.',
  'Pre-ringing ~{t} ms': 'Pre-Ringing ~{t} ms', 'Too low for {n} taps': 'Zu tief für {n} Taps', 'Up to {d} dB off': 'Bis {d} dB daneben',
  'The FIR misses this filter by up to {d} dB – {n} taps are too short down here. IIR is the better choice for it, or more gain in a gentler filter.': 'Der FIR verfehlt dieses Filter um bis zu {d} dB – {n} Taps sind hier unten zu kurz. Besser IIR, oder ein sanfteres Filter.',
  "The FIR can't follow this filter exactly. Use IIR for it, or make it gentler (lower Q or gain).": 'Der FIR kann diesem Filter nicht genau folgen. IIR dafür nehmen oder es sanfter machen (weniger Q oder Gain).',
  'Reaches the audibility threshold here: a pre-echo before transients. Use IIR for this filter, a gentler slope or a softer window under “FIR”.': 'Erreicht hier die Hörschwelle: ein Vorecho vor Impulsen. IIR für dieses Filter, eine flachere Flanke oder ein weicheres Fenster unter „FIR“.',
  'Small deviation of the FIR from the target – usually harmless.': 'Kleine Abweichung des FIR vom Ziel – meist harmlos.',
  'Can become audible on impulses. IIR for this filter or a softer window under “FIR” helps.': 'Kann bei Impulsen hörbar werden. IIR für dieses Filter oder ein weicheres Fenster unter „FIR“ hilft.',
  'Audible around this band. A smaller phase, a higher Q or moving the band up helps; details under “FIR”.': 'Um dieses Band hörbar. Kleinere Phase, höheres Q oder das Band höher legen hilft; Details unter „FIR“.',
  'Can become audible on impulses. A smaller phase or a higher Q helps; details under “FIR”.': 'Kann bei Impulsen hörbar werden. Kleinere Phase oder höheres Q hilft; Details unter „FIR“.',
  'Correction': 'Korrektur', 'High-/low-pass': 'Hoch-/Tiefpass', 'Linkwitz transform': 'Linkwitz-Transform', '— (empty)': '— (leer)',
  'raises or cuts around f': 'hebt an oder senkt ab um f', 'everything below f': 'alles unterhalb f', 'everything above f': 'alles oberhalb f', 'gentle transition · FIR only': 'sanfter Übergang · nur FIR',
  'cuts below f · 12 dB, Q free': 'schneidet unterhalb f · 12 dB, Q frei', 'cuts above f · 12 dB, Q free': 'schneidet oberhalb f · 12 dB, Q frei', 'tunes a sealed box lower': 'geschlossenes Gehäuse tiefer abstimmen',
  'from the crossover · 1–4 biquads': 'von der Weiche · 1–4 Biquads', '{n} biquads': '{n} Biquads',
  'sums flat, −6 dB at f': 'summiert flach, −6 dB bei f', 'sharper knee, +3 dB in the sum': 'steiler Knick, +3 dB in der Summe', '12 dB/oct, Q free': '12 dB/Okt, Güte frei wählbar',
  'symmetric · coupled automatically': 'symmetrisch · automatisch gekoppelt', 'auto-coupled': 'auto-gekoppelt',
  'Both ends have the same values, so they are coupled automatically. Click to separate them.': 'Beide Enden haben dieselben Werte und sind deshalb automatisch gekoppelt. Klick trennt sie.',
  'Click to couple: the high-pass takes over frequency and alignment of the low-pass.': 'Klick koppelt: Der Hochpass übernimmt Frequenz und Charakteristik des Tiefpasses.',
  'Double-click to rename': 'Doppelklick zum Umbenennen', 'Name not in the amp yet': 'Name noch nicht im Amp', 'It goes into the FPE data with the next upload of this preset.': 'Er kommt beim nächsten Hochladen dieses Presets in die FPE-Daten.',
  'Name': 'Name', 'Name of preset {n}': 'Name von Preset {n}', 'Rename preset': 'Preset umbenennen', 'Enter keeps it, Esc cancels.': 'Enter übernimmt, Esc bricht ab.',
  'Up to {n} characters · stored with the FPE data in the amp and read back on every sync.': 'Bis {n} Zeichen · wird mit den FPE-Daten im Amp gespeichert und bei jedem Sync mitgelesen.',
});
Object.assign(I18N_EN, { 'FIR_NOTE': 'Methods: Kaiser · Blackman · Tukey (sampling with a window) or “optimised (WLS)”, which computes the taps straight onto the target. Length (1500 taps, 16 ms) and latency are the same for all outputs.' });
