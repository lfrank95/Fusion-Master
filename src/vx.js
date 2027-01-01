// ================= VituixCAD import (.vxp) =================
// Reads the crossover of a VituixCAD project, follows the wiring from the generator to every driver and turns each
// branch into a Fusion way: filters (IIR, or FIR for linear-phase blocks), gain, delay and polarity.
// Block definitions checked against VituixCAD's own filter exports (DSP setting "Hypex FA", 93.75 kHz):
// LR/BW crossovers, LT, shelves (2nd order: same f/Q as HFD; 1st order: f = half the gain), peaks (cut: zeros Q, poles Q·G;
// boost: zeros Q/G, poles Q – identical to HFD's BoostCut). "Gain EQ" and "… linear-phase" = magnitude only (FIR).
const VX = { d: null };
const vxTxt = (el, tag) => { const k = el && kid(el, tag); return k ? k.textContent.trim() : ''; };
const VX_ORD = { 2: 12, 4: 24, 8: 48 };

function vxParse(text, name) {
  const doc = new DOMParser().parseFromString(text, 'application/xml'), root = doc.documentElement;
  if (doc.getElementsByTagName('parsererror').length || root.tagName !== 'SPEAKER') throw new Error(_t('Not a VituixCAD project (.vxp)'));
  const X = kid(root, 'CROSSOVER'); if (!X) throw new Error(_t('The project has no crossover'));
  const parts = kids(X, 'PART').map(P => ({
    type: vxTxt(P, 'Type'), shape: vxTxt(P, 'Shape'), order: +vxTxt(P, 'Order') || 0, id: vxTxt(P, 'PartID'), model: vxTxt(P, 'Model'),
    inv: vxTxt(P, 'Inverted') === 'True', short: vxTxt(P, 'Shorted') === 'True', open: vxTxt(P, 'Open') === 'True', muted: vxTxt(P, 'Muted') === 'True',
    pts: kids(P, 'WIRE').map(w => [num(vxTxt(w, 'X')), num(vxTxt(w, 'Y'))]),
    par: Object.fromEntries(kids(P, 'PARAM').map(q => [vxTxt(q, 'Name'), num(vxTxt(q, 'Value'))])) }));
  // nets: points joined by wires (also where a wire ends on the middle of another one)
  const up = {}, K = p => p[0] + ',' + p[1];
  const fd = a => { if (up[a] === undefined) up[a] = a; while (up[a] !== a) { up[a] = up[up[a]]; a = up[a]; } return a; };
  const un = (a, b) => { up[fd(a)] = fd(b); };
  const all = parts.flatMap(p => p.pts); all.forEach(p => fd(K(p)));
  parts.filter(p => p.type === 'Wire').forEach(w => {
    w.pts.forEach(p => un(K(p), K(w.pts[0])));
    for (let i = 1; i < w.pts.length; i++) { const [a, b] = [w.pts[i - 1], w.pts[i]];
      all.forEach(p => { const on = a[0] === b[0] ? p[0] === a[0] && p[1] >= Math.min(a[1], b[1]) && p[1] <= Math.max(a[1], b[1])
        : a[1] === b[1] && p[1] === a[1] && p[0] >= Math.min(a[0], b[0]) && p[0] <= Math.max(a[0], b[0]); if (on) un(K(p), K(a)); }); }
  });
  const net = p => fd(K(p)), top = pts => pts.reduce((m, p) => p[1] < m[1] ? p : m, pts[0]);
  const warn = [], gens = parts.filter(p => p.type === 'Generator'), drivers = parts.filter(p => p.type === 'Driver' && p.pts.length);
  if (!gens.length) throw new Error(_t('No generator found in the crossover'));
  if (gens.length > 1) warn.push(_t('{n} generators – only the first one is used', { n: gens.length }));
  // everything else with pins is a stage on the way: 4 pins = block (in: top left, out: top right), 2 pins = passive part
  const stages = parts.filter(p => !['Wire', 'Ground', 'Generator', 'Driver'].includes(p.type) && p.pts.length >= 2).map(p => {
    if (p.pts.length >= 4) { const xs = p.pts.map(q => q[0]), ys = p.pts.map(q => q[1]), y0 = Math.min(...ys);
      return { p, ends: [[[Math.min(...xs), y0], [Math.max(...xs), y0]]] }; }
    return { p, ends: [[p.pts[0], p.pts[1]], [p.pts[1], p.pts[0]]] };
  });
  if (stages.some(s => s.p.pts.length < 4)) warn.push(_t('Passive parts in the crossover are not taken over'));
  const found = {};
  const walk = (n, chain, seen) => {
    drivers.forEach(d => { if (net(top(d.pts)) === n) (found[d.id] = found[d.id] || []).push(chain); });
    stages.forEach(s => { if (seen.has(s.p.id)) return; s.ends.forEach(([a, b]) => { if (net(a) === n) walk(net(b), chain.concat(s.p), new Set([...seen, s.p.id])); }); });
  };
  walk(net(top(gens[0].pts)), [], new Set());
  const branches = drivers.map(d => {
    const ch = found[d.id]; if (!ch) { warn.push(_t('{d} is not connected to the generator', { d: `${d.model || '?'} (${d.id})` })); return null; }
    if (ch.length > 1) warn.push(_t('{d}: several paths from the generator – only the first one is used', { d: `${d.model} (${d.id})` }));
    const br = { id: d.id, model: d.model || d.id, inv: d.inv, muted: d.muted, blocks: ch[0].map(vxBlock) };
    br.label = `${br.model} · ${d.id}`; return br;
  }).filter(Boolean);
  const dsp = vxTxt(X, 'DSP'), fs = num(vxTxt(X, 'SampleRate'));
  return { name, dsp, fs, branches, warn };
}

