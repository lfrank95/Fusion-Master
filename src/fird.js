// ================= FIR: phase EQ and decomposition =================
// The phase EQ only rotates the phase of the generated FIR; magnitude is left alone. Each band is a phase curve:
//   peak            : a bump of "phase" degrees around f, width set by Q
//   low/high shelf  : phase heads towards "phase" degrees below/above f, transition width set by Q
const PEQ_T = { pk: 'Peak', ls: 'Low shelf', hs: 'High shelf', ap: 'Allpass' }, PEQ_MAX = 6; // labels go through _t()
function peqShape(b, f) { const x = f / b.f;
  if (b.t === 'pk') return 1 / (1 + Math.pow(b.q * (x - 1 / x), 2));
  if (b.t === 'ap') return Math.atan2(x / Math.max(0.05, b.q), 1 - x * x) / Math.PI; // 2nd-order allpass: 0 → 1 through f (phase = deg × this)
  const l = 1 / (1 + Math.pow(x, 2.8284 * b.q)); return b.t === 'ls' ? l : 1 - l; }
function peqPhase(bands, f, fs) { // radians; forced to 0 at DC and Nyquist so the FIR stays real
  let s = 0; for (const b of bands) if (b.on && b.deg) s += b.deg * Math.PI / 180 * peqShape(b, f);
  const ny = fs / 2, top = f > 0.45 * fs ? Math.max(0, Math.cos(Math.PI / 2 * Math.min(1, (f - 0.45 * fs) / (ny - 0.45 * fs)))) : 1;
  return s * (f * f / (f * f + 4)) * top;
}
const peqActive = ch => ch.fir && (ch.fir.peq || []).some(b => b.on && b.deg);
function peqApply(taps, bands, fs) { // → { taps, leak, dMag, dPh }
  const N = taps.length, NF = 32768, re = new Float64Array(NF), im = new Float64Array(NF);
  for (let i = 0; i < N; i++) re[i] = taps[i];
  fft(re, im, false);
  const wr = Float64Array.from(re), wi = Float64Array.from(im); // target
  for (let k = 0; k <= NF / 2; k++) { const ph = peqPhase(bands, k * fs / NF, fs), c = Math.cos(ph), s = Math.sin(ph), r = re[k] * c - im[k] * s, q = re[k] * s + im[k] * c;
    wr[k] = r; wi[k] = q; if (k > 0 && k < NF / 2) { wr[NF - k] = r; wi[NF - k] = -q; } }
  wi[0] = 0; wi[NF / 2] = 0;
  const tr = Float64Array.from(wr), ti = Float64Array.from(wi); fft(tr, ti, true);
  let tot = 0, out = 0; for (let i = 0; i < NF; i++) { const v = tr[i] * tr[i]; tot += v; if (i >= N) out += v; }
  const T = 48, res = new Array(N);
  for (let i = 0; i < N; i++) { const w = i < T ? 0.5 * (1 - Math.cos(Math.PI * i / T)) : i > N - 1 - T ? 0.5 * (1 - Math.cos(Math.PI * (N - 1 - i) / T)) : 1; res[i] = tr[i] * w; }
  // achieved vs. target
  const ar = new Float64Array(NF), ai = new Float64Array(NF); for (let i = 0; i < N; i++) ar[i] = res[i]; fft(ar, ai, false);
  let mx = 0; for (let k = 1; k < NF / 2; k++) mx = Math.max(mx, Math.hypot(wr[k], wi[k]));
  let dMag = 0, dPh = 0;
  for (let k = 1; k < NF / 2; k++) { const f = k * fs / NF; if (f < 20 || f > 20000) continue; const m = Math.hypot(wr[k], wi[k]); if (m < mx * 0.03) continue;
    const a = Math.hypot(ar[k], ai[k]); dMag = Math.max(dMag, Math.abs(20 * Math.log10(Math.max(a, 1e-12) / m)));
    let d = Math.atan2(ai[k] * wr[k] - ar[k] * wi[k], ar[k] * wr[k] + ai[k] * wi[k]) * 180 / Math.PI; dPh = Math.max(dPh, Math.abs(d)); }
  return { taps: res, leak: tot ? out / tot : 0, dMag, dPh };
}

