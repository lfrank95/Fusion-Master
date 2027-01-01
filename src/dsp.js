// ---- Hypex-compatible biquad design (matched-Z, reverse-engineered from Config.xml) ----
const DSP = (() => {
  // denominator/numerator polynomial 1 - c1 z^-1 - c2 z^-2 from an analogue pair (f, Q)
  function mz(f, Q, fs) {
    const w0 = 2 * Math.PI * f, T = 1 / fs, d = 1 / (2 * Q);
    if (d < 1) {
      const r = Math.exp(-w0 * d * T), th = w0 * Math.sqrt(1 - d * d) * T;
      return [2 * r * Math.cos(th), -r * r];
    }
    const q = Math.sqrt(d * d - 1);
    const z1 = Math.exp(w0 * (-d + q) * T), z2 = Math.exp(w0 * (-d - q) * T);
    return [z1 + z2, -z1 * z2];
  }
  // |H| at z=1 (DC) or z=-1 (Nyquist) for b0=1
  function gainAt(zs, num, a) {
    const n = num[0] + num[1] * zs + num[2]; // z^-1 = zs (1 or -1), z^-2 = 1
    const d = 1 - a[0] * zs - a[1];
    return n / d;
  }
  function magAt(num, a, f, fs) { const h = biquadH(num, a, f, fs); return Math.hypot(h[0], h[1]); }
  const LP_K = 0.9985036404567; // empirical, from an HFD file (LP2: DC gain -0.013 dB)
  const TYPES = ['ftUnity', 'ftHighPass2', 'ftLowPass2', 'ftBoostCut', 'ftLowShelf', 'ftHighShelf', 'ftLT', 'ftLowShelf1', 'ftHighShelf1'];
  // flt: {type, f, gain, q}; returns b[3], a[2] (Hypex sign convention: y = b.x + a1 y1 + a2 y2) + metadata
  function design(flt, fs) {
    const { type } = flt, f = +flt.f, g = +flt.gain, Q = +flt.q;
    if (type === 'ftUnity') return { b: [1, 0, 0], a: [0, 0], sconst: 1, spoles: 0, szeros: 0 };
    if (type === 'ftHighPass2') {
      const a = mz(f, Q, fs), num = [1, -2, 1];
      const b0 = Q / magAt(num, a, f, fs); // HFD: |H(f)| = Q
      return { b: num.map(x => x * b0), a, sconst: 1, spoles: 2, szeros: 2 };
    }
    if (type === 'ftLowPass2') {
      const a = mz(f, Q, fs), b0 = (1 - a[0] - a[1]) * LP_K;
      const w0 = 2 * Math.PI * f;
      return { b: [b0, 0, 0], a, sconst: w0 * w0, spoles: 2, szeros: 0 };
    }
    if (type === 'ftBoostCut') {
      const G = Math.pow(10, g / 20);
      const Qz = g < 0 ? Q : Q / G, Qp = g < 0 ? Q * G : Q; // boost mirrored (not confirmed by a file yet)
      const a = mz(f, Qp, fs), c = mz(f, Qz, fs), num = [1, -c[0], -c[1]];
      const b0 = G / magAt(num, a, f, fs); // HFD: |H(f)| = gain
      return { b: num.map(x => x * b0), a, sconst: 1, spoles: 2, szeros: 2 };
    }
    if (type === 'ftLowShelf' || type === 'ftHighShelf') {
      const sA = Math.pow(10, g / 80); // sqrt(A), A = 10^(g/40)
      const low = type === 'ftLowShelf';
      const fp = low ? f / sA : f * sA, fz = low ? f * sA : f / sA;
      const a = mz(fp, Q, fs), c = mz(fz, Q, fs), num = [1, -c[0], -c[1]];
      const b0 = Math.pow(10, g / 40) / magAt(num, a, f, fs); // HFD: |H(f)| = half the gain in dB
      return { b: num.map(x => x * b0), a, sconst: low ? 1 : Math.pow(10, g / 20), spoles: 2, szeros: 2 };
    }
    if (type === 'ftLowShelf1' || type === 'ftHighShelf1') { // 1st-order shelf (as VituixCAD: f = half the gain in dB); bilinear, prewarped at f
      const G = Math.pow(10, g / 20), r = Math.sqrt(G), K = 1 / Math.tan(Math.PI * f / fs), low = type === 'ftLowShelf1';
      // analogue, s normalised to f: high (G s + r)/(s + r), low (s + r)/(s + 1/r)
      const n0 = low ? K + r : G * K + r, n1 = low ? r - K : r - G * K, d0 = low ? K + 1 / r : K + r, d1 = low ? 1 / r - K : r - K;
      const mag = fr => { const x = fr / f; return low ? Math.hypot(x, r) / Math.hypot(x, 1 / r) : Math.hypot(G * x, r) / Math.hypot(x, r); }; // exact, for the FIR
      return { b: [n0 / d0, n1 / d0, 0], a: [-d1 / d0, 0], sconst: 1, spoles: 1, szeros: 1, fpeOnly: true, mag };
    }
    if (type === 'ftLT') { // Linkwitz transform in one biquad: zeros = existing resonance (f, Q), poles = target (fp, qp), unity HF gain
      const fp = +flt.fp, qp = +flt.qp, a = mz(fp, qp, fs), c = mz(f, Q, fs), num = [1, -c[0], -c[1]];
      const dcT = (f / fp) * (f / fp), dc = (1 - c[0] - c[1]) / (1 - a[0] - a[1]), b0 = dcT / dc; // DC gain exactly (f/fp)²
      return { b: num.map(x => x * b0), a, sconst: 1, spoles: 2, szeros: 2 };
    }
    return null;
  }
  // complex response of a biquad at frequency fr
  function biquadH(b, a, fr, fs) {
    const w = 2 * Math.PI * fr / fs, c1 = Math.cos(w), s1 = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
    const nr = b[0] + b[1] * c1 + b[2] * c2, ni = -(b[1] * s1 + b[2] * s2);
    const dr = 1 - a[0] * c1 - a[1] * c2, di = a[0] * s1 + a[1] * s2;
    const den = dr * dr + di * di;
    return [(nr * dr + ni * di) / den, (ni * dr - nr * di) / den];
  }
  return { mz, design, biquadH, TYPES };
})();
if (typeof module !== 'undefined') module.exports = DSP;
