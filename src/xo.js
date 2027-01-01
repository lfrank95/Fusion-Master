// ================= Crossover views: strip, way cards, transitions, time table, limiter head, FIR warnings =================
// Builds on the editor (app.js): every edit goes through setField/commit so undo, upload and FPE data stay as they are.

// ---------- ways the speaker's amps really have (FA252: 2) – the others get no controls ----------
function spkWays() { const amps = typeof wsAmps === 'function' && WS.cur ? wsAmps(WS.cur).filter(M => M.info) : [];
  const n = amps.map(M => ampChans(M)).filter(x => x > 0); return n.length ? Math.max(...n) : 3; }
const wayOn = (p, k) => !!p.channels[k] && +p.channels[k].group <= spkWays();
const wayIdx = p => p.channels.map((_, k) => k).filter(k => wayOn(p, k));
{ const _d = draw; draw = function (...a) { if (!S.model) return _d.apply(this, a); const p = S.model.presets[S.pi], bk = S.view.hide, h = { ...bk }; let any = false;
    p.channels.forEach((c, k) => { if (!wayOn(p, k)) { h[k] = true; any = true; } }); if (!any) return _d.apply(this, a); S.view.hide = h; try { return _d.apply(this, a); } finally { S.view.hide = bk; } }; }
{ const _r = renderAll; renderAll = function (...a) { if (S.model) { const p = S.model.presets[S.pi]; if (!wayOn(p, S.ci)) { const k = wayIdx(p)[0]; if (k != null) S.ci = k; } } return _r.apply(this, a); }; }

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
    if (err > 1) w = low ? { lvl: 'r', msg: _t('Too low for {n} taps', { n: N }), tip: _t('The FIR misses this filter by up to {d} dB – {n} taps are too short down here. IIR is the better choice for it, or more gain in a gentler filter.', { d: show(err, 1), n: N }) }
      : { lvl: 'r', msg: _t('Up to {d} dB off', { d: show(err, 1) }), tip: _t("The FIR can't follow this filter exactly. Use IIR for it, or make it gentler (lower Q or gain).") };
    else if (rr >= 1) w = { lvl: 'r', msg: _t('Pre-ringing ~{t} ms', { t: show(rt, 1) }), tip: _t('Reaches the audibility threshold here: a pre-echo before transients. Use IIR for this filter, a gentler slope or a softer window under “FIR”.') };
    else if (err > 0.3) w = { lvl: 'y', msg: _t('±{d} dB off', { d: show(err, 1) }), tip: _t('Small deviation of the FIR from the target – usually harmless.') };
    else if (rr >= 0.5) w = { lvl: 'y', msg: _t('Pre-ringing ~{t} ms', { t: show(rt, 1) }), tip: _t('Can become audible on impulses. IIR for this filter or a softer window under “FIR” helps.') };
    if (w) out[i] = w; });
  return FIRW[key] = out;
}
const fwCur = i => { if (!S.model) return null; const p = S.model.presets[S.pi]; return firWarnRows(p, p.channels[S.ci])[i]; };
const fwc = i => { const w = fwCur(i); return w ? (w.lvl === 'r' ? ' wr' : ' wy') : ''; };
const fwh = i => { const w = fwCur(i); return w ? wbadge(w.lvl, w.msg, w.tip) : ''; };

// ---------- crossover model: transitions between neighbouring ways (low to high) ----------
const isLPt = t => t === 'xoLP' || t === 'ftLowPass2', isHPt = t => t === 'xoHP' || t === 'ftHighPass2';
const xoKind = b => isXO(b.type) ? ((b.align || 'LR24').replace(/\d+/, '')) : 'VQ';
const xoSlope = b => isXO(b.type) ? +((b.align || 'LR24').match(/\d+/) || [24])[0] : 12;
const XO_KINDS = { LR: 'Linkwitz-Riley', BW: 'Butterworth', VQ: 'Variable Q' };
const XO_KIND_DESC = { LR: 'sums flat, −6 dB at f', BW: 'sharper knee, +3 dB in the sum', VQ: '12 dB/oct, Q free' };
// filter type and slope selects for the list and the inspector (dropdowns with icons)
const TYPE_GROUPS = [['Correction', ['ftBoostCut', 'ftLowShelf', 'ftHighShelf', 'ftLowShelf1', 'ftHighShelf1']], ['High-/low-pass', ['ftHighPass2', 'ftLowPass2', 'ftLT']], ['Crossover', ['xoHP', 'xoLP']], ['', ['ftUnity']]];
const TYPE_DESC = { ftBoostCut: 'raises or cuts around f', ftLowShelf: 'everything below f', ftHighShelf: 'everything above f', ftLowShelf1: 'gentle transition · FIR only', ftHighShelf1: 'gentle transition · FIR only',
  ftHighPass2: 'cuts below f · 12 dB, Q free', ftLowPass2: 'cuts above f · 12 dB, Q free', ftLT: 'tunes a sealed box lower', xoHP: 'from the crossover · 1–4 biquads', xoLP: 'from the crossover · 1–4 biquads' };
const TYPE_MENU = { ftUnity: '— (empty)', xoHP: 'Crossover HP', xoLP: 'Crossover LP', ftLT: 'Linkwitz transform' };
function typeSel(i, b) {
  const o = t => `<option value="${t}" data-ico="t:${t}" ${TYPE_DESC[t] ? `data-desc="${esc(_t(TYPE_DESC[t]))}"` : ''} ${t === b.type ? 'selected' : ''}>${esc(TYPE_MENU[t] ? _t(TYPE_MENU[t]) : TYPE_LABEL[t])}</option>`;
  return `<select class="dd" aria-label="${_t('Type')}" data-b="${i}" data-k="type">${TYPE_GROUPS.map(([g, ts]) => `<optgroup label="${g ? esc(_t(g)) : ''}">${ts.filter(t => UI_TYPES.includes(t)).map(o).join('')}</optgroup>`).join('')}</select>`; }
function alignSel(i, b) {
  return `<select class="dd" aria-label="${_t('Slope')}" data-b="${i}" data-k="align">${Object.keys(XO).map(a => { const n = +a.match(/\d+/)[0], kind = a.replace(/\d+/, '');
    return `<option value="${a}" data-ico="s:${n}" data-desc="${esc(_t('{n} biquads', { n: XO[a].length }))}" ${a === b.align ? 'selected' : ''}>${_t(XO_KINDS[kind])} ${n} dB</option>`; }).join('')}</select>`; }
function xoFind(ch, pred, near) { let best = -1, bd = Infinity;
  ch.bq.forEach((b, i) => { if (!b.known || !pred(b.type)) return; const d = near ? Math.abs(Math.log(b.f / near)) : b.f; if (d < bd) { bd = d; best = i; } }); return best; }