// ---------- Decomposing a FIR ----------
const DEC_ALIGN = ['LR12', 'BW12', 'LR24', 'BW24', 'LR48', 'BW48'];
function decSpectrum(c, fs) { // magnitude (dB) and phase on a log grid, plus the bulk delay D (samples)
  const NF = 32768, re = new Float64Array(NF), im = new Float64Array(NF); for (let i = 0; i < c.length; i++) re[i] = c[i]; fft(re, im, false);
  const H = NF / 2, mag = new Float64Array(H + 1), ph = new Float64Array(H + 1);
  for (let k = 0; k <= H; k++) { mag[k] = Math.hypot(re[k], im[k]); ph[k] = Math.atan2(im[k], re[k]); }
  for (let k = 1; k <= H; k++) { let d = ph[k] - ph[k - 1]; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; ph[k] = ph[k - 1] + d; }
  let mx = 0; for (let k = 1; k <= H; k++) mx = Math.max(mx, mag[k]);
  // bulk delay: weighted straight-line fit through the phase (200 Hz … 5 kHz)
  let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let k = 1; k <= H; k++) { const f = k * fs / NF; if (f < 200 || f > 5000 || mag[k] < mx * 0.1) continue; const w = mag[k], om = 2 * Math.PI * k / NF;
    sw += w; sx += w * om; sy += w * ph[k]; sxx += w * om * om; sxy += w * om * ph[k]; }
  const slope = sw ? (sw * sxy - sx * sy) / (sw * sxx - sx * sx) : -c.length / 2, D = -slope;
  const fmax = Math.min(24000, 0.45 * fs), G = Array.from({ length: 300 }, (_, i) => 10 * Math.pow(fmax / 10, i / 299));
  const at = (arr, f) => { const x = f * NF / fs, k = Math.min(H - 1, Math.floor(x)), t = x - k; return arr[k] * (1 - t) + arr[k + 1] * t; };
  const T = G.map(f => 20 * Math.log10(Math.max(at(mag, f), mx * 1e-6)));
  let X = G.map(f => (at(ph, f) + 2 * Math.PI * f / fs * D) * 180 / Math.PI); // phase with the bulk delay removed
  return { G, T, X, D, mx: 20 * Math.log10(mx) };
}
function decRefine(x, st, minSt, fn, maxIt) { let e = fn(x);
  for (let it = 0; it < (maxIt || 60); it++) { let imp = false;
    for (let j = 0; j < x.length; j++) for (const s of [1, -1]) { const t = x.slice(); t[j] += s * st[j]; const et = fn(t); if (et < e) { e = et; x = t; imp = true; } }
    if (!imp) { st = st.map(v => v / 2); if (st.every((v, j) => v < minSt[j])) break; } }
  return { x, e }; }