function vxBlock(b) {
  const P = b.par, lin = /linear-phase/i.test(b.shape), base = b.shape.replace(/\s*linear-phase/i, '').trim(), tag = `${b.id}`;
  const out = r => Object.assign({ id: b.id, src: b }, r);
  if (b.open) return out({ open: true, text: `${tag}: ${_t('open – this way stays silent')}` });
  if (b.short) return out({ skip: true, text: `${tag}: ${_t('short-circuited – ignored')}` });
  if (b.type === 'Buffer') return out({ buf: { A: P.A || 0, dt: P.dt || 0, inv: b.inv } });
  if (b.type === 'Active High pass' || b.type === 'Active Low pass') {
    const fam = /^Linkwitz/i.test(base) ? 'LR' : /^Butterworth/i.test(base) ? 'BW' : null, al = fam && VX_ORD[b.order] ? fam + VX_ORD[b.order] : null;
    if (!al || !XO[al]) return out({ bad: `${tag}: ${b.type.replace('Active ', '')} ${b.shape} ${_t('order')} ${b.order}` });
    return out({ row: { type: b.type === 'Active High pass' ? 'xoHP' : 'xoLP', align: al, f: P.f, lin } });
  }
  if (b.type === 'Active Linkwitz Transform') return out({ row: { type: 'ftLT', f: P.fo, q: P.Qo, fp: P.fp, qp: P.Qp, lin: false } });
  if (b.type === 'Active Peak/Notch') {
    if (base === 'Parametric EQ' || base === 'Gain EQ') return out({ row: { type: 'ftBoostCut', f: P.f, gain: P.A, q: P.Q, lin: base === 'Gain EQ' || lin } });
    return out({ bad: `${tag}: ${b.shape || b.type}` });
  }
  if (b.type === 'Active Shelving Low pass' || b.type === 'Active Shelving High pass') {
    const low = b.type === 'Active Shelving Low pass';
    if (base === '2nd order') return out({ row: { type: low ? 'ftLowShelf' : 'ftHighShelf', f: P.f, gain: P.A, q: P.Q, lin } });
    if (base === '1st order') return out({ row: { type: low ? 'ftLowShelf1' : 'ftHighShelf1', f: P.f, gain: P.A, q: 0.707, lin: true },
      note: lin ? '' : `${tag}: ${_t('1st-order shelf runs linear-phase in the FIR (minimum-phase in VituixCAD)')}` });
    return out({ bad: `${tag}: ${b.type.replace('Active ', '')} ${b.shape}` });
  }
  return out({ bad: `${tag}: ${b.type}${b.shape ? ' · ' + b.shape : ''}` });
}
function vxLabel(x) {
  if (x.buf) return `${_t('Gain')} ${show(x.buf.A, 1)} dB · ${show(x.buf.dt, 0)} µs${x.buf.inv ? ' · ' + _t('inverted') : ''}`;
  if (!x.row) return x.text || x.bad || '';
  const r = x.row, L = r.lin ? ' · lin' : '';
  if (isXO(r.type)) return `${r.type === 'xoHP' ? _t('HP') : _t('LP')} ${r.align} ${fShow(r.f)} Hz${L}`;
  if (r.type === 'ftLT') return `LT ${fShow(r.f)}/${show(r.q, 2)} → ${fShow(r.fp)}/${show(r.qp, 2)}`;
  return `${TYPE_LABEL[r.type]} ${fShow(r.f)} Hz ${show(r.gain, 1)} dB${FIR_ONLY(r.type) ? '' : ' Q ' + show(r.q, 2)}${L}`;
}