function xoModel(p) {
  const C = p.channels, I = wayIdx(p), n = I.length, T = [];
  for (let j = 0; j + 1 < n; j++) { const a = I[j], b = I[j + 1], lp = xoFind(C[a], isLPt), hp = xoFind(C[b], isHPt, lp >= 0 ? C[a].bq[lp].f : null); T.push({ a, b, lp, hp }); }
  const lo = I[0], hi = I[n - 1], sub = n ? xoFind(C[lo], isHPt) : -1, top = n ? xoFind(C[hi], isLPt) : -1;
  return { T, sub, top: n > 1 ? top : (top >= 0 && (sub < 0 || C[lo].bq[top].f > C[lo].bq[sub].f) ? top : -1), lo, hi };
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
  return `<button class="xchip ${cpl || !a || !b ? '' : 'asym'}" data-xsub="1" title="${_t('Open the crossover view')}">${kneeIcon(xoKind(x), false)}<b class="mono">${f} Hz</b><small>${esc(al)}</small><span class="mini">${fir ? 'FIR' : 'IIR'}</span>${cpl ? '⛓' : ''}</button>`;
}
function xoStripHTML(p) {
  const M = xoModel(p), C = p.channels, s = M.sub >= 0 ? C[M.lo].bq[M.sub] : null, tp = M.top >= 0 ? C[M.hi].bq[M.top] : null, I = wayIdx(p);
  const way = k => `<span class="xway" style="--c:${CH_COL[k % 6]}"><i></i>${esc(C[k].name)}</span>`;
  return `<div class="xstrip"><span class="xlab">${_t('Crossover')}</span>
    ${s ? `<button class="xchip sub ${s.enabled ? '' : 'off'}" data-xsub="1">${kneeIcon(xoKind(s), true)}<b class="mono">${fShow(s.f)} Hz</b><small>${esc(xoAlign(s))} · ${_t('Subsonic')}</small></button><i class="xln"></i>` : ''}
    ${I.map((k, j) => way(k) + (j < M.T.length ? `<i class="xln"></i>${xoChip(p, M.T[j])}<i class="xln"></i>` : '')).join('')}
    ${tp ? `<i class="xln"></i><button class="xchip ${tp.enabled ? '' : 'off'}" data-xsub="1"><b class="mono">${fShow(tp.f)} Hz</b><small>${_t('Top low-pass')}</small></button>` : ''}</div>`;
}

// ---------- way cards: gain, delay, polarity per way ----------
// filters that belong to the crossover (transition high-/low-passes, subsonic, top low-pass): edited in the crossover view, not in the list
function xoOwned(p, k) { const M = xoModel(p), own = new Set(), C = p.channels;
  M.T.forEach(t => { if (t.a === k && t.lp >= 0) own.add(t.lp); if (t.b === k && t.hp >= 0) own.add(t.hp); });
  if (M.lo === k && M.sub >= 0) own.add(M.sub); if (M.hi === k && M.top >= 0) own.add(M.top);
  const all = new Set(own); own.forEach(i => { let j = i + 1; while (C[k].bq[j] && C[k].bq[j].type === 'xoChild') all.add(j++); }); return { own, all }; }
function xoOwnedNote(p, k) { const M = xoModel(p), C = p.channels, parts = [];
  if (M.lo === k && M.sub >= 0) parts.push(`${_t('Subsonic')} ${fShow(C[k].bq[M.sub].f)} Hz`);
  M.T.forEach(t => { const cp = xoCoupled(p, t);
    if (t.a === k && t.lp >= 0) { const b = C[k].bq[t.lp]; parts.push(`${_t('Low-pass')} ${esc(xoAlign(b))} ${fShow(b.f)} Hz${cp ? ' (' + _t('coupled with {w}', { w: esc(C[t.b].name) }) + ')' : ''}`); }
    if (t.b === k && t.hp >= 0) { const b = C[k].bq[t.hp]; parts.push(`${_t('High-pass')} ${esc(xoAlign(b))} ${fShow(b.f)} Hz${cp ? ' (' + _t('coupled with {w}', { w: esc(C[t.a].name) }) + ')' : ''}`); } });
  if (M.hi === k && M.top >= 0 && M.T.length) parts.push(`${_t('Low-pass')} ${fShow(C[k].bq[M.top].f)} Hz`);
  return parts.length ? `<div class="xonote">${kneeIcon('LR', false)}<span>${_t('From the crossover:')} ${parts.map(s => `<b>${s}</b>`).join(' · ')}</span><span class="sp"></span><button class="ghost" data-xsub="1">${_t('edit in the crossover view')} →</button></div>` : ''; }
const WAY_ROLE = { Woofer: 'Woofer', Mid: 'Midrange', Tweeter: 'Tweeter', Sub: 'Subwoofer', Full: 'Full range' };
function wayRoleName(p, k) { const I = wayIdx(p), j = I.indexOf(k), o = AMP && AMP.info && ampMeta(AMP).out && ampMeta(AMP).out[p.channels[k].group - 1];
  if (o && o.way && WAY_ROLE[o.way]) return _t(WAY_ROLE[o.way]);
  const n = I.length; return n === 1 ? '' : j === 0 ? _t('Woofer') : j === n - 1 ? _t('Tweeter') : _t('Midrange'); }
function wayCardsHTML(p) {
  const I = wayIdx(p);
  return `<div class="wcards" role="tablist" aria-label="${_t('Ways')}">${p.channels.map((c, k) => { if (!wayOn(p, k)) return ''; const own = xoOwned(p, k).all;
    const L = c.bq.filter((b, i) => !own.has(i) && b.known && b.enabled && b.type !== 'ftUnity' && b.type !== 'xoChild'), nf = L.filter(b => p.apptype === '1' && c.fir && b.lin).length, ni = L.length - nf;
    const dr = chassisOf(c), au = chAudible(p, k), on = k === S.ci, rn = wayRoleName(p, k), ms = wayMSState(p, k);
    const split = L.length ? [ni ? `${ni} IIR` : '', nf ? `${nf} FIR` : ''].filter(Boolean).join(', ') : '';
    return `<div class="ch wcard ${on ? 'on' : ''} ${au ? '' : 'quiet'} ${I[0] === k ? 'first' : ''} ${I[I.length - 1] === k ? 'last' : ''}" data-c="${k}" data-wc="${k}" role="tab" aria-selected="${on}" style="--c:${CH_COL[k % 6]}" title="${on ? '' : esc(_t('Click: open the filter list of {w}', { w: c.name }))}">
      <div class="wch"><i></i><input class="name" data-k="name" value="${esc(c.name)}" size="${Math.max(2, c.name.length)}" spellcheck="false" title="${_t('Channel name')}"><small>${esc([rn, _t('Output {n}', { n: c.group })].filter(Boolean).join(' · '))}</small><span class="sp"></span><button class="ms m ${ms.m ? 'on' : ''}" data-xa="ms" data-key="um" data-xk="${k}" aria-pressed="${ms.m}" title="${_t('Mute')}">M</button><button class="ms s ${ms.s ? 'on' : ''}" data-xa="ms" data-key="solo" data-xk="${k}" aria-pressed="${ms.s}" title="Solo">S</button></div>
      <div class="wdr" title="${esc(dr || '')}">${esc(dr || _t('no driver named'))}</div>
      <div class="wcf"><label>Gain <input class="n" data-k="gain" value="${show(c.gain, 1)}" inputmode="decimal"> dB</label>
        <label>Delay <input class="n" data-k="delay" value="${show(c.delay / 1000, 3)}" inputmode="decimal"> ms</label>
        <label class="pol ${c.invert ? 'on' : ''}" title="${_t('Polarity')}"><input type="checkbox" data-k="invert" ${c.invert ? 'checked' : ''}><span>${c.invert ? '⇄ ' + _t('inverted') : _t('normal')}</span></label></div>
      <div class="wcb"><b>${L.length === 1 ? _t('1 correction') : L.length ? _t('{n} corrections', { n: L.length }) : _t('no corrections')}</b>${split ? `<small>· ${split}</small>` : ''}<span class="sp"></span><span class="wgo">${on ? _t('edited below') + ' ▾' : _t('Edit filters') + ' ›'}</span></div></div>`; }).join('')}</div>`;
}

