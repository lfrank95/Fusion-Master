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
    const acc = !g.lin ? `<span class="muted" title="${_t('delay only (no lin filter)')}">${_t('delay only')}</span>` : `<span class="mono ${a.fok <= 200 ? 'ok' : 'hint'}" title="${_t('max. deviation {d} dB', { d: show(a.worst, 2) })}">${_t('from {f} Hz', { f: fShow(a.fok) })}</span>`;
    return `<div class="ch frow" data-c="${k}" style="--c:${col}">${name}<span>${src}</span><span>${firMethSel(ch)}</span><span>${par}</span>${acc}${firPrCell(g)}
      <span class="fbt"><button class="sm ghost" data-act="firTxt" title="${_t('Save coefficients as .txt')}">.txt</button>${fir.orig ? `<button class="sm ghost" data-act="firOrig" ${S.firData[fir.orig.key] ? '' : 'disabled'} title="${_t('Back to the original FIR file ({f})', { f: esc(fir.orig.file || '') })}">↺</button>` : ''}</span></div>${decHTML(p, ch, k)}`;
  }
  const ld = fir.n && fir.loaded, fc = ld ? { key: fir.key, c: S.firData[fir.key] || [], lin: 1 } : null;
  return `<div class="ch frow" data-c="${k}" style="--c:${col}">${name}<span>${src}</span>
    <span class="fspan2">${ld ? `<span class="file" title="${esc(fir.file)}">${esc(fir.file.split(/[\\/]/).pop())}</span><label><input type="checkbox" data-k="firOn" ${fir.enabled ? 'checked' : ''}>${_t('active')}</label>` : `<span class="warn">${_t('empty – latency missing')}</span>`}</span>
    <span class="mono muted">${ld ? fir.n + ' taps' : ''}</span>${firPrCell(fc)}
    <span class="fbt">${ld ? `<button class="sm" data-act="firDec" title="${_t('Work the filters back out of the FIR (crossovers, peaks, shelves, phase EQ) so they can be edited')}">${_t('decompose')}</button>` : ''}<button class="sm" data-act="firLoad">${ld ? _t('replace') : _t('load')}</button>${ld ? '<button class="sm ghost" data-act="firClear" aria-label="' + _t('Remove') + '">×</button>' : ''}</span></div>${decHTML(p, ch, k)}`;
}
function firViewHTML(p) {
  if (p.apptype !== '1') return `<section class="ch firv" data-c="${S.ci}"><div class="fvh"><b>${_t('FIR')}</b></div><p class="muted">${_t('Preset {n} runs in IIR mode: there is no FIR to window. Switch it to FIR mode to use linear-phase filters and the phase EQ (+8 ms latency for all ways).', { n: esc(p.index) })}</p><button class="sm" data-act="toFirMode">${_t('Switch to FIR mode')}</button></section>`;
  const I = wayIdx(p), same = firSame();
  return `<section class="firv" aria-label="${_t('Windowing')}"><div class="fvh"><b>${_t('Windowing per output')}</b><span class="muted">${_t('how the linear-phase filters and the phase EQ are computed into the 1500 taps')}</span><span class="sp"></span>
      <label class="swl"><input type="checkbox" data-firsame ${same ? 'checked' : ''}><span class="sw ${same ? 'on' : ''}"><i></i></span>${_t('same for all outputs')}</label></div>
    <div class="fgrid"><div class="frow fh"><span>${_t('Output')}</span><span>${_t('Source')}</span><span>${_t('Method')}</span><span>${_t('Parameter')}</span><span>${_t('exact (±0.3 dB)')}</span><span>${_t('Pre-ringing · most critical point')}</span><span></span></div>
      ${I.map(k => firRowView(p, k)).join('')}</div>
    <p class="muted">${_t('FIR_NOTE')}</p></section>
  <div class="fpanes"><section class="fpane"><div class="fvh"><b>${_t('Pre-ringing per frequency')}</b><span class="muted">${_t('pre-echo vs. the audibility threshold · yellow from 50 %')}</span><span class="sp"></span>${I.map(k => `<span class="flg"><i style="background:${CH_COL[k % 6]}"></i>${esc(p.channels[k].name)}</span>`).join('')}</div>
      <canvas id="firPr" height="250" aria-label="${_t('Pre-ringing per frequency')}"></canvas><p class="muted">${_t('comes from windowing and phase EQ together · selected output bold')}</p></section>
    <section class="fpane"><div class="fvh"><b>${_t('Windows compared')}</b><span class="muted">${_t('weighting across the 1500 taps')}</span></div><canvas id="firWin" height="120" aria-label="${_t('Windows compared')}"></canvas>
      <div class="flgs">${I.map(k => { const f = p.channels[k].fir; if (!f || f.src !== 'gen') return ''; const m = f.meth || 'tukey';
        return `<span class="flg"><i style="background:${CH_COL[k % 6]}"></i>${esc((FIR_METHODS[m] || m).replace(/^.*· /, ''))}${m === 'kaiser' ? ' β ' + show(f.beta || 8, 1) : m === 'tukey' ? ' ' + show(f.taper, 2) : ''} · ${esc(p.channels[k].name)}</span>`; }).join('')}</div>
      <div class="fvh"><b id="firTapsT">${_t('Taps · {w}', { w: esc(p.channels[S.ci].name) })}</b><span class="muted">${_t('impulse response of the FIR, centre at tap {c} = {t} ms', { c: (p.channels[S.ci].fir ? p.channels[S.ci].fir.maxtaps || 1500 : 1500) >> 1, t: show(firLatMs(p), 1) })}</span></div><canvas id="firTaps" height="110" aria-label="${_t('Taps')}"></canvas>
      <p class="muted">${_t('Wide window (Tukey): steeper, more pre-ringing. Narrow window (Kaiser, Blackman): softer, less pre-ringing.')}</p></section></div>`;
}
function fcv(id) { const c = $('#' + id); if (!c) return null; if (!c.dataset.h) c.dataset.h = c.getAttribute('height'); // the canvas height attribute becomes the backing size below, so keep the CSS height apart
  const w = c.clientWidth, h = +c.dataset.h, d = devicePixelRatio || 1;
  if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); c.style.height = h + 'px'; } const x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h); return { x, w, h }; }
