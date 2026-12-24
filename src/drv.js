// ================= Drivers & directivity =================
// CSV: Frequency_Hz, SPL_<angle>deg_dB…, Impedance_Ohm (empty cells are fine)
const DRV = { list: [], sel: 0, plane: 'h', view: { z: true, meas: true, sysBox: true, sysBaf: true } };
const DF = Array.from({ length: 300 }, (_, i) => 20 * Math.pow(1000, i / 299)); // 20 Hz – 20 kHz
const ISO = [[0, '#e8453c'], [-3, '#f08a3a'], [-6, '#f2c94c'], [-9, '#9ccc65'], [-12, '#3fb68b'], [-15, '#2f9bb5'], [-18, '#3366cc'], [-21, '#3b3f9e'], [-24, '#2a2560'], [-99, '#15131f']];
const isoCol = d => ISO.find(([t]) => d >= t - 1.5)[1]; // bands centred on 0/−3/−6 … dB

// header lines "# key,value" (T/S parameters, datasheet values); the first comment line without a value is the title
const SPEC_KEYS = [['fs', /^fs(\b|_)/i], ['qts', /^qts/i], ['qes', /^qes/i], ['qms', /^qms/i], ['vas', /^vas/i], ['sd', /^sd\b|^sd_/i], ['re', /^re\b|^re_/i], ['le', /^le\b|^le_/i], ['bl', /^bl\b|^bl_/i],
  ['mms', /^mms/i], ['cms', /^cms/i], ['xmax', /^xmax/i], ['xmech', /^xmech/i], ['sens', /^sens/i], ['prms', /^power_rms|^p_?rms/i], ['pmax', /^power_long|^p_?max/i], ['zn', /^zn/i], ['vd', /^vd/i], ['dmm', /^d_mm|^d\b/i]];