const isXOt = t => t === 'xoHP' || t === 'xoLP';
// filter list ↔ parameter vector (log f, gain, log Q)
const decPack = L => L.flatMap(b => isXOt(b.type) ? [Math.log10(b.f)] : [Math.log10(b.f), b.gain, Math.log10(b.q)]);
const decUnpack = (L, x) => { let j = 0; return L.map(b => isXOt(b.type) ? Object.assign({}, b, { f: Math.pow(10, x[j++]) }) : Object.assign({}, b, { f: Math.pow(10, x[j++]), gain: x[j++], q: Math.pow(10, x[j++]) })); };
const decSteps = (L, s) => L.flatMap(b => isXOt(b.type) ? [0.05 * s] : [0.05 * s, 0.3 * s, 0.08 * s]);
const decMin = L => L.flatMap(b => isXOt(b.type) ? [0.0005] : [0.0005, 0.01, 0.002]);
const decOk = b => b.f >= 10 && b.f <= 24000 && (isXOt(b.type) || (b.q >= 0.2 && b.q <= 16 && Math.abs(b.gain) <= 24));
function firDecompose(c, fs) {
  const A = decSpectrum(c, fs), { G, T } = A, n = G.length, top = Math.max(...T);
  const inBand = G.map(f => f >= 20 && f <= 20000);
  const pass = T.map((t, i) => inBand[i] && t > top - 15);
  const mid = T.filter((t, i) => pass[i] && G[i] >= 100 && G[i] <= 5000), ref = (mid.length ? mid : T.filter((t, i) => pass[i])).slice().sort((a, b) => a - b);
  const g0 = ref.length ? ref[ref.length >> 1] : 0;
  const R = T.map(t => t - g0), clip = v => Math.max(v, -40);
  const W = G.map((f, i) => inBand[i] ? 1 : 0.15);
  const cache = new Map(), dbH = h => 20 * Math.log10(Math.max(1e-9, Math.hypot(h[0], h[1])));
  const respOf = b => { const key = b.type + '|' + b.f + '|' + b.gain + '|' + b.q + '|' + b.align; let r = cache.get(key); if (r) return r;
    r = new Float64Array(n);
    const parts = isXOt(b.type) ? XO[b.align].map(q => ({ type: b.type === 'xoHP' ? 'ftHighPass2' : 'ftLowPass2', f: b.f, q, gain: 0 })) : [{ type: b.type, f: b.f, gain: b.gain, q: b.q }];
    for (const pt of parts) { const d = DSP.design(pt, fs); for (let i = 0; i < n; i++) r[i] += dbH(DSP.biquadH(d.b, d.a, G[i], fs)); }
    if (cache.size > 40000) cache.clear(); cache.set(key, r); return r; };
  const modelOf = L => { const M = new Float64Array(n); for (const b of L) { const r = respOf(b); for (let i = 0; i < n; i++) M[i] += r[i]; } return M; };
  const errAll = L => { if (!L.every(decOk)) return 1e30; const M = modelOf(L); let e = 0; for (let i = 0; i < n; i++) { const d = clip(R[i]) - clip(M[i]); e += W[i] * d * d; } return e; };
  const xoOnly = L => modelOf(L.filter(b => isXOt(b.type)));
  const fitMask = L => { const X = xoOnly(L); return G.map((f, i) => inBand[i] && X[i] > -25 && R[i] > -35); };
  const maxDev = L => { const M = modelOf(L), m = fitMask(L); let d = 0; for (let i = 0; i < n; i++) if (m[i]) d = Math.max(d, Math.abs(R[i] - M[i])); return d; };
  const joint = (L, s, it) => { const r = decRefine(decPack(L), decSteps(L, s), decMin(L), x => errAll(decUnpack(L, x)), it); return decUnpack(L, r.x); };
  const avg = (lo, hi) => { const v = R.filter((_, i) => G[i] >= lo && G[i] <= hi); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; };
  let L = [];
  // crossovers: fit on the slope (where the FIR is already rolling off)
  const fitXO = (type, lo, hi) => { let best = null;
    const wX = G.map((f, i) => W[i] * (R[i] < -3 ? 1 : 0.15));
    for (const al of DEC_ALIGN) { const r = decRefine([Math.log10(Math.sqrt(lo * hi))], [0.4], [0.001], x => { const f = Math.pow(10, x[0]); if (f < lo || f > hi) return 1e30;
        const M = modelOf(L.concat([{ type, align: al, f }])); let e = 0; for (let i = 0; i < n; i++) { const d = clip(R[i]) - clip(M[i]); e += wX[i] * d * d; } return e; });
      if (!best || r.e < best.e) best = { e: r.e, b: { type, align: al, f: Math.pow(10, r.x[0]) } }; }
    return best; };
  if (avg(10, 25) < -10) { const e0 = errAll(L), b = fitXO('xoHP', 12, 8000); if (b && errAll(L.concat([b.b])) < e0 * 0.7) L.push(b.b); }
  if (avg(15000, 22000) < -10) { const e0 = errAll(L), b = fitXO('xoLP', 100, 22000); if (b && errAll(L.concat([b.b])) < e0 * 0.7) L.push(b.b); }
  if (L.length) L = joint(L, 1, 40);
  // EQs, one at a time
  for (let it = 0; it < 12; it++) {
    const M = modelOf(L), m = fitMask(L); let bi = -1, bv = 0; for (let i = 0; i < n; i++) if (m[i]) { const d = R[i] - M[i]; if (Math.abs(d) > Math.abs(bv)) { bv = d; bi = i; } }
    if (bi < 0 || Math.abs(bv) < 0.25) break;
    const idx = m.map((v, i) => v ? i : -1).filter(i => i >= 0), edgeLo = bi <= idx[Math.floor(idx.length * 0.1)], edgeHi = bi >= idx[Math.ceil(idx.length * 0.9) - 1];
    const cands = [{ type: 'ftBoostCut', f: G[bi], gain: bv, q: 1.4 }, { type: 'ftBoostCut', f: G[bi], gain: bv, q: 0.5 }];
    if (edgeLo || bi < idx[Math.floor(idx.length * 0.3)]) cands.push({ type: 'ftLowShelf', f: G[bi] * 1.5, gain: bv, q: 0.7 });
    if (edgeHi || bi > idx[Math.ceil(idx.length * 0.7) - 1]) cands.push({ type: 'ftHighShelf', f: G[bi] / 1.5, gain: bv, q: 0.7 });
    const before = errAll(L); let best = null;
    for (const cd of cands) { const r = decRefine([Math.log10(cd.f), cd.gain, Math.log10(cd.q)], [0.1, 1, 0.2], [0.001, 0.02, 0.005], x => errAll(L.concat([{ type: cd.type, f: Math.pow(10, x[0]), gain: x[1], q: Math.pow(10, x[2]) }])));
      if (!best || r.e < best.e) best = { e: r.e, b: { type: cd.type, f: Math.pow(10, r.x[0]), gain: r.x[1], q: Math.pow(10, r.x[2]) } }; }
    if (!best || best.e > before * 0.95) break;
    L.push(best.b); L = joint(L, 0.5, 8);
  }
  L = joint(L, 0.5, 40);
  // check the crossover family (LR ↔ BW of the same order)
  const alt = { LR12: 'BW12', BW12: 'LR12', LR24: 'BW24', BW24: 'LR24', LR48: 'BW48', BW48: 'LR48' };
  L.forEach((b, j) => { if (!isXOt(b.type)) return; const L2 = L.slice(); L2[j] = Object.assign({}, b, { align: alt[b.align] }); const J = joint(L2, 0.5, 30); if (errAll(J) < errAll(L) * 0.9) L = J; });
  // drop what isn't needed (smallest first) as long as accuracy holds
  const target = Math.max(0.3, maxDev(L) * 1.15);
  const order = L.map((b, j) => ({ b, j })).filter(o => !isXOt(o.b.type)).sort((a, b) => Math.abs(a.b.gain) - Math.abs(b.b.gain)).map(o => o.b);
  for (const b of order) { const i = L.indexOf(b); if (i < 0) continue; const L2 = L.slice(); L2.splice(i, 1); const J = joint(L2, 0.3, 15); if (maxDev(J) <= target) L = J; }
  const rnd = (v, d) => Math.round(v * Math.pow(10, d)) / Math.pow(10, d), rf = f => f >= 1000 ? rnd(f, 0) : f >= 100 ? rnd(f, 1) : rnd(f, 2);
  L = L.map(b => isXOt(b.type) ? Object.assign({}, b, { f: rf(b.f) }) : Object.assign({}, b, { f: rf(b.f), gain: rnd(b.gain, 2), q: rnd(b.q, 3) }));
  const dMag = maxDev(L);
  // phase vs. linear phase: fit polarity, residual delay (linear in f) and phase EQ bands together
  const wPh = G.map((f, i) => inBand[i] && T[i] > top - 25 && f >= 30 && f <= 15000);
  let X = A.X.slice(); const pm = X.filter((_, i) => wPh[i]).sort((a, b) => a - b), med = pm.length ? pm[pm.length >> 1] : 0;
  const turns = Math.round(med / 360); X = X.map(v => v - turns * 360); let inv = false;
  const med2 = med - turns * 360; if (Math.abs(med2) > 90) { inv = true; X = X.map(v => v - (med2 > 0 ? 180 : -180)); }
  const phM = (B, a) => G.map(f => a * f / 1000 + B.reduce((s, b) => s + b.deg * peqShape(b, f), 0));
  const errP = (B, a) => { if (!B.every(b => b.f >= 15 && b.f <= 20000 && b.q >= 0.2 && b.q <= 10 && Math.abs(b.deg) <= 720)) return 1e30; const M = phM(B, a); let e = 0; for (let i = 0; i < n; i++) if (wPh[i]) { const d = X[i] - M[i]; e += d * d; } return e; };
  const devP = (B, a) => { const M = phM(B, a); let d = 0; for (let i = 0; i < n; i++) if (wPh[i]) d = Math.max(d, Math.abs(X[i] - M[i])); return d; };
  let a = decRefine([0], [10], [0.01], x => errP([], x[0])).x[0];
  const bands = [];
  const packB = (B, a) => [a].concat(B.flatMap(b => [Math.log10(b.f), b.deg, Math.log10(b.q)])), unB = (B, x) => B.map((b, j) => Object.assign({}, b, { f: Math.pow(10, x[1 + 3 * j]), deg: x[2 + 3 * j], q: Math.pow(10, x[3 + 3 * j]) }));
  const jointP = (B, a, it) => { const st = [2].concat(B.flatMap(() => [0.05, 5, 0.08])), mn = [0.005].concat(B.flatMap(() => [0.0005, 0.05, 0.002]));
    const r = decRefine(packB(B, a), st, mn, x => errP(unB(B, x), x[0]), it); return { B: unB(B, r.x), a: r.x[0] }; };
  const maxX = devP([], a);
  if (maxX > 6) {
    for (let it = 0; it < PEQ_MAX; it++) { const M = phM(bands, a); let bi = -1, bv = 0; for (let i = 0; i < n; i++) if (wPh[i]) { const d = X[i] - M[i]; if (Math.abs(d) > Math.abs(bv)) { bv = d; bi = i; } }
      if (bi < 0 || Math.abs(bv) < 3) break; const before = errP(bands, a); let best = null;
      for (const t of ['pk', 'ls', 'hs']) for (const q0 of [0.7, 2]) { const B0 = bands.concat([{ on: true, t, f: G[bi], deg: bv, q: q0 }]); const r = jointP(B0, a, 25);
        const e = errP(r.B, r.a); if (!best || e < best.e) best = { e, r }; }
      if (!best || best.e > before * 0.8) break; bands.splice(0, bands.length, ...best.r.B); a = best.r.a; }
    if (bands.length) { const r = jointP(bands, a, 60); bands.splice(0, bands.length, ...r.B); a = r.a; }
    bands.forEach(b => { b.f = rf(b.f); b.deg = rnd(b.deg, 1); b.q = rnd(b.q, 3); });
  }
  const D = A.D - a / 1000 * fs / 360; // residual delay from the phase slope
  return { g0: rnd(g0, 2), D, xo: L.filter(b => isXOt(b.type)), eqs: L.filter(b => !isXOt(b.type)), bands, inv, maxX, dMag, hasPhase: maxX > 6, phDev: devP(bands, a) };
}
// ---------- Editor glue ----------
function decBuild(p, ch, R) {
  const cl = JSON.parse(JSON.stringify(ch)); let off = 0;
  cl.bq.forEach(b => { if (b.lin) { b.lin = false; off++; } });
  const add = [];
  R.xo.forEach(x => { add.push({ ...newRow(), enabled: true, lin: true, dec: true, known: true, type: x.type, f: x.f, q: 0.707, gain: 0, align: x.align });
    for (let j = 1; j < XO[x.align].length; j++) add.push({ ...newRow(), type: 'xoChild', dec: true }); });
  R.eqs.forEach(e => add.push({ ...newRow(), enabled: true, lin: true, dec: true, known: true, type: e.type, f: e.f, gain: e.gain, q: e.q }));
  cl.bq = cl.bq.concat(add);
  const N = ch.fir.maxtaps || 1500, dUs = (R.D - (N >> 1)) * 1e6 / S.fs, nd = Math.round(ch.delay + dUs);
  cl.fir = Object.assign({}, cl.fir, { src: 'gen', meth: 'opt', peq: R.bands.map(b => Object.assign({}, b)),
    orig: { key: 'orig:' + p.index + '/' + ch.group, file: ch.fir.file, n: ch.fir.n, gain: ch.gain, delay: ch.delay, invert: !!ch.invert } });
  cl.gain = Math.round((ch.gain + R.g0) * 100) / 100; if (R.inv) cl.invert = !cl.invert;
  cl.delay = Math.max(0, nd);
  return { cl, off, clip: nd < 0 ? -nd : 0 };
}
function decCheck(p, orig, cl, R) { // rebuild vs. original: magnitude and phase (delay removed) across the audio band
  const g = genFir(p, cl), A = decSpectrum(orig, S.fs), B = decSpectrum(g.c, S.fs), top = Math.max(...A.T);
  const turnsA = v => v; let dB = 0, dDeg = 0, k = Math.pow(10, R.g0 / 20);
  const ph = A.X.map((v, i) => v - B.X[i] - (R.inv ? 180 : 0));
  const use = A.G.map((f, i) => f >= 20 && f <= 20000 && A.T[i] > top - 20);
  const pv = ph.filter((_, i) => use[i]).sort((a, b) => a - b), med = pv.length ? pv[pv.length >> 1] : 0, sh = Math.round(med / 360) * 360;
  A.G.forEach((f, i) => { if (!use[i]) return; dB = Math.max(dB, Math.abs(A.T[i] - (B.T[i] + R.g0))); let d = ph[i] - sh; d = ((d + 180) % 360 + 360) % 360 - 180; dDeg = Math.max(dDeg, Math.abs(d)); });
  return { dB, dDeg };
}
function decAct(b, p, ch, k) {
  const a = b.dataset.act;
  if (a === 'firDec') { const c = S.firData[ch.fir.key] || []; if (!c.length || !c.some(v => Math.abs(v) > 1e-12)) { toast(_t('The FIR is empty (all coefficients are 0) – nothing to decompose'), 1); return true; }
    toast(_t('Decomposing FIR …')); setTimeout(() => { try { const R = firDecompose(c, S.fs), B = decBuild(p, ch, R), chk = decCheck(p, c, B.cl, R);
      S.dec = { pi: S.pi, k, R, clone: B.cl, off: B.off, clip: B.clip, chk, file: ch.fir.file }; renderAll(); } catch (e) { console.error(e); toast(_t('Decompose:') + ' ' + e.message, 1); } }, 30); return true; }
  if (a === 'decNo') { S.dec = null; renderAll(); return true; }
  if (a === 'decOk') { const D = S.dec; if (!D || D.k !== k) return true;
    S.firData[D.clone.fir.orig.key] = (S.firData[ch.fir.key] || []).slice();
    Object.keys(ch).forEach(key => delete ch[key]); Object.assign(ch, JSON.parse(JSON.stringify(D.clone)));
    S.dec = null; commit(); renderAll(); toast(_t('FIR decomposed: {n} filters', { n: D.R.xo.length + D.R.eqs.length }) + (D.R.bands.length ? ' + ' + _t('{n} phase EQ bands', { n: D.R.bands.length }) : '') + ' – ' + _t('the original stays available via “↺ Original”')); return true; }
  if (a === 'firOrig') { const o = ch.fir.orig; if (!o || !S.firData[o.key]) return true;
    if (!confirm(_t('Go back to the original FIR file “{f}”? The filters in the FIR tab will be removed.', { f: o.file }))) return true;
    ch.bq.forEach((b, i) => { if (b.dec || b.lin || (b.type === 'xoChild' && i > 0 && ch.bq.slice(0, i).reverse().find(x => x.type !== 'xoChild').lin)) b._rm = 1; }); ch.bq.forEach(b => { if (b._rm) { Object.assign(b, UNITY(), { lin: false, dec: false }); delete b._rm; } });
    Object.assign(ch.fir, { src: 'file', key: o.key, file: o.file, n: o.n, loaded: true, enabled: true }); ch.gain = o.gain; ch.delay = o.delay; ch.invert = o.invert; delete ch.fir.orig;
    commit(); renderAll(); return true; }
  if (a === 'peqAdd') { const L = ch.fir.peq = ch.fir.peq || []; if (L.length >= PEQ_MAX) return true; L.push({ on: true, t: 'pk', f: 1000, q: 1, deg: 0 }); commit(); renderAll(); return true; }
  if (a === 'peqDel') { (ch.fir.peq || []).splice(+b.dataset.pq, 1); commit(); renderAll(); return true; }
  return false;
}
function peqField(k, i, key, v) {
  const ch = S.model.presets[S.pi].channels[k], b = (ch.fir.peq || [])[i]; if (!b) return;
  if (key === 'on') b.on = !!v; else if (key === 't') { b.t = PEQ_T[v] ? v : 'pk'; if (b.t === 'ap' && Math.abs(b.deg) < 180) b.deg = -360; }
  else { const x = num(v); if (!isFinite(x)) { renderAll(); return; }
    if (key === 'f') b.f = Math.max(10, Math.min(20000, x)); if (key === 'q') b.q = Math.max(0.1, Math.min(20, x)); if (key === 'deg') b.deg = Math.max(-720, Math.min(720, x)); }
  commit(); renderAll();
}
const fmtFilt = x => x.type === 'xoHP' || x.type === 'xoLP' ? `${x.type === 'xoHP' ? _t('High-pass') : _t('Low-pass')} ${x.align} ${fShow(x.f)} Hz` : `${_t(TYPE_LABEL[x.type])} ${fShow(x.f)} Hz ${x.gain >= 0 ? '+' : ''}${show(x.gain, 1)} dB Q ${show(x.q, 2)}`;
function decHTML(p, ch, k) {
  const D = S.dec; if (!D || D.pi !== S.pi || D.k !== k) return '';
  const R = D.R, n = R.xo.length + R.eqs.length;
  const fine = D.chk.dB <= 0.5 && D.chk.dDeg <= 10;
  return `<div class="dec">
    <div class="dh"><b>${_t('Decomposition of {f}', { f: esc((D.file || 'FIR').split(/[\\/]/).pop()) })}</b><span class="muted">${_t('dashed yellow in the graph: the rebuild')}</span></div>
    <ul>${R.xo.concat(R.eqs).map(x => `<li>${fmtFilt(x)}</li>`).join('') || `<li class="muted">${_t('no filters found (flat)')}</li>`}
      ${R.bands.map(b => `<li class="pq">${_t('Phase EQ')}: ${_t(PEQ_T[b.t])} ${fShow(b.f)} Hz ${b.deg >= 0 ? '+' : ''}${show(b.deg, 0)}° Q ${show(b.q, 2)}</li>`).join('')}</ul>
    <p>${_t('Level')} ${R.g0 >= 0 ? '+' : ''}${show(R.g0, 1)} dB → ${_t('channel gain')}${R.inv ? ' · ' + _t('polarity inverted') : ''} · ${_t('bulk delay')} ${show(R.D, 0)} smp → Delay ${show(D.clone.delay / 1000, 3)} ms${D.clip ? ` <span class="warn">(${_t('{t} ms too early – clamped to 0', { t: show(D.clip / 1000, 3) })})</span>` : ''}</p>
    <p class="${fine ? 'ok' : 'warn'}">${_t('The rebuild matches the original within ±{a} dB and ±{b}° (20 Hz–20 kHz, where the FIR has level)', { a: show(D.chk.dB, 2), b: show(D.chk.dDeg, 0) })}${R.hasPhase && !R.bands.length ? ' · ' + _t('phase part not rebuilt') : ''}${fine ? '' : ' – ' + _t('check the deviations before applying')}.</p>
    ${D.off ? `<p class="muted">${_t('{n} filters marked “FIR” so far move to the IIR tab.', { n: D.off })}</p>` : ''}
    <div class="db"><button class="sm pri" data-act="decOk">${_t('Apply')} (${n} ${_t('filters')}${R.bands.length ? ' + ' + R.bands.length + ' ' + _t('phase EQ') : ''})</button><button class="sm" data-act="decNo">${_t('Discard')}</button></div></div>`;
}
function peqHTML(p, ch) {
  if (p.apptype !== '1' || !ch.fir) return '';
  if (ch.fir.src !== 'gen') return `<div class="peq"><div class="ph"><b>${_t('Phase EQ')}</b><span class="muted">${_t('only for generated FIRs – “decompose” a file FIR first or switch it to “generated”')}</span></div></div>`;
  const L = ch.fir.peq || [], g = genFir(p, ch), I = g.peq;
  const info = I ? (I.leak > 0.01 || I.dPh > 5 || I.dMag > 0.5 ? `<span class="warn" title="${_t('Energy left outside the 1500 taps: {p} %', { p: show(I.leak * 100, 1) })}">⚠ ${_t("doesn't quite fit into 1500 taps (±{a}° · ±{b} dB) – use gentler bands or move them higher", { a: show(I.dPh, 0), b: show(I.dMag, 2) })}</span>` : `<span class="ok">${_t('hits the target ±{a}° · magnitude ±{b} dB', { a: show(I.dPh, 1), b: show(I.dMag, 2) })}</span>`) : '';
  return `<div class="peq"><div class="ph"><b>${_t('Phase EQ')}</b><span class="muted">${_t('rotates phase only – magnitude stays the same')}</span><span class="sp"></span>${info}<button class="sm" data-act="peqAdd" ${L.length >= PEQ_MAX ? 'disabled' : ''}>+ Band</button></div>
    ${L.length ? `<table class="bq pq"><thead><tr><th></th><th>${_t('Type')}</th><th>f / Hz</th><th>Q</th><th>${_t('Phase')}</th><th></th></tr></thead><tbody>${L.map((b, i) => `<tr class="${b.on ? '' : 'off'}">
      <td><input type="checkbox" data-pq="${i}" data-pk="on" ${b.on ? 'checked' : ''} aria-label="${_t('Band {n} on', { n: i + 1 })}"></td>
      <td><select data-pq="${i}" data-pk="t">${Object.entries(PEQ_T).map(([t, l]) => `<option value="${t}" ${t === b.t ? 'selected' : ''}>${_t(l)}</option>`).join('')}</select></td>
      <td><input class="n" data-pq="${i}" data-pk="f" value="${fShow(b.f)}"></td><td><input class="n" data-pq="${i}" data-pk="q" value="${show(b.q, 2)}"></td>
      <td><span class="fl"><input class="n" data-pq="${i}" data-pk="deg" value="${show(b.deg, 1)}"> °</span></td>
      <td><button class="sm ghost" data-act="peqDel" data-pq="${i}" aria-label="${_t('Delete band {n}', { n: i + 1 })}">×</button></td></tr>`).join('')}</tbody></table>` : `<p class="muted">${_t('Up to 6 bands: a peak rotates the phase around f, low/high shelves below or above it. Positive degrees = phase lead. Turn on “Phase” above to see it.')}</p>`}</div>`;
}