function firDraw() {
  if (!S.model || (S.view.sub || 'flt') !== 'fir') return; const p = S.model.presets[S.pi]; if (p.apptype !== '1') return;
  const I = wayIdx(p), MONO = '10px ui-monospace, Consolas, monospace';
  // pre-ringing per frequency vs. threshold
  { const c = fcv('firPr'); if (c) { const { x, w, h } = c, L = 44, R = 10, T = 8, B = 22, fx = f => L + (w - L - R) * Math.log(f / 100) / Math.log(200), series = [];
    I.forEach(k => { const ch = p.channels[k], g = firCoefs(p, ch); if (!g || !g.c.length || (ch.fir.src === 'gen' && !g.lin)) return; series.push([preRing(g.key, g.c).curve, CH_COL[k % 6], k === S.ci ? 2.2 : 1.2]); });
    let tmax = 3; series.forEach(([cv]) => cv.forEach(([, t]) => { if (t != null) tmax = Math.max(tmax, t); })); tmax = Math.min(10, Math.ceil(Math.max(tmax, 4.5)));
    const yt = t => T + (h - T - B) * (1 - Math.min(t, tmax) / tmax);
    x.font = MONO; x.fillStyle = '#7d8896'; x.textAlign = 'right'; x.textBaseline = 'middle';
    for (let t = 0; t <= tmax; t += tmax > 6 ? 2 : 1) { const y = Math.round(yt(t)) + .5; x.strokeStyle = t === 0 ? '#3d4855' : '#1c232b'; x.beginPath(); x.moveTo(L, y); x.lineTo(w - R, y); x.stroke(); x.fillText(t + ' ms', L - 4, y); }
    x.textAlign = 'center'; x.textBaseline = 'top'; [100, 200, 500, 1000, 2000, 5000, 10000, 20000].forEach(f => { const X = Math.round(fx(f)) + .5; x.strokeStyle = '#1c232b'; x.beginPath(); x.moveTo(X, T); x.lineTo(X, h - B); x.stroke(); x.fillText(f >= 1000 ? f / 1000 + 'k' : f, X, h - B + 5); });
    x.beginPath(); for (let f = 100, i = 0; f <= 20000; f *= 1.05, i++) { const X = fx(f), Y = yt(prThresh(f) * 0.5); i ? x.lineTo(X, Y) : x.moveTo(X, Y); }
    for (let f = 20000; f >= 100; f /= 1.05) x.lineTo(fx(f), yt(prThresh(f))); x.closePath(); x.fillStyle = 'rgba(240,192,74,.09)'; x.fill();
    x.beginPath(); for (let f = 100, i = 0; f <= 20000; f *= 1.05, i++) { const X = fx(f), Y = yt(prThresh(f)); i ? x.lineTo(X, Y) : x.moveTo(X, Y); } x.strokeStyle = '#f07a6a'; x.setLineDash([4, 3]); x.lineWidth = 1.2; x.stroke(); x.setLineDash([]);
    x.fillStyle = '#f07a6a'; x.textAlign = 'left'; x.textBaseline = 'bottom'; x.fillText(_t('threshold'), fx(120), yt(prThresh(120)) - 3);
    series.forEach(([cv, col, lw]) => { x.beginPath(); let on = false; cv.forEach(([f, t]) => { if (t == null) { on = false; return; } const X = fx(f), Y = yt(t); on ? x.lineTo(X, Y) : x.moveTo(X, Y); on = true; }); x.strokeStyle = col; x.lineWidth = lw; x.stroke(); });
    x.lineWidth = 1; } }
  // windows
  { const c = fcv('firWin'); if (c) { const { x, w, h } = c, L = 8, R = 8, T = 8, B = 8;
    x.strokeStyle = '#1c232b'; x.beginPath(); x.moveTo(L, h - B + .5); x.lineTo(w - R, h - B + .5); x.moveTo(w / 2 + .5, T); x.lineTo(w / 2 + .5, h - B); x.stroke();
    I.forEach(k => { const f = p.channels[k].fir; if (!f || f.src !== 'gen') return; const m = f.meth || 'tukey'; x.beginPath();
      for (let i = 0; i <= 300; i++) { const u = Math.abs(i / 150 - 1), v = m === 'opt' ? 1 : firWin(u, m, f.taper, f.beta), X = L + (w - L - R) * i / 300, Y = h - B - (h - T - B) * v; i ? x.lineTo(X, Y) : x.moveTo(X, Y); }
      x.strokeStyle = CH_COL[k % 6]; x.lineWidth = k === S.ci ? 2 : 1.3; if (m === 'opt') x.setLineDash([4, 3]); x.stroke(); x.setLineDash([]); }); x.lineWidth = 1; } }
  // taps of the selected output
  { const t = $('#firTapsT'); if (t && p.channels[S.ci]) t.textContent = _t('Taps · {w}', { w: p.channels[S.ci].name }); }
  { const c = fcv('firTaps'); if (c) { const { x, w, h } = c, ch = p.channels[S.ci], g = ch && firCoefs(p, ch); if (!g || !g.c.length) { x.fillStyle = '#7d8896'; x.font = MONO; x.fillText(_t('no FIR'), 10, 20); return; }
    let mx = 1e-12; g.c.forEach(v => { mx = Math.max(mx, Math.abs(v)); }); const y0 = h * 0.62, sc = (h * 0.55) / mx, n = g.c.length;
    x.strokeStyle = '#1c232b'; x.beginPath(); x.moveTo(0, y0 + .5); x.lineTo(w, y0 + .5); x.moveTo(w / 2 + .5, 4); x.lineTo(w / 2 + .5, h - 4); x.stroke();
    x.beginPath(); for (let i = 0; i < n; i++) { const X = (w - 2) * i / (n - 1) + 1, Y = y0 - g.c[i] * sc; i ? x.lineTo(X, Y) : x.moveTo(X, Y); } x.strokeStyle = CH_COL[S.ci % 6]; x.lineWidth = 1.2; x.stroke(); x.lineWidth = 1; } }
}
{ const _d = draw; draw = function (...a) { const r = _d.apply(this, a); try { firDraw(); } catch (e) { console.error('FIRDRAW', e); } return r; }; }
window.addEventListener('resize', () => { if ((S.view && S.view.sub) === 'fir') firDraw(); });
// "same for all outputs": a change of method / β / edge goes to every generated FIR of the preset
{ const _sf = setField; setField = function (k, i, key, raw, st) { const r = _sf(k, i, key, raw, st);
    if (i == null && /^fir(Meth|Taper|Beta)$/.test(key) && firSame() && S.model) { const p = S.model.presets[S.pi], src = p.channels[k].fir;
      p.channels.forEach((c, k2) => { if (k2 === k || !c.fir || c.fir.src !== 'gen') return; c.fir.meth = src.meth; c.fir.taper = src.taper; c.fir.beta = src.beta; }); }
    return r; }; }