// ---- the ideal (analogue) response of a branch, as VituixCAD computes it; delay left out ----
const vxQ = (a2, a1, a0, x) => [a0 - a2 * x * x, a1 * x]; // a2 s² + a1 s + a0 at s = jx
function vxRowH(r, f) {
  const x = f / r.f; let h;
  if (isXO(r.type)) { h = [1, 0]; (r.qs || XO[r.align]).forEach(Q => { h = cmul(h, cdiv(r.type === 'xoHP' ? vxQ(1, 0, 0, x) : [1, 0], vxQ(1, 1 / Q, 1, x))); }); }
  else if (r.type === 'ftLT') { const a = r.f, b = r.fp; h = cdiv(vxQ(1, a / r.q, a * a, f), vxQ(1, b / r.qp, b * b, f)); }
  else if (r.type === 'ftBoostCut') { const G = Math.pow(10, r.gain / 20); h = r.gain >= 0 ? cdiv(vxQ(1, G / r.q, 1, x), vxQ(1, 1 / r.q, 1, x)) : cdiv(vxQ(1, 1 / r.q, 1, x), vxQ(1, 1 / (r.q * G), 1, x)); }
  else if (r.type === 'ftLowShelf' || r.type === 'ftHighShelf') { const A = Math.pow(10, r.gain / 40), sa = Math.sqrt(A);
    h = r.type === 'ftLowShelf' ? cmul([A, 0], cdiv(vxQ(1, sa / r.q, A, x), vxQ(A, sa / r.q, 1, x))) : cmul([A, 0], cdiv(vxQ(A, sa / r.q, 1, x), vxQ(1, sa / r.q, A, x))); }
  else if (FIR_ONLY(r.type)) { const G = Math.pow(10, r.gain / 20), q = Math.sqrt(G); h = r.type === 'ftLowShelf1' ? cdiv([q, x], [1 / q, x]) : cdiv([q, G * x], [q, x]); }
  else h = [1, 0];
  return r.lin ? [Math.hypot(h[0], h[1]), 0] : h;
}
function vxTarget(br, f) {
  let h = [br.inv ? -1 : 1, 0];
  br.blocks.forEach(x => { if (x.row) h = cmul(h, vxRowH(x.row, f)); if (x.buf) h = cmul(h, [Math.pow(10, x.buf.A / 20) * (x.buf.inv ? -1 : 1), 0]); });
  return h;
}