// ---------- FPE tag in the FIR file name: recognise it and make the FIR editable again ----------
// Name: FPE_<channel>_<sig>.txt – the 8-hex signature maps to exactly one filter set, which we remember (browser + project).
// On a hit the exact filters come back; otherwise the FIR is decomposed automatically.
// (The FPE_ prefix and the FPE1 data block keep their names so files and amps from earlier versions still work.)
const firLib = (() => { try { return JSON.parse(localStorage.getItem('fpe.firLib') || '{}'); } catch (e) { return {}; } })();
let firLibT = null;
function firLibSave() { clearTimeout(firLibT); firLibT = setTimeout(() => { try { const k = Object.keys(firLib); if (k.length > 400) k.slice(0, k.length - 400).forEach(x => delete firLib[x]); localStorage.setItem('fpe.firLib', JSON.stringify(firLib)); } catch (e) {} }, 500); }
function firSpec(p, ch) { const E = effBq(ch), lin = [];
  ch.bq.forEach((b, i) => { if (b.type === 'xoChild' || !linActive(p, ch, E[i])) return;
    lin.push(Object.fromEntries(Object.entries({ type: b.type, f: b.f, q: b.q, gain: b.gain, align: b.align, qs: b.qs, fp: b.fp, qp: b.qp }).filter(([k, v]) => v !== undefined))); });
  return { lin, peq: (ch.fir.peq || []).filter(b => b.on && b.deg), meth: ch.fir.meth || 'tukey', taper: ch.fir.taper, beta: ch.fir.meth === 'kaiser' ? ch.fir.beta || 8 : undefined, N: ch.fir.maxtaps || 1500 }; }
