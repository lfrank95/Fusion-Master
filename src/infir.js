// ---------- FIR split per preset: none (IIR only), 3 × 1500 taps per way, or 1 × 4500 taps at the input ----------
// 1 × 4500 is the amp's input FIR: the preset runs in IIR mode and one FIR sits before the crossover for the whole speaker.
// Fusion Master can compute it: the phase of the IIR crossover (so the sum becomes linear-phase) plus master-EQ bands set to FIR.
const IN_TAPS = 4500;
function inFirEnsure(p) { if (!p.infir) p.infir = { key: '', loaded: false, enabled: false, file: '', n: 0, maxtaps: IN_TAPS }; return p.infir; }
const inFirGen = p => p.apptype !== '1' && p.infir && p.infir.enabled && p.infir.src === 'gen';
function firSplit(p) { return p.apptype === '1' ? 'fir' : p.infir && p.infir.enabled && (p.infir.loaded || p.infir.src === 'gen') ? 'in' : 'iir'; }
function setSplit(p, m) {
  if (m === 'fir') { setMode(p, true); if (p.infir) p.infir.enabled = false; }
  else { setMode(p, false); const f = inFirEnsure(p); f.enabled = m === 'in';
    if (m === 'in' && !f.src) f.src = f.loaded ? 'file' : 'gen';
    if (m === 'in' && f.src === 'gen') { if (f.xph == null) f.xph = true; if (f.meq == null) f.meq = true; if (!f.meth) { f.meth = 'tukey'; f.taper = 0.3; } } }
  inFirSync(p); }
// what the amp can: it reports its tap counts itself
const splitCaps = C => { const c = C && C.info && C.info.caps; return { fir: !c || (c.taps || []).some(t => t > 0), in: !c || (c.inTaps || 0) > 0, inTaps: c && c.inTaps || IN_TAPS }; };
const splitLatMs = p => { const m = firSplit(p); if (m === 'fir') return firLatMs(p); if (m !== 'in') return 0;
  const c = S.firData[p.infir.key] || []; let a = 0, mi = 0; c.forEach((v, i) => { if (Math.abs(v) > a) { a = Math.abs(v); mi = i; } }); return c.length ? mi / S.fs * 1000 : (IN_TAPS >> 1) / S.fs * 1000; };

// master-EQ bands realised in the input FIR (linear phase) instead of as IIR
const eqFirBand = (p, b) => !!(b.fir && inFirGen(p) && p.infir.meq !== false);
{ const _d = eqDesigns; eqDesigns = function (p) { if (!p.eq || !p.eq.on) return []; if (!inFirGen(p)) return _d(p);
    return p.eq.bands.filter(b => b.enabled && b.type === 0 && b.gain !== 0 && !eqFirBand(p, b)).map(b => DSP.design({ type: 'ftBoostCut', f: b.f, gain: b.gain, q: b.q }, S.fs)); }; }