// ---- branch → Fusion way ----
function vxPlan(br) {
  const rows = br.blocks.filter(x => x.row).map(x => x.row), b = br.blocks.filter(x => x.buf).map(x => x.buf);
  return { rows, gain: b.reduce((s, x) => s + x.A, 0), dt: b.reduce((s, x) => s + x.dt, 0), inv: br.inv !== b.reduce((s, x) => s !== x.inv, false),
    bad: br.blocks.filter(x => x.bad).map(x => x.bad), notes: br.blocks.filter(x => x.note || x.text).map(x => x.note || x.text).filter(Boolean),
    open: br.muted || br.blocks.some(x => x.open), lin: rows.some(r => r.lin), iir: rows.filter(r => !r.lin).reduce((s, r) => s + (isXO(r.type) ? XO[r.align].length : 1), 0) };
}
// writes the mapped branches into preset p (the real one or a copy); returns what it did
function vxApply(p, D) {
  const br = id => D.data.branches.find(b => b.id === id), done = [];
  const plans = p.channels.map(ch => D.map[ch.group] ? vxPlan(br(D.map[ch.group])) : null);
  const dmin = Math.min(0, ...plans.filter(Boolean).map(x => x.dt));
  const needFir = plans.some(x => x && x.lin && !x.open);
  if (needFir && p.apptype !== '1') setMode(p, true);
  p.channels.forEach((ch, k) => {
    const pl = plans[k]; if (!pl) return; const B = br(D.map[ch.group]);
    const slots = S.refs[p.index] && S.refs[p.index].ch[ch.group] ? S.refs[p.index].ch[ch.group].bqs.length : 0;
    const mk = r => { const o = { ...newRow(), enabled: !pl.open, known: true, gain: 0, q: 0.707, ...r }; if (isXO(r.type)) o.q = XO[r.align][0];
      return [o, ...(isXO(r.type) ? Array.from({ length: XO[r.align].length - 1 }, () => ({ ...newRow(), type: 'xoChild' })) : [])]; };
    const iir = pl.rows.filter(r => !r.lin).flatMap(mk), fir = pl.rows.filter(r => r.lin).flatMap(mk);
    ch.bq = iir.concat(fir); while (ch.bq.length < slots) ch.bq.push(newRow());
    if (pl.lin && ch.fir) { ch.fir.src = 'gen'; if (!D.opt.keepPeq) ch.fir.peq = []; }
    if (D.opt.gain) ch.gain = Math.max(LIM.chgain[0], Math.min(LIM.chgain[1], pl.gain));
    if (D.opt.delay) { const smp = Math.round(Math.max(0, Math.min(32000, pl.dt - dmin)) * S.fs / 1e6); ch.delay = Math.round(smp * 1e6 / S.fs); }
    if (D.opt.inv) ch.invert = pl.inv;
    if (D.opt.names) ch.name = B.model;
    if (pl.open) ch.mute = true;
    done.push({ k, ch, pl, B, slots });
  });
  p.channels.forEach(c => c.bq.forEach(b => { b.link = undefined; })); autoLink(p);
  return { done, needFir, dmin };
}
function vxCheck(D) {
  const P = clone(S.model.presets[D.pi]); P.eq = null; // compare the ways themselves, without the master EQ
  const wasFir = P.apptype === '1', R = vxApply(P, D), idx = FREQS.map((f, i) => f >= 20 && f <= 20000 ? i : -1).filter(i => i >= 0), F = idx.map(i => FREQS[i]);
  const ways = R.done.map(({ k, ch, pl, B, slots }) => {
    const err = [], hint = [...pl.notes];
    pl.bad.forEach(t => err.push(_t('not supported: {t}', { t })));
    if (pl.lin && !ch.fir) err.push(_t('This way has no FIR, but the branch has linear-phase blocks'));
    const iir = iirUse(P, ch); if (iir > slots) err.push(_t('{n} IIR biquads needed, the amp has {m}', { n: iir, m: slots }));
    pl.rows.filter(r => r.lin && r.f < 150 && !FIR_ONLY(r.type)).forEach(r => hint.push(_t("{f} Hz linear-phase: below ~150 Hz the FIR's {n} taps aren't enough for a clean result", { f: fShow(r.f), n: ch.fir ? ch.fir.maxtaps : 1500 })));
    if (pl.rows.some(r => r.type === 'ftLT')) hint.push(_t('Linkwitz transform as one biquad: upload with Fusion Master – HFD does not know this type'));
    if (pl.open) hint.push(_t('A part in this branch is open or the driver is muted – the way gets muted'));
    if (D.opt.delay && pl.dt - R.dmin > 32000) err.push(_t('delay above 32 ms'));
    let res = null, dev = null;
    if (!err.length) {
      const hA = elecResp(P, ch, FREQS), h = idx.map(i => hA[i]), t = F.map(f => vxTarget(B, f)); // FREQS: the FIR response is cached on that grid
      const mr = h.map(c => 20 * Math.log10(Math.max(1e-9, Math.hypot(c[0], c[1])) / (D.opt.gain ? 1 : Math.pow(10, (ch.gain - pl.gain) / 20)))), mt = t.map(c => 20 * Math.log10(Math.max(1e-9, Math.hypot(c[0], c[1]))));
      const top = Math.max(...mt); let w = 0, wf = 0;
      mt.forEach((v, i) => { if (v > top - 30 && Math.abs(mr[i] - v) > w) { w = Math.abs(mr[i] - v); wf = F[i]; } });
      res = { F, mr, mt }; dev = { db: w, f: wf };
    }
    return { k, ch, pl, B, err, hint, res, dev, iir, slots, fir: pl.rows.filter(r => r.lin).length };
  });
  return { ways, toFir: R.needFir && !wasFir, unmapped: P.channels.filter(c => !D.map[c.group]).map(c => c.name) };
}