function firSig(sp) { const s = JSON.stringify(sp); let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(16).padStart(8, '0'); }
function firGenName(p, ch) { const sp = firSpec(p, ch), sig = firSig(sp); if (!firLib['h' + sig]) { firLib['h' + sig] = sp; firLibSave(); }
  return 'FPE_' + String(ch.name || 'way').replace(/[^\w.-]+/g, '_').slice(0, 12) + '_' + sig + '.txt'; }
const FPE_RX = /^FPE_(.*?)(?:_([0-9a-f]{8}))?(?:_\d{3})?(?: ?\(\d+\))?\.txt$/i;
const isFpeName = n => FPE_RX.test(String(n || '').split(/[\\/]/).pop());
function specBuild(p, ch, sp) { const cl = JSON.parse(JSON.stringify(ch));
  cl.bq.forEach(b => { if (b.lin) b.lin = false; });
  sp.lin.forEach(L => { const isX = isXOt(L.type), k = isX ? (L.qs || XO[L.align] || [0]).length : 1;
    cl.bq.push({ ...newRow(), enabled: true, lin: true, dec: true, known: true, ...L });
    for (let j = 1; j < k; j++) cl.bq.push({ ...newRow(), type: 'xoChild', dec: true }); });
  cl.fir = Object.assign({}, cl.fir, { src: 'gen', meth: sp.meth, taper: sp.taper, beta: sp.beta, peq: (sp.peq || []).map(b => Object.assign({}, b)),
    orig: { key: 'orig:' + p.index + '/' + ch.group, file: ch.fir.file, n: ch.fir.n, gain: ch.gain, delay: ch.delay, invert: !!ch.invert } });
  return cl; }