const inGenCache = {};
function genInFir(p) {
  const f = p.infir, N = f.maxtaps && f.maxtaps <= IN_TAPS ? f.maxtaps : IN_TAPS, C = N >> 1, meth = f.meth || 'tukey', taper = f.taper || 0.3, beta = f.beta || 8, I = wayIdx(p);
  const bands = p.eq && p.eq.on && f.meq !== false ? p.eq.bands.filter(b => b.fir && b.enabled && b.type === 0 && b.gain !== 0).map(b => [b.f, b.gain, b.q]) : [];
  const hash = JSON.stringify([f.xph !== false ? I.map(k => { const ch = p.channels[k]; return [ch.delay, ch.gain, ch.invert, effBq(ch).filter(b => b.enabled).map(b => [b.type, b.f, b.gain, b.q, b.fp, b.qp])]; }) : 0, bands, N, meth, taper, beta, S.fs]);
  if (inGenCache[hash]) return inGenCache[hash];
  const NF = 16384, fr = Array.from({ length: NF / 2 + 1 }, (_, k) => k * S.fs / NF), re = new Float64Array(NF), im = new Float64Array(NF);
  // magnitude: the master-EQ bands set to FIR
  const ds = bands.map(([ff, g, q]) => DSP.design({ type: 'ftBoostCut', f: ff, gain: g, q }, S.fs)), mag = fr.map(x => ds.reduce((m, d) => { const h = DSP.biquadH(d.b, d.a, x, S.fs); return m * Math.hypot(h[0], h[1]); }, 1));
  // phase: undo the excess phase of the summed IIR crossover (what is left after its minimum-phase part), without any pure delay
  let ph = new Float64Array(NF / 2 + 1), info = null;
  if (f.xph !== false && I.length > 1) {
    const q = { ...p, infir: null, eq: null, apptype: '0' }, ref = Math.min(...I.map(k => p.gdelay + p.channels[k].delay));
    const sum = fr.map(() => [0, 0]); I.forEach(k => { const r = elecResp(q, { ...p.channels[k], mute: false, fir: null }, fr, ref, 0); r.forEach((h, i) => { sum[i][0] += h[0]; sum[i][1] += h[1]; }); });
    const sm = sum.map(h => Math.hypot(h[0], h[1])), mx = Math.max(...sm) || 1;
    // minimum phase of |sum| (real cepstrum)
    const cr = new Float64Array(NF), ci = new Float64Array(NF);
    for (let k = 0; k <= NF / 2; k++) { const v = Math.log(Math.max(sm[k], mx * 1e-3)); cr[k] = v; if (k > 0 && k < NF / 2) cr[NF - k] = v; }
    fft(cr, ci, true); for (let n = 1; n < NF / 2; n++) { cr[n] *= 2; ci[n] = 0; } for (let n = NF / 2 + 1; n < NF; n++) { cr[n] = 0; ci[n] = 0; } ci[0] = 0; ci[NF / 2] = 0; fft(cr, ci, false);
    // unwrapped phases
    const un = a => { const o = new Float64Array(a.length); o[0] = a[0]; for (let i = 1; i < a.length; i++) { let d = a[i] - a[i - 1]; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; o[i] = o[i - 1] + d; } return o; };
    const pS = un(sum.map(h => Math.atan2(h[1], h[0]))), pM = un(Array.from({ length: NF / 2 + 1 }, (_, k) => ci[k]));
    for (let k = 0; k <= NF / 2; k++) ph[k] = pS[k] - pM[k];
    // take out the best straight line (a pure delay) over 50 Hz … 15 kHz, weighted evenly per octave
    let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0; for (let k = 1; k <= NF / 2; k++) { const x = fr[k]; if (x < 50 || x > 15000 || sm[k] < mx * 0.1) continue; const w = 1 / x; sw += w; sx += w * x; sy += w * ph[k]; sxx += w * x * x; sxy += w * x * ph[k]; }
    const sl = sw ? (sw * sxy - sx * sy) / (sw * sxx - sx * sx) : 0, c0 = sw ? (sy - sl * sx) / sw : 0, c0r = Math.round(c0 / Math.PI) * Math.PI; // keep 0 or ±π (polarity)
    for (let k = 0; k <= NF / 2; k++) { const x = fr[k], fade = x < 15 ? 0 : x < 30 ? (x - 15) / 15 : 1; ph[k] = (ph[k] - sl * x - c0r) * fade; } // below ~20 Hz the 4500 taps cannot follow: leave it alone
    info = { dev: Math.max(...Array.from(ph).filter((_, k) => fr[k] > 50 && fr[k] < 15000).map(Math.abs)) * 180 / Math.PI };
  }
  for (let k = 0; k <= NF / 2; k++) { const a = mag[k] * Math.cos(-ph[k]), b = mag[k] * Math.sin(-ph[k]); re[k] = a; im[k] = b; if (k > 0 && k < NF / 2) { re[NF - k] = a; im[NF - k] = -b; } }
  im[0] = 0; im[NF / 2] = 0; fft(re, im, true);
  const taps = new Array(N).fill(0); for (let m = 0; m < N; m++) taps[m] = re[((m - C) % NF + NF) % NF] * (meth === 'opt' ? 1 : firWin(Math.abs(m - C) / C, meth === 'opt' ? 'tukey' : meth, taper, beta));
  const r = { key: 'gen:in:' + hash, c: taps, lin: bands.length + (f.xph !== false && I.length > 1 ? 1 : 0), bands: bands.length, xph: info };
  inGenCache[hash] = r; return r;
}
function inFirSync(p) { // a computed input FIR: keep its taps in S.firData where the rest of the app (graphs, upload, XML) looks for them
  if (!p || !inFirGen(p)) return; const r = genInFir(p), f = p.infir; S.firData[r.key] = r.c;
  if (f.key !== r.key) Object.assign(f, { key: r.key, loaded: true, n: r.c.length, file: 'FusionMaster-input.txt' }); }
{ const _r = renderAll; renderAll = function (...a) { if (S.model) S.model.presets.forEach(inFirSync); return _r.apply(this, a); }; }
{ const _e = ampEncode; ampEncode = function (p, C) { inFirSync(p); return _e(p, C); }; }
{ const _w = writeDoc; writeDoc = function (...a) { if (S.model) S.model.presets.forEach(inFirSync); return _w.apply(this, a); }; }