// ---------- crossover view: transitions low → high ----------
function xoCells(p, k, i, opt = {}) { // type · slope · f · Q · implementation for one filter
  const b = p.channels[k].bq[i], kind = xoKind(b), sl = xoSlope(b), hp = isHPt(b.type), lin = p.apptype === '1' && b.lin, fir = !!p.channels[k].fir;
  const ds = opt.off ? 'disabled' : '', at = `data-xk="${k}" data-xi="${i}"${opt.pk != null ? ` data-xpk="${opt.pk}" data-xpi="${opt.pi}"` : ''}`;
  const kinds = Object.entries(XO_KINDS).filter(([key]) => !opt.cpl || key !== 'VQ').map(([key, l]) => `<option value="${key}" data-ico="k:${key}:${hp ? 1 : 0}" data-desc="${esc(_t(XO_KIND_DESC[key]))}" ${key === kind ? 'selected' : ''}>${_t(l)}</option>`).join('');
  const slopes = (kind === 'VQ' ? [12] : [12, 24, 48]).map(d => `<option value="${d}" data-ico="s:${d}" ${d === sl ? 'selected' : ''}>${d} dB/${_t('oct')}</option>`).join('');
  const w = firWarnRows(p, p.channels[k])[i];
  return `<span class="xc"><select class="dd" aria-label="${_t('Type')}" ${at} data-xf="kind" ${ds}>${kinds}</select></span>
    <span class="xc"><select class="dd" aria-label="${_t('Slope')}" ${at} data-xf="slope" ${kind === 'VQ' || opt.off ? 'disabled' : ''}>${slopes}</select></span>
    <span class="xc xf"><input class="n${w ? (w.lvl === 'r' ? ' wr' : ' wy') : ''}" data-hz="1" ${at} data-xf="f" value="${fShow(b.f)}" inputmode="decimal" ${ds}><small>Hz</small>${w ? wbadge(w.lvl, w.msg, w.tip) : ''}</span>
    <span class="xc">${kind === 'VQ' ? `<input class="n" ${at} data-xf="q" value="${show(b.q, 2)}" inputmode="decimal" ${ds}>` : '<span class="muted">–</span>'}</span>
    <span class="xc">${fir ? `<span class="seg iseg"><button class="sm ${lin ? '' : 'on'}" ${at} ${lin && !opt.off ? 'data-xa="lin" data-xv="0"' : ''} ${ds}>IIR</button><button class="sm ${lin ? 'on fir' : ''}" ${at} ${!lin && !opt.off ? 'data-xa="lin" data-xv="1"' : ''} ${ds}>FIR</button></span>` : '<span class="mono muted">IIR</span>'}</span>`;
}
function xoEditorHTML(p) {
  const M = xoModel(p), C = p.channels, xsel = Math.min(Math.max(0, S.view.xsel || 0), Math.max(0, M.T.length - 1)), dot = k => `<i class="xdot" style="background:${CH_COL[k % 6]}"></i>`;
  const sw = (k, i, on) => `<button class="sw ${on ? 'on' : ''}" role="switch" aria-checked="${on}" data-xa="en" data-xk="${k}" data-xi="${i}"><i></i></button>`;
  const row = (lab, cells, act, cls = '') => `<div class="xr ${cls}"><div class="xlab2">${lab}</div>${cells}<div class="xact">${act || ''}</div></div>`;
  const none = '<span class="xc"></span>'.repeat(5);
  const rows = [];
  // subsonic
  const L = M.lo; if (M.sub >= 0) { const b = C[L].bq[M.sub]; rows.push(row(`${sw(L, M.sub, b.enabled)}<span><b>${_t('Subsonic')}</b><small>${_t('protection high-pass')} ${esc(C[L].name)}</small></span>`, xoCells(p, L, M.sub, { off: !b.enabled }), '', b.enabled ? '' : 'off')); }
  else if (L != null) rows.push(row(`<span><b>${_t('Subsonic')}</b><small>${_t('no high-pass in {w}', { w: esc(C[L].name) })}</small></span>`, none, `<button class="sm" data-xa="add" data-xk="${L}" data-xt="xoHP" data-xfq="20">+ ${_t('add')}</button>`, 'off'));
  M.T.forEach(t => {
    const A = C[t.a], B = C[t.b], lab = `${dot(t.a)}${esc(A.name)} ↔ ${dot(t.b)}${esc(B.name)}`;
    if (t.lp < 0 && t.hp < 0 && (xoInFile(p, t.a) || xoInFile(p, t.b))) { rows.push(row(`<span><b>${lab}</b><small class="muted">${_t('inside the loaded FIR file – use “decompose” in the Frequency view to edit it here')}</small></span>`, none, '')); return; }
    if (t.lp < 0 || t.hp < 0) { rows.push(row(`<span><b>${lab}</b><small class="warn">${t.lp < 0 ? _t('no low-pass in {w}', { w: esc(A.name) }) : _t('no high-pass in {w}', { w: esc(B.name) })}</small></span>`, t.lp >= 0 ? xoCells(p, t.a, t.lp) : t.hp >= 0 ? xoCells(p, t.b, t.hp) : none,
      `<button class="sm" data-xa="add" data-xk="${t.lp < 0 ? t.a : t.b}" data-xt="${t.lp < 0 ? 'xoLP' : 'xoHP'}" data-xfq="${t.lp >= 0 ? A.bq[t.lp].f : t.hp >= 0 ? B.bq[t.hp].f : 1000}">+ ${_t('add')}</button>`)); return; }
    const a = A.bq[t.lp], b = B.bq[t.hp], cpl = xoCoupled(p, t), st = xoAt(p, t), gap = Math.abs(st.oct) < 0.02 ? _t('symmetric') : st.oct > 0 ? _t('gap {o} oct', { o: show(st.oct, 2) }) : _t('overlap {o} oct', { o: show(-st.oct, 2) });
    const info = `<small class="${cpl ? 'ok' : Math.abs(st.oct) < 0.02 ? 'ok' : 'hint'}">${cpl ? _t('symmetric · coupled automatically') : gap}</small>`, ti = M.T.indexOf(t), on = ti === xsel ? ' on' : '';
    const lk = `<button class="chain ${cpl ? '' : 'split'}" data-xa="link" data-xk="${t.a}" data-xi="${t.lp}" data-xpk="${t.b}" data-xpi="${t.hp}" ${isXO(a.type) && isXO(b.type) ? `title="${cpl ? _t('Both ends have the same values, so they are coupled automatically. Click to separate them.') : _t('Click to couple: the high-pass takes over frequency and alignment of the low-pass.')}"` : `disabled title="${_t('Only crossovers (Linkwitz-Riley/Butterworth) can be coupled')}"`}>⛓ ${cpl ? _t('auto-coupled') : _t('separate')}</button>`;
    const selb = `<button class="xsel" data-xa="xsel" data-xt="${ti}" aria-pressed="${!!on}" title="${_t('Show the values of this transition below')}"><b>${lab}</b>${info}</button>`;
    if (cpl) rows.push(row(selb, xoCells(p, t.a, t.lp, { pk: t.b, pi: t.hp, cpl: true }), lk, 'tr1' + on));
    else { rows.push(row(selb, none, lk, 'sep head' + on));
      rows.push(row(`<span class="half" style="--c:${CH_COL[t.a % 6]}">${_t('Low-pass {w}', { w: esc(A.name) })}</span>`, xoCells(p, t.a, t.lp), '', 'sep' + on));
      rows.push(row(`<span class="half" style="--c:${CH_COL[t.b % 6]}">${_t('High-pass {w}', { w: esc(B.name) })}</span>`, xoCells(p, t.b, t.hp), '', 'sep last' + on)); }
  });
  if (M.top >= 0) { const k = M.hi, b = C[k].bq[M.top]; rows.push(row(`${sw(k, M.top, b.enabled)}<span><b>${_t('Top low-pass')}</b><small>${esc(C[k].name)}</small></span>`, xoCells(p, k, M.top, { off: !b.enabled }), '', b.enabled ? '' : 'off')); }
  return xoStripHTML(p) + `<div class="xed"><div class="xr xh"><div class="xlab2">${_t('low ↓ to high ↑')}</div><span>${_t('Type')}</span><span>${_t('Slope')}</span><span>f</span><span>Q</span><span>${_t('Implementation')}</span><div></div></div>${rows.join('')}</div>
    ${xoTilesHTML(p, M, xsel)}
    <p class="muted">${_t('XO_NOTE')}</p>`;
}
function xoTilesHTML(p, M, ti) { // values of the selected transition
  const t = M.T[ti]; if (!t || t.lp < 0 || t.hp < 0) return '';
  const A = p.channels[t.a], B = p.channels[t.b], st = xoAt(p, t), cpl = xoCoupled(p, t), a = A.bq[t.lp], b = B.bq[t.hp];
  const mx = k => (S.refs[p.index] && S.refs[p.index].ch[p.channels[k].group] ? S.refs[p.index].ch[p.channels[k].group].bqs.length : 15);
  const gap = Math.abs(st.oct) < 0.02 ? _t('symmetric') : st.oct > 0 ? _t('gap {o} oct', { o: show(st.oct, 2) }) : _t('overlap {o} oct', { o: show(-st.oct, 2) });
  const sum = st.sum - st.lvl, ph = Math.abs(st.ph);
  const tile = (lab, val, cls) => `<div class="tile"><small>${lab}</small><b class="mono ${cls || ''}">${val}</b></div>`;
  return `<div class="tiles"><div class="tlab">${esc(A.name)} ↔ ${esc(B.name)}</div>
    ${tile(_t('Distance'), gap, Math.abs(st.oct) < 0.02 ? '' : 'hint')}
    ${tile(_t('Sum at the transition'), (sum >= 0 ? '+' : '−') + show(Math.abs(sum), 1) + ' dB', Math.abs(sum) > 3 ? 'warn' : Math.abs(sum) > 1.5 ? 'hint' : 'ok')}
    ${tile(_t('Phase difference at fc'), show(st.ph, 0) + '°', ph > 60 ? 'warn' : ph > 30 ? 'hint' : 'ok')}
    ${tile(_t('IIR slots {a} / {b}', { a: esc(A.name), b: esc(B.name) }), `${iirUse(p, A)} / ${iirUse(p, B)} ${_t('of')} ${mx(t.a)}`)}
    <div class="tbtn"><button class="sm" data-xa="link" data-xk="${t.a}" data-xi="${t.lp}" data-xpk="${t.b}" data-xpi="${t.hp}" ${isXO(a.type) && isXO(b.type) ? '' : 'disabled'}>⛓ ${cpl ? _t('Separate') : _t('Couple again')}</button>
      <button class="sm" data-xa="xsum" data-xt="${ti}" title="${_t('Show only these two ways and their sum in the graph – click again to go back')}">${_t('Check sum')}</button></div></div>`;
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
    const c = e.target.closest('[data-wc]'); if (c && !e.target.closest('input,button,select,label')) { const k = +c.dataset.wc; if (k !== S.ci || !c.classList.contains('on')) { commit(); S.ci = k; $('#ltCh').value = k; renderAll(); } return; }
    const b = e.target.closest('[data-xa]'); if (!b || b.disabled) return; const p = S.model.presets[S.pi], k = +b.dataset.xk, i = +b.dataset.xi, a = b.dataset.xa;
    if (a === 'en') { const q2 = p.channels[k].bq[i]; setField(k, i, 'enabled', !q2.enabled); commit(); renderAll(); return; }
    if (a === 'lin') { xoApply(b, (pp, kk, ii) => linSet(pp, kk, ii, b.dataset.xv === '1')); return; }
    if (a === 'link') { const A = p.channels[k].bq[i], B = p.channels[+b.dataset.xpk].bq[+b.dataset.xpi];
      if (A.link && A.link === B.link) { A.link = undefined; B.link = undefined; cleanLinks(p); unlSet(p, k, +b.dataset.xpk, true); }
      else { A.link = undefined; B.link = undefined; cleanLinks(p); const id = newLinkId(p); A.link = id; B.link = id; B.f = A.f; unlSet(p, k, +b.dataset.xpk, false); if (B.align !== A.align) setField(+b.dataset.xpk, +b.dataset.xpi, 'align', A.align); }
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
  const rows = wayIdx(p).map(k => { const ch = p.channels[k], fc = firCoefs(p, ch); let fir = 0;
    if (fc && fc.c.length) { let m = 0, mi = 0; fc.c.forEach((v, i) => { if (Math.abs(v) > m) { m = Math.abs(v); mi = i; } }); fir = mi / S.fs * 1e6; }
    return { k, ch, tot: p.gdelay + ch.delay + fir + pathCm(ch, ear) / 0.0343 }; });
  const t0 = rows.length ? rows[0].tot : 0;
  return `<div class="tdl"><div class="tr th"><span>${_t('Way')}</span><span>Delay</span><span></span><span>${_t('Polarity')}</span><span title="${_t('Arrival of the main impulse at the listening position, relative to the first way')}">${_t('Arrival Δ at {d} cm', { d: show(g.dist, 0) })}</span></div>
    ${rows.map(r => { const d = (r.tot - t0) / 1000;
      return `<div class="ch tr" data-c="${r.k}" style="--c:${CH_COL[r.k % 6]}"><span class="tn"><i></i><b>${esc(r.ch.name)}</b><small>${esc(chassisOf(r.ch) || _t('Output {n}', { n: r.ch.group }))}</small></span>
        <span class="tdi"><input class="n" data-k="delay" value="${show(r.ch.delay / 1000, 3)}" inputmode="decimal"> ms</span><em>${show(r.ch.delay * 0.0343, 1)} cm · ${Math.round(r.ch.delay * S.fs / 1e6)} smp</em>
        <label class="swl"><input type="checkbox" data-k="invert" ${r.ch.invert ? 'checked' : ''}><span class="sw ${r.ch.invert ? 'on' : ''}"><i></i></span>${r.ch.invert ? _t('inverted') : _t('normal')}</label>
        <span class="mono ${r.k === 0 ? 'muted' : Math.abs(d) < 0.02 ? 'ok' : ''}">${r.k === 0 ? _t('reference') : (d >= 0 ? '+' : '−') + show(Math.abs(d), 3) + ' ms'}</span></div>`; }).join('')}</div>
    <div class="tfoot"><label>${_t('Global delay')} <input class="n" id="tGd" value="${show(p.gdelay / 1000, 3)}" inputmode="decimal"> ms</label><span class="sp"></span>
      <button class="sm" data-xa="talign" title="${_t('Adds delay to the earlier ways so that all arrive together at the listening position')}">${_t('Align Δ')}</button></div>
    ${timePairsHTML(p)}
    <p class="muted">${_t('TIME_NOTE')}</p>${peqGridHTML(p)}`;
}
function timePairsHTML(p) { // at the crossover points: arrival incl. the minimum-phase filters
  const a = wayArrUs(p), out = [];
  const I = wayIdx(p); for (let j = 0; j + 1 < I.length; j++) { const k = I[j], k2 = I[j + 1], A = p.channels[k], B = p.channels[k2], f = xoverFreq(p, A, B); if (!f) continue;
    const ta = a[k] + groupDelayUs(p, A, f), tb = a[k2] + groupDelayUs(p, B, f), d = tb - ta, deg = ((d * 1e-6 * f * 360) % 360 + 540) % 360 - 180;
    out.push(`<div class="tr2"><span><b style="color:${CH_COL[k % 6]}">${esc(A.name)}</b> ↔ <b style="color:${CH_COL[k2 % 6]}">${esc(B.name)}</b> <small class="muted">~${fShow(roundF(f))} Hz</small></span><span class="mono">${d >= 0 ? '+' : '−'}${show(Math.abs(d) / 1000, 3)} ms</span><span class="mono ${Math.abs(deg) < 30 ? 'ok' : Math.abs(deg) < 60 ? 'hint' : 'warn'}">${show(deg, 0)}° ${_t('at fc')}</span></div>`); }
  return out.length ? `<div class="tdl tpairs"><div class="tr2 th"><span>${_t('Transitions')}</span><span>${_t('Offset')}</span><span>${_t('Phase')}</span></div>${out.join('')}</div>` : '';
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

// ================= Filter list: selection, inspector, drag, delete, duplicate, move, from measurement =================
const selOf = p => { const ch = p.channels[S.ci], v = S.view.sel; let i = v && v.k === S.ci ? v.i : -1;
  if (!ch.bq[i] || ch.bq[i].type === 'ftUnity' || ch.bq[i].type === 'xoChild') i = ch.bq.findIndex(b => b.type !== 'ftUnity' && b.type !== 'xoChild'); return i; };
function fltDecorate() { // handle, delete button and selection on the rows of the filter list
  const sec = $('#chans section.flt'); if (!sec || !S.model) return; const p = S.model.presets[S.pi], sel = selOf(p), tb = $('table.bq', sec); if (!tb) return;
  const hr = $('thead tr', tb); if (hr && !hr._d) { hr._d = 1; hr.insertAdjacentHTML('beforeend', '<th></th>'); }
  $$('tbody tr[data-row]:not(.child)', tb).forEach(tr => { const i = +tr.dataset.row; tr.classList.toggle('sel', i === sel); if (tr._d) return; tr._d = 1;
    const c0 = tr.firstElementChild; if (c0) c0.insertAdjacentHTML('afterbegin', `<span class="drag" title="${_t('Drag to reorder')}">⋮⋮</span>`);
    tr.draggable = true; tr.insertAdjacentHTML('beforeend', `<td><button class="sm ghost rx" data-xa="del" data-xk="${S.ci}" data-xi="${i}" aria-label="${_t('Delete filter {n}', { n: i + 1 })}">×</button></td>`); });
  $$('tbody tr.child', tb).forEach(tr => { if (!tr._d) { tr._d = 1; tr.insertAdjacentHTML('beforeend', '<td></td>'); } tr.draggable = false; });
  // row-level colgroup gets one more column
  const cg = $('colgroup', tb); if (cg && !cg._d) { cg._d = 1; cg.insertAdjacentHTML('beforeend', '<col class="cx">'); }
}
const blockAt = (ch, i) => { let s = i; while (s > 0 && ch.bq[s].type === 'xoChild') s--; let e = s + 1; while (ch.bq[e] && ch.bq[e].type === 'xoChild') e++; return [s, e]; };
function fltMove(k, from, to, after) { // move the filter (with its crossover children) in front of / behind another row
  const p = S.model.presets[S.pi], ch = p.channels[k], [s, e] = blockAt(ch, from); let [ts, te] = blockAt(ch, to);
  if (to >= s && to < e) return; const blk = ch.bq.splice(s, e - s); if (ts > s) { ts -= blk.length; te -= blk.length; }
  ch.bq.splice(after ? te : ts, 0, ...blk); S.view.sel = { k, i: ch.bq.indexOf(blk[0]) }; FIRW_clear(); commit(); renderAll(); }
function fltCopy(p, k, i, k2) { // copy filter i of way k into a free row of way k2; returns the new row or -1
  const src = p.channels[k].bq[i], ch2 = p.channels[k2], j = freeRow(ch2); if (j < 0) { toast(_t('No free row left'), 1); return -1; }
  if (isXO(src.type)) { if (setField(k2, j, 'type', src.type) === false) return -1; if (src.align !== ch2.bq[j].align && setField(k2, j, 'align', src.align) === false) return -1;
    Object.assign(ch2.bq[j], { f: src.f, enabled: src.enabled, lin: src.lin, qs: src.qs ? src.qs.slice() : undefined, link: undefined }); }
  else { Object.assign(ch2.bq[j], Object.fromEntries(CONTENT.map(f => [f, src[f]])), { link: undefined }); ch2.bq[j].known = true; }
  return j; }
function inspHTML(p) {
  const k = S.ci, ch = p.channels[k], i = selOf(p); if (i < 0) return `<p class="muted">${_t('No filter selected.')}</p>`;
  const b = ch.bq[i], lc = !!ch.fir, lin = p.apptype === '1' && b.lin, hg = HAS_GAIN[b.type], w = firWarnRows(p, ch)[i], col = CH_COL[k % 6];
  const fld = (key, lab, val, unit, dis) => `<label>${lab}<span><input class="n" data-b="${i}" data-k="${key}" value="${val}" inputmode="decimal" ${dis ? 'disabled' : ''}>${unit ? `<small>${unit}</small>` : ''}</span></label>`;
  let fields;
  if (b.type === 'ftLT') fields = fld('f', 'f₀', fShow(b.f), 'Hz') + fld('q', 'Q₀', show(b.q, 2)) + fld('fp', _t('Target f'), fShow(b.fp), 'Hz') + fld('qp', _t('Target Q'), show(b.qp, 2));
  else if (isXO(b.type)) fields = fld('f', _t('Frequency'), fShow(b.f), 'Hz') + `<label>${_t('Slope')}<span>${alignSel(i, b)}</span></label>`;
  else fields = fld('f', _t('Frequency'), fShow(b.f), 'Hz') + fld('gain', 'Gain', hg ? show(b.gain, 1) : '', 'dB', !hg) + fld('q', 'Q', FIR_ONLY(b.type) ? '' : show(b.q, b.type === 'ftBoostCut' ? 2 : 3), '', FIR_ONLY(b.type));
  const d = b.known && b.type !== 'ftUnity' ? DSP.design(effBq(ch)[i], S.fs) : null;
  const gd = !d || lin ? null : (() => { const ph = fr => { const h = DSP.biquadH(d.b, d.a, fr, S.fs); return Math.atan2(h[1], h[0]); }; const f1 = b.f * 0.99, f2 = b.f * 1.01; let dp = ph(f2) - ph(f1); while (dp > Math.PI) dp -= 2 * Math.PI; while (dp < -Math.PI) dp += 2 * Math.PI; return -dp / (2 * Math.PI * (f2 - f1)) * 1000; })();
  const bw = b.type === 'ftBoostCut' && b.q > 0 ? 2 * Math.asinh(1 / (2 * b.q)) / Math.LN2 : null;
  const others = p.channels.map((c, k2) => k2 === k || !wayOn(p, k2) ? '' : `<button class="sm" data-xa="mv" data-xk="${k}" data-xi="${i}" data-to="${k2}"><i class="xdot" style="background:${CH_COL[k2 % 6]}"></i>${esc(c.name)}</button>`).join('');
  return `<div class="ih"><span class="ino" style="background:${w ? (w.lvl === 'r' ? '#ff7b72' : '#e3b341') : col}">${i + 1}</span>${typeIcon(b)}<b>${esc(TYPE_LABEL[b.type] || b.type)}</b><small class="muted">${esc(ch.name)} · Filter ${i + 1}</small></div>
    <div class="ig">${fields}</div>
    ${w ? `<div class="iw ${w.lvl === 'r' ? 'wr' : 'wy'}">${wbadge(w.lvl, w.msg, w.tip)}<span>${esc(w.msg)}</span></div>` : ''}
    <div class="il">${_t('Implementation')}</div>
    <div class="icards"><button class="icard ${lin ? '' : 'on'}" ${lin ? `data-act="lin" data-b="${i}"` : ''} ${FIR_ONLY(b.type) ? 'disabled' : ''}><b>IIR</b><small>${_t('minimum phase · no latency')}</small></button>
      <button class="icard ${lin ? 'on fir' : ''}" ${!lin && lc && b.type !== 'ftLT' ? `data-act="lin" data-b="${i}"` : ''} ${lc && b.type !== 'ftLT' ? '' : 'disabled'} title="${lc ? '' : _t('This channel has no FIR block.')}"><b>FIR</b><small>${_t('linear phase · check pre-ringing')}</small></button></div>
    <dl class="idl">${lin ? `<dt>${_t('Group delay')}</dt><dd>${_t('constant (FIR latency)')}</dd>` : gd != null ? `<dt>${_t('Group delay')}</dt><dd class="mono">${show(gd, 2)} ms @ ${fShow(roundF(b.f))} Hz</dd>` : ''}${bw ? `<dt>${_t('Bandwidth')}</dt><dd class="mono">${show(bw, 2)} ${_t('oct')}</dd>` : ''}</dl>
    <div class="ib"><button class="sm" data-xa="dup" data-xk="${k}" data-xi="${i}">${_t('Duplicate')}</button>
      ${wayIdx(p).length > 1 ? `<details class="tmenu up"><summary class="sm">${_t('To other way …')}</summary><div class="tmenu-b">${others}</div></details>` : ''}
      <span class="sp"></span><button class="sm danger" data-xa="del" data-xk="${k}" data-xi="${i}">${_t('Delete')}</button></div>`;
}
function inspRender() { const el = $('#insp'); if (!el || !S.model) return; const a = document.activeElement; if (a && el.contains(a) && a.tagName === 'INPUT') return; el.innerHTML = inspHTML(S.model.presets[S.pi]); }
function fieldSync(k, i) { // keep list and inspector showing the same values
  const p = S.model.presets[S.pi], b = p.channels[k] && p.channels[k].bq[i]; if (!b) return;
  const fmtv = { f: fShow(b.f), fp: fShow(b.fp), gain: HAS_GAIN[b.type] ? show(b.gain, 1) : '', q: show(b.q, b.type === 'ftLT' ? 2 : b.type === 'ftBoostCut' ? 2 : 3), qp: show(b.qp, 2) };
  $$(`.ch[data-c="${k}"] input[data-b="${i}"][data-k]`).forEach(inp => { const v = fmtv[inp.dataset.k]; if (v != null && inp !== document.activeElement && inp.value !== v && !inp.disabled) inp.value = v; });
}
{ const _sf = setField; setField = function (k, i, key, raw, st) { const r = _sf(k, i, key, raw, st); if (i != null && S.model) requestAnimationFrame(() => { fieldSync(k, i); fltDecorate(); if (key === 'type' || key === 'lin' || key === 'enabled') inspRender(); FIRW_clear(); }); return r; }; }
function fltBind() {
  const chans = $('#chans'); if (!chans || chans._flt) return; chans._flt = true; let drag = null;
  chans.addEventListener('click', e => { const tr = e.target.closest('section.flt tbody tr[data-row]:not(.child)');
    if (tr && !e.target.closest('input,select,button,label,a')) { S.view.sel = { k: S.ci, i: +tr.dataset.row }; $$('section.flt tbody tr[data-row]').forEach(r => r.classList.toggle('sel', r === tr)); inspRender(); } });
  chans.addEventListener('dragstart', e => { const tr = e.target.closest && e.target.closest('section.flt tbody tr[data-row]:not(.child)'); if (!tr) return; drag = +tr.dataset.row; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(drag)); tr.classList.add('dragging'); });
  chans.addEventListener('dragover', e => { if (drag == null) return; const tr = e.target.closest('section.flt tbody tr[data-row]:not(.child)'); if (!tr) return; e.preventDefault();
    $$('section.flt tr.dropA, section.flt tr.dropB').forEach(r => r.classList.remove('dropA', 'dropB')); const r = tr.getBoundingClientRect(); tr.classList.add(e.clientY > r.top + r.height / 2 ? 'dropB' : 'dropA'); });
  chans.addEventListener('drop', e => { if (drag == null) return; const tr = e.target.closest('section.flt tbody tr[data-row]:not(.child)'); e.preventDefault(); const from = drag; drag = null;
    if (!tr) return; const r = tr.getBoundingClientRect(); fltMove(S.ci, from, +tr.dataset.row, e.clientY > r.top + r.height / 2); });
  chans.addEventListener('dragend', () => { drag = null; $$('section.flt tr.dragging, section.flt tr.dropA, section.flt tr.dropB').forEach(r => r.classList.remove('dragging', 'dropA', 'dropB')); });
  chans.addEventListener('click', e => { const b = e.target.closest('[data-xa]'); if (!b || b.disabled || !S.model) return; const a = b.dataset.xa, p = S.model.presets[S.pi], k = +b.dataset.xk, i = +b.dataset.xi;
    if (a === 'del') { const q = p.channels[k].bq[i]; if (!q) return; setField(k, i, 'type', 'ftUnity'); q.lin = false; FIRW_clear(); commit(); renderAll(); toast(_t('Filter {n} deleted – Ctrl+Z brings it back', { n: i + 1 })); return; }
    if (a === 'dup') { const j = fltCopy(p, k, i, k); if (j >= 0) { S.view.sel = { k, i: j }; FIRW_clear(); commit(); renderAll(); } return; }
    if (a === 'mv') { const k2 = +b.dataset.to, j = fltCopy(p, k, i, k2); if (j < 0) return; setField(k, i, 'type', 'ftUnity'); p.channels[k].bq[i].lin = false; FIRW_clear(); commit(); renderAll(); toast(_t('Filter moved to {w}', { w: p.channels[k2].name })); return; }
    if (a === 'autoeq') { autoEq(p, S.ci); return; }
    if (a === 'ms') { wayMS(p, +b.dataset.xk, b.dataset.key); return; }
    if (a === 'talign') { timeAlign(p); return; }
    if (a === 'xsel') { S.view.xsel = +b.dataset.xt; renderAll(); return; }
    if (a === 'xsum') { xoSumCheck(p, +b.dataset.xt); return; }
  });
  chans.addEventListener('change', e => { const t = e.target; if (t.id === 'tGd') { const g = $('#gdelay'); g.value = t.value; g.dispatchEvent(new Event('change', { bubbles: true })); setTimeout(renderAll, 0); } });
}
// suggest peak filters from the loaded measurement: flatten the strongest deviations in the way's passband
function autoEq(p, k) {
  const ch = p.channels[k], m = S.meas[p.index + '/' + ch.group];
  if (!m) { pickFile('.frd,.txt,.csv', (t, n) => { try { loadMeas(p, k, t, n); toast(_t('Measurement loaded – click “From measurement …” again for suggestions')); } catch (er) { toast(er.message, 1); } }); return; }
  const ref = Math.min(...p.channels.map(c => chLatency(p, c))), r = chResp(p, { ...ch, mute: false }, true, ref), db = h => 20 * Math.log10(Math.max(1e-9, Math.hypot(h[0], h[1])));
  const e0 = r.map(db), el = elecResp(p, { ...ch, mute: false }, FREQS, ref, 0).map(db), emx = Math.max(...el.filter((_, i) => FREQS[i] >= 20 && FREQS[i] <= 20000));
  const band = FREQS.map((f, i) => f >= 20 && f <= 20000 && el[i] > emx - 6);
  const sm = e0.map((_, i) => { let s = 0, n = 0; for (let j = Math.max(0, i - 4); j <= Math.min(e0.length - 1, i + 4); j++) { s += e0[j]; n++; } return s / n; }); // ≈ 1/6 oct
  const vals = sm.filter((_, i) => band[i]).sort((a, b) => a - b); if (vals.length < 10) { toast(_t('The measurement barely covers this way’s passband'), 1); return; }
  const tgt = vals[vals.length >> 1], err = sm.map((v, i) => band[i] ? v - tgt : 0), out = [];
  for (let n = 0; n < 4; n++) { let bi = -1, bv = 1.5; err.forEach((v, i) => { if (Math.abs(v) > bv) { bv = Math.abs(v); bi = i; } }); if (bi < 0) break;
    const v = err[bi], half = Math.abs(v) / 2; let lo = bi, hi = bi; while (lo > 0 && Math.abs(err[lo]) > half && Math.sign(err[lo]) === Math.sign(v)) lo--; while (hi < err.length - 1 && Math.abs(err[hi]) > half && Math.sign(err[hi]) === Math.sign(v)) hi++;
    const f = FREQS[bi], q = Math.max(0.5, Math.min(6, f / Math.max(1, FREQS[hi] - FREQS[lo]))), g = Math.max(-8, Math.min(4, -v)); out.push({ f: roundF(f), q: Math.round(q * 100) / 100, g: Math.round(g * 10) / 10 });
    const d = DSP.design({ type: 'ftBoostCut', f, gain: g, q }, S.fs); err.forEach((_, i) => { if (!band[i]) return; const h = DSP.biquadH(d.b, d.a, FREQS[i], S.fs); err[i] += db(h); }); }
  if (!out.length) { toast(_t('{w}: the measurement is within ±1.5 dB – nothing to correct', { w: ch.name })); return; }
  if (!confirm(_t('Add these correction filters to {w}?', { w: ch.name }) + '\n\n' + out.map(o => `${_t('Peak')} ${fShow(o.f)} Hz  ${o.g > 0 ? '+' : ''}${show(o.g, 1)} dB  Q ${show(o.q, 2)}`).join('\n') + '\n\n' + _t('Target: median level of the passband, 1/6-octave smoothed. Check the result with a new measurement.'))) return;
  out.forEach(o => { const j = freeRow(ch); if (j < 0) return; setField(k, j, 'type', 'ftBoostCut'); Object.assign(ch.bq[j], { f: o.f, gain: o.g, q: o.q, enabled: true, lin: false }); });
  FIRW_clear(); commit(); renderAll(); }
// mute / solo per way: live on the connected amps of the speaker, otherwise in the editor
function wayMS(p, k, key) { const o = +p.channels[k].group - 1, amps = typeof wsAmps === 'function' && WS.cur ? wsAmps(WS.cur).filter(M => M.st) : [];
  if (amps.length && o >= 0 && o < 3) { const on = !amps.every(M => ((M[key] || 0) >> o) & 1); amps.forEach(M => { M[key] = on ? (M[key] || 0) | (1 << o) : (M[key] || 0) & ~(1 << o); ampMuteApply(M); }); return; }
  if (key === 'um') p.channels[k].mute = !p.channels[k].mute; else { const solo = !p.channels.every((c, j) => j === k ? !c.mute : c.mute); p.channels.forEach((c, j) => { c.mute = solo && j !== k; }); }
  renderAll(); }
const wayMSState = (p, k) => { const o = +p.channels[k].group - 1, amps = typeof wsAmps === 'function' && WS.cur ? wsAmps(WS.cur).filter(M => M.st) : [];
  if (amps.length && o >= 0 && o < 3) return { m: amps.every(M => ((M.um || 0) >> o) & 1), s: amps.every(M => ((M.solo || 0) >> o) & 1) };
  return { m: !!p.channels[k].mute, s: false }; };
// time: delays so that all ways arrive together at the listening position
function wayArrUs(p) { const g = geo(), ear = g.sim ? g.test : g.ear;
  return p.channels.map(ch => { const fc = firCoefs(p, ch); let fir = 0; if (fc && fc.c.length) { let m = 0, mi = 0; fc.c.forEach((v, i) => { if (Math.abs(v) > m) { m = Math.abs(v); mi = i; } }); fir = mi / S.fs * 1e6; }
    return p.gdelay + ch.delay + fir + pathCm(ch, ear) / 0.0343; }); }
function timeAlign(p) { const a = wayArrUs(p), mx = Math.max(...wayIdx(p).map(k => a[k])); let n = 0;
  p.channels.forEach((ch, k) => { if (!wayOn(p, k)) return; const add = mx - a[k]; if (add > 5) { setField(k, null, 'delay', String((ch.delay + add) / 1000)); n++; } });
  if (!n) { toast(_t('All ways already arrive together')); return; } commit(); renderAll(); toast(_t('Delays set – all ways arrive together at the listening position (geometry only, without the drivers’ phase)')); }
function xoSumCheck(p, ti) { const M = xoModel(p), t = M.T[ti]; if (!t) return;
  const solo = p.channels.map((_, k) => k !== t.a && k !== t.b), same = p.channels.every((_, k) => !!S.view.hide[k] === solo[k]) && S.view.sum;
  if (same) S.view.hide = S.view._hideBk || {}; else { S.view._hideBk = { ...S.view.hide }; S.view.hide = Object.fromEntries(solo.map((v, k) => [k, v])); S.view.sum = true; const cb = $('#vSum'); if (cb) cb.checked = true; }
  renderAll(); }

// ================= Limiter view: reserve graph and one table for all ways =================
function wayMaxDb(p, ch) { const r = elecResp(p, { ...ch, mute: false }, FREQS, 0, 0); let mx = -200, fm = 0;
  FREQS.forEach((f, i) => { if (f < 10 || f > 20000) return; const d = 20 * Math.log10(Math.max(1e-9, Math.hypot(...r[i]))); if (d > mx) { mx = d; fm = f; } }); return { mx, fm, r }; }
function limViewHTML(p) {
  const amps = typeof limAmps === 'function' ? limAmps() : [], C = amps[0], n = +p.index, same = WS.cur && WS.cur.limSame !== false;
  const rows = p.channels.map((ch, k) => { if (!wayOn(p, k)) return ''; const way = ch.group - 1, h = wayMaxDb(p, ch), bad = h.mx > 0.05;
    const res = `<span class="${bad ? 'warn' : 'ok'}">${bad ? '⚠ ' + _t('clips – {d} dB too much', { d: show(h.mx, 1) }) : _t('{d} dB headroom', { d: show(-h.mx, 1) })}</span><small class="muted mono">${_t('max. boost')} ${h.mx >= 0 ? '+' : ''}${show(h.mx, 1)} dB @ ${fShow(roundF(h.fm))} Hz</small>`;
    if (!C || way < 0 || way > 2) return `<div class="lr" style="--c:${CH_COL[k % 6]}"><span class="tn"><i></i><b>${esc(ch.name)}</b></span><span class="lres">${res}</span></div>`;
    const d = limShown(C)[way], o = limAmpVals(C)[way], mx = limMax(C), dis = C.wbusy ? 'disabled' : '';
    const f = (key, unit, dec) => `<span class="lf"><input class="n${Math.abs(d[key] - o[key]) > 1e-6 ? ' chg' : ''}" data-lk="${key}" data-ls="${serOf(C)}" data-lw="${way}" value="${show(d[key], dec)}" inputmode="decimal" ${dis}><small>${unit}</small></span>`;
    const warn = [mx && d.pw > mx[way] ? _t('above amp rating ({w} W into 4 Ω)', { w: mx[way] }) : '', d.at > 200 ? _t('very slow attack') : ''].filter(Boolean);
    return `<div class="lr" style="--c:${CH_COL[k % 6]}"><span class="tn"><i></i><b>${esc(ch.name)}</b></span><span class="lres">${res}</span>${f('pw', 'W', 0)}${f('imp', 'Ω', 1)}${f('at', 'ms', 1)}${f('rel', 'ms', 1)}<span class="mono">${show(limU(d), 1)} V</span><span>${warn.length ? `<span class="warn">⚠ ${warn.join(' · ')}</span>` : ''}</span></div>`; }).join('');
  const st = C ? limStored(WS.cur, S.pi, C) : null, run = C && C.st && C.st.preset === n;
  const state = !C ? '' : !st ? _t('not tied to this preset – showing the amp') : run ? (limEq(st, limAmpVals(C)) ? '✓ ' + _t('in the amp (running)') : _t('running – not sent yet')) : _t('P{a} is running – goes to the amp when you switch to P{b}', { a: C.st ? C.st.preset : '?', b: n });
  return `<div class="limg"><div class="lgh"><b>${_t('Headroom to the limiter')}</b><span class="muted">${_t('level per way at full scale input')}</span><span class="sp"></span><span class="lgd0">${_t('clipping point')}</span></div><canvas id="limG"></canvas></div>
    <div class="ltab"><div class="lr th"><span>${_t('Way')}</span><span>${_t('Headroom')}</span>${C ? `<span>${_t('Power')}</span><span>${_t('Impedance')}</span><span>${_t('Attack')}</span><span>${_t('Release')}</span><span title="${_t('Limit voltage U = √(P·Z)')}">${_t('Limit')}</span><span>Preset ${n}: <small>${esc(state)}</small></span>` : ''}</div>${rows}</div>
    ${C ? `<div class="adds">${amps.length > 1 ? `<label class="cb"><input type="checkbox" data-limsame ${same ? 'checked' : ''}>${_t('same for all amps')}</label>` : ''}
      <button class="sm" data-act="limAR" title="${_t('Copy attack and release of this way to all three ways')}">${_t('Attack/release of {w} to all ways', { w: esc(p.channels[S.ci].name) })}</button>
      <button class="sm" data-act="limAll" title="${_t('Store these limiter values for every preset of this speaker')}">${_t('to all presets')}</button>
      <button class="sm ghost" data-act="limReset" ${amps.some(X => limStored(WS.cur, S.pi, X)) ? '' : 'disabled'}>${_t('Untie')}</button></div>
      <p class="muted">${_t('LIM_NOTE')}</p>` : ''}`;
}
function limDraw() {
  const c = $('#limG'); if (!c || !S.model) return; const p = S.model.presets[S.pi], dpr = window.devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight; if (!W) return;
  c.width = W * dpr; c.height = H * dpr; const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
  const padL = 40, padR = 10, padT = 8, padB = 20, top = 12, bot = -30, fx = f => padL + (W - padL - padR) * Math.log(f / GMIN) / Math.log(GMAX / GMIN), yd = d => padT + (H - padT - padB) * (top - d) / (top - bot);
  x.font = '11px ui-monospace, Consolas, monospace'; x.textBaseline = 'middle';
  for (let d = 1; d <= 10000; d *= 10) for (let k = 1; k < 10; k++) { const f = d * k; if (f < GMIN || f > GMAX) continue; x.strokeStyle = k === 1 ? '#2c3540' : '#1c232b'; x.beginPath(); x.moveTo(fx(f) + .5, padT); x.lineTo(fx(f) + .5, H - padB); x.stroke(); }
  x.fillStyle = '#7d8896'; x.textAlign = 'right'; for (let d = top; d >= bot; d -= 6) { const y = Math.round(yd(d)) + .5; x.strokeStyle = '#1c232b'; x.beginPath(); x.moveTo(padL, y); x.lineTo(W - padR, y); x.stroke(); x.fillText(d, padL - 6, y); }
  x.textAlign = 'center'; for (const f of [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000]) x.fillText(f >= 1000 ? f / 1000 + 'k' : f, fx(f), H - 8);
  x.save(); x.beginPath(); x.rect(padL, padT, W - padL - padR, H - padT - padB); x.clip();
  p.channels.forEach((ch, k) => { if (!wayOn(p, k)) return; const { r } = wayMaxDb(p, ch), db = r.map(h => 20 * Math.log10(Math.max(1e-9, Math.hypot(...h))));
    x.beginPath(); let on = false; FREQS.forEach((f, i) => { if (f > GMAX * 1.02) return; const X = fx(f), Y = yd(db[i]); on ? x.lineTo(X, Y) : x.moveTo(X, Y); on = true; }); x.strokeStyle = CH_COL[k % 6]; x.lineWidth = 1.8; x.stroke();
    x.fillStyle = 'rgba(229,83,75,.35)'; FREQS.forEach((f, i) => { if (db[i] > 0 && f <= GMAX && i > 0) { x.fillRect(fx(FREQS[i - 1]), yd(db[i]), fx(f) - fx(FREQS[i - 1]) + .5, yd(0) - yd(db[i])); } }); });
  x.setLineDash([6, 4]); x.strokeStyle = '#e5534b'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(padL, yd(0) + .5); x.lineTo(W - padR, yd(0) + .5); x.stroke(); x.restore();
}
function xoAfterRender() { if (!S.model) return; const sub = S.view.sub || 'flt', p0 = S.model.presets[S.pi];
  $$('#legend [data-hide]').forEach(cb => { const l = cb.closest('label'); if (l) l.hidden = !wayOn(p0, +cb.dataset.hide); });
  if (sub === 'flt') { fltDecorate(); inspRender(); }
  if (sub === 'lim') requestAnimationFrame(limDraw);
  if (sub === 'fir') requestAnimationFrame(firDraw);
  const lb = $('#lim') && $('#lim').closest('.box'); if (lb && sub === 'lim') lb.hidden = !!(typeof limAmps === 'function' && limAmps().length);
}
document.addEventListener('DOMContentLoaded', () => { try { fltBind(); } catch (e) { console.error('FLT', e); } });
window.addEventListener('resize', () => { if ((S.view && S.view.sub) === 'lim') limDraw(); });