function tapsClose(a, b) { if (!a || !b || a.length !== b.length) return false; let m = 0, d = 0; for (let i = 0; i < a.length; i++) { m = Math.max(m, Math.abs(b[i])); d = Math.max(d, Math.abs(a[i] - b[i])); } return d <= m * 1e-5 + 3e-7; }
function firAutoDecode(p, ch) { // → description of what happened, or null
  if (!ch.fir || p.apptype !== '1' || ch.fir.src !== 'file' || !ch.fir.loaded) return null;
  const nm = String(ch.fir.file || '').split(/[\\/]/).pop(), m = nm.match(FPE_RX) || (ch.fir._spec ? [] : null); if (!m) return null;
  const c = S.firData[ch.fir.key]; if (!c || !c.length || !c.some(v => Math.abs(v) > 1e-12)) return null; // empty FIR: nothing to recognise
  let cl = null, how = null;
  const fromAmp = !!ch.fir._spec, sp = ch.fir._spec || (m[2] && firLib['h' + m[2]]); delete ch.fir._spec;
  if (sp) { const t = specBuild(p, ch, sp); if (tapsClose(genFir(p, t).c, c)) { cl = t; how = fromAmp ? _t('exact (from the amp)') : _t('exact'); if (!firLib['h' + firSig(sp)]) { firLib['h' + firSig(sp)] = sp; firLibSave(); } } }
  if (!cl) { const R = firDecompose(c, S.fs); cl = decBuild(p, ch, R).cl; how = _t('decomposed ±{a} dB', { a: show(R.dMag, 2) }); }
  S.firData[cl.fir.orig.key] = c.slice();
  Object.keys(ch).forEach(k => delete ch[k]); Object.assign(ch, cl);
  return how;
}
function firAutoAll(model, only) { // every FPE FIR in a model; returns a summary
  const out = []; (model || S.model).presets.forEach(p => p.channels.forEach(ch => { if (only && !only(p, ch)) return; try { const r = firAutoDecode(p, ch); if (r) out.push(`P${p.index} ${ch.name}: ${r}`); } catch (e) { console.error(e); } }));
  return out;
}