// ---------- the switch (FIR view and setup assistant) ----------
function splitSwitchHTML(p, C) { const m = firSplit(p), cap = splitCaps(C), lat = { iir: '0 ms', fir: show(firLatMs(p) || 8, 0) + ' ms', in: show((IN_TAPS >> 1) / S.fs * 1000, 0) + ' ms' };
  const ico = { iir: '<svg viewBox="0 0 40 26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 13h34" opacity=".5"/><path d="M8 8v10M20 8v10M32 8v10" opacity=".7"/></svg>',
    fir: '<svg viewBox="0 0 40 26" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="4" width="10" height="18" rx="2"/><rect x="15" y="4" width="10" height="18" rx="2"/><rect x="27" y="4" width="10" height="18" rx="2"/></svg>',
    in: '<svg viewBox="0 0 40 26" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="4" width="34" height="18" rx="2"/></svg>' };
  const opt = (k, t, d, off) => `<button class="spo ${m === k ? 'on' : ''}" data-split="${k}" role="radio" aria-checked="${m === k}" ${off ? `disabled title="${_t('This amp does not report it')}"` : ''}>${ico[k]}<span><b>${t}</b><small>${d}</small></span><span class="lat">${lat[k]}</span></button>`;
  return `<div class="spsw" role="radiogroup" aria-label="${_t('FIR split')}">${opt('iir', _t('IIR only'), _t('no FIR'))}${opt('fir', _t('Per way · 3 × 1500 taps'), _t('one FIR per output'), !cap.fir)}${opt('in', _t('Input · 1 × 4500 taps'), _t('one FIR before the IIR crossover'), !cap.in)}</div>`; }

// the FIR view in 1 × 4500 mode: one row for the input FIR
function inFirRowHTML(p) { const f = p.infir, gen = f.src === 'gen', g = gen ? genInFir(p) : { key: f.key, c: S.firData[f.key] || [] }, m = f.meth || 'tukey';
  const src = `<span class="seg"><button class="sm ${gen ? 'on' : ''}" data-inf="gen">${_t('generated')}</button><button class="sm ${gen ? '' : 'on'}" data-inf="file">${_t('file')}</button></span>`;
  const name = `<span class="tn"><i style="background:#e9edf1"></i><span><b>${_t('Input')}</b><small>${_t('before all ways · {n} taps', { n: IN_TAPS })}</small></span></span>`;
  if (gen) { const meth = `<select class="dd" data-inf="meth" aria-label="${_t('Method')}">${Object.keys(FIR_METH_DESC).filter(k => k !== 'opt').map(k => `<option value="${k}" data-ico="w:${k}" data-desc="${esc(_t(FIR_METH_DESC[k]))}" ${k === m ? 'selected' : ''}>${esc(FIR_METHODS[k] || k)}</option>`).join('')}</select>`;
    const par = m === 'kaiser' ? `<label class="fpar">β <input class="n" data-inf="beta" value="${show(f.beta || 8, 1)}" inputmode="decimal"></label>` : m === 'tukey' ? `<label class="fpar">${_t('Edge')} <input class="n" data-inf="taper" value="${show(f.taper || 0.3, 2)}" inputmode="decimal"></label>` : '<span class="muted">–</span>';
    const what = [f.xph !== false ? _t('crossover phase') : '', g.bands ? _t('{n} master-EQ bands', { n: g.bands }) : ''].filter(Boolean).join(' + ') || _t('nothing yet');
    return `<div class="ch frow" data-c="${S.ci}">${name}<span>${src}</span><span>${meth}</span><span>${par}</span><span class="facc"><b>${esc(what)}</b><small><button class="linkb" data-fq2eq>${_t('set in the master EQ')} →</button></small></span>${firPrCell(g.c.length && g.lin ? g : null)}<span class="fbt"><button class="sm ghost" data-inf="txt" title="${_t('Save coefficients as .txt')}">.txt</button></span></div>`; }
  const ld = f.loaded && (S.firData[f.key] || []).length;
  return `<div class="ch frow" data-c="${S.ci}">${name}<span>${src}</span><span class="fspan2">${ld ? `<span class="file" title="${esc(f.file)}">${esc(String(f.file || _t('unnamed')).split(/[\\/]/).pop())}</span>` : `<span class="warn">${_t('no file loaded')}</span>`}</span><span class="muted">${ld ? _t('{n} taps', { n: f.n }) : ''}</span><span class="muted">–</span>${firPrCell(ld ? { key: f.key, c: S.firData[f.key], lin: 1 } : null)}<span class="fbt"><button class="sm" data-inf="load">${ld ? _t('replace') : _t('load')}</button></span></div>`; }