document.addEventListener('DOMContentLoaded', () => { const chans = $('#chans'); if (!chans) return;
  chans.addEventListener('change', e => { const t = e.target;
    if (t.hasAttribute('data-firsame')) { store.set('firSame', t.checked); if (t.checked && S.model) { const p = S.model.presets[S.pi], ch = p.channels[S.ci]; if (ch.fir && ch.fir.src === 'gen') setField(S.ci, null, 'firMeth', ch.fir.meth || 'tukey'); commit(); } renderAll(); return; }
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
  'Ways': 'Wege', 'Woofer': 'Tieftöner', 'Midrange': 'Mitteltöner', 'Tweeter': 'Hochtöner', 'Subwoofer': 'Subwoofer', 'Full range': 'Breitbänder', 'no driver named': 'kein Chassis eingetragen',
  'Click: open the filter list of {w}': 'Klick: Filterliste von {w} öffnen', 'edited below': 'wird unten bearbeitet', 'Edit filters': 'Filter bearbeiten', 'no corrections': 'keine Korrekturen', 'No corrections.': 'Keine Korrekturen.',
  'From the crossover:': 'Dazu aus der Weiche:', 'edit in the crossover view': 'im Reiter Weiche bearbeiten', 'coupled with {w}': 'gekoppelt mit {w}', 'Low-pass': 'Tiefpass', 'High-pass': 'Hochpass', '{n} of them crossover': '{n} davon Weiche', 'inverted': 'invertiert', 'normal': 'normal',
  'FIR': 'FIR', 'Windowing & pre-ringing': 'Fensterung & Pre-Ringing', 'Delays, phase EQ & impulse': 'Delays, Phase-EQ & Impuls', 'latency {t} ms': 'Latenz {t} ms',
  'Windowing': 'Fensterung', 'Windowing per output': 'Fensterung je Ausgang', 'how the linear-phase filters and the phase EQ are computed into the 1500 taps': 'wie die linearphasigen Filter und der Phase-EQ in die 1500 Taps gerechnet werden',
  'same for all outputs': 'gleich für alle Ausgänge', 'Source': 'Quelle', 'Method': 'Methode', 'Parameter': 'Parameter', 'exact (±0.3 dB)': 'genau (±0,3 dB)', 'Pre-ringing · most critical point': 'Pre-Ringing · kritischste Stelle',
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
