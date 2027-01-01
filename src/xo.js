// ================= Crossover views: strip, way cards, transitions, time table, limiter head, FIR warnings =================
// Builds on the editor (app.js): every edit goes through setField/commit so undo, upload and FPE data stay as they are.

// ---------- small curve icons for filter types and slopes ----------
const ICO_KNEE = { LR: 'M1 3H5Q9 3 11 6.5L14 11', BW: 'M1 3H8Q11 3 12 6L15 11', VQ: 'M1 3H6Q8.5 0.5 10.5 3.5L14 11' };
const ICO_SLOPE = { 6: 'M2 10L16 7', 12: 'M2 11L16 5', 18: 'M4 11L14 2.5', 24: 'M6 11.5L12 0.5', 48: 'M8 11.5L10 0.5' };
const icoSvg = (inner, cls = 'tyi') => `<svg class="${cls}" width="18" height="12" viewBox="0 0 18 12" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
const MIRROR = ' transform="translate(18 0) scale(-1 1)"';
function kneeIcon(kind, hp) { return icoSvg(`<path d="${ICO_KNEE[kind] || ICO_KNEE.BW}"${hp ? MIRROR : ''}/>`); }
function slopeIcon(db) { return icoSvg(`<path d="M1 11.5H17" stroke-width="1" opacity=".35"/><path d="${ICO_SLOPE[db] || ICO_SLOPE[12]}"/>`); }
function typeIcon(b) {
  const t = b.type;
  if (isXO(t)) return kneeIcon(xoKind(b), t === 'xoHP');
  if (t === 'ftHighPass2' || t === 'ftLowPass2') return kneeIcon('VQ', t === 'ftHighPass2');
  if (t === 'ftBoostCut') return icoSvg(b.gain < 0 ? '<path d="M1 4H5Q9 12 13 4H17"/>' : '<path d="M1 8H5Q9 0 13 8H17"/>');
  if (t === 'ftLowShelf' || t === 'ftLowShelf1') return icoSvg(b.gain < 0 ? '<path d="M1 9H5Q8 9 9 6T13 3H17"/>' : '<path d="M1 3H5Q8 3 9 6T13 9H17"/>');
  if (t === 'ftHighShelf' || t === 'ftHighShelf1') return icoSvg(b.gain < 0 ? '<path d="M1 3H5Q8 3 9 6T13 9H17"/>' : '<path d="M1 9H5Q8 9 9 6T13 3H17"/>');
  if (t === 'ftLT') return icoSvg('<path d="M2 11Q4 2 7 4T11 6H17"/><path d="M2 11Q5 6 9 6H17" opacity=".4"/>');
  return icoSvg('<path d="M1 6H17" opacity=".3"/>');
}

// ---------- FIR: what the taps really do vs. the target ----------
const FIRERR = {}, FIRW = {};
function firErrCurve(p, ch) { // dB error of the generated FIR against its target, per FREQS point (NaN where it doesn't matter)
  if (p.apptype !== '1' || !ch.fir || ch.fir.src !== 'gen') return null;
  const g = genFir(p, ch); if (!g || !g.lin) return null;
  if (FIRERR[g.key]) return FIRERR[g.key];
  const h = firResp(g.key); if (!h) return null;
  const ds = effBq(ch).filter(b => linActive(p, ch, b)).map(b => DSP.design(b, S.fs));
  const e = FREQS.map((f, i) => { if (f < 10 || f > GMAX) return NaN; const t = linMag(ds, f); if (t < 0.03) return NaN;
    return 20 * Math.log10(Math.max(1e-9, Math.hypot(h[i][0], h[i][1])) / t); });
  return FIRERR[g.key] = e;
}
function firWarnRows(p, ch) { // per FIR filter row: { lvl: 'y' | 'r', msg }
  if (!ch) return {}; const e = firErrCurve(p, ch); if (!e) return {};
  const g = genFir(p, ch), key = g.key + '|' + LANG; if (FIRW[key]) return FIRW[key];
  const pr = preRing(g.key, g.c), N = ch.fir.maxtaps || 1500, out = {};
  ch.bq.forEach((b, i) => {
    if (b.type === 'xoChild' || !linActive(p, ch, b)) return;
    let lo = b.f / 2, hi = b.f * 2; if (b.type === 'ftLT') { lo = Math.min(b.f, b.fp) / 2; hi = Math.max(b.f, b.fp) * 2; }
    let err = 0; FREQS.forEach((f, j) => { if (f >= lo && f <= hi && Number.isFinite(e[j])) err = Math.max(err, Math.abs(e[j])); });
    let rr = 0, rt = 0; (pr.curve || []).forEach(([f, t]) => { if (t == null || f < lo || f > hi) return; const r = t / prThresh(f); if (r > rr) { rr = r; rt = t; } });
    const low = Math.min(b.f, b.fp || b.f) < 3 * S.fs / N; let w = null;
    if (err > 1) w = { lvl: 'r', msg: (low ? _t('too low for {n} taps', { n: N }) + ' · ' : '') + _t('up to {d} dB off', { d: show(err, 1) }) };
    else if (rr >= 1) w = { lvl: 'r', msg: _t('pre-ringing ~{t} ms, audible', { t: show(rt, 1) }) };
    else if (err > 0.3) w = { lvl: 'y', msg: _t('±{d} dB off', { d: show(err, 1) }) };
    else if (rr >= 0.5) w = { lvl: 'y', msg: _t('pre-ringing ~{t} ms, may be audible', { t: show(rt, 1) }) };
    if (w) out[i] = w; });
  return FIRW[key] = out;
}
const fwCur = i => { if (!S.model) return null; const p = S.model.presets[S.pi]; return firWarnRows(p, p.channels[S.ci])[i]; };
const fwc = i => { const w = fwCur(i); return w ? (w.lvl === 'r' ? ' wr' : ' wy') : ''; };
const fwh = i => { const w = fwCur(i); return w ? `<div class="fwarn ${w.lvl === 'r' ? 'wr' : 'wy'}">⚠ ${esc(w.msg)}</div>` : ''; };

// ---------- crossover model: transitions between neighbouring ways (low to high) ----------
const isLPt = t => t === 'xoLP' || t === 'ftLowPass2', isHPt = t => t === 'xoHP' || t === 'ftHighPass2';
const xoKind = b => isXO(b.type) ? ((b.align || 'LR24').replace(/\d+/, '')) : 'VQ';
const xoSlope = b => isXO(b.type) ? +((b.align || 'LR24').match(/\d+/) || [24])[0] : 12;
const XO_KINDS = { LR: 'Linkwitz-Riley', BW: 'Butterworth', VQ: 'Variable Q' };
function xoFind(ch, pred, near) { let best = -1, bd = Infinity;
  ch.bq.forEach((b, i) => { if (!b.known || !pred(b.type)) return; const d = near ? Math.abs(Math.log(b.f / near)) : b.f; if (d < bd) { bd = d; best = i; } }); return best; }
function xoModel(p) {
  const C = p.channels, n = C.length, T = [];
  for (let k = 0; k + 1 < n; k++) { const lp = xoFind(C[k], isLPt), hp = xoFind(C[k + 1], isHPt, lp >= 0 ? C[k].bq[lp].f : null); T.push({ a: k, b: k + 1, lp, hp }); }
  const sub = n ? xoFind(C[0], isHPt) : -1, top = n ? xoFind(C[n - 1], isLPt) : -1;
  return { T, sub, top: n > 1 ? top : (top >= 0 && (sub < 0 || C[0].bq[top].f > C[0].bq[sub].f) ? top : -1) };
}
const xoInFile = (p, k) => { const f = p.channels[k].fir; return p.apptype === '1' && !!f && f.src === 'file' && f.loaded && f.n > 0; };
const xoAlign = b => isXO(b.type) ? b.align : `12 dB · Q ${show(b.q, 2)}`;
const xoCoupled = (p, t) => { if (t.lp < 0 || t.hp < 0) return false; const A = p.channels[t.a].bq[t.lp], B = p.channels[t.b].bq[t.hp]; return isXO(A.type) && isXO(B.type) && !!A.link && A.link === B.link; };
function xoAt(p, t) { // sum and phase difference of the two ways at the geometric mean of the two corner frequencies
  const A = p.channels[t.a], B = p.channels[t.b], fa = A.bq[t.lp].f, fb = B.bq[t.hp].f, fc = Math.sqrt(fa * fb);
  const j = FREQS.findIndex(f => f >= fc), ref = Math.min(...p.channels.map(ch => chLatency(p, ch)));
  const ha = elecResp(p, { ...A, mute: false }, FREQS, ref, 0)[j], hb = elecResp(p, { ...B, mute: false }, FREQS, ref, 0)[j];
  const db = h => 20 * Math.log10(Math.max(1e-9, Math.hypot(h[0], h[1]))), d = ((Math.atan2(ha[1], ha[0]) - Math.atan2(hb[1], hb[0])) * 180 / Math.PI + 540) % 360 - 180;
  return { fc, oct: Math.log2(fb / fa), sum: db([ha[0] + hb[0], ha[1] + hb[1]]), lvl: Math.max(db(ha), db(hb)), ph: d };
}

// ---------- strip above the filter list ----------
function xoChip(p, t) {
  const C = p.channels, a = t.lp >= 0 ? C[t.a].bq[t.lp] : null, b = t.hp >= 0 ? C[t.b].bq[t.hp] : null, cpl = xoCoupled(p, t);
  if (!a && !b) return `<button class="xchip miss" data-xsub="1">${xoInFile(p, t.a) || xoInFile(p, t.b) ? _t('in the FIR file') : _t('no crossover')}</button>`;
  const x = a || b, lin = q => p.apptype === '1' && q && q.lin, fir = lin(a) || lin(b);
  const f = cpl || !a || !b || Math.abs(a.f - b.f) < 0.5 ? fShow(x.f) : `${fShow(a.f)} / ${fShow(b.f)}`, al = xoAlign(x);
  return `<button class="xchip ${cpl || !a || !b ? '' : 'asym'}" data-xsub="1" title="${_t('Open the crossover view')}"><b class="mono">${f} Hz</b><small>${esc(al)}</small><span class="mini">${fir ? 'FIR' : 'IIR'}</span>${cpl ? '⛓' : ''}</button>`;
}
function xoStripHTML(p) {
  const M = xoModel(p), C = p.channels, s = M.sub >= 0 ? C[0].bq[M.sub] : null, tp = M.top >= 0 ? C[C.length - 1].bq[M.top] : null;
  const way = k => `<span class="xway" style="--c:${CH_COL[k % 6]}"><i></i>${esc(C[k].name)}</span>`;
  return `<div class="xstrip"><span class="xlab">${_t('Crossover')}</span>
    ${s ? `<button class="xchip sub ${s.enabled ? '' : 'off'}" data-xsub="1"><b class="mono">${fShow(s.f)} Hz</b><small>${esc(xoAlign(s))} · ${_t('Subsonic')}</small></button><i class="xln"></i>` : ''}
    ${C.map((_, k) => way(k) + (k < M.T.length ? `<i class="xln"></i>${xoChip(p, M.T[k])}<i class="xln"></i>` : '')).join('')}
    ${tp ? `<i class="xln"></i><button class="xchip ${tp.enabled ? '' : 'off'}" data-xsub="1"><b class="mono">${fShow(tp.f)} Hz</b><small>${_t('Top low-pass')}</small></button>` : ''}</div>`;
}

// ---------- way cards: gain, delay, polarity per way ----------
function wayCardsHTML(p) {
  return `<div class="wcards">${p.channels.map((c, k) => { const corr = c.bq.filter(b => b.known && b.enabled && b.type !== 'ftUnity' && b.type !== 'xoChild' && !isXO(b.type) && !isLPt(b.type) && !isHPt(b.type)).length, dr = chassisOf(c), au = chAudible(p, k);
    const fi = c.fir && p.apptype === '1' ? (c.fir.src === 'gen' ? 'FIR ' + (FIR_METHODS[c.fir.meth || 'tukey'] || '').replace(/^.*· /, '') : 'FIR ' + _t('file')) : '';
    return `<div class="ch wcard ${k === S.ci ? 'on' : ''} ${au ? '' : 'quiet'}" data-c="${k}" data-wc="${k}" style="--c:${CH_COL[k % 6]}">
      <div class="wch"><i></i><input class="name" data-k="name" value="${esc(c.name)}" size="${Math.max(2, c.name.length)}" spellcheck="false" title="${_t('Channel name')}"><small>${esc(dr || _t('Output {n}', { n: c.group }))}</small><span class="sp"></span><small class="muted">${corr === 1 ? _t('1 correction') : _t('{n} corrections', { n: corr })}${fi ? ' · ' + esc(fi) : ''}</small></div>
      <div class="wcf"><label>Gain <input class="n" data-k="gain" value="${show(c.gain, 1)}" inputmode="decimal"> dB</label>
        <label>Delay <input class="n" data-k="delay" value="${show(c.delay / 1000, 3)}" inputmode="decimal"> ms</label>
        <label class="pol" title="${_t('Polarity')}"><input type="checkbox" data-k="invert" ${c.invert ? 'checked' : ''}><span>⇄</span></label></div></div>`; }).join('')}</div>`;
}

// ---------- crossover view: transitions low → high ----------
function xoCells(p, k, i, opt = {}) { // type · slope · f · Q · implementation for one filter
  const b = p.channels[k].bq[i], kind = xoKind(b), sl = xoSlope(b), hp = isHPt(b.type), lin = p.apptype === '1' && b.lin, fir = !!p.channels[k].fir;
  const ds = opt.off ? 'disabled' : '', at = `data-xk="${k}" data-xi="${i}"${opt.pk != null ? ` data-xpk="${opt.pk}" data-xpi="${opt.pi}"` : ''}`;
  const kinds = Object.entries(XO_KINDS).filter(([key]) => !opt.cpl || key !== 'VQ').map(([key, l]) => `<option value="${key}" ${key === kind ? 'selected' : ''}>${_t(l)}</option>`).join('');
  const slopes = (kind === 'VQ' ? [12] : [12, 24, 48]).map(d => `<option value="${d}" ${d === sl ? 'selected' : ''}>${d} dB/${_t('oct')}</option>`).join('');
  const w = firWarnRows(p, p.channels[k])[i];
  return `<span class="xc tyw">${kneeIcon(kind, hp)}<select ${at} data-xf="kind" ${ds}>${kinds}</select></span>
    <span class="xc tyw">${slopeIcon(sl)}<select ${at} data-xf="slope" ${kind === 'VQ' || opt.off ? 'disabled' : ''}>${slopes}</select></span>
    <span class="xc xf"><input class="n${w ? (w.lvl === 'r' ? ' wr' : ' wy') : ''}" data-hz="1" ${at} data-xf="f" value="${fShow(b.f)}" inputmode="decimal" ${ds}><small>Hz</small>${w ? `<div class="fwarn ${w.lvl === 'r' ? 'wr' : 'wy'}">⚠ ${esc(w.msg)}</div>` : ''}</span>
    <span class="xc">${kind === 'VQ' ? `<input class="n" ${at} data-xf="q" value="${show(b.q, 2)}" inputmode="decimal" ${ds}>` : '<span class="muted">–</span>'}</span>
    <span class="xc">${fir ? `<span class="seg iseg"><button class="sm ${lin ? '' : 'on'}" ${at} ${lin && !opt.off ? 'data-xa="lin" data-xv="0"' : ''} ${ds}>IIR</button><button class="sm ${lin ? 'on fir' : ''}" ${at} ${!lin && !opt.off ? 'data-xa="lin" data-xv="1"' : ''} ${ds}>FIR</button></span>` : '<span class="mono muted">IIR</span>'}</span>`;
}
function xoEditorHTML(p) {
  const M = xoModel(p), C = p.channels, dot = k => `<i class="xdot" style="background:${CH_COL[k % 6]}"></i>`;
  const sw = (k, i, on) => `<button class="sw ${on ? 'on' : ''}" role="switch" aria-checked="${on}" data-xa="en" data-xk="${k}" data-xi="${i}"><i></i></button>`;
  const row = (lab, cells, act, cls = '') => `<div class="xr ${cls}"><div class="xlab2">${lab}</div>${cells}<div class="xact">${act || ''}</div></div>`;
  const none = '<span class="xc"></span>'.repeat(5);
  const rows = [];
  // subsonic
  if (M.sub >= 0) { const b = C[0].bq[M.sub]; rows.push(row(`${sw(0, M.sub, b.enabled)}<span><b>${_t('Subsonic')}</b><small>${_t('protection high-pass')} ${esc(C[0].name)}</small></span>`, xoCells(p, 0, M.sub, { off: !b.enabled }), '', b.enabled ? '' : 'off')); }
  else if (C.length) rows.push(row(`<span><b>${_t('Subsonic')}</b><small>${_t('no high-pass in {w}', { w: esc(C[0].name) })}</small></span>`, none, `<button class="sm" data-xa="add" data-xk="0" data-xt="xoHP" data-xfq="20">+ ${_t('add')}</button>`, 'off'));
  M.T.forEach(t => {
    const A = C[t.a], B = C[t.b], lab = `${dot(t.a)}${esc(A.name)} ↔ ${dot(t.b)}${esc(B.name)}`;
    if (t.lp < 0 && t.hp < 0 && (xoInFile(p, t.a) || xoInFile(p, t.b))) { rows.push(row(`<span><b>${lab}</b><small class="muted">${_t('inside the loaded FIR file – use “decompose” in the Frequency view to edit it here')}</small></span>`, none, '')); return; }
    if (t.lp < 0 || t.hp < 0) { rows.push(row(`<span><b>${lab}</b><small class="warn">${t.lp < 0 ? _t('no low-pass in {w}', { w: esc(A.name) }) : _t('no high-pass in {w}', { w: esc(B.name) })}</small></span>`, t.lp >= 0 ? xoCells(p, t.a, t.lp) : t.hp >= 0 ? xoCells(p, t.b, t.hp) : none,
      `<button class="sm" data-xa="add" data-xk="${t.lp < 0 ? t.a : t.b}" data-xt="${t.lp < 0 ? 'xoLP' : 'xoHP'}" data-xfq="${t.lp >= 0 ? A.bq[t.lp].f : t.hp >= 0 ? B.bq[t.hp].f : 1000}">+ ${_t('add')}</button>`)); return; }
    const a = A.bq[t.lp], b = B.bq[t.hp], cpl = xoCoupled(p, t), st = xoAt(p, t), gap = Math.abs(st.oct) < 0.02 ? _t('symmetric') : st.oct > 0 ? _t('gap {o} oct', { o: show(st.oct, 2) }) : _t('overlap {o} oct', { o: show(-st.oct, 2) });
    const info = `<small class="${Math.abs(st.oct) < 0.02 ? 'ok' : 'hint'}">${gap}</small><small class="muted mono">Σ ${show(st.sum - st.lvl, 1)} dB · Δφ ${show(st.ph, 0)}°</small>`;
    const lk = `<button class="chain ${cpl ? '' : 'split'}" data-xa="link" data-xk="${t.a}" data-xi="${t.lp}" data-xpk="${t.b}" data-xpi="${t.hp}" ${isXO(a.type) && isXO(b.type) ? '' : `disabled title="${_t('Only crossovers (Linkwitz-Riley/Butterworth) can be coupled')}"`}>⛓ ${cpl ? _t('coupled') : _t('separate')}</button>`;
    if (cpl) rows.push(row(`<span><b>${lab}</b>${info}</span>`, xoCells(p, t.a, t.lp, { pk: t.b, pi: t.hp, cpl: true }), lk));
    else { rows.push(row(`<span><b>${lab}</b>${info}</span>`, none, lk, 'sep head'));
      rows.push(row(`<span class="half" style="--c:${CH_COL[t.a % 6]}">${_t('Low-pass {w}', { w: esc(A.name) })}</span>`, xoCells(p, t.a, t.lp), '', 'sep'));
      rows.push(row(`<span class="half" style="--c:${CH_COL[t.b % 6]}">${_t('High-pass {w}', { w: esc(B.name) })}</span>`, xoCells(p, t.b, t.hp), '', 'sep last')); }
  });
  if (M.top >= 0) { const k = C.length - 1, b = C[k].bq[M.top]; rows.push(row(`${sw(k, M.top, b.enabled)}<span><b>${_t('Top low-pass')}</b><small>${esc(C[k].name)}</small></span>`, xoCells(p, k, M.top, { off: !b.enabled }), '', b.enabled ? '' : 'off')); }
  return `<div class="xed"><div class="xr xh"><div class="xlab2">${_t('low ↓ to high ↑')}</div><span>${_t('Type')}</span><span>${_t('Slope')}</span><span>f</span><span>Q</span><span>${_t('Implementation')}</span><div></div></div>${rows.join('')}</div>
    <p class="muted">${_t('XO_NOTE')}</p>`;
}
function linSet(p, k, i, toFir) { // same as “→ FIR / → IIR” in the filter list
  const q = p.channels[k].bq[i];
  if (!toFir && FIR_ONLY(q.type)) { toast(_t('A 1st-order shelf only runs in the FIR'), 1); return false; }
  if (toFir && p.apptype !== '1') { setMode(p, true); toast(_t('Preset {n} switched to FIR mode (+8 ms latency for all ways)', { n: p.index })); }
  setField(k, i, 'lin', toFir); return true;
}
function xoSetKind(p, k, i, kind, slope) {
  const b = p.channels[k].bq[i], hp = isHPt(b.type);
  if (kind === 'VQ') { if (isXO(b.type)) setField(k, i, 'type', hp ? 'ftHighPass2' : 'ftLowPass2'); return; }
  const al = kind + (slope || (isXO(b.type) ? xoSlope(b) : 24));
  if (!isXO(b.type)) { if (setField(k, i, 'type', hp ? 'xoHP' : 'xoLP') === false) return; }
  if (b.align !== al) setField(k, i, 'align', al);
}
function xoApply(t, fn) { // run on the filter and, when coupled, on its partner
  const p = S.model.presets[S.pi], k = +t.dataset.xk, i = +t.dataset.xi; fn(p, k, i);
  if (t.dataset.xpk != null) fn(p, +t.dataset.xpk, +t.dataset.xpi);
  FIRW_clear(); commit(); renderAll(); }
const FIRW_clear = () => { for (const k in FIRW) delete FIRW[k]; };
function xoBind() {
  const chans = $('#chans'); if (!chans || chans._xo) return; chans._xo = true;
  chans.addEventListener('change', e => { const t = e.target;
    if (t.dataset.k === 'invert' && !t.dataset.b) { setTimeout(renderAll, 0); return; }
    if (t.dataset.lscall != null) { const on = t.checked; limAmps().forEach(C => limSoftClip(C, on)); return; }
    if (!t.dataset.xf) return; const f = t.dataset.xf;
    if (f === 'kind') xoApply(t, (p, k, i) => xoSetKind(p, k, i, t.value));
    else if (f === 'slope') xoApply(t, (p, k, i) => { const b = p.channels[k].bq[i]; xoSetKind(p, k, i, xoKind(b), +t.value); });
    else if (f === 'f') { const p = S.model.presets[S.pi], k = +t.dataset.xk, i = +t.dataset.xi; setField(k, i, 'f', t.value); if (t.dataset.xpk != null) setField(+t.dataset.xpk, +t.dataset.xpi, 'f', t.value); FIRW_clear(); commit(); renderAll(); }
    else if (f === 'q') xoApply(t, (p, k, i) => setField(k, i, 'q', t.value)); });
  chans.addEventListener('keydown', e => { const t = e.target; if (!t.dataset.xf || t.tagName !== 'INPUT') return;
    if (e.key === 'Enter') { t.blur(); return; } if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return; e.preventDefault(); xoStep(t, e.key === 'ArrowUp' ? 1 : -1, e); });
  chans.addEventListener('wheel', e => { const t = e.target; if (!t.dataset || !t.dataset.xf || t.tagName !== 'INPUT' || t.disabled || !wheelOk(t, e)) return; e.preventDefault(); xoStep(t, wheelDir(e), e); }, { passive: false });
  chans.addEventListener('click', e => {
    const q = e.target.closest('[data-fq]'); if (q) { S.view.fq = q.dataset.fq; renderAll(); return; }
    const x = e.target.closest('[data-xsub]'); if (x) { uiSub('xo'); return; }
    const c = e.target.closest('[data-wc]'); if (c && !e.target.closest('input,button,select,label')) { const k = +c.dataset.wc; if (k !== S.ci) { commit(); S.ci = k; $('#ltCh').value = k; renderAll(); } return; }
    const b = e.target.closest('[data-xa]'); if (!b || b.disabled) return; const p = S.model.presets[S.pi], k = +b.dataset.xk, i = +b.dataset.xi, a = b.dataset.xa;
    if (a === 'en') { const q2 = p.channels[k].bq[i]; setField(k, i, 'enabled', !q2.enabled); commit(); renderAll(); return; }
    if (a === 'lin') { xoApply(b, (pp, kk, ii) => linSet(pp, kk, ii, b.dataset.xv === '1')); return; }
    if (a === 'link') { const A = p.channels[k].bq[i], B = p.channels[+b.dataset.xpk].bq[+b.dataset.xpi];
      if (A.link && A.link === B.link) { A.link = undefined; B.link = undefined; cleanLinks(p); }
      else { A.link = undefined; B.link = undefined; cleanLinks(p); const id = newLinkId(p); A.link = id; B.link = id; B.f = A.f; if (B.align !== A.align) setField(+b.dataset.xpk, +b.dataset.xpi, 'align', A.align); }
      commit(); renderAll(); return; }
    if (a === 'add') { const ch = p.channels[k], j = freeRow(ch); if (j < 0) { toast(_t('No free row left'), 1); return; }
      if (setField(k, j, 'type', b.dataset.xt) === false) return; ch.bq[j].f = +b.dataset.xfq || 1000; ch.bq[j].enabled = true; ch.bq[j].lin = false;
      if (b.dataset.xt === 'xoHP' && k === 0 && +b.dataset.xfq < 40) setField(k, j, 'align', 'BW12');
      commit(); renderAll(); return; }
  });
}
function xoStep(t, dir, e) { const p = S.model.presets[S.pi], k = +t.dataset.xk, i = +t.dataset.xi, b = p.channels[k].bq[i], key = t.dataset.xf;
  let v = stepVal(key, b[key], dir, e); v = key === 'f' ? (e.altKey ? Math.round(v) : e.shiftKey ? roundF4(v) : roundF(v)) : Math.round(v * 1000) / 1000;
  setField(k, i, key, v, true); if (t.dataset.xpk != null) setField(+t.dataset.xpk, +t.dataset.xpi, key, v, true);
  t.value = key === 'f' ? fShow(b.f) : show(b.q, 2); FIRW_clear(); commitSoon(); clearTimeout(S._xoT); S._xoT = setTimeout(renderAll, 400); }

// ---------- time view: delays & polarity per way, arrival at the listening position ----------
function timeHTML(p) {
  const g = geo(), ear = g.sim ? g.test : g.ear;
  const rows = p.channels.map((ch, k) => { const fc = firCoefs(p, ch); let fir = 0;
    if (fc && fc.c.length) { let m = 0, mi = 0; fc.c.forEach((v, i) => { if (Math.abs(v) > m) { m = Math.abs(v); mi = i; } }); fir = mi / S.fs * 1e6; }
    return { k, ch, tot: p.gdelay + ch.delay + fir + pathCm(ch, ear) / 0.0343 }; });
  const t0 = rows.length ? rows[0].tot : 0;
  return `<div class="tdl"><div class="tr th"><span>${_t('Way')}</span><span>Delay</span><span></span><span>${_t('Polarity')}</span><span title="${_t('Arrival of the main impulse at the listening position, relative to the first way')}">${_t('Arrival Δ at {d} cm', { d: show(g.dist, 0) })}</span></div>
    ${rows.map(r => { const d = (r.tot - t0) / 1000;
      return `<div class="ch tr" data-c="${r.k}" style="--c:${CH_COL[r.k % 6]}"><span class="tn"><i></i><b>${esc(r.ch.name)}</b><small>${esc(chassisOf(r.ch) || _t('Output {n}', { n: r.ch.group }))}</small></span>
        <span class="tdi"><input class="n" data-k="delay" value="${show(r.ch.delay / 1000, 3)}" inputmode="decimal"> ms</span><em>${show(r.ch.delay * 0.0343, 1)} cm · ${Math.round(r.ch.delay * S.fs / 1e6)} smp</em>
        <label class="swl"><input type="checkbox" data-k="invert" ${r.ch.invert ? 'checked' : ''}><span class="sw ${r.ch.invert ? 'on' : ''}"><i></i></span>${r.ch.invert ? _t('inverted') : _t('normal')}</label>
        <span class="mono ${r.k === 0 ? 'muted' : Math.abs(d) < 0.02 ? 'ok' : ''}">${r.k === 0 ? _t('reference') : (d >= 0 ? '+' : '−') + show(Math.abs(d), 3) + ' ms'}</span></div>`; }).join('')}</div>
    <p class="muted">${_t('TIME_NOTE')}</p>`;
}

// ---------- limiter view: one switch for all amps, update button ----------
function limHeadHTML(p) {
  const amps = typeof limAmps === 'function' ? limAmps() : [];
  if (!amps.length) return `<div class="limhead"><span class="muted">${_t('Limiter settings need a connected amp. The headroom below is worked out from the filters.')}</span></div>`;
  const on = amps.every(C => C.st && (C.st.raw[9] >> 4 & 1)), some = amps.some(C => C.st && (C.st.raw[9] >> 4 & 1)), n = +p.index;
  const send = amps.filter(C => C.st && C.st.preset === n && limDirty(C)), can = send.length && send.every(C => C.allowWrite && !C.wbusy), wr = amps.every(C => C.allowWrite && !C.wbusy);
  return `<div class="limhead"><label class="swl big"><input type="checkbox" data-lscall ${on ? 'checked' : ''} ${wr ? '' : 'disabled'}><span class="sw ${on ? 'on' : some ? 'part' : ''}"><i></i></span><b>${_t('Limiter active')}</b><small class="muted">${_t('(“Soft Clip” in HFD)')}</small></label>
    <span class="sp"></span><span class="${send.length ? 'hint' : 'muted'}">${send.length ? _t('changed – not in the amp yet') : _t('in the amp')}</span>
    <button class="pri" data-act="limSend" ${can ? '' : 'disabled'}>${_t('Update limiter')}</button></div>`;
}
document.addEventListener('DOMContentLoaded', () => { try { xoBind(); } catch (e) { console.error('XO', e); } });