document.addEventListener('DOMContentLoaded', () => { const chans = $('#chans'); if (!chans) return;
  chans.addEventListener('click', e => { if (!S.model) return; const p = S.model.presets[S.pi];
    const sp = e.target.closest('[data-split]'); if (sp && !sp.disabled) { if (firSplit(p) !== sp.dataset.split) { setSplit(p, sp.dataset.split); commit(); renderAll(); toast(_t('Preset {n}: {m}', { n: p.index, m: sp.querySelector('b').textContent })); } return; }
    if (e.target.closest('[data-fq2eq]')) { S.view.fq = 'eq'; uiSub('flt'); return; }
    const b = e.target.closest('button[data-inf]'); if (!b) return; const f = inFirEnsure(p), a = b.dataset.inf;
    if (a === 'gen' || a === 'file') { f.src = a; if (a === 'gen') { f.loaded = false; f.key = ''; setSplit(p, 'in'); } else { f.loaded = false; f.key = ''; f.n = 0; f.file = ''; } commit(); renderAll(); }
    if (a === 'txt') { const g = genInFir(p); const a2 = document.createElement('a'); a2.href = URL.createObjectURL(new Blob([g.c.map(v => fmt(v)).join('\r\n')], { type: 'text/plain' })); a2.download = `Preset${p.index}-input-${IN_TAPS}.txt`; document.body.appendChild(a2); a2.click(); setTimeout(() => { URL.revokeObjectURL(a2.href); a2.remove(); }, 1000); }
    if (a === 'load') { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.txt,.csv,.frd'; inp.onchange = async () => { const fl = inp.files[0]; if (!fl) return;
        try { const c = parseFIR(await fl.text()); if (!c.length) throw new Error(_t('No coefficients found')); if (c.length > IN_TAPS) throw new Error(_t('{n} taps – at most {m} are allowed', { n: c.length, m: IN_TAPS }));
          const key = p.index + '/in#' + (++S.firSeq); S.firData[key] = c; Object.assign(f, { key, loaded: true, enabled: true, src: 'file', n: c.length, file: fl.name }); commit(); renderAll(); } catch (er) { toast(er.message, 1); } }; inp.click(); } });
  chans.addEventListener('change', e => { const t = e.target, a = t.dataset && t.dataset.inf; if (!a || !S.model) return; const f = inFirEnsure(S.model.presets[S.pi]);
    if (a === 'meth') f.meth = t.value; else if (a === 'taper') { const v = num(t.value); if (isFinite(v)) f.taper = Math.max(0.05, Math.min(1, v)); } else if (a === 'beta') { const v = num(t.value); if (isFinite(v)) f.beta = Math.max(2, Math.min(14, v)); }
    commit(); renderAll(); }); });

Object.assign(I18N_DE, {
  'FIR split': 'FIR-Aufteilung', 'IIR only': 'Nur IIR', 'no FIR': 'keine FIR', 'Per way · 3 × 1500 taps': 'Pro Weg · 3 × 1500 Taps', 'one FIR per output': 'ein FIR je Ausgang',
  'Input · 1 × 4500 taps': 'Eingang · 1 × 4500 Taps', 'one FIR before the IIR crossover': 'ein FIR vor der IIR-Weiche', 'This amp does not report it': 'Dieser Amp meldet das nicht',
  'Input': 'Eingang', 'before all ways · {n} taps': 'vor allen Wegen · {n} Taps', 'crossover phase': 'Weichen-Phase', '{n} master-EQ bands': '{n} Master-EQ-Bänder', 'nothing yet': 'noch nichts',
  'set in the master EQ': 'im Master-EQ festlegen', 'no file loaded': 'keine Datei geladen', 'Preset {n}: {m}': 'Preset {n}: {m}',
  'applies to preset {n}': 'gilt für Preset {n}', 'LATENCY': 'LATENZ', 'IIR slots': 'IIR-Plätze', 'From amp': 'Aus Amp', 'Latency of preset {n}': 'Latenz von Preset {n}'
});
Object.assign(I18N_EN, { 'IN_FIR_NOTE': 'Computed from the phase of the IIR crossover (the sum of the ways becomes linear-phase) and the master-EQ bands set to FIR there. 4500 taps resolve down to about 21 Hz. Latency around 24 ms.' });