function parseSpec(lines) {
  const spec = {}; let title = null;
  for (const l of lines) { const s = l.replace(/^\s*#\s*/, ''); const m = s.match(/^([^,;\t=:]+)[,;\t=:]\s*(-?[\d.,]+)\s*$/);
    if (!m) { if (!title && s.trim()) title = s.replace(/\s+-\s+T-?S.*$/i, '').trim(); continue; }
    const key = m[1].trim(), v = parseFloat(m[2].replace(',', '.')); const hit = SPEC_KEYS.find(([, re]) => re.test(key)); if (hit && isFinite(v) && spec[hit[0]] == null) spec[hit[0]] = v; }
  return { spec, title };
}
function parseDrvCSV(text, name) {
  const all = text.split(/\r?\n/).filter(l => l.trim()), com = all.filter(l => /^\s*#/.test(l)), lines = all.filter(l => !/^\s*#/.test(l));
  const { spec, title } = parseSpec(com);
  let sep = lines[0].includes(';') ? ';' : lines[0].includes('\t') ? '\t' : ',';
  const head = lines[0].split(sep).map(s => s.trim().replace(/^"|"$/g, ''));
  const fi = head.findIndex(h => /freq/i.test(h)); if (fi < 0) throw new Error(_t('Frequency column not found'));
  const zi = head.findIndex(h => /imp|ohm/i.test(h));
  const ang = []; head.forEach((h, i) => { const m = h.match(/(-?\d+(?:[.,]\d+)?)\s*(?:deg|°|grad)/i); if (m && /spl|db/i.test(h)) ang.push({ i, a: Math.abs(parseFloat(m[1].replace(',', '.'))) }); });
  if (!ang.length) { const si = head.findIndex(h => /spl|db/i.test(h)); if (si >= 0) ang.push({ i: si, a: 0 }); }
  if (!ang.some(a => a.a === 0)) throw new Error(_t('No 0° SPL column found'));
  const nm = s => { s = (s || '').trim().replace(/^"|"$/g, ''); if (!s) return null; if (sep !== ',') s = s.replace(',', '.'); const v = parseFloat(s); return isFinite(v) ? v : null; };
  const rows = lines.slice(1).map(l => l.split(sep)).map(c => ({ f: nm(c[fi]), z: zi >= 0 ? nm(c[zi]) : null, spl: ang.map(a => nm(c[a.i])) })).filter(r => r.f > 0).sort((a, b) => a.f - b.f);
  if (rows.length < 20) throw new Error(_t('Too few data rows'));
  const d = { id: Date.now() + Math.random(), name: title || name.replace(/\.(csv|txt)$/i, ''), angles: ang.map(a => a.a), rows, assign: '', spec };
  prepDrv(d); d.ts = { fs: spec.fs || (d.fs ? +d.fs.toFixed(1) : null), qts: spec.qts || (spec.qes && spec.qms ? spec.qes * spec.qms / (spec.qes + spec.qms) : null), vas: spec.vas || null };
  d.box = { on: false, vb: null }; return d;
}
// interpolate a column onto the grid (log f), null outside the data
function colAt(rows, get, f) {
  let lo = -1, hi = -1;
  for (let i = 0; i < rows.length; i++) { const v = get(rows[i]); if (v == null) continue; if (rows[i].f <= f) lo = i; if (rows[i].f >= f) { hi = i; break; } }
  if (lo < 0 || hi < 0) return null; if (lo === hi) return get(rows[lo]);
  const t = Math.log(f / rows[lo].f) / Math.log(rows[hi].f / rows[lo].f); return get(rows[lo]) + t * (get(rows[hi]) - get(rows[lo]));
}
// rigid piston; above x = 3 use the envelope only (real cones don't show the deep piston nulls)
const pistonDb = (ka, th) => { const x = ka * Math.sin(th); if (x < 1e-6) return 0; if (x < 3) return 20 * Math.log10(Math.abs(2 * besselJ1(x) / x)); return 20 * Math.log10(0.2260 * Math.pow(x / 3, -1.5)); };
function prepDrv(d) {
  const j0 = d.angles.indexOf(0);
  // fit the piston radius to the off-axis data
  const pts = []; d.angles.forEach((a, j) => { if (a === 0) return; d.rows.forEach(r => { if (r.f < 150 || r.spl[j] == null || r.spl[j0] == null) return; pts.push([r.f, a * Math.PI / 180, r.spl[j] - r.spl[j0]]); }); });
  let best = { a: 5, e: Infinity };
  // fit only in the piston range (k·a ≤ 2.5, before the first null) – above that the cone breaks up
  for (let a = 0.5; a <= 25; a += 0.1) { let e = 0, n = 0; for (const [f, th, dd] of pts) { const ka = 2 * Math.PI * f / 34300 * a; if (ka > 2.5) continue; e += (dd - pistonDb(ka, th)) ** 2; n++; }
    if (n >= 15 && e / n < best.e) best = { a, e: e / n, n }; }
  d.aFit = isFinite(best.e) ? +best.a.toFixed(1) : null; d.rms = isFinite(best.e) ? Math.sqrt(best.e) : null; d.fPist = d.aFit ? Math.round(2.5 * 34300 / (2 * Math.PI * d.aFit)) : null;
  // fs from the impedance peak below 300 Hz
  let zm = 0; d.fs = null; d.rows.forEach(r => { if (r.z != null && r.f < 300 && r.z > zm) { zm = r.z; d.fs = r.f; } }); d.zmax = zm || null;
  d.zmin = null; d.rows.forEach(r => { if (r.z != null && d.fs && r.f > d.fs && (d.zmin == null || r.z < d.zmin.z)) d.zmin = { z: r.z, f: r.f }; });
  // values on FREQS + minimum phase
  const fmin = d.rows.find(r => r.spl[j0] != null).f, fmax = [...d.rows].reverse().find(r => r.spl[j0] != null).f;
  const onAt = f => { if (f < fmin) return colAt(d.rows, r => r.spl[j0], fmin) + 40 * Math.log10(f / fmin); if (f > fmax) return colAt(d.rows, r => r.spl[j0], fmax) - 12 * Math.log2(f / fmax); return colAt(d.rows, r => r.spl[j0], f); };
  d.onAt = onAt; d.fmin = fmin; d.fmax = fmax;
  const N = 16384, fsx = 96000, re = new Float64Array(N), im = new Float64Array(N);
  for (let k = 0; k <= N / 2; k++) { const f = Math.max(k * fsx / N, 1); const v = Math.log(Math.pow(10, onAt(f) / 20)); re[k] = v; if (k > 0 && k < N / 2) re[N - k] = v; }
  fft(re, im, true); for (let n = 1; n < N / 2; n++) re[n] *= 2; for (let n = N / 2 + 1; n < N; n++) re[n] = 0; im.fill(0); fft(re, im, false);
  d.phAt = f => { const x = f * N / fsx, k = Math.min(N / 2 - 1, Math.floor(x)), t = x - k; let a = im[k], b = im[k + 1]; while (b - a > Math.PI) b -= 2 * Math.PI; while (b - a < -Math.PI) b += 2 * Math.PI; return a + t * (b - a); };
  delete d._c;
}
// drop vs. 0° (dB) at angle th (degrees, 0…180): interpolated from the data, piston model beyond the last angle
function dirDb(d, f, th) {
  th = Math.min(Math.abs(th), 90); if (th < 1e-3) return 0;
  const j0 = d.angles.indexOf(0), ka = d.aFit ? 2 * Math.PI * f / 34300 * d.aFit : 0;
  const ms = d.angles.map((a, j) => ({ a, v: a === 0 ? 0 : (() => { const s = colAt(d.rows, r => r.spl[j], f), o = colAt(d.rows, r => r.spl[j0], f); return s == null || o == null ? null : s - o; })() })).filter(m => m.v != null).sort((x, y) => x.a - y.a);
  if (!DRV.view.meas || ms.length < 2) return d.aFit ? pistonDb(ka, th * Math.PI / 180) : 0;
  for (let i = 1; i < ms.length; i++) if (th <= ms[i].a) { const t = (th - ms[i - 1].a) / (ms[i].a - ms[i - 1].a); return ms[i - 1].v + t * (ms[i].v - ms[i - 1].v); }
  const last = ms[ms.length - 1]; return last.v + (d.aFit ? pistonDb(ka, th * Math.PI / 180) - pistonDb(ka, last.a * Math.PI / 180) : 0);
}
// ---- Sealed box: datasheet (infinite baffle) × H_box / H_IB ----
function boxInfo(d) {
  const t = d.ts || {}, b = d.box || {}; if (!(t.fs > 0 && t.qts > 0 && t.vas > 0 && b.vb > 0)) return null;
  const al = t.vas / b.vb, fc = t.fs * Math.sqrt(1 + al), qtc = t.qts * Math.sqrt(1 + al);
  const q2 = 1 / (2 * qtc * qtc) - 1, f3 = fc * Math.sqrt(q2 + Math.sqrt(q2 * q2 + 1));
  return { fc, qtc, f3, al, on: !!b.on };
}
function boxCorr(d, f) {
  const bi = boxInfo(d); if (!bi || !bi.on) return [1, 0];
  const w = 2 * Math.PI * f, hp = (w0, q) => { const dr = w0 * w0 - w * w, di = w * w0 / q; const den = dr * dr + di * di; return [(-w * w) * dr / den, -(-w * w) * di / den]; };
  return cdiv(hp(2 * Math.PI * bi.fc, bi.qtc), hp(2 * Math.PI * d.ts.fs, d.ts.qts));
}
function drvCplx(d, freqs, noBox) { // complex on-axis response (minimum phase), optionally in the box
  return freqs.map(f => { const a = Math.pow(10, d.onAt(Math.max(f, 1)) / 20), ph = d.phAt(f), h = [a * Math.cos(ph), a * Math.sin(ph)]; return noBox ? h : cmul(h, boxCorr(d, Math.max(f, 1))); });
}
function diCurve(d) { // directivity index, rotationally symmetric over the front hemisphere, relative to half space
  const raw = DF.map(f => { let s = 0, w = 0; for (let t = 0; t <= 90; t += 3) { const th = t * Math.PI / 180, g = Math.pow(10, Math.max(-40, dirDb(d, f, t)) / 10), sw = Math.sin(th) || 0.0005; s += g * sw; w += sw; } return s / w; });
  return DF.map((f, i) => { const w = DF.map((g, j) => [g, raw[j]]).filter(([g]) => g > f / 1.06 && g < f * 1.06); return -10 * Math.log10(w.reduce((a, b) => a + b[1], 0) / w.length); }); // 1/6-octave smoothing
}
function drvSave() { store.set('drivers', DRV.list.map(d => ({ name: d.name, angles: d.angles, rows: d.rows, assign: d.assign, ts: d.ts, box: d.box, spec: d.spec }))); }
function drvLoadStore() { (store.get('drivers', []) || []).forEach(o => { try { const d = Object.assign({ id: Math.random() }, o); prepDrv(d); DRV.list.push(d); } catch {} }); }

// ---------- System directivity ----------
function sysChannels(p) { return p.channels.map((ch, k) => ({ ch, k, d: DRV.list.find(x => x.assign && x.assign === ch.name) })).filter(x => x.d); }
function sysResp(p, plane, angDeg) { // summed response at listening distance and angle
  const g = geo(), B = baf(), D = g.dist, list = sysChannels(p), th = angDeg * Math.PI / 180;
  const P = plane === 'h' ? [B.w / 2 + D * Math.sin(th), g.ear, D * Math.cos(th)] : [B.w / 2, g.ear + D * Math.sin(th), D * Math.cos(th)];
  const ref = Math.min(...p.channels.map(ch => chLatency(p, ch)));
  return list.reduce((acc, { ch, d }) => {
    const key = p.index + ch.name + JSON.stringify([ch.gain, ch.delay, ch.invert, ch.mute, effBq(ch), ch.fir && ch.fir.key, ch.fir && ch.fir.src, p.apptype, p.eq, DRV.view.sysBox, d.ts, d.box]);
    if (!d._c || d._c.key !== key) { const dc = drvCplx(d, FREQS, !DRV.view.sysBox); d._c = { key, h: elecResp(p, ch, FREQS, ref, 0).map((e, i) => cmul(e, dc[i])) }; }
    const S0 = [bafCh(ch).x, geoCh(ch).h, -(geoCh(ch).d || 0) / 10], v = [P[0] - S0[0], P[1] - S0[1], P[2] - S0[2]], r = Math.hypot(...v), off = Math.acos(Math.max(-1, Math.min(1, v[2] / r))) * 180 / Math.PI;
    const bf = DRV.view.sysBaf && Math.abs(angDeg) < 89 ? baffleAt(ch, P, FREQS, 2) : null; // diffraction per listening point (edges resolved at 2 cm)
    return acc.map((a, i) => { const f = FREQS[i], k = 2 * Math.PI * f / 34300, amp = Math.pow(10, dirDb(d, f, off) / 20) * 100 / r, ph = -k * (r - D);
      let h = cmul(d._c.h[i], [amp * Math.cos(ph), amp * Math.sin(ph)]); if (bf) h = cmul(h, bf[i]); return [a[0] + h[0], a[1] + h[1]]; });
  }, FREQS.map(() => [0, 0]));
}

// ---------- Drawing ----------
function drvAxes(x, W, H, pad, f0, f1, top, bot, unit, stepDb) {
  const fx = f => pad.l + (W - pad.l - pad.r) * Math.log(f / f0) / Math.log(f1 / f0), yd = v => pad.t + (H - pad.t - pad.b) * (top - v) / (top - bot);
  x.font = '11px ui-monospace, Consolas, monospace'; x.textBaseline = 'middle';
  for (let dd = 10; dd <= 10000; dd *= 10) for (let k = 1; k < 10; k++) { const f = dd * k; if (f < f0 || f > f1) continue; x.strokeStyle = k === 1 ? '#2c3540' : '#1c232b'; x.beginPath(); x.moveTo(fx(f) + .5, pad.t); x.lineTo(fx(f) + .5, H - pad.b); x.stroke(); }
  x.fillStyle = '#7d8896'; x.textAlign = 'right';
  for (let v = Math.ceil(bot / stepDb) * stepDb; v <= top; v += stepDb) { const y = Math.round(yd(v)) + .5; x.strokeStyle = '#1c232b'; x.beginPath(); x.moveTo(pad.l, y); x.lineTo(W - pad.r, y); x.stroke(); x.fillText(v + unit, pad.l - 5, y); }
  x.textAlign = 'center'; for (const f of [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000]) if (f >= f0 && f <= f1) x.fillText(f >= 1000 ? f / 1000 + 'k' : f, fx(f), H - 9);
  return { fx, yd };
}
function cvPrep(id) { const c = $(id), dpr = window.devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight; if (c.width !== W * dpr || c.height !== H * dpr) { c.width = W * dpr; c.height = H * dpr; } const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H); return { x, W, H }; }
function drawDrvSpl(d) {
  const { x, W, H } = cvPrep('#dSpl'); if (!d) return;
  const j0 = d.angles.indexOf(0), mx = Math.max(...d.rows.map(r => r.spl[j0] ?? -1e9)), top = Math.ceil((mx + 4) / 5) * 5, bot = top - 50;
  const pad = { l: 46, r: DRV.view.z ? 46 : 12, t: 10, b: 22 }, { fx, yd } = drvAxes(x, W, H, pad, 20, 20000, top, bot, '', 5);
  const cols = ['#e9edf1', '#f0a33a', '#5aa9f0', '#c58af0', '#58c48b', '#f07a8a'];
  const order = d.angles.map((a, j) => ({ a, j })).sort((p, q) => p.a - q.a);
  order.forEach(({ a, j }, n) => { x.strokeStyle = cols[n % 6]; x.lineWidth = a === 0 ? 1.8 : 1.3; x.beginPath(); let pen = false;
    d.rows.forEach(r => { const v = r.spl[j]; if (v == null || r.f < 20) { pen = false; return; } const X = fx(r.f), Y = yd(v); pen ? x.lineTo(X, Y) : x.moveTo(X, Y); pen = true; }); x.stroke();
    if (a > 0 && d.aFit) { x.setLineDash([3, 3]); x.lineWidth = 1; x.beginPath(); DF.forEach((f, i) => { const v = d.onAt(f) + pistonDb(2 * Math.PI * f / 34300 * d.aFit, a * Math.PI / 180); i ? x.lineTo(fx(f), yd(v)) : x.moveTo(fx(f), yd(v)); }); x.stroke(); x.setLineDash([]); }
    x.fillStyle = cols[n % 6]; x.textAlign = 'left'; x.fillText(a + '°', pad.l + 6 + n * 38, pad.t + 8); });
  const bi = boxInfo(d); if (bi && bi.on) { x.strokeStyle = '#e9edf1'; x.lineWidth = 2; x.setLineDash([6, 3]); x.beginPath(); const hb = drvCplx(d, DF);
    DF.forEach((f, i) => { const Y = yd(20 * Math.log10(Math.hypot(...hb[i]))); i ? x.lineTo(fx(f), Y) : x.moveTo(fx(f), Y); }); x.stroke(); x.setLineDash([]);
    x.fillStyle = '#e9edf1'; x.textAlign = 'left'; x.fillText(_t('0° in box (fc {f} Hz, Qtc {q})', { f: fShow(roundF(bi.fc)), q: show(bi.qtc, 2) }), pad.l + 6, pad.t + 24); }
  if (DRV.view.z && d.rows.some(r => r.z != null)) {
    const zmax = Math.max(...d.rows.map(r => r.z || 0)), zt = Math.ceil(zmax / 10) * 10, yz = z => pad.t + (H - pad.t - pad.b) * (1 - z / zt);
    x.strokeStyle = '#7d8896'; x.lineWidth = 1; x.setLineDash([1, 2]); x.beginPath(); let pen = false;
    d.rows.forEach(r => { if (r.z == null || r.f < 20) { pen = false; return; } pen ? x.lineTo(fx(r.f), yz(r.z)) : x.moveTo(fx(r.f), yz(r.z)); pen = true; }); x.stroke(); x.setLineDash([]);
    x.fillStyle = '#7d8896'; x.textAlign = 'left'; for (let z = 0; z <= zt; z += zt / 5) x.fillText(Math.round(z) + ' Ω', W - pad.r + 4, yz(z));
  }
}
function drawIso(id, fn, angMin, angMax, f0, f1) { // fn(f, ang) → relative dB
  const { x, W, H } = cvPrep(id), pad = { l: 46, r: 12, t: 8, b: 22 }, iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const nx = 160, ny = Math.round((angMax - angMin) / 2.5) + 1, cw = iw / nx, ch = ih / (ny - 1);
  const fl = i => f0 * Math.pow(f1 / f0, (i + 0.5) / nx);
  for (let j = 0; j < ny; j++) { const a = angMax - j * 2.5; for (let i = 0; i < nx; i++) { x.fillStyle = isoCol(fn(fl(i), a)); x.fillRect(pad.l + i * cw, pad.t + (j - 0.5) * ch, cw + 0.6, ch + 0.6); } }
  x.clearRect(0, 0, W, pad.t); x.clearRect(0, H - pad.b, W, pad.b);
  const fx = f => pad.l + iw * Math.log(f / f0) / Math.log(f1 / f0), ya = a => pad.t + ih * (angMax - a) / (angMax - angMin);
  x.font = '11px ui-monospace, Consolas, monospace'; x.textBaseline = 'middle'; x.fillStyle = '#7d8896'; x.textAlign = 'right';
  for (let a = angMin; a <= angMax; a += 30) { x.fillText(a + '°', pad.l - 5, ya(a)); x.strokeStyle = 'rgba(0,0,0,.25)'; x.beginPath(); x.moveTo(pad.l, Math.round(ya(a)) + .5); x.lineTo(W - pad.r, Math.round(ya(a)) + .5); x.stroke(); }
  x.textAlign = 'center'; for (const f of [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000]) if (f >= f0 && f <= f1) { x.fillText(f >= 1000 ? f / 1000 + 'k' : f, fx(f), H - 9); x.strokeStyle = 'rgba(0,0,0,.25)'; x.beginPath(); x.moveTo(Math.round(fx(f)) + .5, pad.t); x.lineTo(Math.round(fx(f)) + .5, H - pad.b); x.stroke(); }
}
function drawDi(d) {
  const { x, W, H } = cvPrep('#dDi'); if (!d) return;
  const di = diCurve(d), pad = { l: 46, r: 12, t: 8, b: 22 }, { fx, yd } = drvAxes(x, W, H, pad, 20, 20000, 20, 0, ' dB', 4);
  x.strokeStyle = '#f0a33a'; x.lineWidth = 1.6; x.beginPath(); DF.forEach((f, i) => { const Y = yd(Math.min(20, di[i])); i ? x.lineTo(fx(f), Y) : x.moveTo(fx(f), Y); }); x.stroke();
}
function drawSys() {
  const box = $('#sysBox'); if (!box) return;
  const p = S.model && S.model.presets[S.pi], list = p ? sysChannels(p) : [];
  if (!p || !list.length) { box.querySelector('.sysmsg').innerHTML = !p ? _t('Load a config first to see system directivity (“Crossover” tab).') : _t('Assign drivers to the ways (pick “Way” on the left); the tool then uses the filters of preset {n} and the geometry.', { n: esc(p.index) }); cvPrep('#sIso'); cvPrep('#sCur'); return; }
  box.querySelector('.sysmsg').innerHTML = `Preset ${esc(p.index)} · ${DRV.view.sysBox ? _t('with box') : _t('without box')} · ${DRV.view.sysBaf ? _t('with baffle diffraction') : _t('infinite baffle')} · ${list.map(l => `<b style="color:${CH_COL[l.k % 6]}">${esc(l.ch.name)}</b> = ${esc(l.d.name)}`).join(' · ')} · ${_t('distance')} ${show(geo().dist, 0)} cm, ${DRV.plane === 'h' ? _t('horizontal') : _t('vertical (+ = up)')}`;
  const plane = DRV.plane, angs = []; for (let a = plane === 'h' ? 0 : -90; a <= 90; a += 2.5) angs.push(a);
  const db = h => 20 * Math.log10(Math.max(1e-12, Math.hypot(...h)));
  const on = sysResp(p, plane, 0).map(db), maps = {}; angs.forEach(a => maps[a] = sysResp(p, plane, a).map(db));
  const fi = f => Math.min(NF - 1, Math.max(0, Math.round((NF - 1) * Math.log(f / FMIN) / Math.log(FMAX / FMIN))));
  drawIso('#sIso', (f, a) => { const ak = Math.round(a / 2.5) * 2.5, m = maps[ak] || maps[angs.reduce((b, c) => Math.abs(c - a) < Math.abs(b - a) ? c : b)]; return m[fi(f)] - on[fi(f)]; }, plane === 'h' ? 0 : -90, 90, 50, 20000);
  // curves at 0/15/30/45/60° (vertical: ±)
  const { x, W, H } = cvPrep('#sCur'), mx = Math.max(...on.filter((_, i) => FREQS[i] >= 50 && FREQS[i] <= 20000)), top = Math.ceil((mx + 5) / 5) * 5;
  const pad = { l: 46, r: 12, t: 10, b: 22 }, { fx, yd } = drvAxes(x, W, H, pad, 50, 20000, top, top - 40, '', 5);
  const sel = plane === 'h' ? [0, 15, 30, 45, 60] : [0, 10, -10, 20, -20, 30, -30], cols = ['#e9edf1', '#f0a33a', '#58c48b', '#5aa9f0', '#c58af0', '#f07a8a', '#f2c94c'];
  sel.forEach((a, n) => { const r = maps[a]; if (!r) return; x.strokeStyle = cols[n % 7]; x.lineWidth = a === 0 ? 1.8 : 1.2; x.beginPath(); let st = false;
    FREQS.forEach((f, i) => { if (f < 50 || f > 20000) return; const X = fx(f), Y = yd(r[i]); st ? x.lineTo(X, Y) : x.moveTo(X, Y); st = true; }); x.stroke();
    x.fillStyle = cols[n % 7]; x.textAlign = 'left'; x.fillText((a > 0 && plane === 'v' ? '+' : '') + a + '°', pad.l + 6 + n * 40, pad.t + 8); });
}
function renderDrv() {
  const L = $('#drvList'); if (!L) return;
  const p = S.model && S.model.presets[S.pi];
  L.innerHTML = DRV.list.length ? DRV.list.map((d, n) => `<div class="dcard ${n === DRV.sel ? 'sel' : ''}" data-dn="${n}">
    <input class="name" data-dname="${n}" value="${esc(d.name)}" spellcheck="false">
    <div class="mono muted">${[...d.angles].sort((a, b) => a - b).map(a => a + '°').join(' / ')}${d.fs ? ` · ${_t('impedance peak')} ${fShow(roundF(d.fs))} Hz` : ''}${d.zmin ? ` · Zmin ${show(d.zmin.z, 1)} Ω` : ''}</div>
    <div class="mono muted">${d.aFit ? _t('piston a = {a} cm (Sd ≈ {s} cm²), ±{e} dB up to {f} Hz', { a: show(d.aFit, 1), s: Math.round(Math.PI * d.aFit * d.aFit), e: show(d.rms, 1), f: fShow(roundF(d.fPist)) }) : _t('0° only – directivity unknown')}</div>
    ${specHTML(d)}${tsHTML(d, n)}
    <div class="bar"><label class="field">${_t('Way')} <select data-dassign="${n}"><option value="">—</option>${p ? p.channels.map(ch => `<option ${d.assign === ch.name ? 'selected' : ''}>${esc(ch.name)}</option>`).join('') : d.assign ? `<option selected>${esc(d.assign)}</option>` : ''}</select></label>
      ${d.assign && p ? `<button class="sm" data-dmeas="${n}" title="${_t('Use the 0° curve (minimum phase) as a raw measurement for this way in the crossover graph')}">${_t('as measurement')}</button><button class="sm ghost" data-dsd="${n}" title="${_t('Copy Sd (datasheet, otherwise the piston fit) into the baffle simulation')}">${_t('Sd → baffle')}</button>` : ''}
      <button class="sm ghost" data-ddel="${n}">×</button></div></div>`).join('') : `<p class="muted">${_t('No driver data yet. Load or drop a CSV: columns <code>Frequency_Hz</code>, <code>SPL_0deg_dB</code>, more angles <code>SPL_30deg_dB</code> …, optionally <code>Impedance_Ohm</code>.')}</p>`;
  const d = DRV.list[DRV.sel];
  $('#drvTitle').textContent = d ? d.name : '–';
  drawDrvSpl(d); drawDi(d);
  if (d) drawIso('#dIso', (f, a) => dirDb(d, f, a), 0, 90, 20, 20000); else cvPrep('#dIso');
  drawSys();
}
function specHTML(d) {
  const s = d.spec || {}; if (!Object.keys(s).length) return '';
  const it = [['qms', 'Qms', 2, ''], ['qes', 'Qes', 2, ''], ['re', 'Re', 2, ' Ω'], ['le', 'Le', 2, ' mH'], ['bl', 'Bl', 1, ' Tm'], ['mms', 'Mms', 1, ' g'], ['sd', 'Sd', 0, ' cm²'], ['xmax', 'Xmax ±', 1, ' mm'], ['sens', '', 1, ' dB/2.83 V'], ['prms', '', 0, ' W RMS'], ['pmax', 'max', 0, ' W']]
    .filter(([k]) => s[k] != null).map(([k, l, p, u]) => `${l}${l && !l.endsWith('±') ? ' ' : ''}${show(s[k], p)}${u}`);
  return `<div class="mono muted spec" title="${_t("from the CSV's header lines")}">${it.join(' · ')}</div>`;
}
function tsHTML(d, n) {
  const t = d.ts || {}, b = d.box || {}, bi = boxInfo(d), inp = (k, v, ph, src) => `<input class="ts" data-dts="${n}" data-src="${src}" data-f="${k}" value="${v != null ? show(v, k === 'qts' ? 3 : 1) : ''}" placeholder="${ph}">`;
  return `<div class="tsrow"><span>T/S</span><label>fs ${inp('fs', t.fs, 'Hz', 'ts')}</label><label>Qts ${inp('qts', t.qts, '', 'ts')}</label><label>Vas ${inp('vas', t.vas, 'L', 'ts')}</label></div>
  <div class="tsrow"><span>${_t('Box')}</span><label class="lg"><input type="checkbox" data-dbox="${n}" ${b.on ? 'checked' : ''}>${_t('sealed')}</label><label>Vb ${inp('vb', b.vb, 'L', 'box')}</label></div>
  ${bi ? `<div class="mono ${bi.on ? '' : 'muted'}">fc ${fShow(roundF(bi.fc))} Hz · Qtc ${show(bi.qtc, 2)} · F3 ${fShow(roundF(bi.f3))} Hz</div>` : `<div class="muted" style="font-size:11px">${_t('Enter fs, Qts, Vas from the datasheet and Vb')}</div>`}`;
}
function showTab(t) {
  DRV.tab = t; $$('#mainTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  const isW = t === 'w'; $('#drv').hidden = isW;
  if (isW) { if (S.model) $('#app').hidden = false; else $('#empty').hidden = false; } else { $('#app').hidden = true; $('#empty').hidden = true; renderDrv(); }
  if (isW && S.model) renderAll();
}
function drvAdd(text, name) { const d = parseDrvCSV(text, name); DRV.list.push(d); DRV.sel = DRV.list.length - 1; drvSave(); renderDrv();
  const nk = Object.keys(d.spec || {}).length; toast(`${d.name}: ${_t('{n} points, angles {a}°', { n: d.rows.length, a: d.angles.join('/') })}${nk ? ', ' + _t('{n} datasheet values (fs {fs} Hz, Qts {q}, Vas {v} L)', { n: nk, fs: show(d.ts.fs, 1), q: show(d.ts.qts, 2), v: show(d.ts.vas, 0) }) : ''}`); }
function bindDrv() {
  drvLoadStore();
  $('#mainTabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) showTab(b.dataset.t); };
  $('#drvLoad').onclick = () => pickFile('.csv,.txt', (t, n) => { try { drvAdd(t, n); } catch (er) { toast(er.message, 1); } });
  const L = $('#drvList');
  L.addEventListener('click', e => { const t = e.target;
    if (t.dataset.ddel != null) { DRV.list.splice(+t.dataset.ddel, 1); DRV.sel = Math.max(0, Math.min(DRV.sel, DRV.list.length - 1)); drvSave(); renderDrv(); return; }
    if (t.dataset.dmeas != null) { const d = DRV.list[+t.dataset.dmeas], p = S.model.presets[S.pi], k = p.channels.findIndex(c => c.name === d.assign); if (k < 0) return;
      const hb = drvCplx(d, DF), rows = DF.map((f, i) => [f, 20 * Math.log10(Math.hypot(...hb[i])), Math.atan2(hb[i][1], hb[i][0]) * 180 / Math.PI]); const ph = unwrapDeg(rows.map(r => r[2])); rows.forEach((r, i) => r[2] = ph[i]);
      S.meas[p.index + '/' + p.channels[k].group] = { name: _t('Datasheet') + ' ' + d.name, kind: 'DB', rows, lf: rows.map(r => Math.log(r[0])), maxDb: Math.max(...rows.map(r => r[1])), phase: true, withFilt: false };
      toast(_t(boxInfo(d) && boxInfo(d).on ? '{d} as measurement for {w} (raw, minimum phase, in box) – shown in the “Crossover” tab' : '{d} as measurement for {w} (raw, minimum phase) – shown in the “Crossover” tab', { d: d.name, w: d.assign })); renderDrv(); return; }
    if (t.dataset.dsd != null) { const d = DRV.list[+t.dataset.dsd], sd = d.spec && d.spec.sd ? d.spec.sd : d.aFit ? Math.round(Math.PI * d.aFit * d.aFit) : null; if (!sd) return;
      const B = baf(); B.ch[d.assign] = Object.assign(B.ch[d.assign] || { x: B.w / 2, on: false }, { sd }); store.set('geo', geo()); toast(_t('Sd {s} cm² ({src}) applied to {w}', { s: sd, src: d.spec && d.spec.sd ? _t('datasheet') : _t('piston fit'), w: d.assign })); return; }
    const c = t.closest('[data-dn]'); if (c && !t.closest('input,select,button')) { DRV.sel = +c.dataset.dn; renderDrv(); } });
  L.addEventListener('change', e => { const t = e.target;
    if (t.dataset.dassign != null) { const d = DRV.list[+t.dataset.dassign]; DRV.list.forEach(o => { if (o !== d && o.assign === t.value && t.value) o.assign = ''; }); d.assign = t.value; drvSave(); renderDrv(); }
    if (t.dataset.dts != null) { const d = DRV.list[+t.dataset.dts], v = num(t.value), o = t.dataset.src === 'box' ? (d.box = d.box || {}) : (d.ts = d.ts || {}); o[t.dataset.f] = v > 0 ? v : null; delete d._c; drvSave(); renderDrv(); return; }
    if (t.dataset.dbox != null) { const d = DRV.list[+t.dataset.dbox]; d.box = d.box || {}; d.box.on = t.checked; delete d._c; drvSave(); renderDrv(); return; }
    if (t.dataset.dname != null) { DRV.list[+t.dataset.dname].name = t.value.trim() || DRV.list[+t.dataset.dname].name; drvSave(); renderDrv(); } });
  $('#dZ').onchange = e => { DRV.view.z = e.target.checked; renderDrv(); };
  $('#dModel').onchange = e => { DRV.view.meas = e.target.checked; DRV.list.forEach(d => delete d._c); renderDrv(); };
  $('#sBox').onchange = e => { DRV.view.sysBox = e.target.checked; drawSys(); };
  $('#sBaf').onchange = e => { DRV.view.sysBaf = e.target.checked; drawSys(); };
  $('#sPlane').onclick = e => { const b = e.target.closest('[data-pl]'); if (!b) return; DRV.plane = b.dataset.pl; $$('#sPlane button').forEach(x => x.classList.toggle('on', x === b)); drawSys(); };
  $('#drv').addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('resize', () => { if (DRV.tab === 'd') renderDrv(); });
  $('#isoLeg').innerHTML = ISO.slice(0, -1).map(([t, c]) => `<span><i style="background:${c}"></i>${t}</span>`).join('') + `<span><i style="background:${ISO[ISO.length - 1][1]}"></i>&lt; −24 dB</span>`;
}
document.addEventListener('DOMContentLoaded', () => { bindDrv(); });