// ---- wizard ----
function vxPlot(res) {
  const W = 520, H = 110, fa = 20, fb = 20000, top = Math.ceil((Math.max(...res.mt) + 3) / 5) * 5, lo = top - 45;
  const x = v => Math.log(v / fa) / Math.log(fb / fa) * W, y = v => Math.min(H, Math.max(0, (top - v) / (top - lo) * H));
  const pl = (m, st, dash) => `<polyline points="${res.F.map((f, i) => `${x(f).toFixed(1)},${y(m[i]).toFixed(1)}`).join(' ')}" fill="none" stroke="${st}" stroke-width="1.5" ${dash ? 'stroke-dasharray="5 3"' : ''}/>`;
  const grid = [100, 1000, 10000].map(v => `<line x1="${x(v)}" x2="${x(v)}" y1="0" y2="${H}" stroke="#2a323b"/><text x="${x(v) + 2}" y="${H - 3}" fill="#6c7884" font-size="9">${v >= 1000 ? v / 1000 + 'k' : v}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;background:#0f1418;border-radius:6px">${grid}${pl(res.mt, '#e9b949', true)}${pl(res.mr, '#5aa9e6')}<text x="4" y="11" fill="#6c7884" font-size="9">${top} dB</text></svg>`;
}
function vxDefaultMap(D) {
  const p = S.model.presets[D.pi], B = D.data.branches, map = {}, used = new Set();
  const lc = s => String(s || '').toLowerCase();
  p.channels.forEach(ch => { const b = B.find(b => !used.has(b.id) && lc(b.model) && (lc(ch.name).includes(lc(b.model)) || lc(b.model).includes(lc(ch.name)))); if (b) { map[ch.group] = b.id; used.add(b.id); } });
  // the rest by passband: lowest branch to the first free way
  const mid = b => { const r = b.blocks.filter(x => x.row && isXO(x.row.type)).map(x => x.row); const hp = Math.max(20, ...r.filter(q => q.type === 'xoHP').map(q => q.f)), lp = Math.min(20000, ...r.filter(q => q.type === 'xoLP').map(q => q.f)); return Math.sqrt(hp * lp); };
  const rest = B.filter(b => !used.has(b.id)).sort((a, b) => mid(a) - mid(b)), free = p.channels.filter(c => !map[c.group]);
  free.forEach((c, i) => { if (rest[i]) map[c.group] = rest[i].id; });
  return map;
}
function vxOpen() { VX.d = { step: 1, data: null, err: '', pi: S.model ? S.pi : 0, map: {}, opt: { gain: true, delay: true, inv: true, names: false, keepPeq: false }, chk: null, done: false }; $('#vxDlg').hidden = false; vxRender(); }
function vxClose() { VX.d = null; $('#vxDlg').hidden = true; }
function vxRender() {
  const el = $('#vxDlg'); if (!el || el.hidden || !VX.d) return; const D = VX.d;
  const steps = [_t('Load'), _t('Assign'), _t('Check'), _t('Targets & write')].map((s, i) => `<span class="${i + 1 === D.step ? 'on' : i + 1 < D.step ? 'ok' : 'muted'}">${i + 1} ${s}</span>`).join(' › ');
  let body = '', next = false;
  if (D.step === 1) {
    const d = D.data;
    body = `<div class="db"><button class="sm blue" id="vxPick">${d ? _t('Other file …') : _t('Choose VituixCAD project (.vxp) …')}</button>${d ? `<b>${esc(d.name)}</b>` : ''}</div>
      ${D.err ? `<p class="bad">${esc(D.err)}</p>` : ''}
      ${d ? `<p class="${/hypex/i.test(d.dsp) && (!S.model || d.fs === S.fs) ? 'muted' : 'vxh'}"><small>${_t('DSP in VituixCAD')}: ${esc(d.dsp || '–')}${d.fs ? ` · ${d.fs} Hz` : ''}${!/hypex/i.test(d.dsp) ? ' – ' + _t('set it to Hypex so VituixCAD computes the filters like the amp') : S.model && d.fs !== S.fs ? ' – ' + _t('the project runs at {f} Hz', { f: S.fs }) : ''}</small></p>
        ${d.branches.map(b => `<div class="vxb"><b>${esc(b.label)}</b>${b.inv ? ` <small class="vxh">${_t('inverted')}</small>` : ''}<ol>${b.blocks.map(x => `<li class="${x.bad ? 'bad' : x.skip || x.open ? 'muted' : ''}">${esc(vxLabel(x))}${x.bad ? ' – ' + _t('not supported') : ''}</li>`).join('')}</ol></div>`).join('')}
        ${d.warn.map(w => `<p class="vxh"><small>${esc(w)}</small></p>`).join('')}` : `<p class="muted">${_t('VX_INTRO')}</p>`}
      ${!S.model ? `<p class="note">${_t('Open the Config.xml first (or read the presets from the amp) – the import writes into one of its presets.')}</p>` : ''}`;
    next = d && d.branches.length && S.model;
  } else if (D.step === 2) {
    const p = S.model.presets[D.pi], hasPeq = p.channels.some(c => c.fir && (c.fir.peq || []).length);
    body = `<div class="db"><label>${_t('Target')} <select id="vxPreset">${S.model.presets.map((q, i) => `<option value="${i}" ${i === D.pi ? 'selected' : ''}>Preset ${q.index} (${q.apptype === '1' ? 'FIR' : 'IIR'})</option>`).join('')}</select></label></div>
      <table class="vxt"><thead><tr><th>${_t('Fusion way')}</th><th>${_t('VituixCAD branch')}</th></tr></thead><tbody>${p.channels.map(ch => `<tr><td>${esc(ch.name)}</td><td><select data-vxmap="${ch.group}"><option value="">${_t('— leave as it is —')}</option>${D.data.branches.map(b => `<option value="${esc(b.id)}" ${D.map[ch.group] === b.id ? 'selected' : ''}>${esc(b.label)}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table>
      <div class="vxo"><label class="cb"><input type="checkbox" data-vxo="gain" ${D.opt.gain ? 'checked' : ''}> ${_t('take over gain')}</label><label class="cb"><input type="checkbox" data-vxo="delay" ${D.opt.delay ? 'checked' : ''}> ${_t('take over delays')}</label><label class="cb"><input type="checkbox" data-vxo="inv" ${D.opt.inv ? 'checked' : ''}> ${_t('take over polarity')}</label><label class="cb"><input type="checkbox" data-vxo="names" ${D.opt.names ? 'checked' : ''}> ${_t('name ways after the drivers')}</label>${hasPeq ? `<label class="cb"><input type="checkbox" data-vxo="keepPeq" ${D.opt.keepPeq ? 'checked' : ''}> ${_t('keep the phase EQ')}</label>` : ''}</div>
      <p class="note">${_t('VX_MAP_NOTE')}</p>`;
    next = Object.values(D.map).some(Boolean) && new Set(Object.values(D.map).filter(Boolean)).size === Object.values(D.map).filter(Boolean).length;
    if (!next && Object.values(D.map).some(Boolean)) body += `<p class="bad"><small>${_t('Each branch can only go to one way.')}</small></p>`;
  } else if (D.step === 3) {
    const C = D.chk;
    body = `${C.toFir ? `<p class="note">${_t('Preset {n} gets switched to FIR mode (+8 ms latency for all ways).', { n: S.model.presets[D.pi].index })}</p>` : ''}
      ${C.ways.map(w => `<div class="vxb"><div class="db"><b>${esc(w.ch.name)}</b> <span class="muted">← ${esc(w.B.label)}</span><span class="sp"></span>${w.dev ? `<small class="${w.dev.db < 0.1 ? 'ok' : w.dev.db < 0.5 ? 'vxh' : 'bad'}">${w.dev.db < 0.01 ? _t('matches VituixCAD (< 0.01 dB)') : _t('max. {d} dB off VituixCAD', { d: show(w.dev.db, 2) }) + ` (${fShow(w.dev.f)} Hz)`}</small>` : ''}</div>
        <small class="muted">IIR ${w.iir}/${w.slots} · FIR ${w.fir} · ${_t('Gain')} ${D.opt.gain ? show(w.pl.gain, 1) + ' dB' : '–'} · ${_t('Delay')} ${D.opt.delay ? show(w.ch.delay, 0) + ' µs' : '–'}${D.opt.inv && w.pl.inv ? ' · ' + _t('inverted') : ''}</small>
        ${w.err.map(t => `<p class="bad"><small>${esc(t)}</small></p>`).join('')}${w.hint.map(t => `<p class="vxh"><small>${esc(t)}</small></p>`).join('')}
        ${w.res ? vxPlot(w.res) : ''}</div>`).join('')}
      <p class="muted"><small>${_t('VX_CHECK_NOTE')}</small></p>
      ${C.unmapped.length ? `<p class="muted"><small>${_t('Unchanged: {w}', { w: C.unmapped.map(esc).join(', ') })}</small></p>` : ''}`;
    next = C.ways.every(w => !w.err.length);
  } else if (D.step === 4) {
    const p = S.model.presets[D.pi];
    body = D.done ? `<p class="ok">${esc(D.done)}</p><p class="note">${_t('VX_DONE_NOTE')}</p>` : vxTargetsHTML(D, p);
  }
  el.innerHTML = `<div class="dlg vxd" role="dialog" aria-label="${_t('VituixCAD import')}">
    <div class="dh"><b>${_t('VituixCAD import')}</b><span class="sp"></span><button class="ghost" id="vxX" aria-label="${_t('Close')}">×</button></div>
    <div class="vxs">${steps}</div>${body}
    <div class="db">${D.step > 1 && !D.done ? `<button class="sm" id="vxBack">${_t('Back')}</button>` : ''}<span class="sp"></span>
      ${D.step < 4 ? `<button class="sm blue" id="vxNext" ${next ? '' : 'disabled'}>${_t('Next')}</button>` : D.done ? `<button class="sm blue" id="vxX2">${_t('Close')}</button>` : `<button class="sm blue" id="vxWrite">${vxTargetCount(D) > 1 ? _t('Write into {n} speakers', { n: vxTargetCount(D) }) : _t('Write into preset {n}', { n: S.model.presets[D.pi].index })}${D.up ? ' + ' + _t('send') : ''}</button>`}</div></div>`;
}
// ---- targets: this speaker plus any other speaker (single amp or linked group) with a compatible layout ----
const vxSpk = () => (typeof WS === 'undefined' ? [] : WS.list.filter(w => w === WS.cur || w.members.length || (w.ctx && w.ctx.model)));
function vxTargetsInit(D) { D.t = {}; vxSpk().forEach(w => { D.t[w.id] = { on: w === WS.cur, idx: D.pi }; }); }
const vxTargetCount = D => vxSpk().filter(w => w === WS.cur || (D.t && D.t[w.id] && D.t[w.id].on)).length;
function vxTargetsHTML(D, p) {
  const spk = vxSpk(), others = spk.filter(w => w !== WS.cur), I0 = typeof wsInfo === 'function' ? wsInfo(WS.cur) : { roles: [], spk: [], mod: [] };
  const amps = w => typeof wsAmps === 'function' ? wsAmps(w) : [];
  const row = (w, cur) => { const I = wsInfo(w), c = cur ? { ok: true, why: '' } : wsCompat(WS.cur, w), T = D.t[w.id] || {}, m = cur ? S.model : w.ctx && w.ctx.model;
    const idxs = m ? m.presets.map((q, i) => ({ i, l: q.index })) : [1, 2, 3].map(n => ({ i: n - 1, l: String(n) }));
    const n = amps(w).length, ti = cur ? D.pi : T.idx, tn = m && m.presets[ti] ? +m.presets[ti].index : ti + 1;
    const run = amps(w).filter(C => C.st && C.st.preset === tn).map(ampTag);
    return `<label class="mem ${c.ok ? '' : 'muted'}"><input type="checkbox" data-vxt="${w.id}" ${cur || (T.on && c.ok) ? 'checked' : ''} ${cur || !c.ok ? 'disabled' : ''}>
      <b class="rl">${esc(I.roles.join('+') || '–')}</b><span>${esc(wsLabel(w))}${cur ? ` <small class="muted">(${_t('this one')})</small>` : ''}<br><small class="muted">${esc([I.spk.join('/'), I.mod.join('/')].filter(Boolean).join(' · ') || _t('no model set'))}${c.why ? ' – ' + esc(c.why) : ''} · ${n ? _t('{n} amp(s) connected', { n }) : _t('not connected')}</small>${run.length && D.up ? `<br><small class="vxh">${_t('preset {n} is running on {a} – it gets written into the project but not sent', { n: tn, a: run.join(', ') })}</small>` : ''}</span>
      <span class="sp"></span>→ Preset ${cur ? `<b>${esc(p.index)}</b>` : `<select data-vxti="${w.id}" ${c.ok ? '' : 'disabled'}>${idxs.map(x => `<option value="${x.i}" ${x.i === T.idx ? 'selected' : ''}>${esc(x.l)}</option>`).join('')}</select>`}</label>`; };
  const anyAmp = spk.some(w => amps(w).length);
  return `<h5>${_t('Targets')}</h5>${row(WS.cur, true)}${others.map(w => row(w, false)).join('')}
    ${!others.length ? `<p class="muted"><small>${_t('VX_ONE_SPK')}</small></p>` : ''}
    ${WS.cur.members.length > 1 ? `<p class="muted"><small>${_t('Linked group: all its amps get the filters; gain and delay go to every amp of the group.')}</small></p>` : ''}
    <h5>${_t('Afterwards')}</h5>
    <label class="cb ${anyAmp ? '' : 'muted'}"><input type="checkbox" id="vxUp" ${D.up && anyAmp ? 'checked' : ''} ${anyAmp ? '' : 'disabled'}> ${_t('write to the amps right away – all targets in parallel')}</label>
    <p class="muted"><small>${_t('Ctrl+Z undoes it in each speaker.')} ${_t('A running preset is never written – it gets skipped.')}</small></p>`;
}
function vxGo(step) {
  const D = VX.d; if (step === 2 && (!D.map || !Object.keys(D.map).length)) D.map = vxDefaultMap(D);
  if (step === 3) { try { D.chk = vxCheck(D); } catch (e) { toast(e.message, 1); return; } }
  if (step === 4) vxTargetsInit(D);
  D.step = step; vxRender();
}
function vxWrite() {
  const D = VX.d, p = S.model.presets[D.pi], gd = D.opt.gain && D.opt.delay;
  try { vxApply(p, D); S.pi = D.pi; S.ci = 0; commit(); renderAll(); buildXML(); }
  catch (e) { toast(e.message, 1); undo(); return; }
  // linked group: the imported gain/delay go to every amp of this speaker, not only the selected one
  if (typeof WS !== 'undefined' && WS.cur && WS.cur.perAmp) Object.keys(WS.cur.perAmp).forEach(s => { const v = WS.cur.perAmp[s]; if (v && v[D.pi]) p.channels.forEach((ch, k) => { const o = v[D.pi][k] || (v[D.pi][k] = {}); if (D.opt.gain) o.gain = ch.gain; if (D.opt.delay) o.delay = ch.delay; }); });
  const others = vxSpk().filter(w => w !== WS.cur && D.t[w.id] && D.t[w.id].on && wsCompat(WS.cur, w).ok);
  D.done = _t('Written into preset {n}.', { n: p.index }) + (others.length ? ' ' + _t('Also into: {a}', { a: others.map(w => `${wsLabel(w)} P${(w.ctx && w.ctx.model && w.ctx.model.presets[D.t[w.id].idx] || { index: D.t[w.id].idx + 1 }).index}`).join(', ') }) : '');
  const up = D.up && vxSpk().some(w => wsAmps(w).length);
  vxClose();
  if (others.length || up) { // the rest is the "copy preset" machinery: other speakers, per-amp values, sending in parallel
    const t = {}; WS.list.forEach(w => { t[w.id] = { on: others.includes(w), idx: D.t[w.id] ? D.t[w.id].idx : D.pi }; });
    WS.dlg = { type: 'copy', src: D.pi, t, gd, names: D.opt.names, up, self: up };
    if (others.length) wsCopyDo(); else { WS.dlg = null; wsCopySend({ jobsT: [], self: true, src: D.pi }); }
    return;
  }
  toast(_t('VituixCAD crossover written into preset {n}', { n: p.index }));
}
function vxBind() {
  const el = $('#vxDlg'), b = $('#bVx'); if (!el || !b) return;
  b.onclick = vxOpen;
  el.addEventListener('click', e => { const D = VX.d; if (!D) return; const t = e.target;
    if (t === el || t.closest('#vxX') || t.closest('#vxX2')) { vxClose(); return; }
    if (t.closest('#vxPick')) pickFile('.vxp,.xml', (txt, name) => { try { D.data = vxParse(txt, name); D.err = ''; D.map = {}; } catch (er) { D.data = null; D.err = er.message; } vxRender(); });
    if (t.closest('#vxNext')) vxGo(D.step + 1);
    if (t.closest('#vxBack')) { D.step--; vxRender(); }
    if (t.closest('#vxWrite')) vxWrite();
  });
  el.addEventListener('change', e => { const D = VX.d; if (!D) return; const t = e.target;
    if (t.id === 'vxPreset') { D.pi = +t.value; D.map = vxDefaultMap(D); vxRender(); }
    if (t.dataset.vxmap != null) { D.map[t.dataset.vxmap] = t.value; vxRender(); }
    if (t.dataset.vxo) { D.opt[t.dataset.vxo] = t.checked; }
    if (t.dataset.vxt) { D.t[t.dataset.vxt].on = t.checked; vxRender(); }
    if (t.dataset.vxti) { D.t[t.dataset.vxti].idx = +t.value; vxRender(); }
    if (t.id === 'vxUp') { D.up = t.checked; vxRender(); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && VX.d) vxClose(); });
  const lg = $('#bLang'); if (lg) lg.addEventListener('change', () => setTimeout(vxRender));
}
document.addEventListener('DOMContentLoaded', vxBind);