// ---------- master EQ: the home of the 4500-tap input FIR ----------
function eqInFirBox(p) { const m = firSplit(p), f = p.infir;
  if (m !== 'in') return `<div class="eqif off"><span>${_t('FIR bands in the master EQ come with the split “Input · 1 × 4500 taps”.')}</span><span class="sp"></span>${p.apptype === '1' ? `<small class="muted">${_t('this preset uses 3 × 1500 per way')}</small>` : `<button class="sm" data-eqsplit>${_t('switch preset {n} to it', { n: esc(p.index) })}</button>`}</div>`;
  if (f.src !== 'gen') return `<div class="eqif"><b>${_t('Input FIR')}</b><span class="muted">${_t('from a file: {f}', { f: esc(String(f.file || '–').split(/[\\/]/).pop()) })}</span><span class="sp"></span><button class="sm" data-eqgo>${_t('FIR tab')} →</button></div>`;
  const g = genInFir(p), pr = g.c.length && g.lin ? preRing(g.key, g.c).worst : null;
  return `<div class="eqif"><b>${_t('Input FIR · 4500 taps')}</b>
    <label class="cb"><input type="checkbox" data-eqx="xph" ${f.xph !== false ? 'checked' : ''}> ${_t('compensate the crossover phase')}</label>
    <label class="cb"><input type="checkbox" data-eqx="meq" ${f.meq !== false ? 'checked' : ''}> ${_t('bands set to FIR below')}</label>
    <span class="sp"></span>${g.xph ? `<small class="muted">${_t('phase corrected by up to {d}°', { d: Math.round(g.xph.dev) })}</small>` : ''}${pr ? `<small class="${prLevel(pr.r) === 'ok' ? 'ok' : prLevel(pr.r) === 'hint' ? 'wy' : 'warn'}">${_t('pre-ringing {p} of the threshold', { p: pct(pr.r) })}</small>` : ''}<button class="sm" data-eqgo>${_t('Windowing')} →</button></div>`; }
document.addEventListener('DOMContentLoaded', () => { const el = document.getElementById('meq'); if (!el) return;
  el.addEventListener('click', e => { if (!S.model) return; const p = S.model.presets[S.pi];
    const b = e.target.closest('[data-eqfir]'); if (b && !b.disabled) { p.eq.bands[+b.dataset.eqfir].fir = b.dataset.v === '1'; commit(); renderAll(); return; }
    if (e.target.closest('[data-eqsplit]')) { setSplit(p, 'in'); commit(); renderAll(); return; }
    if (e.target.closest('[data-eqgo]')) uiSub('fir'); });
  el.addEventListener('change', e => { const t = e.target; if (!t.dataset || !t.dataset.eqx || !S.model) return; const f = S.model.presets[S.pi].infir; f[t.dataset.eqx] = t.checked; commit(); renderAll(); }); });
Object.assign(I18N_DE, {
  'FIR bands in the master EQ come with the split “Input · 1 × 4500 taps”.': 'FIR-Bänder im Master-EQ gibt es mit der Aufteilung „Eingang · 1 × 4500 Taps“.',
  'this preset uses 3 × 1500 per way': 'dieses Preset nutzt 3 × 1500 pro Weg', 'switch preset {n} to it': 'Preset {n} umstellen', 'from a file: {f}': 'aus Datei: {f}', 'FIR tab': 'Reiter FIR',
  'Input FIR · 4500 taps': 'Eingangs-FIR · 4500 Taps', 'compensate the crossover phase': 'Weichen-Phase ausgleichen', 'bands set to FIR below': 'Bänder unten, die auf FIR stehen',
  'phase corrected by up to {d}°': 'Phase um bis zu {d}° korrigiert', 'pre-ringing {p} of the threshold': 'Pre-Ringing {p} der Schwelle', 'Windowing': 'Fensterung',
  'as a biquad in the amp': 'als Biquad im Amp', 'linear phase in the 4500-tap input FIR': 'linearphasig im 4500-Tap-Eingangs-FIR',
  'only with the split “per way · 3 × 1500” (tab FIR)': 'nur mit der Aufteilung „pro Weg · 3 × 1500“ (Reiter FIR)'
});
