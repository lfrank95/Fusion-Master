// ================= Fusion Master – crossover/preset editor for Hypex Fusion amps =================
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const CH_COL = ['#e8873a', '#58c48b', '#5aa9f0', '#c58af0', '#f0d35a', '#f07a8a'];
const TYPE_LABEL = new Proxy({ ftLT: 'Linkwitz-T.', ftUnity: '—', xoHP: 'Crossover HP', xoLP: 'Crossover LP', ftHighPass2: 'High-pass', ftLowPass2: 'Low-pass', ftBoostCut: 'Peak', ftLowShelf: 'Low shelf', ftHighShelf: 'High shelf', ftLowShelf1: 'Low shelf 1st', ftHighShelf1: 'High shelf 1st' },
  { get: (o, k) => o[k] == null ? undefined : _t(o[k]) }); // labels are translated on access
const UI_TYPES = ['ftUnity', 'xoHP', 'xoLP', 'ftHighPass2', 'ftLowPass2', 'ftBoostCut', 'ftLowShelf', 'ftHighShelf', 'ftLowShelf1', 'ftHighShelf1', 'ftLT'];
const FIR_ONLY = t => t === 'ftLowShelf1' || t === 'ftHighShelf1'; // no HFD biquad type: runs in the FIR only
// crossover alignments as a chain of biquads (Q per stage)
const XO = { LR12: [0.5], BW12: [0.707], LR24: [0.707, 0.707], BW24: [0.541, 1.307], LR48: [0.541, 1.307, 0.541, 1.307], BW48: [0.51, 0.601, 0.9, 2.563] };
const XO_AUTO = ['LR48', 'BW48', 'LR24', 'BW24']; // recognised on load (several identical biquads in a row)
const isXO = t => t === 'xoHP' || t === 'xoLP';
const CONTENT = ['enabled', 'type', 'f', 'gain', 'q', 'lin', 'align', 'qs', 'link', 'fp', 'qp'];
// ---- Linking crossover frequencies across ways ----
const opp = t => t === 'xoHP' ? 'xoLP' : 'xoHP';
function masters(p) { const out = []; p.channels.forEach((ch, k) => ch.bq.forEach((b, i) => { if (isXO(b.type)) out.push({ k, i, b }); })); return out; }
function partners(p, b) { return b.link ? masters(p).filter(m => m.b !== b && m.b.link === b.link) : []; }
function newLinkId(p) { const used = new Set(masters(p).map(m => m.b.link).filter(Boolean)); let n = 1; while (used.has('L' + n)) n++; return 'L' + n; }
const unlKey = (k1, k2) => Math.min(k1, k2) + '-' + Math.max(k1, k2); // a transition between two ways the user separated on purpose
function unlSet(p, k1, k2, on) { const key = unlKey(k1, k2), L = (p.unl || []).filter(x => x !== key); if (on) L.push(key); if (L.length) p.unl = L; else delete p.unl; }
function autoLink(p) { // couple complementary crossovers whose two ends have exactly the same values (frequency and alignment) – unless separated by hand
  const ms = masters(p), un = p.unl || [];
  ms.forEach(m => { if (m.b.link || !m.b.enabled) return;
    const c = ms.find(o => o.k !== m.k && !o.b.link && o.b.enabled && o.b.type === opp(m.b.type) && Math.abs(o.b.f - m.b.f) < 1e-6 && (o.b.align || '') === (m.b.align || '') && !un.includes(unlKey(o.k, m.k)));
    if (c) { const id = newLinkId(p); m.b.link = id; c.b.link = id; } });
}
function linkSig(p) { const g = {}; masters(p).forEach(m => { if (m.b.link) (g[m.b.link] = g[m.b.link] || []).push(m.k + ':' + m.i); }); return JSON.stringify(Object.values(g).map(a => a.sort().join(',')).sort()); }
function cleanLinks(p) { const ms = masters(p), cnt = {}; ms.forEach(m => { if (m.b.link) cnt[m.b.link] = (cnt[m.b.link] || 0) + 1; });
  p.channels.forEach(ch => ch.bq.forEach(b => { if (b.link && (!isXO(b.type) || cnt[b.link] < 2)) b.link = undefined; })); }
function propagateF(p, b) { const out = []; partners(p, b).forEach(m => { m.b.f = b.f; out.push([m.k, m.i]); }); return out; }
function toggleLink(p, k, i) {
  const b = p.channels[k].bq[i];
  if (b.link) { const ps = partners(p, b); ps.forEach(m => unlSet(p, k, m.k, true)); b.link = undefined; cleanLinks(p); toast(`${_t('Unlinked from')} ${ps.map(m => p.channels[m.k].name).join(', ')}`); return; }
  const c = masters(p).filter(o => o.k !== k && !o.b.link && o.b.type === opp(b.type))
    .sort((a, d) => Math.abs(Math.log(a.b.f / b.f)) - Math.abs(Math.log(d.b.f / b.f)) || Math.abs(a.k - k) - Math.abs(d.k - k))[0];
  if (!c) { toast(_t('No partner: no other way has a free “{t}”', { t: TYPE_LABEL[opp(b.type)] }), 1); return; }
  const id = newLinkId(p); b.link = id; c.b.link = id; c.b.f = b.f; unlSet(p, k, c.k, false);
  toast(_t('Linked with {a} #{i} – both at {f} Hz', { a: p.channels[c.k].name, i: c.i + 1, f: fShow(b.f) }));
}
// effective biquads per slot (crossovers expanded)
function effBq(ch) {
  return ch.bq.map((b, i) => {
    if (b.type === 'xoChild') { let m = i; while (m > 0 && ch.bq[m].type === 'xoChild') m--; const M = ch.bq[m], j = i - m, Q = (M.qs || XO[M.align])[j];
      return { ...b, enabled: M.enabled, lin: M.lin, type: M.type === 'xoHP' ? 'ftHighPass2' : 'ftLowPass2', f: M.f, gain: 0, q: Q ?? 0.707, known: true }; }
    if (isXO(b.type)) return { ...b, type: b.type === 'xoHP' ? 'ftHighPass2' : 'ftLowPass2', gain: 0, q: (b.qs || XO[b.align])[0] };
    return b;
  });
}
function detectXO(ch) {
  for (let i = 0; i < ch.bq.length; i++) {
    const b = ch.bq[i]; if (!b.known || (b.type !== 'ftHighPass2' && b.type !== 'ftLowPass2')) continue;
    for (const al of XO_AUTO) { const n = XO[al].length; if (i + n > ch.bq.length) continue;
      const g = ch.bq.slice(i, i + n);
      if (!g.every(x => x.known && x.type === b.type && Math.abs(x.f - b.f) < 1e-9 && x.enabled === b.enabled && x.lin === b.lin)) continue;
      const qa = g.map(x => x.q).sort((a, c) => a - c), qt = XO[al].slice().sort((a, c) => a - c);
      if (!qa.every((q, j) => Math.abs(q - qt[j]) < 0.006)) continue;
      const qs = g.map(x => x.q);
      Object.assign(b, { type: b.type === 'ftHighPass2' ? 'xoHP' : 'xoLP', align: al, qs });
      for (let j = 1; j < n; j++) ch.bq[i + j].type = 'xoChild';
      i += n - 1; break; }
  }
}
const UNITY = () => ({ enabled: false, type: 'ftUnity', f: 1000, gain: 0, q: 0.7, lin: false, align: undefined, qs: undefined });
const newRow = () => ({ id: 'fpe' + Math.random().toString(36).slice(2, 9), title: '', known: true, raw: null, rawG: 0, ...UNITY() });
const MAX_ROWS = 40;
function freeRow(ch) { // find a free row or append one (FIR filters don't take up biquad slots in the amp)
  let i = ch.bq.findIndex((b, j) => j > 0 && b.known && b.type === 'ftUnity'); if (i >= 0) return i;
  if (ch.bq.length >= MAX_ROWS) return -1; ch.bq.push(newRow()); return ch.bq.length - 1; }
function iirUse(p, ch) { return effBq(ch).filter(b => b.type !== 'ftUnity' && !linActive(p, ch, b)).length; }
function childCount(ch, i) { let c = 0; while (ch.bq[i + 1 + c] && ch.bq[i + 1 + c].type === 'xoChild') c++; return c; }
// set the crossover at slot i to alignment al (null = remove it); following filters move down if needed
function setXO(ch, i, al) {
  const c = childCount(ch, i), need = al ? XO[al].length - 1 : 0;
  if (need < c) { for (let j = i + 1 + need; j <= i + c; j++) Object.assign(ch.bq[j], UNITY()); return true; }
  if (need === c) return true;
  const k = need - c, start = i + 1 + c, rest = ch.bq.slice(start);
  if (rest.some(b => !b.known)) { toast(_t('Unknown filter type in the way – please free up slots by hand'), 1); return false; }
  const content = rest.map(b => Object.fromEntries(CONTENT.map(f => [f, b[f]])));
  let removed = 0; for (let j = content.length - 1; j >= 0 && removed < k; j--) if (content[j].type === 'ftUnity') { content.splice(j, 1); removed++; }
  while (removed < k && ch.bq.length < MAX_ROWS) { ch.bq.push(newRow()); removed++; } // append rows rather than refusing
  if (removed < k) { toast(_t(k > 1 ? 'No room: the crossover needs {k} more free biquads' : 'No room: the crossover needs 1 more free biquad', { k }), 1); return false; }
  const kidsC = Array.from({ length: k }, () => ({ ...UNITY(), type: 'xoChild' }));
  [...kidsC, ...content].forEach((ct, j) => Object.assign(ch.bq[start + j], ct));
  return true;
}
const HAS_GAIN = { ftBoostCut: 1, ftLowShelf: 1, ftHighShelf: 1, ftLowShelf1: 1, ftHighShelf1: 1 };
const S = { doc: null, fileName: '', crlf: true, fs: 93750, model: null, refs: {}, firData: {}, meas: {}, pi: 0, ci: 0,
  undo: [], redo: [], committed: '', verify: null, view: { phase: false, meas: true, sum: true, range: 24, hide: {} } };

// ---------- Helpers ----------
const num = s => { if (typeof s === 'number') return s; const v = parseFloat(String(s).trim().replace(',', '.')); return isFinite(v) ? v : NaN; };
const fmt = x => { if (x === 0) return '0'; return String(parseFloat((+x).toPrecision(15))); };
const show = (x, d = 2) => { if (!isFinite(x)) return ''; const r = +(+x).toFixed(d); return LANG === 'de' ? String(r).replace('.', ',') : String(r); }; // decimal comma in German
const fShow = f => f >= 1000 ? show(f, f >= 10000 ? 0 : 1) : show(f, f < 100 ? 2 : 1);
const kid = (el, tag) => { for (const c of el.children) if (c.tagName === tag) return c; return null; };
const kids = (el, tag) => [...el.children].filter(c => c.tagName === tag);
const gv = (el, tag) => { const k = kid(el, tag); return k ? k.getAttribute('value') : null; };
function sv(el, tag, v) { let k = kid(el, tag); if (!k) { k = el.ownerDocument.createElement(tag); el.appendChild(k); } k.setAttribute('value', v); }
const store = { get(k, d) { try { const v = localStorage.getItem('fpe.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('fpe.' + k, JSON.stringify(v)); } catch {} } };
function toast(msg, bad) { const t = $('#toast'); t.textContent = msg; t.className = bad ? 'bad show' : 'show'; clearTimeout(t._h); t._h = setTimeout(() => t.className = '', 3200); }
const clone = o => JSON.parse(JSON.stringify(o));
S.origInFir = {};

// ---------- Loading ----------
function loadXML(text, name, silent) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error(_t('Not a valid XML file'));
  const dev = kid(doc.documentElement, 'device');
  if (doc.documentElement.tagName !== 'project' || !dev) throw new Error(_t('Not a Hypex Filter Designer project (project/device missing)'));
  const rs = text.indexOf('<project'), re = text.lastIndexOf('</project>');
  S.head = text.slice(0, rs); S.tail = re >= 0 ? text.slice(re + 10) : '';
  S.doc = doc; S.fileName = name; S.crlf = text.includes('\r\n'); S.fs = num(dev.getAttribute('procsamplingrate')) || 93750;
  S.refs = {}; S.firData = {}; S.orig = {}; S.firSeq = 0; S.origApp = {}; S.origDesc = {}; S.genCache = {}; S.autoLinks = {}; S.eqNodes = {}; S.origEq = {}; S.origInFir = {};
  S.limiter = null; { const lim = info => info && kid(info, 'limiter'); const L = lim(kid(dev, 'info'));
    if (L) { S.limiter = [1, 2, 3, 4, 5, 6].map(n => kid(L, 'thch' + n) ? { n, th: num(gv(L, 'thch' + n)), at: num(gv(L, 'attackch' + n)), rel: num(gv(L, 'releasech' + n)), imp: num(gv(L, 'impedancech' + n)), pw: num(gv(L, 'powerch' + n)) } : null).filter(Boolean); } }
  const info = kid(dev, 'info');
  const model = { presets: [] };
  for (const p of kids(dev, 'preset')) {
    const idx = p.getAttribute('index');
    const ip = info ? kids(info, 'preset').find(e => e.getAttribute('index') === idx) : null;
    const objs = kids(p, 'processobj');
    const groups = [...new Set(objs.map(o => +o.getAttribute('groupid')).filter(g => g >= 0))].sort((a, b) => a - b);
    const pm = { index: idx, apptype: ip ? gv(ip, 'apptype') : '0', gdelay: 0, channels: [], eq: null };
    const eqP = info && kid(info, 'equalizer') ? kids(kid(info, 'equalizer'), 'preset').find(e => e.getAttribute('index') === idx) : null;
    if (eqP) { const nodes = kids(eqP, 'filter');
      pm.eq = { on: ip ? gv(ip, 'eqenable') === 'true' : false, bands: nodes.map(n => ({ type: num(gv(n, 'filterType')), enabled: gv(n, 'enabled') === 'true', f: num(gv(n, 'frequency')), q: num(gv(n, 'qparam')), gain: num(gv(n, 'gain')) })) };
      S.eqNodes[idx] = nodes; S.origEq[idx] = JSON.stringify(pm.eq); }
    S.refs[idx] = { preset: p, info: ip, ch: {}, inFir: objs.find(o => o.getAttribute('processtype') === 'ptFir' && gv(o, 'input') === 'true'),
      imps: objs.filter(o => o.getAttribute('processtype') === 'ptImpulse') };
    S.origApp[idx] = pm.apptype;
    if (S.refs[idx].inFir) { const o = S.refs[idx].inFir, key = idx + '/in', co = kids(o, 'coefficient').map(c => num(c.getAttribute('value'))), loaded = gv(o, 'loaded') === 'true' && pm.apptype !== '1';
      S.firData[key] = co; pm.infir = { key, loaded, enabled: o.getAttribute('enabled') === 'true' && loaded, file: gv(o, 'filename') || '', n: co.length, maxtaps: num(gv(o, 'maxtaps')) || 4500 };
      S.origInFir[idx] = JSON.stringify(pm.infir); }
    for (const g of groups) {
      const og = objs.filter(o => +o.getAttribute('groupid') === g);
      const by = t => og.filter(o => o.getAttribute('processtype') === t);
      const imp = by('ptImpulse')[0], gain = by('ptGain')[0];
      const delays = by('ptDelay'), dl = delays.find(d => gv(d, 'global') !== 'true'), gd = delays.find(d => gv(d, 'global') === 'true');
      const fir = by('ptFir').find(o => gv(o, 'input') !== 'true');
      const bqs = by('ptBiQuad').sort((a, b) => parseInt(a.getAttribute('title').replace(/\D+/g, '')) - parseInt(b.getAttribute('title').replace(/\D+/g, '')));
      const G0 = gain ? num(gv(gain, 'gain')) : 0;
      const descEl = imp ? kid(imp, 'description') : null, desc = descEl ? descEl.textContent : '';
      if (imp) S.origDesc[imp.getAttribute('id')] = desc;
      let meta = {}; if (desc.startsWith('FPE:')) try { meta = JSON.parse(desc.slice(4)); } catch {}
      const ch = { group: g, name: imp ? imp.getAttribute('title') : _t('Channel') + ' ' + g, gain: G0, invert: gain ? gv(gain, 'invert') === 'true' : false,
        mute: gain ? gv(gain, 'mute') === 'true' : false, delay: dl ? num(gv(dl, 'delay')) : 0, maxdelay: dl ? num(gv(dl, 'maxdelay')) : 0, bq: [], fir: null };
      if (gd) pm.gdelay = num(gv(gd, 'delay'));
      for (const o of bqs) {
        let type = gv(o, 'filtertype');
        if (type === 'ftShelf2') type = gv(o, 'shelfhl') === 'stLowShelf' ? 'ftLowShelf' : 'ftHighShelf';
        const known = DSP.TYPES.includes(type);
        const raw = { b: ['b0', 'b1', 'b2'].map(k => num(gv(o, k))), a: ['a1', 'a2'].map(k => num(gv(o, k))) };
        S.orig[o.getAttribute('id')] = { p: JSON.stringify([o.getAttribute('enabled') === 'true', type, num(gv(o, 'f1')), num(gv(o, 'gain')), num(gv(o, 'q1'))]), g: G0, vals: [...o.children].map(c => [c.tagName, c.getAttribute('value')]) };
        ch.bq.push({ id: o.getAttribute('id'), title: o.getAttribute('title'), enabled: o.getAttribute('enabled') === 'true', type, known,
          f: num(gv(o, 'f1')), gain: num(gv(o, 'gain')), q: num(gv(o, 'q1')), raw: known ? null : raw, rawG: G0, lin: false });
        const bi = ch.bq.length - 1; if ((meta.lin || []).includes(bi) && known) { ch.bq[bi].lin = true; ch.bq[bi].enabled = true; }
        if (type === 'ftLT') { const lt = meta.lt && meta.lt[bi], B = ch.bq[bi]; B.fp = lt ? lt[0] : B.f / Math.pow(10, (B.gain || 0) / 40); B.qp = lt ? lt[1] : 0.707; }
      }
      if (fir) {
        const key = idx + '/' + g;
        const coefs = kids(fir, 'coefficient').map(c => num(c.getAttribute('value')));
        S.firData[key] = coefs;
        const loaded = gv(fir, 'loaded') === 'true';
        ch.fir = { key, enabled: fir.getAttribute('enabled') === 'true' && loaded, loaded, file: gv(fir, 'filename') || '', maxtaps: num(gv(fir, 'maxtaps')) || 1500, n: coefs.length,
          src: meta.src === 'gen' ? 'gen' : 'file', taper: meta.taper || 0.3, meth: meta.meth || 'tukey', beta: meta.beta || undefined, peq: meta.peq || [], orig: meta.orig };
      }
      S.refs[idx].ch[g] = { imp, gain, dl, gd, fir, bqs };
      detectXO(ch);
      ch.bq.forEach(b => b.link = undefined);
      (meta.linF || []).forEach(L => { const isX = L.type === 'xoHP' || L.type === 'xoLP', n = isX ? (L.qs || XO[L.align] || [0]).length : 1;
        ch.bq.push({ ...newRow(), enabled: true, lin: true, type: L.type, f: L.f, q: L.q ?? 0.707, gain: L.gain || 0, align: L.align, qs: L.qs, link: L.link, fp: L.fp, qp: L.qp });
        for (let j = 1; j < n; j++) ch.bq.push({ ...newRow(), type: 'xoChild' }); });
      if (meta.pn) pm.name = String(meta.pn).slice(0, 20); if (Array.isArray(meta.unl)) pm.unl = meta.unl.filter(x => typeof x === 'string');
      if (meta.xl) { pm._xl = true; Object.entries(meta.xl).forEach(([i, id]) => { if (ch.bq[+i] && isXO(ch.bq[+i].type)) ch.bq[+i].link = id; }); }
      pm.channels.push(ch);
    }
    { const a = clone(pm); a.channels.forEach(c => c.bq.forEach(b => b.link = undefined)); autoLink(a); S.autoLinks[idx] = linkSig(a); }
    if (!pm._xl) autoLink(pm); else cleanLinks(pm); delete pm._xl;
    model.presets.push(pm);
  }
  S.autoDec = firAutoAll(model); // make FIRs with an FPE tag editable again
  S.model = model; S.undo = []; S.redo = []; S.committed = JSON.stringify(model);
  const sel = dev.getAttribute('selectedpreset');
  S.pi = Math.max(0, model.presets.findIndex(p => p.index === sel)); S.ci = 0;
  S.verify = verify();
  $('#empty').hidden = true; $('#app').hidden = false;
  $('#fname').textContent = name;
  renderAll(); autosave();
  if (!silent && typeof WS !== 'undefined' && WS.cur) WS.cur.userOpened = true;
  if (!silent) toast((S.verify.bad.length ? _t('Loaded – see the check report') : _t('Loaded · all filters recomputed exactly')) + (S.autoDec.length ? ` · ${_t('FPE FIR recognised')}: ${S.autoDec.join(', ')}` : ''));
}

// check: stored coefficients vs. our own computation
function verify() {
  let n = 0, worst = 0; const bad = [], warn = [];
  S.model.presets.forEach(p => p.channels.forEach(ch => {
    const r = S.refs[p.index].ch[ch.group];
    effBq(ch).forEach((b, i) => {
      const o = r.bqs[i];
      if (!b.known) { warn.push(`Preset ${p.index} · ${ch.name} · ${b.title}: ${_t('filter type “{t}” unknown – left unchanged', { t: b.type })}`); return; }
      if (!b.enabled && b.type === 'ftUnity') return;
      if (linActive(p, ch, b)) return; // runs in the FIR, deliberately off as IIR
      const d = DSP.design(b.enabled ? b : { type: 'ftUnity' }, S.fs);
      const sc = i === 0 ? Math.pow(10, ch.gain / 20) : 1;
      const fb = ['b0', 'b1', 'b2'].map(k => num(gv(o, k))), fa = ['a1', 'a2'].map(k => num(gv(o, k)));
      const e = Math.max(...d.b.map((x, j) => Math.abs(x * sc - fb[j])), ...d.a.map((x, j) => Math.abs(x - fa[j])));
      n++; worst = Math.max(worst, e);
      if (e > 1e-6) bad.push(`Preset ${p.index} · ${ch.name} · ${b.title} (${TYPE_LABEL[b.type]} ${fShow(b.f)} Hz, ${show(b.gain, 1)} dB): ${_t('deviation')} ${e.toExponential(1)}`);
    });
    if (ch.maxdelay && ch.delay > ch.maxdelay) warn.push(`Preset ${p.index} · ${ch.name}: ${_t('delay larger than maxdelay in the file ({d} µs)', { d: ch.maxdelay })}`);
  }));
  return { n, worst, bad, warn };
}

// ---------- Transfer function ----------
const NF = 360, FMIN = 10, FMAX = 40000, GMIN = 10, GMAX = 22000; // FMIN/FMAX: computing grid · GMIN/GMAX: what the graph shows
const FREQS = Array.from({ length: NF }, (_, i) => FMIN * Math.pow(FMAX / FMIN, i / (NF - 1)));
const firCache = {};
// ---- FIR: source and generation (linear phase) ----
const linActive = (p, ch, b) => p.apptype === '1' && ch.fir && ch.fir.src === 'gen' && b.lin && b.enabled && b.known && b.type !== 'ftUnity';
const firOn = (p, ch) => p.apptype === '1' && !!ch.fir && (ch.fir.src === 'gen' || (ch.fir.enabled && ch.fir.loaded && ch.fir.n > 0));
function fft(re, im, inv) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = 2 * Math.PI / len * (inv ? 1 : -1), wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0;
      for (let j = 0; j < len / 2; j++) { const a = i + j, b = a + len / 2, tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
  if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
const linMag = (ds, f) => ds.reduce((m, d) => { if (d.mag) return m * d.mag(f); const h = DSP.biquadH(d.b, d.a, f, S.fs); return m * Math.hypot(h[0], h[1]); }, 1);
// ---- FIR design ----
// 'opt'     : weighted least squares (WLS) – the 1500 taps are solved for directly so the magnitude hits the target
//             as closely as possible across the audio band (log frequency grid, relative weighting ≈ error in dB). Linear phase, centre at 750.
// 'tukey' / 'kaiser' / 'blackman' : frequency sampling (long impulse response) truncated with a window (the original method).
const FIR_METHODS = new Proxy({ opt: 'optimised (WLS)', tukey: 'sampling · Tukey', kaiser: 'sampling · Kaiser', blackman: 'sampling · Blackman' }, { get: (o, k) => o[k] == null ? undefined : _t(o[k]) });
function besselI0(x) { let s = 1, t = 1; for (let k = 1; k < 40; k++) { t *= (x / (2 * k)) * (x / (2 * k)); s += t; if (t < 1e-12 * s) break; } return s; }
function firWin(u, kind, taper, beta) { // u = |distance from centre| / half length, 0…1
  if (u > 1) return 0;
  if (kind === 'kaiser') { const b = beta > 0 ? beta : 8; return besselI0(b * Math.sqrt(1 - u * u)) / besselI0(b); }
  if (kind === 'blackman') { const x = Math.PI * (1 - u); return 0.42 - 0.5 * Math.cos(x) + 0.08 * Math.cos(2 * x); } // x: 0 at the edge … π at the centre
  return u <= 1 - taper ? 1 : 0.5 * (1 + Math.cos(Math.PI * (u - (1 - taper)) / taper));
}
function firWLS(ds, N, C, fs) {
  const M = Math.min(C - 1, N - 1 - C), K = 6000, fmin = 3, fmax = fs / 2 * 0.995, w = new Float64Array(K), W = new Float64Array(K), D = new Float64Array(K);
  for (let i = 0; i < K; i++) { const f = fmin + (fmax - fmin) * i / (K - 1); w[i] = 2 * Math.PI * f / fs; D[i] = linMag(ds, f); // dense, even grid
    const band = f < 10 ? 0.02 : f < 20 ? 0.3 : f <= 20000 ? 1 : f <= 25000 ? 0.2 : 0.02;
    const lfr = Math.pow(f / (f + 100), 2);           // below ~100 Hz the FIR is too short – don't force it there or the error spreads everywhere
    W[i] = band * lfr / Math.sqrt(Math.max(f, 20)) / Math.max(D[i] * D[i], 0.01); } // weight lows more, error relative (down to −20 dB)
  const R = new Float64Array(2 * M + 1), B = new Float64Array(M + 1);
  for (let i = 0; i < K; i++) { const c1 = Math.cos(w[i]); let cm1 = 1, cm = c1; R[0] += W[i]; B[0] += W[i] * D[i];
    if (2 * M >= 1) { R[1] += W[i] * c1; if (M >= 1) B[1] += 2 * W[i] * D[i] * c1; }
    for (let m = 2; m <= 2 * M; m++) { const cn = 2 * c1 * cm - cm1; cm1 = cm; cm = cn; R[m] += W[i] * cn; if (m <= M) B[m] += 2 * W[i] * D[i] * cn; } }
  const n = M + 1, Q = new Float64Array(n * n);
  for (let j = 0; j < n; j++) for (let k = 0; k <= j; k++) {
    const v = j === 0 && k === 0 ? R[0] : k === 0 ? 2 * R[j] : 2 * (R[j - k] + R[j + k]); Q[j * n + k] = v; Q[k * n + j] = v; }
  let tr = 0; for (let j = 0; j < n; j++) tr += Q[j * n + j]; const lam = tr / n * 1e-9;     // regularisation against poor conditioning
  for (let j = 0; j < n; j++) Q[j * n + j] += lam;
  for (let j = 0; j < n; j++) { // Cholesky Q = L·Lᵀ (in place)
    let d = Q[j * n + j]; for (let k = 0; k < j; k++) d -= Q[j * n + k] * Q[j * n + k]; d = Math.sqrt(Math.max(d, 1e-30)); Q[j * n + j] = d;
    for (let i = j + 1; i < n; i++) { let s = Q[i * n + j]; for (let k = 0; k < j; k++) s -= Q[i * n + k] * Q[j * n + k]; Q[i * n + j] = s / d; } }
  const y = new Float64Array(n), x = new Float64Array(n);
  for (let i = 0; i < n; i++) { let s = B[i]; for (let k = 0; k < i; k++) s -= Q[i * n + k] * y[k]; y[i] = s / Q[i * n + i]; }
  for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < n; k++) s -= Q[k * n + i] * x[k]; x[i] = s / Q[i * n + i]; }
  const taps = new Array(N).fill(0); taps[C] = x[0]; for (let k = 1; k <= M; k++) { taps[C + k] = x[k]; taps[C - k] = x[k]; }
  return taps;
}
function genFir(p, ch) {
  const lin = effBq(ch).filter(b => linActive(p, ch, b)), N = ch.fir.maxtaps || 1500, C = N >> 1, taper = ch.fir.taper, meth = ch.fir.meth || 'tukey', beta = ch.fir.beta || 8;
  const peq = (ch.fir.peq || []).filter(b => b.on && b.deg);
  const hash = JSON.stringify([lin.map(b => [b.type, b.f, b.gain, b.q, b.fp, b.qp]), N, taper, S.fs, meth, meth === 'kaiser' ? beta : 0, peq.map(b => [b.t, b.f, b.q, b.deg])]);
  if (S.genCache[hash]) return S.genCache[hash];
  let taps = new Array(N).fill(0);
  if (!lin.length) taps[C] = 1;
  else if (meth === 'opt') taps = firWLS(lin.map(b => DSP.design(b, S.fs)), N, C, S.fs);
  else {
    const ds = lin.map(b => DSP.design(b, S.fs)), NF = 16384, re = new Float64Array(NF), im = new Float64Array(NF);
    for (let k = 0; k <= NF / 2; k++) { const m = linMag(ds, k * S.fs / NF); re[k] = m; if (k > 0 && k < NF / 2) re[NF - k] = m; }
    fft(re, im, true);
    for (let m = 1; m < N; m++) taps[m] = re[((m - C) % NF + NF) % NF] * firWin(Math.abs(m - C) / C, meth, taper, beta);
  }
  let pinfo = null; if (peq.length) { const r2 = peqApply(taps, peq, S.fs); taps = r2.taps; pinfo = { leak: r2.leak, dMag: r2.dMag, dPh: r2.dPh }; }
  const r = { key: 'gen:' + hash, c: taps, lin: lin.length, meth, peq: pinfo };
  S.genCache[hash] = r; S.firData[r.key] = taps; return r;
}
function firCoefs(p, ch) { // {key, c}
  if (!firOn(p, ch)) return null;
  if (ch.fir.src === 'gen') return genFir(p, ch);
  return { key: ch.fir.key, c: S.firData[ch.fir.key] || [] };
}
function firAccuracy(p, ch) { // frequency above which the FIR hits the target within ±0.3 dB
  const g = firCoefs(p, ch); if (!g || !g.lin) return null;
  const ds = effBq(ch).filter(b => linActive(p, ch, b)).map(b => DSP.design(b, S.fs)), h = firResp(g.key);
  let fok = 20, worst = 0;
  FREQS.forEach((f, i) => { if (f < 20 || f > 20000) return; const t = linMag(ds, f); if (t < 0.03) return;
    const e = Math.abs(20 * Math.log10(Math.hypot(h[i][0], h[i][1]) / t)); if (e > 0.3) fok = f; worst = Math.max(worst, e); });
  return { fok, worst };
}
// ---- Pre-ringing: group delay of the minimum-phase counterpart (cepstrum) ≈ pre-ring time of the linear-phase version ----
const PR_NF = 16384, prCache = {};
function preRing(key, c) {
  if (prCache[key]) return prCache[key];
  const N = PR_NF, re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < c.length; i++) re[i] = c[i];
  fft(re, im, false);
  const mag = new Float64Array(N), pa = new Float64Array(N); let mx = 0;
  for (let k = 0; k < N; k++) { mag[k] = Math.hypot(re[k], im[k]); pa[k] = Math.atan2(im[k], re[k]); mx = Math.max(mx, mag[k]); }
  // The FIR's own timing: generated FIRs are built around their centre, file FIRs around their peak
  let bulk = c.length >> 1; if (!String(key).startsWith('gen:')) { let m = 0; c.forEach((v, i) => { if (Math.abs(v) > m) { m = Math.abs(v); bulk = i; } }); }
  const bulkMs = bulk / S.fs * 1000;
  const floor = mx * 1e-4; // -80 dB
  for (let k = 0; k < N; k++) { re[k] = Math.log(Math.max(mag[k], floor)); im[k] = 0; }
  fft(re, im, true); // real cepstrum
  for (let n = 1; n < N / 2; n++) { re[n] *= 2; im[n] = 0; } for (let n = N / 2 + 1; n < N; n++) { re[n] = 0; im[n] = 0; } im[0] = 0; im[N / 2] = 0;
  fft(re, im, false); // im = minimum phase
  const df = S.fs / N; let worst = null; const pts = [];
  for (let k = 2; k < N / 2 - 2; k++) {
    const f = k * df; if (f < 100 || f > 20000) continue;
    if (mag[k] < mx * 0.0316) continue; // only where the level is above −30 dB
    const gd = a => { let d = a[k + 1] - a[k - 1]; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return -d / (2 * 2 * Math.PI * df) * 1000; }; // ms
    // how much earlier than a causal (minimum-phase) filter of the same magnitude this band arrives:
    // linear phase → the whole minimum-phase delay; a phase EQ that pulls a band forward adds to it, one that holds it back takes away
    const tau = gd(im) - (gd(pa) - bulkMs);
    pts.push([f, tau]);
  }
  // smoothed to 1/6 octave on a 1/24-octave grid, rated against the audibility threshold at the same frequency
  const curve = [];
  for (let f = 100; f <= 20000; f *= Math.pow(2, 1 / 24)) {
    const w = pts.filter(([g]) => g > f / 1.06 && g < f * 1.06);
    if (w.length < 2) { curve.push([f, null]); continue; }
    const t = Math.max(0, w.reduce((a, b) => a + b[1], 0) / w.length); curve.push([f, t]);
    const r = t / prThresh(f); if (!worst || r > worst.r) worst = { t, fc: f, r, th: prThresh(f) };
  }
  return prCache[key] = { worst, curve };
}
// audibility threshold for group-delay distortion (ms) after Blauert & Laws 1978 and others, a bit stricter for pre-ringing
const PR_TH = [[100, 4.5], [250, 3.0], [500, 2.0], [1000, 1.5], [2000, 1.0], [4000, 1.2], [8000, 1.6], [16000, 2.0], [20000, 2.2]];
function prThresh(f) {
  if (f <= PR_TH[0][0]) return PR_TH[0][1];
  for (let i = 1; i < PR_TH.length; i++) if (f <= PR_TH[i][0]) { const [f0, t0] = PR_TH[i - 1], [f1, t1] = PR_TH[i], u = Math.log(f / f0) / Math.log(f1 / f0); return t0 + u * (t1 - t0); }
  return PR_TH[PR_TH.length - 1][1];
}
function prLevel(r) { return r >= 1 ? 'warn' : r >= 0.5 ? 'hint' : 'ok'; } // fraction of the audibility threshold
const pct = r => Math.round(r * 100) + ' %';
function prSum(p) { // sum of all ways' FIR parts (is the crossover complementary?)
  const fcs = p.channels.map(ch => firCoefs(p, ch)).filter(Boolean); if (fcs.length < 2) return null;
  const n = Math.max(...fcs.map(f => f.c.length)), sum = new Array(n).fill(0);
  fcs.forEach(f => f.c.forEach((v, i) => sum[i] += v));
  return preRing('sum:' + fcs.map(f => f.key).join('|'), sum);
}
function firResp(key) {
  const c = S.firData[key]; if (!c || !c.length) return null;
  if (firCache[key] && firCache[key].c === c) return firCache[key].h;
  const h = FREQS.map(f => { const w = 2 * Math.PI * f / S.fs; let re = 0, im = 0; for (let n = 0; n < c.length; n++) { if (!c[n]) continue; re += c[n] * Math.cos(w * n); im -= c[n] * Math.sin(w * n); } return [re, im]; });
  firCache[key] = { c, h }; return h;
}
function chLatency(p, ch) { // µs
  let t = p.gdelay + ch.delay;
  const fc = firCoefs(p, ch); if (fc && fc.c.length) { const c = fc.c; let m = 0, mi = 0;
    if (ch.fir && ch.fir.src === 'gen') mi = c.length >> 1; // generated FIRs are built around their centre; a phase EQ moves the peak but not the timing
    else c.forEach((v, i) => { if (Math.abs(v) > m) { m = Math.abs(v); mi = i; } }); t += mi / S.fs * 1e6; }
  if (inFirOn(p)) { const c = S.firData[p.infir.key]; let m = 0, mi = 0; c.forEach((v, i) => { if (Math.abs(v) > m) { m = Math.abs(v); mi = i; } }); t += mi / S.fs * 1e6; }
  return t;
}
// master EQ (9 bands, before the router, applies to all ways). Type 0 = BoostCut per the manual; other types not mapped yet.
const EQ_TYPES = new Proxy({ 0: 'Peak' }, { get: (o, k) => o[k] == null ? undefined : _t(o[k]) });
function eqDesigns(p) { if (!p.eq || !p.eq.on) return []; return p.eq.bands.filter(b => b.enabled && b.type === 0 && b.gain !== 0).map(b => DSP.design({ type: 'ftBoostCut', f: b.f, gain: b.gain, q: b.q }, S.fs)); }
// linear grid for the time view / FIR via FFT
const LIN = (() => { const N = 16384; return { N, f: null }; })();
function linFreqs() { if (!LIN.f || LIN.fs !== S.fs) { LIN.fs = S.fs; LIN.f = Array.from({ length: LIN.N / 2 + 1 }, (_, k) => k * S.fs / LIN.N); } return LIN.f; }
const firLinCache = {};
function firLin(key, c) {
  if (firLinCache[key] && firLinCache[key].c === c) return firLinCache[key].h;
  const N = LIN.N, re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < c.length; i++) re[i] = c[i];
  fft(re, im, false); const h = []; for (let k = 0; k <= N / 2; k++) h.push([re[k], im[k]]);
  firLinCache[key] = { c, h }; return h;
}
// electrical response of a channel (filters, FIR, gain, delay) on any grid
function elecResp(p, ch, freqs, refUs, extraUs) {
  const G = ch.mute ? 0 : Math.pow(10, ch.gain / 20) * (ch.invert ? -1 : 1);
  const ds = effBq(ch).filter(b => b.enabled && !linActive(p, ch, b)).map(b => b.known ? DSP.design(b, S.fs) : { b: b.raw.b.map(x => x / Math.pow(10, b.rawG / 20)), a: b.raw.a }).concat(eqDesigns(p));
  const fc = firCoefs(p, ch), fir = fc ? (freqs === FREQS ? firResp(fc.key) : firLin(fc.key, fc.c)) : null;
  const inf = inFirOn(p) ? (freqs === FREQS ? firResp(p.infir.key) : firLin(p.infir.key, S.firData[p.infir.key])) : null;
  const tau = (p.gdelay + ch.delay + (extraUs || 0) - (refUs || 0)) * 1e-6;
  return freqs.map((f, i) => {
    let re = G, im = 0;
    for (const d of ds) { const h = DSP.biquadH(d.b, d.a, f, S.fs); [re, im] = [re * h[0] - im * h[1], re * h[1] + im * h[0]]; }
    if (fir) { const h = fir[i]; [re, im] = [re * h[0] - im * h[1], re * h[1] + im * h[0]]; }
    if (inf) { const h = inf[i]; [re, im] = [re * h[0] - im * h[1], re * h[1] + im * h[0]]; }
    const ph = -2 * Math.PI * f * tau, c = Math.cos(ph), s = Math.sin(ph);
    return [re * c - im * s, re * s + im * c];
  });
}
const cmul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const cdiv = (a, b) => { const d = Math.max(b[0] * b[0] + b[1] * b[1], 1e-16); return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
// acoustic (if measured), otherwise electrical
function chResp(p, ch, withMeas, refUs, freqs) {
  freqs = freqs || FREQS;
  const extra = geoExtraUs(ch);
  const e = elecResp(p, ch, freqs, refUs, extra);
  const m = withMeas ? S.meas[p.index + '/' + ch.group] : null;
  if (bafOn(ch)) { const hb = baffleResp(ch, freqs); for (let i = 0; i < e.length; i++) e[i] = cmul(e[i], hb[i]); }
  if (!m) return e;
  const sc = Math.pow(10, -measRef(p) / 20), RP = typeof measReproj === 'function' ? measReproj(p, ch, m) : null; // RP: as if measured elsewhere (time and level per way)
  // "measured with filters": measurement / filters at load time × filters now
  const e0 = m.withFilt ? elecResp(m.snap.p, m.snap.ch, freqs, refUs, 0) : null;
  return freqs.map((f, i) => { let h = measAt(m, Math.max(f, 1)); h = [h[0] * sc, h[1] * sc];
    if (RP) { const w = -2 * Math.PI * f * RP.dt; h = cmul(h, [RP.g * Math.cos(w), RP.g * Math.sin(w)]); }
    if (e0) { const a0 = Math.hypot(...e0[i]), d = a0 >= 1e-4 ? e0[i] : a0 > 0 ? [e0[i][0] / a0 * 1e-4, e0[i][1] / a0 * 1e-4] : [1e-4, 0]; return cmul(h, cdiv(e[i], d)); }
    return cmul(h, e[i]); });
}
// ---------- Geometry ----------
const GEO_DEF = { dist: 125, ear: 125, test: 125, sim: false, ch: { LF: { h: 141.4, d: 0 }, MF: { h: 112.9, d: 0 }, HF: { h: 123.9, d: 0 } } };
function geo() { if (!S.geo) S.geo = store.get('geo', null) || clone(GEO_DEF); return S.geo; }
const geoCh = ch => { const g = geo(); return g.ch[ch.name] || (g.ch[ch.name] = { h: g.ear, d: 0 }); };
const pathCm = (ch, ear) => { const g = geo(), c = geoCh(ch), B = baf(), x = bafCh(ch).x; return Math.hypot(g.dist, c.h - ear, x - B.w / 2) + (c.d || 0) / 10; };
function geoExtraUs(ch) { const g = geo(); if (!g.sim) return 0; return (pathCm(ch, g.test) - pathCm(ch, g.ear)) / 0.0343; }
function renderGeo() {
  const el = $('#geo'); if (!el || !S.model) return; const g = geo(), B = baf(), p = S.model.presets[S.pi];
  el.innerHTML = `<div class="gsec"><b>${_t('Listening position')}</b><label class="field" title="${_t('Baffle to ear, horizontally')}">${_t('Distance')} <input data-g="dist" value="${show(g.dist, 1)}"> cm</label><label class="field" title="${_t('from the floor')}">${_t('Ear height')} <input data-g="ear" value="${show(g.ear, 1)}"> cm</label>
    <label class="lg"><input type="checkbox" id="geoSim" ${g.sim ? 'checked' : ''}>${_t('simulate a different ear height')}</label><input type="range" id="geoTest" min="60" max="200" step="1" value="${g.test}" ${g.sim ? '' : 'disabled'}><span class="mono">${show(g.test, 0)} cm</span></div>
  <div class="gsec"><b>${_t('Baffle')}</b><label class="field">${_t('Width')} <input data-bf="w" value="${show(B.w, 1)}"> cm</label><label class="field">${_t('Height')} <input data-bf="h" value="${show(B.h, 1)}"> cm</label>
    <label class="field" title="${_t('Radius of the edge round-over')}">${_t('Edge radius')} <input data-bf="r" value="${show(B.r, 1)}"> cm</label><label class="lg"><input type="checkbox" data-bf="floor" ${B.floor ? 'checked' : ''}>${_t('stands on the floor')}</label></div>
  <table class="gt"><tr><th>${_t('Driver')}</th><th title="${_t('Centre from the left baffle edge')}">x / cm</th><th title="${_t('Centre from the floor')}">${_t('Height')} / cm</th><th title="${_t('Acoustic centre behind the baffle plane (+) or in front of it (−)')}">${_t('Acoustic centre depth')} / mm</th><th title="${_t('Effective cone area from the datasheet')}">Sd / cm²</th></tr>
  ${p.channels.map((ch, k) => { const c = geoCh(ch), b = bafCh(ch); return `<tr><td style="color:${CH_COL[k % 6]}">${esc(ch.name)}</td>
    <td><input data-bc="${esc(ch.name)}" data-f="x" value="${show(b.x, 1)}"></td><td><input data-gc="${esc(ch.name)}" data-f="h" value="${show(c.h, 1)}"></td>
    <td><input data-gc="${esc(ch.name)}" data-f="d" value="${show(c.d || 0, 1)}"></td><td><input data-bc="${esc(ch.name)}" data-f="sd" value="${show(b.sd, 0)}"></td></tr>`; }).join('')}</table>`;
}

// ---------- Baffle simulation (edge diffraction, baffle step) ----------
const BAF_DEF = { w: 32.2, h: 159.4, r: 2.0, floor: true, bsc: 4, ch: { LF: { x: 16.1, sd: 350, on: false }, MF: { x: 16.1, sd: 55, on: false }, HF: { x: 16.1, sd: 7, on: false } } };
function baf() { const g = geo(); if (!g.baf) g.baf = clone(BAF_DEF); return g.baf; }
const bafCh = ch => { const b = baf(); return b.ch[ch.name] || (b.ch[ch.name] = { x: b.w / 2, sd: 50, on: false }); };
function besselJ1(x) { // Numerical Recipes
  const ax = Math.abs(x);
  if (ax < 8) { const y = x * x;
    const a = x * (72362614232.0 + y * (-7895059235.0 + y * (242396853.1 + y * (-2972611.439 + y * (15704.48260 + y * (-30.16036606))))));
    const b = 144725228442.0 + y * (2300535178.0 + y * (18583304.74 + y * (99447.43394 + y * (376.9991397 + y)))); return a / b; }
  const z = 8 / ax, y = z * z, xx = ax - 2.356194491;
  const a = 1 + y * (0.183105e-2 + y * (-0.3516396496e-4 + y * (0.2457520174e-5 + y * (-0.240337019e-6))));
  const b = 0.04687499995 + y * (-0.2002690873e-3 + y * (0.8449199096e-5 + y * (-0.88228987e-6 + y * 0.105787412e-6)));
  const r = Math.sqrt(0.636619772 / ax) * (Math.cos(xx) * a - z * Math.sin(xx) * b); return x < 0 ? -r : r;
}
const bafCache = {};
// edge elements of a baffle for one driver (independent of the listening point)
function bafElems(ch, seg) {
  const B = baf(), c = bafCh(ch), Sx = c.x, Sy = geoCh(ch).h, key = JSON.stringify(['E', B.w, B.h, B.floor, Sx, Sy, seg]);
  if (bafCache[key]) return bafCache[key];
  const corners = [[0, 0], [B.w, 0], [B.w, B.h], [0, B.h]], el = [];
  for (let e = 0; e < 4; e++) { if (e === 0 && B.floor) continue; // bottom edge sits on the floor
    const [a, b] = [corners[e], corners[(e + 1) % 4]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(12, Math.round(len / seg));
    for (let i = 0; i < n; i++) { const p0 = [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n], p1 = [a[0] + (b[0] - a[0]) * (i + 1) / n, a[1] + (b[1] - a[1]) * (i + 1) / n], m = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
      const v0 = [p0[0] - Sx, p0[1] - Sy], v1 = [p1[0] - Sx, p1[1] - Sy], dphi = Math.abs(Math.atan2(v0[0] * v1[1] - v0[1] * v1[0], v0[0] * v1[0] + v0[1] * v1[1]));
      el.push([m[0], m[1], -0.5 * dphi / (2 * Math.PI), Math.hypot(m[0] - Sx, m[1] - Sy)]); } }
  return bafCache[key] = { el, Sx, Sy };
}
// diffraction relative to the direct sound (0 dB = infinite baffle) for any listening point L = [x, y, z] (cm, z = in front of the baffle)
function baffleAt(ch, L, freqs, seg) {
  const B = baf(), c = bafCh(ch), { el, Sx, Sy } = bafElems(ch, seg || 0.5), R = Math.hypot(L[0] - Sx, L[1] - Sy, L[2]);
  const ew = el.map(([mx, my, w, r1]) => { const r2 = Math.hypot(L[0] - mx, L[1] - my, L[2]); return [w * R / (r1 + r2), r1 + r2 - R]; });
  const a = Math.sqrt(c.sd / Math.PI), C = 34300;
  return freqs.map(f => { const k = 2 * Math.PI * f / C, ka = k * a, D = ka < 1e-6 ? 1 : 2 * besselJ1(ka) / ka, ro = 1 / Math.sqrt(1 + Math.pow(k * B.r, 2));
    let re = 1, im = 0; for (const [w, dl] of ew) { const ph = -k * dl; re += w * D * ro * Math.cos(ph); im += w * D * ro * Math.sin(ph); } return [re, im]; });
}
function baffleResp(ch, freqs) {
  const B = baf(), c = bafCh(ch), g = geo(), y = geoCh(ch).h;
  const key = JSON.stringify([B.w, B.h, B.r, B.floor, c.x, c.sd, y, g.dist, g.sim ? g.test : g.ear, freqs === FREQS ? 'F' : 'L' + freqs.length]);
  if (bafCache[key]) return bafCache[key];
  return bafCache[key] = baffleAt(ch, [B.w / 2, g.sim ? g.test : g.ear, g.dist], freqs, 0.5);
}
function bafOn(ch) { return !!bafCh(ch).on; }
function bscFit(ch) { // low shelf that partly compensates the (smoothed) baffle step
  const B = baf(), fr = Array.from({ length: 90 }, (_, i) => 20 * Math.pow(250, i / 89)), h = baffleResp(ch, FREQS);
  const raw = FREQS.map((f, i) => -20 * Math.log10(Math.hypot(...h[i])));
  const sm = f => { const w = FREQS.map((g, i) => [g, raw[i]]).filter(([g]) => g > f / 1.26 && g < f * 1.26); return w.reduce((a, b) => a + b[1], 0) / w.length; };
  const lo = sm(30), tgt = fr.map(f => sm(f) / Math.max(lo, 0.1) * B.bsc);
  let best = null;
  for (let lf = Math.log(50); lf < Math.log(2000); lf += 0.02) for (const q of [0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.8]) {
    const d = DSP.design({ type: 'ftLowShelf', f: Math.exp(lf), gain: B.bsc, q }, S.fs);
    const e = fr.reduce((acc, f, i) => { const hh = DSP.biquadH(d.b, d.a, f, S.fs); return acc + (20 * Math.log10(Math.hypot(...hh)) - tgt[i]) ** 2; }, 0);
    if (!best || e < best.e) best = { e, f: Math.exp(lf), q }; }
  return { f: roundF(best.f), q: best.q, gain: B.bsc, f3: roundF(fr.find((f, i) => tgt[i] < B.bsc / 2) || 0) };
}
function renderBaf() {
  const el = $('#baf'); if (!el || !S.model) return; const B = baf(), g = geo(), p = S.model.presets[S.pi];
  const ear = g.sim ? g.test : g.ear, paths = p.channels.map(ch => pathCm(ch, ear)), mx = Math.max(...paths);
  el.innerHTML = `<table class="gt"><tr><th>${_t('Way')}</th><th>${_t('Path')}</th><th title="${_t('How much earlier than the longest path this one reaches the ear')}">${_t('Lead')}</th><th title="${_t('Baffle step at 30 Hz (0 dB = infinite baffle)')}">Baffle Step</th><th title="${_t('Include the simulated baffle in the graph and the sum (for ways without a measurement or with a near-field measurement)')}">${_t('include')}</th><th></th></tr>
  ${p.channels.map((ch, k) => { const c = bafCh(ch), h = baffleResp(ch, FREQS), lo = 20 * Math.log10(Math.hypot(...h[FREQS.findIndex(f => f >= 30)])), d = (mx - paths[k]) / 0.0343;
    return `<tr><td style="color:${CH_COL[k % 6]}">${esc(ch.name)}</td><td class="mono">${show(paths[k], 1)} cm</td><td class="mono">${show(d, 0)} µs · ${Math.round(d * S.fs / 1e6)} smp</td><td class="mono">${show(lo, 1)} dB</td>
      <td><input type="checkbox" data-bc="${esc(ch.name)}" data-f="on" ${c.on ? 'checked' : ''}></td><td><button class="sm ghost" data-bsc="${k}" title="${_t('Insert a low shelf for baffle step compensation into this way')}">BSC shelf</button></td></tr>`; }).join('')}</table>
  <div class="bar"><button class="sm" id="geoApply" title="${_t('Delays = smallest current delay + geometric lead')}">${_t('Apply lead as delays')}</button>
    <label class="field" title="${_t('How much of the step to compensate (full ≈ 6 dB, usually 3–5 dB in a room)')}">${_t('BSC amount')} <input data-bf="bsc" value="${show(B.bsc, 1)}"> dB</label>
    <label class="lg"><input type="checkbox" id="vBaf" ${S.view.baf ? 'checked' : ''}>${_t('Baffle step in the graph')}</label></div>
  <p class="muted">${_t('BAF_NOTE')}</p>`;
}

// ---------- Timing ----------
function groupDelayUs(p, ch, f) { // minimum-phase parts only (IIR + master EQ); FIR latency is handled separately
  const ds = effBq(ch).filter(b => b.enabled && b.known && b.type !== 'ftUnity' && !linActive(p, ch, b)).map(b => DSP.design(b, S.fs)).concat(eqDesigns(p));
  const ph = fr => ds.reduce((a, d) => { const h = DSP.biquadH(d.b, d.a, fr, S.fs); return a + Math.atan2(h[1], h[0]); }, 0);
  const f1 = f * 0.99, f2 = f * 1.01; let dp = ph(f2) - ph(f1); while (dp > Math.PI) dp -= 2 * Math.PI; while (dp < -Math.PI) dp += 2 * Math.PI;
  return -dp / (2 * Math.PI * (f2 - f1)) * 1e6;
}
function xoverFreq(p, A, B) { // where the electrical levels of two neighbouring ways cross
  const ra = elecResp(p, A, FREQS, 0, 0), rb = elecResp(p, B, FREQS, 0, 0), db = h => 20 * Math.log10(Math.max(1e-9, Math.hypot(...h)));
  const mx = Math.max(...FREQS.map((f, i) => f >= 20 && f <= 20000 ? Math.max(db(ra[i]), db(rb[i])) : -200));
  let best = 1e9, fi = -1; FREQS.forEach((f, i) => { if (f < 20 || f > 20000) return; const a = db(ra[i]), b = db(rb[i]); if (a < mx - 24 || b < mx - 24) return; const d = Math.abs(a - b); if (d < best) { best = d; fi = i; } });
  return fi < 0 ? null : FREQS[fi];
}
function renderTiming() {
  const el = $('#timing'); if (!el || !S.model) return; const p = S.model.presets[S.pi], g = geo(), ear = g.sim ? g.test : g.ear;
  const rows = p.channels.map((ch, k) => {
    const dsp = p.gdelay + ch.delay, fc = firCoefs(p, ch);
    let fir = 0; if (fc && fc.c.length) { let m = 0, mi = 0; fc.c.forEach((v, i) => { if (Math.abs(v) > m) { m = Math.abs(v); mi = i; } }); fir = mi / S.fs * 1e6; }
    const path = pathCm(ch, ear) / 0.0343; return { k, ch, dsp, fir, path, tot: dsp + fir + path };
  });
  const mn = Math.min(...rows.map(r => r.tot)), mx = Math.max(...rows.map(r => r.tot)) || 1, ms = v => show(v / 1000, 3);
  const seg = (v, cls, t) => v > 0 ? `<i class="${cls}" style="width:${v / mx * 100}%" title="${t}: ${ms(v)} ms"></i>` : '';
  const pairs = []; for (let k = 0; k + 1 < rows.length; k++) { const A = rows[k], B = rows[k + 1], f = xoverFreq(p, A.ch, B.ch); if (!f) continue;
    const ga = groupDelayUs(p, A.ch, f), gb = groupDelayUs(p, B.ch, f), ta = A.tot + ga, tb = B.tot + gb, d = tb - ta;
    pairs.push({ A, B, f, ga, gb, ta, tb, d, deg: ((d * 1e-6 * f * 360) % 360 + 540) % 360 - 180 }); }
  el.innerHTML = `<div class="g2"><div><p class="muted">${_t('Arrival of the main impulse at the ear')}</p><table class="gt tm"><tr><th>${_t('Way')}</th><th>${_t('DSP delay')}</th><th>${_t('FIR latency')}</th><th>${_t('Path')}</th><th>${_t('Arrival')}</th><th>${_t('relative')}</th></tr>
  ${rows.map(r => `<tr><td style="color:${CH_COL[r.k % 6]}">${esc(r.ch.name)}</td><td class="mono">${ms(r.dsp)} ms <small>${Math.round(r.dsp * S.fs / 1e6)} smp</small></td><td class="mono">${ms(r.fir)} ms</td><td class="mono">${ms(r.path)} ms <small>${show(pathCm(r.ch, ear), 1)} cm</small></td><td class="mono"><b>${ms(r.tot)} ms</b></td><td class="mono">${r.tot - mn < 1 ? '±0' : '+' + ms(r.tot - mn)} ms</td></tr>
    <tr class="bars"><td></td><td colspan="5"><div class="tbar">${seg(r.dsp, 'tb-d', _t('DSP delay'))}${seg(r.fir, 'tb-f', _t('FIR latency'))}${seg(r.path, 'tb-p', _t('Path'))}</div></td></tr>`).join('')}</table>
  <p class="muted"><i class="lgd tb-d"></i>${_t('DSP delay (global + channel)')} <i class="lgd tb-f"></i>${_t('FIR latency')} <i class="lgd tb-p"></i>${_t('Path')}</p></div>
  <div><p class="muted">${_t('At the crossover points, including the delay of the minimum-phase filters (IIR + master EQ) at the crossover frequency')}</p><table class="gt tm"><tr><th>${_t('Crossover point')}</th><th>${_t('Filter delay')}</th><th>${_t('Arrival')}</th><th title="${_t('Positive: the upper way arrives later')}">${_t('Offset')}</th></tr>
  ${pairs.length ? pairs.map(q => `<tr><td><b style="color:${CH_COL[q.A.k % 6]}">${esc(q.A.ch.name)}</b> ↔ <b style="color:${CH_COL[q.B.k % 6]}">${esc(q.B.ch.name)}</b><br><small>~${fShow(roundF(q.f))} Hz</small></td>
    <td class="mono">${ms(q.ga)} / ${ms(q.gb)} ms</td><td class="mono">${ms(q.ta)} / ${ms(q.tb)} ms</td><td class="mono ${Math.abs(q.deg) < 30 ? 'ok' : Math.abs(q.deg) < 60 ? 'hint' : 'warn'}">${q.d >= 0 ? '+' : '−'}${ms(Math.abs(q.d))} ms<br><small>${show(q.deg, 0)}° ${_t('at fc')}</small></td></tr>`).join('') : `<tr><td colspan="4" class="muted">${_t('no crossover points found')}</td></tr>`}</table>
  <p class="muted">${_t("Purely electrical plus geometry, without the drivers' own phase. With measurements, the delay assistant is what counts.")}</p></div></div>`;
}

// ---------- Master-EQ ----------
function renderEq() {
  const el = $('#meq'); if (!el || !S.model) return; const p = S.model.presets[S.pi], q = p.eq;
  if (!q) { el.innerHTML = `<p class="muted">${_t('No master EQ in this file.')}</p>`; return; }
  el.innerHTML = `<div class="bar"><label class="lg"><input type="checkbox" data-eqon ${q.on ? 'checked' : ''}>${_t('active in preset {n}', { n: esc(p.index) })}</label><span class="muted">${_t('acts on all ways, before the crossover')}</span></div>
  ${typeof eqInFirBox === 'function' ? eqInFirBox(p) : ''}
  <table class="bq eqt"><thead><tr><th>#</th><th></th><th>${_t('Type')}</th><th>f / Hz</th><th>Gain</th><th>Q</th>${typeof inFirGen === 'function' && inFirGen(p) ? `<th>${_t('Implementation')}</th>` : ''}</tr></thead><tbody>
  ${q.bands.map((b, j) => { const known = EQ_TYPES[b.type] != null; return `<tr class="${b.enabled && q.on && b.gain !== 0 ? '' : 'off'}"><td>${j + 1}</td><td><input type="checkbox" data-eq="${j}" data-k="enabled" ${b.enabled ? 'checked' : ''}></td>
    <td class="muted">${known ? EQ_TYPES[b.type] : _t('type {t} (unchanged)', { t: b.type })}</td>
    <td><input class="n" data-eq="${j}" data-k="f" value="${fShow(b.f)}" ${known ? '' : 'disabled'}></td><td><input class="n" data-eq="${j}" data-k="gain" value="${show(b.gain, 1)}" ${known ? '' : 'disabled'}></td><td><input class="n" data-eq="${j}" data-k="q" value="${show(b.q, 3)}" ${known ? '' : 'disabled'}></td>${typeof inFirGen === 'function' && inFirGen(p) ? `<td><span class="seg iseg"><button class="sm ${b.fir ? '' : 'on'}" data-eqfir="${j}" data-v="0" title="${_t('as a biquad in the amp')}">IIR</button><button class="sm ${b.fir ? 'on fir' : ''}" data-eqfir="${j}" data-v="1" ${known ? '' : 'disabled'} title="${_t('linear phase in the 4500-tap input FIR')}">FIR</button></span></td>` : ''}</tr>`; }).join('')}</tbody></table>
  <p class="muted">${_t('EQ_NOTE')}</p>`;
}
function eqSet(j, key, raw) {
  const q = S.model.presets[S.pi].eq, b = q.bands[j];
  if (key === 'enabled') b.enabled = raw; else { const v = num(raw); if (!isFinite(v)) return; const L = { f: [10, 22000], gain: [-15, 15], q: [0.1, 20] }[key]; b[key] = Math.max(L[0], Math.min(L[1], v)); }
}

// ---------- Limiter & Headroom ----------
function renderLim() {
  const el = $('#lim'); if (!el || !S.model) return; const p = S.model.presets[S.pi];
  const atMs = a => a > 0 && a < 1 ? 1 / ((1 - a) * 40000) * 1000 : NaN, relMs = a => a > 0 && a < 1 ? limRelMs(1 / (1 - a)) : NaN; // same conversions as the amp's limiter packet
  const hr = p.channels.map((ch, k) => { const r = elecResp(p, ch, FREQS, 0, 0); let mx = -200, fm = 0; FREQS.forEach((f, i) => { if (f < 10 || f > 20000) return; const d = 20 * Math.log10(Math.max(1e-9, Math.hypot(...r[i]))); if (d > mx) { mx = d; fm = f; } }); return { k, ch, mx, fm }; });
  el.innerHTML = `<table class="gt"><tr><th>${_t('Way')}</th><th title="${_t('Highest gain of the whole chain (gain, filters, master EQ) between 10 Hz and 20 kHz')}">${_t('max. boost')}</th><th>Headroom</th>${S.limiter ? `<th>${_t('Power')}</th><th>${_t('Impedance')}</th><th title="U = √(P·Z)">U rms</th><th title="${_t('Raw value from the file')}">${_t('Threshold (raw)')}</th><th>${_t('Attack')}</th><th>${_t('Release')}</th>` : ''}</tr>
  ${hr.map(h => { const L = S.limiter && S.limiter.find(l => l.n === h.ch.group); const bad = h.mx > 0.05;
    return `<tr><td style="color:${CH_COL[h.k % 6]}">${esc(h.ch.name)}</td><td class="mono">${h.mx >= 0 ? '+' : ''}${show(h.mx, 1)} dB <small>@ ${fShow(roundF(h.fm))} Hz</small></td>
      <td class="${bad ? 'warn' : 'ok'}">${bad ? '⚠ ' + _t('clips at full scale – lower the gain by {d} dB or feed a lower level', { d: show(Math.ceil(h.mx * 10) / 10, 1) }) : _t('{d} dB headroom', { d: show(-h.mx, 1) })}</td>
      ${L ? `<td class="mono">${L.pw} W</td><td class="mono">${L.imp} Ω</td><td class="mono">${show(Math.sqrt(L.pw * L.imp), 1)} V</td><td class="mono">${show(L.th, 3)}</td><td class="mono">${show(atMs(L.at), 0)} ms</td><td class="mono">${show(relMs(L.rel), 0)} ms</td>` : S.limiter ? '<td colspan="6"></td>' : ''}</tr>`; }).join('')}</table>
  ${S.limiter ? `<p class="muted">${_t("Limiter values from the config file. They're device-wide; with an amp connected, set them per preset in the channel's “Limiter” tab.")}</p>` : ''}`;
}

// ---------- Delay assistant ----------
function delayAssist(p) {
  const out = [];
  for (let k = 0; k + 1 < p.channels.length; k++) {
    const A = p.channels[k], B = p.channels[k + 1], ma = S.meas[p.index + '/' + A.group], mb = S.meas[p.index + '/' + B.group];
    if (!ma || !mb || !ma.phase || !mb.phase) { out.push({ k, A, B, need: true }); continue; }
    const ha = chResp(p, A, true, 0), hb = chResp(p, B, true, 0), db = h => 20 * Math.log10(Math.max(1e-9, Math.hypot(...h)));
    const smax = Math.max(...FREQS.map((_, i) => Math.max(db(ha[i]), db(hb[i]))));
    let fi = -1, best = 1e9; FREQS.forEach((f, i) => { if (f < 20 || f > 20000) return; const a = db(ha[i]), b = db(hb[i]); if (a < smax - 20 || b < smax - 20) return; const d = Math.abs(a - b); if (d < best) { best = d; fi = i; } });
    if (fi < 0) { out.push({ k, A, B, nox: true }); continue; }
    const fc = FREQS[fi], band = FREQS.map((f, i) => i).filter(i => FREQS[i] > fc / 1.6 && FREQS[i] < fc * 1.6);
    const w = band.map(i => Math.hypot(...ha[i]) * Math.hypot(...hb[i])), W = w.reduce((a, b) => a + b, 0);
    const score = (us, s) => band.reduce((acc, i, j) => { const f = FREQS[i], ph = -2 * Math.PI * f * us * 1e-6, r = cmul(hb[i], [Math.cos(ph) * s, Math.sin(ph) * s]);
      const d = Math.atan2(ha[i][1], ha[i][0]) - Math.atan2(r[1], r[0]); return acc + w[j] * Math.cos(d); }, 0) / W;
    const step = 1e6 / S.fs, lim = Math.min(2270, 0.75e6 / fc); let opt = { us: 0, s: 1, v: score(0, 1) };
    // avoid equivalent solutions (inverted + half a period): prefer a small shift without inverting
    const pen = (us, s) => 0.04 * Math.abs(us) * fc / 1e6 + (s < 0 ? 0.04 : 0);
    let optP = opt.v;
    for (const s of [1, -1]) for (let us = -lim; us <= lim; us += step) { const v = score(us, s), vp = v - pen(us, s); if (vp > optP + 1e-9) { opt = { us, s, v }; optP = vp; } }
    const now = score(0, 1), phd = ((Math.atan2(ha[fi][1], ha[fi][0]) - Math.atan2(hb[fi][1], hb[fi][0])) * 180 / Math.PI + 540) % 360 - 180;
    const sumDb = (us, s) => { const f = fc, ph = -2 * Math.PI * f * us * 1e-6, r = cmul(hb[fi], [Math.cos(ph) * s, Math.sin(ph) * s]); return db([ha[fi][0] + r[0], ha[fi][1] + r[1]]); };
    let notch = 0, nf = fc; band.forEach(i => { const d = 20 * Math.log10(Math.max(1e-9, Math.hypot(ha[i][0] - hb[i][0], ha[i][1] - hb[i][1])) / (Math.hypot(...ha[i]) + Math.hypot(...hb[i]))); if (d < notch) { notch = d; nf = FREQS[i]; } });
    out.push({ k, A, B, fc, phd, now, opt, gain: sumDb(opt.us, opt.s) - sumDb(0, 1), notch, nf, worth: (Math.abs(opt.us) >= step * 0.99 || opt.s < 0) && opt.v - now > 0.02 });
  }
  return out;
}
function renderAssist() {
  const el = $('#assist'); if (!el || !S.model) return; const p = S.model.presets[S.pi];
  if (!S.view.meas) { el.innerHTML = `<p class="muted">${_t('“Include measurements” is off.')}</p>`; return; }
  const rs = delayAssist(p); S.assist = rs;
  el.innerHTML = rs.map((r, n) => {
    const head = `<b style="color:${CH_COL[r.k % 6]}">${esc(r.A.name)}</b> ↔ <b style="color:${CH_COL[(r.k + 1) % 6]}">${esc(r.B.name)}</b>`;
    if (r.need) return `<p>${head}: <span class="muted">${_t('load measurements of both ways with phase (REW, same timing reference)')}</span></p>`;
    if (r.nox) return `<p>${head}: <span class="muted">${_t('no crossover point found')}</span></p>`;
    const sug = r.worth ? `${_t('Suggestion:')} <b>${esc(r.B.name)} ${r.opt.us >= 0 ? '+' : '−'}${show(Math.abs(r.opt.us) / 1000, 3)} ms</b> (${r.opt.us >= 0 ? '+' : '−'}${Math.round(Math.abs(r.opt.us) * S.fs / 1e6)} smp)${r.opt.s < 0 ? ` <b>${_t('and invert polarity')}</b>` : ''} → ${_t('{d} dB more at fc', { d: show(r.gain, 1) })} <button class="sm" data-assist="${n}">${_t('Apply')}</button>`
      : `<span class="ok">${_t('fine – no better delay within reach')}</span>`;
    return `<div class="as"><p>${head} · ${_t('crossover')} ~${fShow(roundF(r.fc))} Hz · ${_t('phase difference')} ${show(r.phd, 0)}° · ${_t('match')} ${pct(Math.max(0, r.now))}</p><p>${sug}</p>
      <p class="${r.notch < -20 ? 'ok' : r.notch < -12 ? 'hint' : 'warn'}">${_t('Reverse-polarity test ({w} inverted): notch {d} dB at {f} Hz', { w: esc(r.B.name), d: show(r.notch, 0), f: fShow(roundF(r.nf)) })} ${r.notch < -20 ? '– ' + _t('deep, the ways line up well') : '– ' + _t('too shallow, the ways are not in phase yet')}</p></div>`;
  }).join('') + `<p class="muted">${_t('Only searches within ±¾ period of the crossover frequency around the current value. Measurements: one per driver with the same timing reference (REW loopback or acoustic reference), mic at the listening position.')}</p>`;
}
function applyAssist(n) {
  const r = S.assist && S.assist[n]; if (!r || !r.worth) return; const p = S.model.presets[S.pi], B = r.B;
  B.delay = Math.round(B.delay + r.opt.us); if (r.opt.s < 0) B.invert = !B.invert;
  if (B.delay < 0) { const add = -B.delay; p.channels.forEach(c => { if (c !== B) c.delay += add; }); B.delay = 0; }
  commit(); renderAll(); toast(`${B.name}: Delay ${show(B.delay / 1000, 3)} ms${r.opt.s < 0 ? ', ' + _t('polarity inverted') : ''}`);
}

// ---------- Graph ----------
const cv = () => $('#graph');
let G = null; // graph geometry
function draw() {
  const c = cv(); if (!c || !S.model) return;
  const dpr = window.devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight;
  if (c.width !== W * dpr || c.height !== H * dpr) { c.width = W * dpr; c.height = H * dpr; }
  const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
  const p = S.model.presets[S.pi];
  if (typeof rewAngUI === 'function') rewAngUI(p);
  if (S.view.time) return drawTime(x, W, H, p);
  if (S.view.dist) return rewDrawDist(x, W, H, p);
  const useMeas = S.view.meas;
  const ref = Math.min(...p.channels.map(ch => chLatency(p, ch)));
  const resp = p.channels.map(ch => chResp(p, ch.mute ? { ...ch, mute: false } : ch, useMeas, ref)); // show muted ways faded
  const aud = p.channels.map((_, k) => chAudible(p, k));
  const sum = FREQS.map((_, i) => resp.reduce((a, r, k) => S.view.hide[k] || !aud[k] ? a : [a[0] + r[i][0], a[1] + r[i][1]], [0, 0]));
  const db = h => 20 * Math.log10(Math.max(1e-9, Math.hypot(h[0], h[1])));
  let mx = -200; resp.forEach((r, k) => { if (!S.view.hide[k]) r.forEach(h => mx = Math.max(mx, db(h))); }); if (S.view.sum) sum.forEach(h => mx = Math.max(mx, db(h)));
  if (mx < -150) mx = 0;
  const top = S.view.range, bot = -S.view.range;
  const nLow = (S.view.phase ? 1 : 0) + (S.view.pre ? 1 : 0);
  const padL = 44, padR = 12, padT = 10, phH = nLow ? Math.round(H * (nLow === 2 ? 0.22 : 0.32)) : 0, gap = nLow ? 18 : 0, padB = 22;
  const mH = H - padT - padB - nLow * (phH + gap);
  const fx = f => padL + (W - padL - padR) * Math.log(f / GMIN) / Math.log(GMAX / GMIN);
  const yd = d => padT + mH * (top - d) / (top - bot);
  G = { fx, yd, padL, padR, padT, mH, W, H, top, bot, xf: px => GMIN * Math.pow(GMAX / GMIN, (px - padL) / (W - padL - padR)), dy: py => top - (py - padT) / mH * (top - bot) };
  // grid
  x.font = '11px ui-monospace, Consolas, monospace'; x.textBaseline = 'middle';
  const grid = (y0, y1) => {
    for (let d = 1; d <= 10000; d *= 10) for (let k = 1; k < 10; k++) { const f = d * k; if (f < GMIN || f > GMAX) continue;
      x.strokeStyle = k === 1 ? '#2c3540' : '#1c232b'; x.beginPath(); x.moveTo(fx(f) + .5, y0); x.lineTo(fx(f) + .5, y1); x.stroke(); }
  };
  grid(padT, padT + mH);
  x.fillStyle = '#7d8896'; x.textAlign = 'right';
  const step = S.view.range / 4;
  for (let d = top; d >= bot; d -= step) { const y = Math.round(yd(d)) + .5; x.strokeStyle = d === 0 ? '#3d4855' : '#1c232b'; x.beginPath(); x.moveTo(padL, y); x.lineTo(W - padR, y); x.stroke(); x.fillText(d, padL - 6, y); }
  x.textAlign = 'center';
  for (const f of [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000]) x.fillText(f >= 1000 ? f / 1000 + 'k' : f, fx(f), H - 10);
  // curves
  const line = (pts, col, w, dash) => { x.save(); x.beginPath(); x.rect(padL, padT, W - padL - padR, mH); x.clip(); x.strokeStyle = col; x.lineWidth = w; x.setLineDash(dash || []); x.beginPath();
    pts.forEach((h, i) => { const X = fx(FREQS[i]), Y = yd(db(h)); i ? x.lineTo(X, Y) : x.moveTo(X, Y); }); x.stroke(); x.restore(); };
  resp.forEach((r, k) => { if (!S.view.hide[k]) line(r, CH_COL[k % 6] + (aud[k] ? '' : '55'), k === S.ci ? 2.2 : 1.4, aud[k] ? null : [4, 4]); });
  if (S.view.sum) line(sum, '#e9edf1', 1.6, [5, 3]);
  if (typeof rewDraw === 'function') rewDraw(p, line, aud);
  if (S.view.firDev !== false && typeof firErrCurve === 'function') p.channels.forEach((ch, k) => { if (S.view.hide[k]) return; const e = firErrCurve(p, ch); if (!e) return;
    const r = resp[k], real = r.map(h => db(h)), segs = []; let cur = null;
    FREQS.forEach((f, i) => { const bad = Number.isFinite(e[i]) && Math.abs(e[i]) > 0.3 && f <= GMAX; if (bad) { if (!cur) segs.push(cur = []); cur.push(i); } else cur = null; });
    if (!segs.length) return;
    x.save(); x.beginPath(); x.rect(padL, padT, W - padL - padR, mH); x.clip();
    segs.forEach(sg => { if (sg.length < 2) return; x.beginPath(); sg.forEach((i, j) => { const X = fx(FREQS[i]), Y = yd(real[i]); j ? x.lineTo(X, Y) : x.moveTo(X, Y); });
      for (let j = sg.length - 1; j >= 0; j--) { const i = sg[j]; x.lineTo(fx(FREQS[i]), yd(real[i] - e[i])); } x.closePath(); x.fillStyle = 'rgba(255,123,114,.16)'; x.fill();
      x.beginPath(); sg.forEach((i, j) => { const X = fx(FREQS[i]), Y = yd(real[i] - e[i]); j ? x.lineTo(X, Y) : x.moveTo(X, Y); }); x.strokeStyle = '#ff7b72'; x.lineWidth = 1.3; x.setLineDash([4, 3]); x.stroke(); x.setLineDash([]); });
    x.restore(); });
  const decR = S.dec && S.dec.pi === S.pi && S.dec.clone ? chResp(p, S.dec.clone, useMeas, ref) : null;
  if (decR) line(decR, '#ffd84d', 1.8, [7, 3]);
  // phase: continuous (no ±180° jumps). Each way runs on from its loudest point; neighbours are put on
  // the same turn where they cross over. Faded where a way is more than 20 dB below the loudest one.
  if (S.view.phase) {
    const y0 = padT + mH + gap;
    { const sel = $('#vPhWay'), names = p.channels.map(c => c.name), k = names.join('|') + LANG; if (sel && sel.dataset.k !== k) { sel.dataset.k = k;
        sel.innerHTML = `<option value="">${_t('earliest way')}</option>` + names.map(n => `<option>${esc(n)}</option>`).join('') + `<option value="*">${_t('each way on its own')}</option>`; }
      if (sel) { if (S.view.phWay && S.view.phWay !== '*' && !names.includes(S.view.phWay)) S.view.phWay = null; sel.value = S.view.phWay || ''; } }
    const PR = useMeas ? phaseRef(p, ref) : { t: (S.view.phOff || 0) / 1000, name: null }; G.phRef = PR;
    const dbs = r => r.map(h => db(h)), live = p.channels.map((ch, k) => !ch.mute);
    const top = FREQS.map((_, i) => Math.max(...resp.map((r, k) => live[k] ? db(r[i]) : -300)));
    const perWay = S.view.phWay === '*', ARR = useMeas ? wayArrivals(p, ref) : p.channels.map(() => null); G.phArr = ARR;
    const unwrapC = (pts, tt = PR.t) => { const o = new Array(pts.length).fill(NaN); let last = null, acc = 0;
      pts.forEach((h, i) => { if ((PR.fmax && FREQS[i] > PR.fmax) || Math.hypot(h[0], h[1]) < 1e-6) return;
        const v = Math.atan2(h[1], h[0]) * 180 / Math.PI + 360 * FREQS[i] * tt; if (last === null) acc = v; else { let d = v - last; d -= 360 * Math.round(d / 360); acc += d; } last = v; o[i] = acc; }); return o; };
    const shift = (a, s) => a.map(v => v + s);
    const off = (S.view.phOff || 0) / 1000, U = resp.map((r, k) => unwrapC(r, perWay ? (ARR[k] != null ? ARR[k] : (chLatency(p, p.channels[k]) - ref) * 1e-6) + off : PR.t)), D = resp.map(dbs); // per way: each without its own arrival time
    const loudest = k => { let bi = -1, bv = -1e9; D[k].forEach((v, i) => { if (Number.isFinite(U[k][i]) && v > bv) { bv = v; bi = i; } }); return bi; };
    resp.forEach((_, k) => { let s = 0, j = -1;
      if (k > 0) { let best = 1e9; D[k].forEach((v, i) => { if (!Number.isFinite(U[k][i]) || !Number.isFinite(U[k - 1][i]) || Math.max(v, D[k - 1][i]) < top[i] - 20) return; const d = Math.abs(v - D[k - 1][i]); if (d < best) { best = d; j = i; } }); }
      if (j >= 0) s = 360 * Math.round((U[k - 1][j] - U[k][j]) / 360); // same turn as the neighbour at the crossover
      else { const i = loudest(k); if (i >= 0) s = -360 * Math.round(U[k][i] / 360); }
      U[k] = shift(U[k], s); });
    const near = (a) => { if (!resp.length) return a; let kk = 0, i0 = loudest(0); resp.forEach((_, k) => { const i = loudest(k); if (i >= 0 && D[k][i] > (i0 >= 0 ? D[kk][i0] : -1e9)) { kk = k; i0 = i; } });
      return i0 >= 0 && Number.isFinite(a[i0]) ? shift(a, 360 * Math.round((U[kk][i0] - a[i0]) / 360)) : a; };
    const sumU = S.view.sum && !perWay ? near(unwrapC(sum)) : null, decU = decR && !perWay ? near(unwrapC(decR)) : null; // a sum has no single arrival time of its own
    let mx = 180; resp.forEach((_, k) => { if (S.view.hide[k]) return; U[k].forEach((v, i) => { if (Number.isFinite(v) && D[k][i] > top[i] - 20) mx = Math.max(mx, Math.abs(v)); }); });
    const R = S.view.phR || Math.min(720, Math.ceil(mx / 90) * 90), yp = d => y0 + phH * (R - d) / (2 * R), stp = R > 360 ? 180 : R > 90 ? 90 : 45; // fixed range if chosen, always centred on 0°
    grid(y0, y0 + phH);
    x.textAlign = 'right'; x.fillStyle = '#7d8896';
    for (let d = R; d >= -R; d -= stp) { const y = Math.round(yp(d)) + .5; x.strokeStyle = d === 0 ? '#3d4855' : '#1c232b'; x.beginPath(); x.moveTo(padL, y); x.lineTo(W - padR, y); x.stroke(); x.fillText(d + '°', padL - 6, y); }
    const pl = (A, col, w, dash, rel) => { x.save(); x.beginPath(); x.rect(padL, y0, W - padL - padR, phH); x.clip(); x.lineWidth = w; x.setLineDash(dash || []);
      for (const strong of [false, true]) { x.strokeStyle = strong ? col : col.slice(0, 7) + '40'; x.beginPath(); let on = false;
        A.forEach((v, i) => { const ok = Number.isFinite(v) && (!strong || !rel || rel[i]); if (!ok) { on = false; return; } const X = fx(FREQS[i]), Y = yp(v); on ? x.lineTo(X, Y) : x.moveTo(X, Y); on = true; }); x.stroke(); }
      x.restore(); };
    resp.forEach((r, k) => { if (!S.view.hide[k]) pl(U[k], CH_COL[k % 6] + (aud[k] ? '' : '55'), k === S.ci ? 1.8 : 1.1, aud[k] ? null : [4, 4], D[k].map((v, i) => v > top[i] - 20)); });
    if (decU) pl(decU, '#ffd84d', 1.5, [7, 3]);
    if (sumU) pl(sumU, '#e9edf1', 1.3, [5, 3]);
    G.phase = { y0, phH };
  }
  { const eqd = eqDesigns(p); if (eqd.length) { const h = FREQS.map(f => eqd.reduce((a, d) => cmul(a, DSP.biquadH(d.b, d.a, f, S.fs)), [1, 0])); line(h, '#f0a33a', 1.4, [6, 3]);
      const j = FREQS.findIndex(f => f >= 12000); x.fillStyle = '#f0a33a'; x.textAlign = 'left'; x.font = '10px ui-monospace, Consolas, monospace'; x.fillText('Master-EQ', fx(FREQS[j]), yd(db(h[j])) - 8); } }
  if (S.view.baf) { p.channels.forEach((ch, k) => { if (S.view.hide[k]) return; const h = baffleResp(ch, FREQS); line(h, CH_COL[k % 6], 1.3, [2, 3]);
      const j = FREQS.findIndex(f => f >= 25); x.fillStyle = CH_COL[k % 6]; x.textAlign = 'left'; x.font = '10px ui-monospace, Consolas, monospace'; x.fillText(`Baffle ${esc(ch.name)}`, fx(FREQS[j]) + 2, yd(db(h[j])) + 9 + k * 11); }); }
  if (S.view.pre) {
    const y0 = padT + mH + gap + (S.view.phase ? phH + gap : 0);
    const series = []; p.channels.forEach((ch, k) => { if (S.view.hide[k]) return; const g = firCoefs(p, ch); if (!g || !g.c.length || (ch.fir.src === 'gen' && !g.lin)) return; series.push([preRing(g.key, g.c).curve, CH_COL[k % 6], k === S.ci ? 1.9 : 1.2]); });
    const sm = p.apptype === '1' ? prSum(p) : null; if (sm && S.view.sum) series.push([sm.curve, '#e9edf1', 1.3, [5, 3]]);
    let tmax = 3; series.forEach(([c]) => c.forEach(([f, t]) => { if (t != null) tmax = Math.max(tmax, t / prThresh(f) * 0 + t); })); tmax = Math.min(10, Math.ceil(Math.max(tmax, ...PR_TH.map(t => t[1]).filter((_, i) => i < 3)) ));
    const yt = t => y0 + phH * (1 - Math.min(t, tmax) / tmax);
    grid(y0, y0 + phH);
    x.textAlign = 'right'; x.fillStyle = '#7d8896';
    for (let t = 0; t <= tmax; t += tmax > 6 ? 2 : 1) { const y = Math.round(yt(t)) + .5; x.strokeStyle = t === 0 ? '#3d4855' : '#1c232b'; x.beginPath(); x.moveTo(padL, y); x.lineTo(W - padR, y); x.stroke(); x.fillText(t + ' ms', padL - 4, y); }
    // threshold + yellow zone from 50 %
    x.save(); x.beginPath(); for (let f = 100, i = 0; f <= 20000; f *= 1.05, i++) { const X = fx(f), Y = yt(prThresh(f) * 0.5); i ? x.lineTo(X, Y) : x.moveTo(X, Y); }
    for (let f = 20000; f >= 100; f /= 1.05) x.lineTo(fx(f), yt(prThresh(f))); x.closePath(); x.fillStyle = 'rgba(240,192,74,.08)'; x.fill();
    x.beginPath(); for (let f = 100, i = 0; f <= 20000; f *= 1.05, i++) { const X = fx(f), Y = yt(prThresh(f)); i ? x.lineTo(X, Y) : x.moveTo(X, Y); }
    x.strokeStyle = '#f07a6a'; x.setLineDash([4, 3]); x.lineWidth = 1.2; x.stroke(); x.restore();
    x.fillStyle = '#f07a6a'; x.textAlign = 'left'; x.fillText(_t('Audibility threshold'), fx(110), yt(prThresh(110)) - 8);
    series.forEach(([c, col, lw, dash]) => { x.save(); x.strokeStyle = col; x.lineWidth = lw; x.setLineDash(dash || []); x.beginPath(); let pen = false;
      c.forEach(([f, t]) => { if (t == null) { pen = false; return; } const X = fx(f), Y = yt(t); pen ? x.lineTo(X, Y) : x.moveTo(X, Y); pen = true; }); x.stroke(); x.restore(); });
    if (!series.length) { x.fillStyle = '#7d8896'; x.textAlign = 'center'; x.fillText(p.apptype === '1' ? _t('no linear-phase parts – no pre-ringing') : _t('Pre-ringing only exists in FIR mode'), (padL + W - padR) / 2, y0 + phH / 2); }
    G.pre = { y0, phH, tmax };
  }
  // handles of the selected channel
  const ch = p.channels[S.ci]; G.handles = [];
  if (ch && !S.view.hide[S.ci]) {
    const r = resp[S.ci];
    ch.bq.forEach((b, i) => {
      if (!b.enabled || !b.known || b.type === 'ftUnity' || b.type === 'xoChild') return;
      const X = fx(Math.min(GMAX, Math.max(GMIN, b.f)));
      let Y;
      if (b.type === 'ftLT') Y = yd(Math.max(bot, Math.min(top, 40 * Math.log10(b.f / b.fp)))); // handle: f₀ and bass boost
      else if (HAS_GAIN[b.type]) Y = yd(Math.max(bot, Math.min(top, b.gain)));
      else { const j = FREQS.findIndex(f => f >= b.f); Y = yd(Math.max(bot, Math.min(top, db(r[Math.max(0, j)])))); }
      G.handles.push({ i, X, Y });
      const wl = typeof firWarnRows === 'function' ? firWarnRows(p, ch)[i] : null, col = wl ? (wl.lvl === 'r' ? '#ff7b72' : '#e3b341') : CH_COL[S.ci % 6], hot = S.hot === i;
      if (hot) { x.beginPath(); x.arc(X, Y, 9, 0, 7); x.fillStyle = col + '2e'; x.fill(); x.lineWidth = 1.2; x.strokeStyle = col; x.stroke(); }
      x.beginPath(); x.arc(X, Y, hot ? 4.5 : 4, 0, 7); x.fillStyle = col; x.fill(); x.lineWidth = 1.5; x.strokeStyle = '#0f1317'; x.stroke();
      x.textAlign = 'center';
      if (hot) { const lab = `${i + 1} · ${TYPE_LABEL[b.type] || ''}`; x.font = '600 10.5px system-ui, sans-serif'; const w = x.measureText(lab).width + 16, yb = Y - 29;
        x.fillStyle = col; x.beginPath(); if (x.roundRect) x.roundRect(X - w / 2, yb, w, 17, 8.5); else x.rect(X - w / 2, yb, w, 17); x.fill(); x.fillStyle = '#111'; x.fillText(lab, X, yb + 9); }
      else { x.fillStyle = col; x.font = '600 10px ui-monospace, Consolas, monospace'; x.fillText(i + 1, X, Y - 11); }
    });
  }
  // cursor
  if (S.cursor) {
    const { px } = S.cursor; const f = G.xf(px);
    if (f >= GMIN && f <= GMAX) {
      x.strokeStyle = '#56616e'; x.setLineDash([2, 3]); x.beginPath(); x.moveTo(px + .5, padT); x.lineTo(px + .5, padT + mH); x.stroke(); x.setLineDash([]);
      const j = Math.min(NF - 1, Math.round((NF - 1) * Math.log(f / FMIN) / Math.log(FMAX / FMIN)));
      const parts = [fShow(FREQS[j]) + ' Hz'];
      resp.forEach((r, k) => { if (!S.view.hide[k]) parts.push(`<b style="color:${CH_COL[k % 6]}">${esc(p.channels[k].name)}</b> ${show(db(r[j]), 1)}`); });
      if (S.view.sum) parts.push(`<b>Σ</b> ${show(db(sum[j]), 1)}`);
      $('#readout').innerHTML = parts.join(' &nbsp;·&nbsp; ') + ' dB';
    }
  } else $('#readout').innerHTML = (useMeas && p.channels.some(ch => S.meas[p.index + '/' + ch.group]) ? _t('Acoustic: measurement × filters where a measurement is loaded') : _t('Electrical (filters only) · common delay removed from the phase'))
    + (S.view.phase && S.view.phWay === '*' ? ' · ' + _t('phase of each way without its own arrival time – shape only, timing below') : S.view.phase && G.phRef && (G.phRef.name || G.phRef.t) ? ' · ' + (G.phRef.name ? _t(S.view.phWay ? 'phase without {t} ms flight time (reference: {w})' : 'phase without {t} ms flight time (earliest way: {w})', { t: show(G.phRef.t * 1000, 2), w: esc(G.phRef.name) }) : _t('phase shifted by {t} ms', { t: show(G.phRef.t * 1000, 2) })) : '')
    + (S.view.phase && G.phArr && G.phArr.filter(v => v != null).length > 1 ? (() => { const A = G.phArr, t0 = Math.min(...A.filter(v => v != null));
        return '<br>' + _t('Arrival incl. delay') + ': ' + p.channels.map((ch, k) => A[k] == null ? '' : `<b style="color:${CH_COL[k % 6]}">${esc(ch.name)}</b> ${show(A[k] * 1000, 3)} ms${A[k] - t0 > 5e-6 ? ` (+${show((A[k] - t0) * 1000, 3)})` : ''}`).filter(Boolean).join(' · '); })() : '');
}
function drawTime(x, W, H, p) { // the time view shows what arrives at the ear unless told otherwise
  const tg = S.view.tTgt || 'ear', keep = S.view.rp; S.view.rp = tg === 'ear' ? 'lp' : tg === 'meas' ? null : keep;
  try { return drawTime0(x, W, H, p); } finally { S.view.rp = keep; }
}
function drawTime0(x, W, H, p) {
  G = { handles: [] };
  const fr = linFreqs(), N = LIN.N, ref = Math.min(...p.channels.map(ch => chLatency(p, ch)));
  const taper = f => f < 20000 ? 1 : f > 23000 ? 0 : 0.5 * (1 + Math.cos(Math.PI * (f - 20000) / 3000));
  const irOf = spec => { const re = new Float64Array(N), im = new Float64Array(N);
    for (let k = 0; k <= N / 2; k++) { const w = taper(fr[k]); re[k] = spec[k][0] * w; im[k] = spec[k][1] * w; if (k > 0 && k < N / 2) { re[N - k] = re[k]; im[N - k] = -im[k]; } }
    im[0] = 0; im[N / 2] = 0; fft(re, im, true); return re; };
  const vis = p.channels.map((ch, k) => k).filter(k => !S.view.hide[k]);
  const specs = {}; vis.forEach(k => specs[k] = chResp(p, p.channels[k], S.view.meas, ref, fr));
  const ARR = S.view.meas ? wayArrivals(p, ref) : p.channels.map(() => null);
  if (S.view.rp === 'lp') p.channels.forEach((ch, k) => { if (ARR[k] != null) return; // no measured flight time: take it from the driver positions
    const tt = pathTo(ch, lpPos(...viewAng())) / 34300; ARR[k] = tt + (chLatency(p, ch) - ref) * 1e-6; if (specs[k]) specs[k] = specs[k].map((h, i) => { const w = -2 * Math.PI * fr[i] * tt; return cmul(h, [Math.cos(w), Math.sin(w)]); }); });
  const sumS = fr.map((_, i) => vis.reduce((a, k) => [a[0] + specs[k][i][0], a[1] + specs[k][i][1]], [0, 0]));
  const irs = {}; vis.forEach(k => irs[k] = irOf(specs[k])); const irS = irOf(sumS);
  let P = 0, pm = 0; for (let n = 0; n < N / 2; n++) if (Math.abs(irS[n]) > pm) { pm = Math.abs(irS[n]); P = n; }
  // real flight time: 0 ms = the measurement's timing reference (the DSP latency all ways share is taken out),
  // each way sits where it really arrives. Otherwise 0 ms = peak of the sum.
  const arr = ARR.filter(v => v != null), abs = !S.view.tRel && arr.length > 0;
  let pre = Math.round(0.003 * S.fs), post = Math.round(0.012 * S.fs);
  if (abs) { const a0 = Math.min(...arr), a1 = Math.max(...arr); P = 0; pre = -Math.round(Math.max(0, a0 - 0.0015) * S.fs); post = Math.round((a1 + 0.008) * S.fs); }
  const n0 = Math.max(0, P - pre), n1 = Math.min(N - 1, P + post);
  const step = a => { const o = new Float64Array(n1 - n0 + 1); let acc = 0; for (let n = 0; n < n0; n++) acc += a[n]; for (let n = n0; n <= n1; n++) { acc += a[n]; o[n - n0] = acc; } return o; };
  const stS = step(irS), sm = Math.max(...stS.map(Math.abs)) || 1;
  // three layers: impulse and step on a time axis, group delay (phase turned into time) on a frequency axis
  const padL = 44, padR = 12, padT = 10, padB = 22, gap = 16, av = H - padT - padB - 2 * gap - 16, h2 = av * 0.29, hg = av - 2 * h2;
  const T2 = padT + h2 + gap, TL = T2 + h2 + 12, T3 = T2 + h2 + gap + 16; // step top, time labels, group delay top
  const tx = n => padL + (W - padL - padR) * (n - n0) / (n1 - n0), y1 = v => padT + h2 / 2 - v * h2 / 2 * 0.95, y2 = v => T2 + h2 / 2 - v * h2 / 2 * 0.95;
  x.font = '11px ui-monospace, Consolas, monospace'; x.textBaseline = 'middle';
  const ms0 = Math.ceil((n0 - P) / S.fs * 1000), ms1 = Math.floor((n1 - P) / S.fs * 1000);
  for (let ms = ms0; ms <= ms1; ms++) { const X = Math.round(tx(P + ms * S.fs / 1000)) + .5; x.strokeStyle = ms === 0 ? '#3d4855' : '#1c232b'; x.beginPath(); x.moveTo(X, padT); x.lineTo(X, padT + h2); x.moveTo(X, T2); x.lineTo(X, T2 + h2); x.stroke();
    x.fillStyle = '#7d8896'; x.textAlign = 'center'; x.fillText(ms + ' ms', X, TL); }
  [[y1, _t('Impulse')], [y2, _t('Step')]].forEach(([y, l]) => { x.strokeStyle = '#2c3540'; x.beginPath(); x.moveTo(padL, Math.round(y(0)) + .5); x.lineTo(W - padR, Math.round(y(0)) + .5); x.stroke(); x.fillStyle = '#7d8896'; x.textAlign = 'left'; x.fillText(l, padL + 4, y(0.9)); });
  const plot = (arr, y, col, lw, dash, off) => { x.save(); x.beginPath(); x.rect(padL, 0, W - padL - padR, T2 + h2); x.clip(); x.strokeStyle = col; x.lineWidth = lw; x.setLineDash(dash || []); x.beginPath();
    for (let n = n0; n <= n1; n++) { const v = off ? arr[n - n0] : arr[n]; const X = tx(n), Y = y(v); n === n0 ? x.moveTo(X, Y) : x.lineTo(X, Y); } x.stroke(); x.restore(); };
  vis.forEach(k => { plot(irs[k].map(v => v / pm), y1, CH_COL[k % 6], k === S.ci ? 1.6 : 1.1); plot([...step(irs[k])].map(v => v / sm), y2, CH_COL[k % 6], k === S.ci ? 1.6 : 1.1, null, true); });
  if (S.view.sum) { plot(irS.map(v => v / pm), y1, '#e9edf1', 1.4, [5, 3]); plot([...stS].map(v => v / sm), y2, '#e9edf1', 1.6, [5, 3], true); }
  if (abs) p.channels.forEach((ch, k) => { const v = ARR[k]; if (v == null || S.view.hide[k]) return; const X = Math.round(tx(v * S.fs)) + .5; // arrival markers
    x.save(); x.strokeStyle = CH_COL[k % 6]; x.globalAlpha = .7; x.setLineDash([3, 3]); x.beginPath(); x.moveTo(X, padT); x.lineTo(X, T2 + h2); x.stroke(); x.restore();
    x.fillStyle = CH_COL[k % 6]; x.textAlign = 'left'; x.fillText(`${ch.name} ${show(v * 1000, 3)}`, X + 3, padT + 10 + 12 * k); });
  // group delay: −dφ/dω of every way and of the sum, with the same time origin as above (so the
  // real or converted flight time is in it), smoothed to 1/24 octave, faded where a way doesn't count
  const df = S.fs / N, gdOf = spec => { const o = []; for (let f = 20; f <= 20000; f *= Math.pow(2, 1 / 24)) { const a = Math.max(1, Math.floor(f / 1.03 / df)), b = Math.min(N / 2 - 2, Math.ceil(f * 1.03 / df));
      let sw = 0, sg = 0, sm2 = 0; for (let i = a; i <= b; i++) { const u = spec[i + 1], v = spec[i - 1], re = u[0] * v[0] + u[1] * v[1], im = u[1] * v[0] - u[0] * v[1], w = spec[i][0] ** 2 + spec[i][1] ** 2;
        sg += w * -Math.atan2(im, re) / (2 * Math.PI * 2 * df); sw += w; sm2 += w; }
      o.push([f, sw ? sg / sw * 1000 - P / S.fs * 1000 : NaN, 10 * Math.log10(sm2 / Math.max(1, b - a + 1) + 1e-30)]); } return o; };
  const GD = {}; vis.forEach(k => GD[k] = gdOf(specs[k])); const GS = S.view.sum ? gdOf(sumS) : null;
  const topL = (GD[vis[0]] || []).map((_, i) => Math.max(...vis.map(k => GD[k][i][2])));
  const relv = []; vis.forEach(k => GD[k].forEach((g, i) => { if (g[2] > topL[i] - 20 && Number.isFinite(g[1])) relv.push(g[1]); })); relv.sort((a, b) => a - b);
  let g0 = relv.length ? relv[Math.floor(relv.length * 0.02)] : -1, g1 = relv.length ? relv[Math.floor(relv.length * 0.98)] : 5;
  if (abs) { g0 = Math.min(...arr) * 1000 - 0.5; g1 = Math.max(...arr) * 1000 + 2.5; } // around the arrivals: the bass's long group delay below ~50 Hz runs off the top
  else { g0 = Math.max(g0, -1); g1 = Math.min(g1, 4); }
  g0 = Math.floor(g0 * 2) / 2; g1 = Math.ceil(g1 * 2) / 2; if (g1 - g0 < 1) g1 = g0 + 1;
  const gfx = f => padL + (W - padL - padR) * Math.log(f / 20) / Math.log(1000), gy = v => T3 + hg * (g1 - v) / (g1 - g0);
  for (let d = 10; d <= 10000; d *= 10) for (let m = 1; m < 10; m++) { const f = d * m; if (f < 20 || f > 20000) continue; x.strokeStyle = m === 1 ? '#2c3540' : '#1c232b'; x.beginPath(); x.moveTo(gfx(f) + .5, T3); x.lineTo(gfx(f) + .5, T3 + hg); x.stroke(); }
  const gst = g1 - g0 > 6 ? 2 : g1 - g0 > 3 ? 1 : 0.5; x.textAlign = 'right';
  for (let v = Math.ceil(g0 / gst) * gst; v <= g1; v += gst) { const y = Math.round(gy(v)) + .5; x.strokeStyle = '#1c232b'; x.beginPath(); x.moveTo(padL, y); x.lineTo(W - padR, y); x.stroke(); x.fillStyle = '#7d8896'; x.fillText(show(v, gst < 1 ? 1 : 0), padL - 4, y); }
  x.textAlign = 'center'; x.fillStyle = '#7d8896'; for (const f of [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000]) x.fillText(f >= 1000 ? f / 1000 + 'k' : f, gfx(f), H - 10);
  x.textAlign = 'left'; x.fillText(_t('Group delay') + ' (ms)', padL + 4, T3 + 10);
  const gplot = (A, col, lw, dash, faded) => { x.save(); x.beginPath(); x.rect(padL, T3, W - padL - padR, hg); x.clip(); x.lineWidth = lw; x.setLineDash(dash || []);
    for (const strong of [false, true]) { x.strokeStyle = strong ? col : col.slice(0, 7) + '40'; x.beginPath(); let on = false;
      A.forEach((g, i) => { const ok = Number.isFinite(g[1]) && (!strong || !faded || !faded[i]); if (!ok) { on = false; return; } const X = gfx(g[0]), Y = gy(g[1]); on ? x.lineTo(X, Y) : x.moveTo(X, Y); on = true; }); x.stroke(); }
    x.restore(); };
  if (S.view.tLow === 'ph') { // phase incl. delays, crossover and the ways' flight time differences; only the earliest way's flight time is taken out
    x.clearRect(padL - 44, T3 - 2, W, hg + 26); x.fillStyle = '#7d8896'; x.textAlign = 'center'; for (const f of [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000]) x.fillText(f >= 1000 ? f / 1000 + 'k' : f, gfx(f), H - 10);
    for (let d = 10; d <= 10000; d *= 10) for (let m = 1; m < 10; m++) { const f = d * m; if (f < 20 || f > 20000) continue; x.strokeStyle = m === 1 ? '#2c3540' : '#1c232b'; x.beginPath(); x.moveTo(gfx(f) + .5, T3); x.lineTo(gfx(f) + .5, T3 + hg); x.stroke(); }
    const tref = arr.length ? Math.min(...arr) : P / S.fs, LF = (GD[vis[0]] || []).map(g => g[0]);
    const phOf = spec => { const o = []; let last = null, acc = 0; LF.forEach(f => { const i = Math.round(f / df), h = spec[i]; if (!h || Math.hypot(h[0], h[1]) < 1e-9) { o.push(NaN); return; }
        const v = Math.atan2(h[1], h[0]) * 180 / Math.PI + 360 * (i * df) * tref; if (last === null) acc = v; else { let d = v - last; d -= 360 * Math.round(d / 360); acc += d; } last = v; o.push(acc); }); return o; };
    const PH = {}; vis.forEach(k => PH[k] = phOf(specs[k])); let PS = GS ? phOf(sumS) : null;
    vis.forEach((k, n) => { let s = 0, j = -1; if (n > 0) { const kp = vis[n - 1]; let best = 1e9; GD[k].forEach((g, i) => { if (!Number.isFinite(PH[k][i]) || !Number.isFinite(PH[kp][i]) || Math.max(g[2], GD[kp][i][2]) < topL[i] - 20) return; const d = Math.abs(g[2] - GD[kp][i][2]); if (d < best) { best = d; j = i; } }); if (j >= 0) s = 360 * Math.round((PH[kp][j] - PH[k][j]) / 360); }
      if (j < 0) { let bi = -1, bv = -1e9; GD[k].forEach((g, i) => { if (Number.isFinite(PH[k][i]) && g[2] > bv) { bv = g[2]; bi = i; } }); if (bi >= 0) s = -360 * Math.round(PH[k][bi] / 360); }
      PH[k] = PH[k].map(v => v + s); });
    if (PS && vis.length) { let bi = -1, bv = -1e9, kk = vis[0]; vis.forEach(k => GD[k].forEach((g, i) => { if (Number.isFinite(PH[k][i]) && g[2] > bv) { bv = g[2]; bi = i; kk = k; } })); if (bi >= 0 && Number.isFinite(PS[bi])) { const s = 360 * Math.round((PH[kk][bi] - PS[bi]) / 360); PS = PS.map(v => v + s); } }
    let mxp = 180; vis.forEach(k => PH[k].forEach((v, i) => { if (Number.isFinite(v) && GD[k][i][2] > topL[i] - 20) mxp = Math.max(mxp, Math.abs(v)); }));
    const R = S.view.phR || Math.min(720, Math.ceil(mxp / 90) * 90), py = v => T3 + hg * (R - v) / (2 * R), pst = R > 360 ? 180 : R > 90 ? 90 : 45;
    x.textAlign = 'right'; for (let v = R; v >= -R; v -= pst) { const y = Math.round(py(v)) + .5; x.strokeStyle = v === 0 ? '#3d4855' : '#1c232b'; x.beginPath(); x.moveTo(padL, y); x.lineTo(W - padR, y); x.stroke(); x.fillStyle = '#7d8896'; x.fillText(v + '°', padL - 4, y); }
    x.textAlign = 'left'; x.fillStyle = '#7d8896'; x.fillText(_t('Phase incl. delay, crossover and flight time (reference: earliest way, {t} ms)', { t: show(tref * 1000, 3) }), padL + 4, T3 + 10);
    const pp = (A, col, lw, dash, faded) => { x.save(); x.beginPath(); x.rect(padL, T3, W - padL - padR, hg); x.clip(); x.lineWidth = lw; x.setLineDash(dash || []);
      for (const strong of [false, true]) { x.strokeStyle = strong ? col : col.slice(0, 7) + '40'; x.beginPath(); let on = false;
        A.forEach((v, i) => { const ok = Number.isFinite(v) && (!strong || !faded || !faded[i]); if (!ok) { on = false; return; } const X = gfx(LF[i]), Y = py(v); on ? x.lineTo(X, Y) : x.moveTo(X, Y); on = true; }); x.stroke(); }
      x.restore(); };
    vis.forEach(k => pp(PH[k], CH_COL[k % 6], k === S.ci ? 1.8 : 1.2, null, GD[k].map((g, i) => g[2] <= topL[i] - 20)));
    if (PS) pp(PS, '#e9edf1', 1.3, [5, 3]);
    G.time = { tx, n0, n1, P, T3 };
    if (S.cursor && S.cursor.py >= T3) { const f = 20 * Math.pow(1000, (S.cursor.px - padL) / (W - padL - padR)), j = Math.max(0, Math.min(LF.length - 1, Math.round(Math.log2(f / 20) * 24)));
      $('#readout').innerHTML = [fShow(f) + ' Hz', ...vis.map(k => `<b style="color:${CH_COL[k % 6]}">${esc(p.channels[k].name)}</b> ${show(PH[k][j], 0)}°`), ...(PS ? [`<b>Σ</b> ${show(PS[j], 0)}°`] : [])].join(' &nbsp;·&nbsp; '); return; }
  } else {
  if (abs) p.channels.forEach((ch, k) => { const v = ARR[k]; if (v == null || S.view.hide[k]) return; const Y = Math.round(gy(v * 1000)) + .5; // arrival = pure flight time
    x.save(); x.strokeStyle = CH_COL[k % 6]; x.globalAlpha = .5; x.setLineDash([3, 3]); x.beginPath(); x.moveTo(padL, Y); x.lineTo(W - padR, Y); x.stroke(); x.restore(); });
  vis.forEach(k => gplot(GD[k], CH_COL[k % 6], k === S.ci ? 1.8 : 1.2, null, GD[k].map((g, i) => g[2] <= topL[i] - 20)));
  if (GS) gplot(GS, '#e9edf1', 1.3, [5, 3]);
  G.time = { tx, n0, n1, P, T3 };
  if (S.cursor && S.cursor.py >= T3) { const f = 20 * Math.pow(1000, (S.cursor.px - padL) / (W - padL - padR));
    if (f >= 20 && f <= 20000) { x.strokeStyle = '#56616e'; x.setLineDash([2, 3]); x.beginPath(); x.moveTo(S.cursor.px + .5, T3); x.lineTo(S.cursor.px + .5, T3 + hg); x.stroke(); x.setLineDash([]);
      const j = Math.max(0, Math.min((GD[vis[0]] || []).length - 1, Math.round(Math.log2(f / 20) * 24)));
      $('#readout').innerHTML = [fShow(f) + ' Hz', ...vis.map(k => `<b style="color:${CH_COL[k % 6]}">${esc(p.channels[k].name)}</b> ${show(GD[k][j][1], 3)} ms`), ...(GS ? [`<b>Σ</b> ${show(GS[j][1], 3)} ms`] : [])].join(' &nbsp;·&nbsp; ') + ' ' + _t('group delay'); return; } }
  }
  if (S.cursor) { const n = n0 + (S.cursor.px - padL) / (W - padL - padR) * (n1 - n0); if (n >= n0 && n <= n1) { x.strokeStyle = '#56616e'; x.setLineDash([2, 3]); x.beginPath(); x.moveTo(S.cursor.px + .5, padT); x.lineTo(S.cursor.px + .5, T2 + h2); x.stroke(); x.setLineDash([]);
    $('#readout').innerHTML = `t = ${show((n - P) / S.fs * 1000, 3)} ms (${Math.round(n - P)} smp) ${abs ? _t('from the timing reference') : _t('relative to the sum peak')}`; } }
  else $('#readout').innerHTML = (S.view.meas && p.channels.some(ch => S.meas[p.index + '/' + ch.group]) ? _t('Acoustic (measurement × filters)') : _t('Electrical (filters only)')) + ' · ' + (abs ? _t('impulse and step at their real arrival: 0 ms = timing reference of the measurement, shared DSP latency of {l} ms taken out', { l: show(ref / 1000, 2) }) + ' · ' + (S.view.rp === 'lp' ? _t('at the ear: listening position {d} cm away, ear height {e} cm', { d: show(geo().dist, 0), e: show(geo().ear, 0) }) : S.view.rp ? _t('times converted to the chosen mic position') : _t('times as measured')) : _t('impulse and step, 0 ms = peak of the sum, above 20 kHz faded out'));
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- Undo ----------
function commit() {
  if (S.model && S.model.presets[S.pi]) autoLink(S.model.presets[S.pi]);
  const j = JSON.stringify(S.model); if (j === S.committed) return;
  S.undo.push(S.committed); if (S.undo.length > 200) S.undo.shift(); S.redo = []; S.committed = j; autosave(); updUndo(); updFirRows();
}
function undo() { commit(); if (!S.undo.length) return; S.redo.push(S.committed); S.committed = S.undo.pop(); S.model = JSON.parse(S.committed); renderAll(); autosave(); }
function redo() { if (!S.redo.length) return; S.undo.push(S.committed); S.committed = S.redo.pop(); S.model = JSON.parse(S.committed); renderAll(); autosave(); }
function updUndo() { $('#bUndo').disabled = !S.undo.length; $('#bRedo').disabled = !S.redo.length; }
let stepTimer = null; const commitSoon = () => { clearTimeout(stepTimer); stepTimer = setTimeout(commit, 500); };
let saveTimer = null;
function autosave() { clearTimeout(saveTimer); saveTimer = setTimeout(() => { try { store.set('work', { name: S.fileName, xml: buildXML(), firData: null }); } catch {} }, 800); }

// ---------- Rendering ----------
// make dropdowns as wide as their longest entry
const selW = {}; let selCtx = null;
function fitSelects() { selCtx = selCtx || document.createElement('canvas').getContext('2d');
  $$('select').forEach(el => { const cs = getComputedStyle(el), font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`, key = font + '|' + [...el.options].map(o => o.text).join('|');
    if (selW[key] == null) { selCtx.font = font; selW[key] = Math.ceil(Math.max(0, ...[...el.options].map(o => selCtx.measureText(o.text).width)) + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 26); }
    const w = selW[key] + 'px'; if (el.style.width !== w) { el.style.width = w; el.style.minWidth = w; } }); }
let fitPending = false; new MutationObserver(() => { if (fitPending) return; fitPending = true; requestAnimationFrame(() => { fitPending = false; fitSelects(); }); }).observe(document.documentElement, { childList: true, subtree: true });
function renderAll() {
  if (typeof updEdAmpBtn === 'function') setTimeout(updEdAmpBtn, 0);
  if (typeof wsStripRender === 'function') { clearTimeout(S._wsT); S._wsT = setTimeout(wsStripRender, 60); } // amp strip: refresh per-preset state
  const m = S.model;
  $('#tabs').innerHTML = m.presets.map((p, i) => { const pend = pnPending(p);
    return `<button class="tab ${i === S.pi ? 'on' : ''} ${pend ? 'pnp' : ''}" data-p="${i}" title="${_t('Double-click to rename')}"><span class="tl1">Preset ${esc(p.index)}</span><small>${typeof firSplit === 'function' ? { fir: 'FIR 3×1500', in: 'FIR 1×4500', iir: 'IIR' }[firSplit(p)] : p.apptype === '1' ? 'FIR' : 'IIR'}${p.name ? ` · „<b class="pnm">${esc(p.name)}</b>“` : ''}</small>${pend ? `<i class="pnd" data-tipt="${_t('Name not in the amp yet')}" data-tip="${_t('It goes into the FPE data with the next upload of this preset.')}"></i>` : ''}</button>`; }).join('');
  renderInFir(m.presets[S.pi]);
  const p = m.presets[S.pi];
  $('#gdelay').value = show(p.gdelay / 1000, 3);
  $('#bMode').textContent = p.apptype === '1' ? _t('FIR mode · switch to IIR') : _t('IIR mode · switch to FIR');
  $('#copyTo').innerHTML = `<option value="">${_t('Copy preset to …')}</option>` + m.presets.map((q, i) => i === S.pi ? '' : `<option value="${i}">→ ${esc(presetLabel(q))}</option>`).join('');
  $('#legend').innerHTML = p.channels.map((ch, k) => `<label class="lg"><input type="checkbox" data-hide="${k}" ${S.view.hide[k] ? '' : 'checked'}><i style="background:${CH_COL[k % 6]}"></i>${esc(ch.name)}</label>`).join('') +
    `<label class="lg"><input type="checkbox" id="vSum" ${S.view.sum ? 'checked' : ''}><i class="dash"></i>${_t('Sum')}</label>`;
  if (S.ci >= p.channels.length) S.ci = 0;
  $('#chans').innerHTML = chHTML(p, p.channels[S.ci], S.ci);
  $('#ltCh').innerHTML = p.channels.map((ch, k) => `<option value="${k}" ${k === S.ci ? 'selected' : ''}>${esc(ch.name)}</option>`).join('');
  renderReport(); renderAssist(); renderGeo(); renderBaf(); renderTiming(); renderEq(); renderLim(); updUndo(); draw();
  $$('#vMode button').forEach(b => b.classList.toggle('on', b.dataset.v === (S.view.dist ? 'dist' : S.view.time ? 'time' : 'freq')));
}
function chassisOf(ch) { if (typeof DRV === 'undefined' || !DRV.list) return ''; const d = DRV.list.find(x => x.assign === ch.name); return d ? d.name : ''; }
const chAudible = (p, k) => { if (typeof AMP !== 'undefined' && AMP.dev && AMP.st && AMP.um != null && WS.cur.members.includes(AMP.info.serial)) return !((ampEff(AMP) >> (+p.channels[k].group - 1)) & 1); return !p.channels[k].mute; };
function chTabsHTML(p) {
  return `<div class="chtabs" role="tablist" aria-label="${_t('Channels')}">${p.channels.map((ch, k) => { const sel = k === S.ci, dr = chassisOf(ch), au = chAudible(p, k);
    return `<div class="chtab ${sel ? 'on' : ''} ${au ? '' : 'quiet'}" data-tab="${k}" style="--c:${CH_COL[k % 6]}">
    <button class="tb" role="tab" aria-selected="${sel}" data-tact="sel"><i></i><b>${esc(ch.name)}</b><small>${esc(dr || _t('Output {n}', { n: ch.group }))}</small></button></div>`; }).join('')}</div>`;
}
function linRows(p, ch) { return ch.bq.filter(b => b.type !== 'xoChild' && linActive(p, ch, b)).length; }
function chHTML(p, ch, k) {
  let sub = S.view.sub || 'flt'; if (sub === 'iir') sub = S.view.sub = 'flt';
  if (sub === 'fir') return firViewHTML(p);
  if (sub === 'xo') return xoEditorHTML(p);
  if (sub === 'time') return timeHTML(p);
  const col = `style="--c:${CH_COL[k % 6]}"`;
  if (sub === 'lim') return limHeadHTML(p) + limViewHTML(p);
  const fir = ch.fir, lc = !!fir, mk = S.meas[p.index + '/' + ch.group];
  const u = iirUse(p, ch), mx = (S.refs[p.index] && S.refs[p.index].ch[ch.group] ? S.refs[p.index].ch[ch.group].bqs.length : 15);
  // one list, IIR and FIR together in slot order; a crossover's child rows follow it; empty slots stay hidden
  let showParent = false; const rows = [], own = xoOwned(p, k).all; // crossover filters live in the crossover view
  ch.bq.forEach((b, i) => { if (own.has(i)) { showParent = false; return; }
    if (b.type === 'xoChild') { if (showParent) rows.push(bqRow(b, i, lc)); return; }
    showParent = b.type !== 'ftUnity'; if (showParent) rows.push(bqRow(b, i, lc));
  });
  const fq = S.view.fq === 'eq' ? 'eq' : 'flt';
  const tabs = `<div class="fqtabs" role="tablist" aria-label="${_t('Area')}"><button role="tab" class="${fq === 'flt' ? 'on' : ''}" aria-selected="${fq === 'flt'}" data-fq="flt">${_t('Corrections')}</button><button role="tab" class="${fq === 'eq' ? 'on' : ''}" aria-selected="${fq === 'eq'}" data-fq="eq">${_t('Master EQ')}</button><span class="sp"></span><span class="muted">${fq === 'eq' ? _t('acts on all ways before the crossover') : _t('applies to preset {n}', { n: esc(p.index) })}</span></div>`;
  const table = `<table class="bq"><colgroup><col class="c0"><col class="c1"><col class="c2"><col><col><col>${lc ? '<col class="c7">' : ''}</colgroup><thead><tr><th>#</th><th></th><th>${_t('Type')}</th><th>f / Hz</th><th>Gain</th><th>Q</th>${lc ? `<th>${_t('Implementation')}</th>` : ''}</tr></thead><tbody>
  ${rows.join('')}</tbody></table>`;
  const g = lc && p.apptype === '1' && fir.src === 'gen' ? genFir(p, ch) : null;
  const gen = lc && p.apptype === '1' && fir.src === 'gen';
  const adds = `<div class="adds"><button class="sm" data-act="addRow" data-lin="0">+ Filter</button><button class="sm" data-xa="autoeq" title="${_t('Suggest correction filters from the loaded measurement')}">${_t('From measurement …')}</button><span class="sp"></span>
    <span class="slots ${u > mx ? 'warn' : ''}" title="${_t("Biquad slots used in the amp. Filters in the FIR don't count.")}">IIR ${u} / ${mx}${(() => { const n = [...own].filter(i => !(p.apptype === '1' && ch.fir && ch.bq[i].lin) && ch.bq[i].enabled).length; return n ? ' · ' + _t('{n} of them crossover', { n }) : ''; })()}<i style="--w:${Math.min(100, u / mx * 100)}%"></i></span>
    ${lc ? `<span class="mono muted">FIR ${p.apptype === '1' ? `${linRows(p, ch)} · ${fir.maxtaps || 1500} Taps` : _t('off (IIR mode)')}</span>` : ''}</div>`;
  const body = fq === 'eq' ? '' : `<div class="fltw"><div class="fltl">${(rows.length ? table : `<p class="muted">${_t('No corrections.')}</p>`) + xoOwnedNote(p, k) + adds}</div><aside class="insp" id="insp" aria-label="${_t('Selected filter')}"></aside></div>`;
  const meas = fq === 'eq' ? '' : `<div class="fir"><b>${_t('Measurement')}</b> ${mk ? `<span class="file" title="${esc(mk.name)}">${esc(mk.name)}</span><span class="mono muted">${mk.kind}${mk.phase ? '' : ' ' + _t('without phase')}</span><span class="seg" title="${_t('Was the driver measured through the Fusion with the preset active at the time (with filters) or without filters (raw)?')}"><button class="sm ${mk.withFilt ? 'on' : ''}" data-act="measFilt">${_t('with filters')}</button><button class="sm ${mk.withFilt ? '' : 'on'}" data-act="measRaw">${_t('raw')}</button></span><button class="sm ghost" data-act="measClear">×</button>` : `<span class="muted">${_t('REW: frequency response (.frd/.txt) or impulse response (.txt)')}</span><button class="sm" data-act="measLoad">${_t('load')}</button>`}</div>
  ${mk ? measMetaHTML(p, mk) : ''}`;
  const I = wayIdx(p), tabCls = I[0] === k ? 'tl' : I[I.length - 1] === k ? 'tr' : '';
  const head = `<span class="flth"><b style="color:var(--c)">${esc(ch.name)}</b>${chassisOf(ch) ? ' · ' + esc(chassisOf(ch)) : ''}</span>`;
  return xoStripHTML(p) + wayCardsHTML(p) + `<section class="ch sel flt ${tabCls}" data-c="${k}" ${col}>${fq === 'eq' ? tabs : tabs.replace('<span class="sp"></span>', head + '<span class="sp"></span>')}${body}${meas}</section>`;
}
function limChHTML(p, k) {
  const ch = p.channels[k], atMs = a => a > 0 && a < 1 ? 1 / ((1 - a) * 40000) * 1000 : NaN, relMs = a => a > 0 && a < 1 ? limRelMs(1 / (1 - a)) : NaN;
  const r = elecResp(p, { ...ch, mute: false }, FREQS, 0, 0); let mx = -200, fm = 0; FREQS.forEach((f, i) => { if (f < 10 || f > 20000) return; const d = 20 * Math.log10(Math.max(1e-9, Math.hypot(...r[i]))); if (d > mx) { mx = d; fm = f; } });
  const L = S.limiter && S.limiter.find(l => l.n === ch.group), bad = mx > 0.05;
  return `<div class="limch"><span>${_t('max. boost')} <b class="mono">${mx >= 0 ? '+' : ''}${show(mx, 1)} dB</b> <small class="muted">@ ${fShow(roundF(fm))} Hz</small></span>
    <span class="${bad ? 'warn' : 'ok'}">${bad ? '⚠ ' + _t('clips at full scale – lower the gain by {d} dB', { d: show(Math.ceil(mx * 10) / 10, 1) }) : _t('{d} dB headroom', { d: show(-mx, 1) })}</span>
    ${limAmps().length ? '' : L ? `<span>${_t('Power')} <b class="mono">${L.pw} W</b></span><span>${_t('Impedance')} <b class="mono">${L.imp} Ω</b></span><span>U rms <b class="mono">${show(Math.sqrt(L.pw * L.imp), 1)} V</b></span><span>${_t('Attack')} <b class="mono">${show(atMs(L.at), 0)} ms</b></span><span>${_t('Release')} <b class="mono">${show(relMs(L.rel), 0)} ms</b></span>` : `<span class="muted">${_t('Limiter values: connect an amp or load a config with a limiter')}</span>`}</div>
  ${limAmps().length ? limTabHTML(p, k, ch) : L ? `<p class="muted">${_t('Values from the config, display only. Connect the amp to change them.')}</p>` : ''}`;
}
function firRowHTML(p, ch) {
  const fir = ch.fir;
  if (!fir) return `<span class="muted">${_t('no FIR block')}</span>`;
  if (p.apptype !== '1') return `<b>FIR</b><span class="muted">${_t('preset in IIR mode – switch to FIR above')}</span>`;
  const sw = `<span class="seg"><button class="sm ${fir.src === 'gen' ? 'on' : ''}" data-act="srcGen" title="${_t('Generate the FIR from the filters marked lin')}">${_t('generated')}</button><button class="sm ${fir.src === 'file' ? 'on' : ''}" data-act="srcFile" title="${_t('FIR from a file (e.g. rePhase)')}">${_t('file')}</button></span>`;
  if (fir.src === 'gen') {
    const g = genFir(p, ch), a = firAccuracy(p, ch);
    const acc = !g.lin ? `<span class="muted">${_t('delay only (no lin filter)')}</span>` : `<span class="${a.fok <= 200 ? 'ok' : 'warn'}" title="${_t('max. deviation {d} dB', { d: show(a.worst, 2) })}">${_t('±{t} dB from {f} Hz', { t: show(0.3, 1), f: fShow(a.fok) })}</span>`;
    const ms = `<select data-k="firMeth" title="${_t('Design method')}">${Object.entries(FIR_METHODS).map(([k, v]) => `<option value="${k}" ${(fir.meth || 'tukey') === k ? 'selected' : ''}>${v}</option>`).join('')}</select>`;
    return `<b>FIR</b>${sw}${g.lin ? ms : ''}<span class="mono">${g.lin} lin · ${g.c.length} taps</span>${acc}${prBadge(g)}<button class="sm ghost" data-act="firTxt" title="${_t('Save coefficients as .txt')}">.txt</button>${fir.orig ? `<button class="sm ghost" data-act="firOrig" ${S.firData[fir.orig.key] ? '' : `disabled title="${_t('The original FIR is only kept in the project or in this session')}"`} title="${_t('Back to the original FIR file ({f})', { f: esc(fir.orig.file || '') })}">↺ Original</button>` : ''}`;
  }
  const fc = fir.n && fir.loaded ? { key: fir.key, c: S.firData[fir.key] || [], lin: 1 } : null;
  return `<b>FIR</b>${sw}${fir.n && fir.loaded ? `<label><input type="checkbox" data-k="firOn" ${fir.enabled ? 'checked' : ''}>${_t('active')}</label><span class="mono">${fir.n} taps</span>${prBadge(fc)}<span class="file" title="${esc(fir.file)}">${esc(fir.file.split(/[\\/]/).pop())}</span>` : `<span class="warn" title="${_t('Other ways with a FIR are then about 8 ms later')}">${_t('empty – latency missing')}</span>`}
     ${fir.n && fir.loaded ? `<button class="sm" data-act="firDec" title="${_t('Work the filters back out of the FIR (crossovers, peaks, shelves, phase EQ) so they can be edited')}">${_t('decompose')}</button>` : ''}<button class="sm" data-act="firLoad">${fir.n && fir.loaded ? _t('replace') : _t('load')}</button>${fir.n && fir.loaded ? '<button class="sm ghost" data-act="firClear">×</button>' : ''}`;
}
function prBadge(g) {
  if (!g || !g.lin || !g.c.length) return '';
  const r = preRing(g.key, g.c); if (!r.worst) return '';
  const w = r.worst, lv = prLevel(w.r), at = _t('{t} ms at {f} Hz (threshold there {th} ms)', { t: show(w.t, 1), f: fShow(roundF(w.fc)), th: show(w.th, 1) });
  if (lv === 'ok') return `<span class="pr ok" title="${_t('Most critical point:')} ${at} – ${_t('not critical')}">Pre-Ring ${pct(w.r)}</span>`;
  return `<span class="pr ${lv}" title="${_t('Most critical point:')} ${at}. ${_t('PR_TIP')}">⚠ Pre-Ring ${pct(w.r)} · ${fShow(roundF(w.fc))} Hz</span>`;
}
function updFirRows() { const p = S.model.presets[S.pi]; $$('.ch').forEach(sec => { const ch = p.channels[+sec.dataset.c], el = $('.firrow', sec); if (ch && el) el.innerHTML = firRowHTML(p, ch); }); renderReport(); renderAssist(); renderBaf(); renderTiming(); renderLim();
  $$('.ch em').forEach(em => { const ch = p.channels[+em.closest('.ch').dataset.c]; em.textContent = `${show(ch.delay * 0.0343, 1)} cm · ${Math.round(ch.delay * S.fs / 1e6)} smp`; });
  $$('.ch [data-k="delay"]').forEach(inp => { if (inp !== document.activeElement) inp.value = show(p.channels[+inp.closest('.ch').dataset.c].delay / 1000, 3); }); }
function ifBtn(b, i, dis) { const p0 = S.model.presets[S.pi], inm = typeof firSplit === 'function' && firSplit(p0) === 'in'; dis = dis || inm; const on = p0.apptype === '1' && b.lin, act = dis ? '' : `data-act="lin" data-b="${i}"`;
  return `<span class="seg iseg"><button class="sm ${on ? '' : 'on'}" ${on ? act : ''} ${dis ? 'disabled' : ''} title="${_t('minimum phase · no latency')}">IIR</button><button class="sm ${on ? 'on fir' : ''}" ${on ? '' : act} ${dis ? 'disabled' : ''} title="${inm ? _t('only with the split “per way · 3 × 1500” (tab FIR)') : _t('linear phase in the FIR · check pre-ringing')}">FIR</button></span>`; }
function linkInfo(b) { const p = S.model.presets[S.pi]; return partners(p, b).map(m => `${p.channels[m.k].name} #${m.i + 1}`).join(', '); }
function bqRow(b, i, lc) {
  if (b.type === 'xoChild') return `<tr class="child" data-row="${i}"><td>${i + 1}</td><td></td><td colspan="${lc ? 5 : 4}" class="muted">↳ ${_t('part of the crossover above')}</td></tr>`;
  if (isXO(b.type)) return `<tr class="${b.enabled ? '' : 'off'} xo" data-row="${i}"><td>${i + 1}${i === 0 ? `<sup title="${_t('Carries the channel gain internally')}">G</sup>` : ''}</td>
  <td><input type="checkbox" data-b="${i}" data-k="enabled" ${b.enabled ? 'checked' : ''}></td>
  <td>${typeSel(i, b)}</td>
  <td><span class="fl"><input class="n${fwc(i)}" data-b="${i}" data-k="f" value="${fShow(b.f)}" inputmode="decimal"><button class="lk ${b.link ? 'on' : ''}" data-act="link" data-b="${i}" title="${b.link ? _t('Linked with {a} – click to unlink', { a: esc(linkInfo(b)) }) : _t('Not linked – click to link with the matching crossover in the neighbouring way')}">${b.link ? '🔗' : '⛓'}</button>${fwh(i)}</span></td>
  <td colspan="2">${alignSel(i, b)}</td>
  ${lc ? `<td>${ifBtn(b, i, false)}</td>` : ''}</tr>`;
  if (!b.known) return `<tr class="${b.enabled ? '' : 'off'}"><td>${i + 1}</td><td><input type="checkbox" data-b="${i}" data-k="enabled" ${b.enabled ? 'checked' : ''}></td><td colspan="${lc ? 5 : 4}" class="muted">${esc(b.type)} (${_t('unchanged')})</td></tr>`;
  const u = b.type === 'ftUnity', hg = HAS_GAIN[b.type];
  if (b.type === 'ftLT') return `<tr class="${b.enabled ? '' : 'off'} ltrow" data-row="${i}"><td>${i + 1}${i === 0 ? `<sup title="${_t('Carries the channel gain internally')}">G</sup>` : ''}</td>
  <td><input type="checkbox" data-b="${i}" data-k="enabled" ${b.enabled ? 'checked' : ''}></td>
  <td>${typeSel(i, b)}</td>
  <td><span class="fw"><input class="n${fwc(i)}" data-b="${i}" data-k="f" value="${fShow(b.f)}" title="${_t('f₀: measured resonance in the box')}" inputmode="decimal">${fwh(i)}</span></td>
  <td><input class="n" data-b="${i}" data-k="fp" value="${fShow(b.fp)}" title="${_t('target frequency fp')}" inputmode="decimal"></td>
  <td><span class="fl"><input class="n s" data-b="${i}" data-k="q" value="${show(b.q, 2)}" title="${_t('Q₀: measured Q')}" inputmode="decimal"><input class="n s" data-b="${i}" data-k="qp" value="${show(b.qp, 2)}" title="${_t('target Q Qp')}" inputmode="decimal"></span></td>${lc ? `<td>${ifBtn(b, i, false)}</td>` : ''}</tr>`;
  return `<tr class="${b.enabled && !u ? '' : 'off'}" data-row="${i}"><td>${i + 1}${i === 0 ? `<sup title="${_t('Carries the channel gain internally')}">G</sup>` : ''}</td>
  <td><input type="checkbox" data-b="${i}" data-k="enabled" ${b.enabled ? 'checked' : ''}></td>
  <td>${typeSel(i, b)}</td>
  <td><span class="fw"><input class="n${fwc(i)}" data-b="${i}" data-k="f" value="${u ? '' : fShow(b.f)}" ${u ? 'disabled' : ''} inputmode="decimal">${fwh(i)}</span></td>
  <td><input class="n" data-b="${i}" data-k="gain" value="${hg ? show(b.gain, 1) : ''}" ${hg ? '' : 'disabled'} inputmode="decimal"></td>
  <td><input class="n" data-b="${i}" data-k="q" value="${u || FIR_ONLY(b.type) ? '' : show(b.q, 3)}" ${u || FIR_ONLY(b.type) ? 'disabled' : ''} inputmode="decimal"></td>${lc ? `<td>${ifBtn(b, i, u || FIR_ONLY(b.type))}</td>` : ''}</tr>`;
}
function refreshRow(k, i) {
  const ch = S.model.presets[S.pi].channels[k], tr = $(`.ch[data-c="${k}"] tr[data-row="${i}"]`);
  if (!tr) return; const b = ch.bq[i];
  const set = (key, v) => { const el = $(`[data-k="${key}"]`, tr); if (el && el !== document.activeElement) el.value = v; };
  set('f', fShow(b.f)); set('gain', HAS_GAIN[b.type] ? show(b.gain, 1) : ''); set('q', show(b.q, b.type === 'ftLT' ? 2 : 3));
  if (b.type === 'ftLT') { set('fp', fShow(b.fp)); set('qp', show(b.qp, 2)); }
}
function renderReport() {
  const v = S.verify; if (!v) return;
  const ok = !v.bad.length;
  $('#report').innerHTML = `<p class="${ok ? 'ok' : 'warn'}">${_t('{n} active filters from the file recomputed · max. deviation {d}', { n: v.n, d: v.worst.toExponential(1) })} ${ok ? '– ' + _t('identical to HFD') : ''}</p>` +
    v.bad.map(s => `<p class="warn">${esc(s)}</p>`).join('') + v.warn.map(s => `<p class="warn">${esc(s)}</p>`).join('') +
    prReport() + `<p class="muted">${_t('fs = {f} Hz · filters via matched-Z as in HFD · delay stored in µs · channel gain lives in BQ 1.', { f: S.fs })}</p>`;
}

function prReport() {
  const p = S.model && S.model.presets[S.pi]; if (!p || p.apptype !== '1') return '';
  const out = [];
  p.channels.forEach(ch => { const g = firCoefs(p, ch); if (!g || !g.c.length || (ch.fir.src === 'gen' && !g.lin)) return;
    const r = preRing(g.key, g.c); if (!r.worst) return; const w = r.worst, lv = prLevel(w.r);
    out.push(`<p class="${lv === 'warn' ? 'warn' : lv === 'hint' ? 'hint' : 'ok'}">${lv === 'ok' ? '' : '⚠ '}${esc(ch.name)}: ${_t('{p} of the threshold – {t} ms at {f} Hz (threshold {th} ms)', { p: pct(w.r), t: show(w.t, 1), f: fShow(roundF(w.fc)), th: show(w.th, 1) })}${lv === 'warn' ? ' – ' + _t('may be audible on transients (kick, snare, piano): gentler slope, higher crossover, or keep this filter minimum-phase') : lv === 'hint' ? ' – ' + _t('approaching the threshold; watch for pre-ringing on critical material') : ''}</p>`); });
  const sm = prSum(p);
  if (sm && sm.worst) {
    const w = sm.worst, lv = w.r < 0.2 ? 'ok' : prLevel(Math.max(0.5, w.r)); // the sum should be practically a Dirac pulse
    out.push(lv === 'ok' ? `<p class="ok">${_t('Sum of the FIR ways: cancels out on axis ({p} of the threshold)', { p: pct(w.r) })}</p>`
      : `<p class="${lv === 'warn' ? 'warn' : 'hint'}">⚠ ${_t("The sum of the FIR ways pre-rings itself: {p} of the threshold – {t} ms at {f} Hz. The linear-phase slopes don't complement each other (check crossover frequency, type or order between the ways); this shows up on axis too.", { p: pct(w.r), t: show(w.t, 1), f: fShow(roundF(w.fc)) })}</p>`);
  }
  return out.length ? `<p class="muted" style="margin-top:8px">${_t('Pre-ringing per frequency vs. the audibility threshold (green < 50 %, yellow 50–100 %, red > 100 %):')}</p>` + out.join('') : '';
}

// ---------- Editing ----------
const LIM = { fp: [5, 500], qp: [0.3, 2], f: [1, 46000], gain: [-30, 24], q: [0.1, 20], chgain: [-60, 12], delay: [0, 32] };
function setField(k, i, key, raw, fromStep) {
  const p = S.model.presets[S.pi], ch = p.channels[k];
  if (i == null) {
    if (key === 'name') { ch.name = raw.trim() || ch.name; renderLegendOnly(); }
    else if (key === 'invert' || key === 'mute') ch[key] = raw;
    else if (key === 'firOn') ch.fir.enabled = raw;
    else if (key === 'firMeth') { ch.fir.meth = FIR_METHODS[raw] ? raw : 'tukey'; renderAll(); }
    else if (key === 'firTaper' || key === 'firBeta') { const v = num(raw); if (!isFinite(v)) return false; if (key === 'firTaper') ch.fir.taper = Math.max(0.05, Math.min(1, v)); else ch.fir.beta = Math.max(2, Math.min(14, v)); }
    else { let v = num(raw); if (!isFinite(v)) return false;
      if (key === 'gain') ch.gain = Math.max(LIM.chgain[0], Math.min(LIM.chgain[1], v));
      if (key === 'delay') { const smp = Math.round(Math.max(0, Math.min(32, v)) * S.fs / 1000); ch.delay = Math.round(smp * 1e6 / S.fs); if (ch.maxdelay && ch.delay > ch.maxdelay) toast(_t('Note: the file gives a maximum of {d} µs for this channel', { d: ch.maxdelay }), 1); const em = $(`.ch[data-c="${k}"] em`); if (em) em.textContent = `${show(ch.delay * 0.0343, 1)} cm · ${Math.round(ch.delay * S.fs / 1e6)} smp`; } }
  } else {
    const b = ch.bq[i];
    if (key === 'enabled') b.enabled = raw;
    else if (key === 'align') { if (!setXO(ch, i, raw)) { renderAll(); return false; } b.align = raw; b.qs = undefined; renderAll(); return true; }
    else if (key === 'lin') { b.lin = raw; if (raw) { b.enabled = true; const cb = $(`.ch[data-c="${k}"] tr[data-row="${i}"] [data-k="enabled"]`); if (cb) cb.checked = true;
        if (ch.fir.src !== 'gen') { ch.fir.src = 'gen'; toast(`${ch.name}: ${_t('the FIR is now generated instead of loaded from a file')}`); } }
      if (raw && b.f < 150) toast(_t("Below ~150 Hz, {n} taps aren't enough for a clean linear-phase filter", { n: ch.fir.maxtaps }), 1); updFirRows(); }
    else if (key === 'type') {
      const was = b.type;
      if (isXO(raw)) { // turn it into a crossover
        const al = b.align && XO[b.align] ? b.align : 'LR24';
        if (!isXO(was) && !setXO(ch, i, al)) { renderAll(); return false; }
        Object.assign(b, { type: raw, align: al, qs: undefined, enabled: true, f: b.f > 0 && was !== 'ftUnity' ? b.f : 1000 });
        if (isXO(was) && was !== raw) { b.link = undefined; cleanLinks(p); }
        renderAll(); return true;
      }
      if (isXO(was)) { setXO(ch, i, null); b.align = undefined; b.qs = undefined; b.link = undefined; cleanLinks(p); }
      b.type = raw;
      if (isXO(was)) { if (raw === 'ftHighPass2' || raw === 'ftLowPass2') b.q = 0.707; renderAll(); return true; }
      if (was === 'ftUnity' && raw !== 'ftUnity') { b.enabled = true; if (!(b.f > 0)) b.f = 1000; if (!(b.q > 0)) b.q = 0.707; }
      if (!HAS_GAIN[raw]) b.gain = 0;
      if (raw === 'ftHighPass2' || raw === 'ftLowPass2') b.q = b.q || 0.707;
      if (raw === 'ftUnity') b.enabled = false;
      if (FIR_ONLY(raw)) { b.lin = true; if (p.apptype !== '1') { setMode(p, true); toast(_t('Preset {n} switched to FIR mode (+8 ms latency for all ways)', { n: p.index })); } if (ch.fir) ch.fir.src = 'gen'; else toast(_t('This way has no FIR – a 1st-order shelf only runs in the FIR'), 1); }
      if (raw === 'ftLT') { if (!(b.f > 0) || b.f > 300) b.f = 45; if (!(b.q > 0) || b.q > 3) b.q = 0.9; if (!(b.fp > 0)) b.fp = Math.round(b.f * 0.55); if (!(b.qp > 0)) b.qp = 0.6; b.lin = false; }
      const tr = $(`.ch[data-c="${k}"] tr[data-row="${i}"]`); if (tr) tr.outerHTML = bqRow(b, i, !!ch.fir);
    } else {
      let v = num(raw); if (!isFinite(v)) return false;
      const L = LIM[key]; v = Math.max(L[0], Math.min(L[1], v)); b[key] = v;
      if (key === 'f' && b.link) propagateF(p, b).forEach(([kk, ii]) => refreshRow(kk, ii));
    }
    const tr = $(`.ch[data-c="${k}"] tr[data-row="${i}"]`); if (tr) tr.classList.toggle('off', !(b.enabled && b.type !== 'ftUnity'));
  }
  draw(); return true;
}
function renderLegendOnly() { const p = S.model.presets[S.pi]; $$('#legend .lg').forEach((l, k) => { if (p.channels[k]) l.lastChild.textContent = p.channels[k].name; }); }
function stepVal(key, v, dir, ev) {
  const fine = ev.shiftKey;
  if (key === 'f' || key === 'fp') return ev.altKey ? v + dir : v * Math.pow(2, dir / (fine ? 96 : 24));
  if (key === 'q' || key === 'qp') return v * Math.pow(fine ? 1.01 : 1.05, dir);
  if (key === 'delay') return v + dir * (fine ? 1 / 93.75 : 0.1);
  return v + dir * (fine ? 0.1 : 0.5);
}
const roundF4 = f => { const d = Math.pow(10, Math.floor(Math.log10(f)) - 3); return Math.round(f / d) * d; };
const roundF = f => { const d = Math.pow(10, Math.floor(Math.log10(f)) - 2); return Math.round(f / d) * d; };

// ---------- Writing the config ----------
function writeDoc() {
  const doc = S.doc;
  S.model.presets.forEach(p => {
    const R = S.refs[p.index];
    p.channels.forEach((ch, k) => {
      const r = R.ch[ch.group], Gl = Math.pow(10, ch.gain / 20);
      if (r.imp) r.imp.setAttribute('title', ch.name);
      if (r.gain) { sv(r.gain, 'gain', fmt(ch.gain)); sv(r.gain, 'invert', String(ch.invert)); sv(r.gain, 'mute', String(ch.mute)); }
      if (r.dl) sv(r.dl, 'delay', fmt(ch.delay));
      if (r.gd) sv(r.gd, 'delay', fmt(p.gdelay));
      if (k === 0 && p.eq && S.eqNodes[p.index] && JSON.stringify(p.eq) !== S.origEq[p.index]) {
        if (R.info) sv(R.info, 'eqenable', String(p.eq.on));
        p.eq.bands.forEach((b, j) => { const n = S.eqNodes[p.index][j]; if (!n) return; sv(n, 'filterType', String(b.type)); sv(n, 'enabled', String(b.enabled)); sv(n, 'frequency', fmt(b.f)); sv(n, 'qparam', fmt(b.q)); sv(n, 'gain', fmt(b.gain)); }); }
      // filters running in the FIR take no biquad slot: IIR filters move up, FIR filters live in the metadata
      const E = effBq(ch), linOn = E.some(b => linActive(p, ch, b)) || ch.bq.length > r.bqs.length, unk = E.some(b => !b.known);
      let plan = E;
      if (linOn && !unk) { const iir = E.filter(b => b.type !== 'ftUnity' && !linActive(p, ch, b));
        if (iir.length > r.bqs.length) throw new Error(`${ch.name}: ${_t('{n} IIR filters, but the amp only has {m} slots – move filters to the FIR or remove some', { n: iir.length, m: r.bqs.length })}`);
        plan = r.bqs.map((o, j) => iir[j] ? { ...iir[j], _slotId: o.getAttribute('id') } : { ...UNITY(), known: true, _slotId: o.getAttribute('id') }); }
      const ltMeta = {};
      plan.forEach((b, i) => {
        const o = r.bqs[i]; if (!o) return; const sc = i === 0 ? Gl : 1;
        if (b.type === 'ftLT') ltMeta[i] = [b.fp, b.qp];
        const og = S.orig[b._slotId || b.id], en = b.enabled && !linActive(p, ch, b); // lin filters run in the FIR → off as IIR
        if (b.type !== 'ftLT' && og && og.p === JSON.stringify([en, b.type, b.f, b.gain, b.q]) && (i > 0 || og.g === ch.gain)) { // unchanged → keep the original values
          o.setAttribute('enabled', String(en)); og.vals.forEach(([t, v]) => { if (v !== null) sv(o, t, v); }); return; }
        o.setAttribute('enabled', String(en));
        if (!b.known) { if (i === 0) { const f = Gl / Math.pow(10, b.rawG / 20); ['b0', 'b1', 'b2'].forEach((key, j) => sv(o, key, fmt(b.raw.b[j] * f))); } return; }
        if (FIR_ONLY(b.type)) { if (en) throw new Error(`${ch.name}: ${_t('a 1st-order shelf only runs in the FIR – switch the preset to FIR mode or remove it')}`); b = { ...UNITY(), known: true }; }
        const ft = b.type === 'ftLowShelf' || b.type === 'ftHighShelf' ? 'ftShelf2' : b.type;
        sv(o, 'filtertype', ft);
        sv(o, 'shelfhl', b.type === 'ftLowShelf' ? 'stLowShelf' : b.type === 'ftHighShelf' ? 'stHighShelf' : 'stUnknown');
        sv(o, 'f1', fmt(b.f)); sv(o, 'gain', fmt(HAS_GAIN[b.type] ? b.gain : b.type === 'ftLT' ? 40 * Math.log10(b.f / b.fp) : 0)); sv(o, 'q1', fmt(b.q));
        const meta = DSP.design(b.type === 'ftUnity' ? { type: 'ftUnity' } : b, S.fs);
        const d = en ? meta : DSP.design({ type: 'ftUnity' }, S.fs);
        sv(o, 'spoles', meta.spoles); sv(o, 'szeros', meta.szeros); sv(o, 'sconst', fmt(meta.sconst)); sv(o, 'zconst', fmt(d.b[0]));
        ['b0', 'b1', 'b2'].forEach((key, j) => sv(o, key, fmt(d.b[j] * sc)));
        sv(o, 'a1', fmt(d.a[0])); sv(o, 'a2', fmt(d.a[1]));
      });
      if (r.fir && ch.fir) writeFir(r.fir, p, ch, R.info);
      // our metadata (which filters are lin in the FIR) goes into the channel description
      if (r.imp) { const id = r.imp.getAttribute('id'), lin = effBq(ch).map((b, i) => linActive(p, ch, b) ? i : -1).filter(i => i >= 0);
        const mo = {}; if (k === 0) { if (p.name) mo.pn = p.name; if (p.unl && p.unl.length) mo.unl = p.unl; } // preset name and separated transitions ride on the first way
        if (p.apptype === '1' && ch.fir && ch.fir.src === 'gen') { Object.assign(mo, { src: 'gen', lin, taper: ch.fir.taper, meth: ch.fir.meth, beta: ch.fir.beta }); if ((ch.fir.peq || []).length) mo.peq = ch.fir.peq; if (ch.fir.orig) mo.orig = ch.fir.orig; }
        if (Object.keys(ltMeta).length) mo.lt = ltMeta;
        if (linOn && !unk) { // store FIR filters separately, remap crossover links to the new slots
          delete mo.lin; mo.linF = []; mo.xl = {}; let slot = 0;
          ch.bq.forEach((b, i) => { if (b.type === 'xoChild') { if (!linActive(p, ch, E[i])) slot++; return; }
            const act = E[i] && linActive(p, ch, E[i]);
            if (act) mo.linF.push(Object.fromEntries(Object.entries({ type: b.type, f: b.f, q: b.q, gain: b.gain, align: b.align, qs: b.qs, link: b.link, fp: b.fp, qp: b.qp }).filter(([k, v]) => v !== undefined)));
            else if (b.type !== 'ftUnity') { if (b.link) mo.xl[slot] = b.link; slot++; } });
          if (!mo.linF.length) delete mo.linF; if (!Object.keys(mo.xl).length) delete mo.xl; }
        else if (linkSig(p) !== S.autoLinks[p.index]) { mo.xl = {}; ch.bq.forEach((b, i) => { if (b.link) mo.xl[i] = b.link; }); }
        const want = Object.keys(mo).length ? 'FPE:' + JSON.stringify(mo) : (S.origDesc[id] || '').startsWith('FPE:') ? '' : S.origDesc[id];
        const de = kid(r.imp, 'description'); if (de && de.textContent !== want) de.textContent = want; }
    });
    // IIR/FIR mode (following HFD's presets: apptype, applicationSelect/dspapp, input FIR)
    if (p.apptype !== S.origApp[p.index]) {
      const fm = p.apptype === '1';
      if (R.info) sv(R.info, 'apptype', p.apptype);
      R.imps.forEach(o => { sv(o, 'applicationSelect', p.apptype); sv(o, 'dspapp', p.apptype); });
      if (R.inFir) { const o = R.inFir; sv(o, 'firobjectused', String(!fm)); sv(o, 'ntaps', 10);
        let after = kid(o, 'firobjectused'); while (after.nextSibling) o.removeChild(after.nextSibling);
        if (!fm) for (let i = 0; i < 10; i++) { o.appendChild(S.doc.createTextNode('\n' + ' '.repeat(8))); const e = S.doc.createElement('coefficient'); e.setAttribute('index', i); e.setAttribute('value', '0'); o.appendChild(e); }
        o.appendChild(S.doc.createTextNode('\n' + ' '.repeat(6))); }
    }
    if (R.inFir && p.infir && JSON.stringify(p.infir) !== S.origInFir[p.index]) writeInFir(R.inFir, p, R.info);
  });
}
function renderInFir(p) { const el = $('#inFirBox'); if (!el) return; const f = p.infir;
  if (!f || p.apptype === '1') { el.innerHTML = ''; return; }
  el.innerHTML = `<span class="ifb">${_t('Input FIR')} ${f.loaded ? `<b title="${esc(f.file)}">${esc(f.file.split(/[\\/]/).pop() || _t('unnamed'))}</b> <small class="muted">${f.n} taps</small> <label class="cb"><input type="checkbox" id="ifEn" ${f.enabled ? 'checked' : ''}> ${_t('on')}</label><button class="sm ghost" id="ifDel" title="${_t('Remove the input FIR from this preset')}">×</button>` : '<span class="muted">–</span>'}<button class="sm" id="ifLoad" title="${_t('Load a FIR file (.txt, up to {n} taps) as input FIR – applies to all ways, IIR mode only', { n: f.maxtaps })}">${f.loaded ? _t('replace') : _t('load')}</button></span>`;
  if (!el._b) { el._b = 1;
    el.addEventListener('change', e => { if (e.target.id === 'ifEn') { const q = S.model.presets[S.pi]; q.infir.enabled = e.target.checked; commit(); renderAll(); } });
    el.addEventListener('click', e => { const q = S.model.presets[S.pi];
      if (e.target.closest('#ifDel')) { Object.assign(q.infir, { loaded: false, enabled: false, file: '', n: 0 }); commit(); renderAll(); toast(_t('Input FIR removed from preset {n}', { n: q.index })); }
      if (e.target.closest('#ifLoad')) { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.txt,.csv,.frd'; inp.onchange = async () => { const fl = inp.files[0]; if (!fl) return;
          try { const c = parseFIR(await fl.text()); if (!c.length) throw new Error(_t('No coefficients found')); if (c.length > q.infir.maxtaps) throw new Error(_t('{n} taps – at most {m} are allowed', { n: c.length, m: q.infir.maxtaps }));
            const key = q.index + '/in#' + (++S.firSeq); S.firData[key] = c; Object.assign(q.infir, { key, loaded: true, enabled: true, n: c.length, file: fl.name }); commit(); renderAll(); toast(`${fl.name}: ${_t('{n} taps as input FIR in preset {p}', { n: c.length, p: q.index })}`); }
          catch (er) { toast(er.message, 1); } }; inp.click(); } }); }
}
function writeInFir(o, p, info) { // input FIR (up to 4500 taps, IIR mode only)
  const f = p.infir, fm = p.apptype === '1', c = !fm && f.loaded ? (S.firData[f.key] || []) : [], has = c.length > 0, en = has && f.enabled;
  o.setAttribute('enabled', String(en)); sv(o, 'filename', has ? f.file : ''); sv(o, 'loaded', String(has)); sv(o, 'ntaps', has ? c.length : 10); sv(o, 'firobjectused', String(!fm));
  let after = kid(o, 'firobjectused'); while (after.nextSibling) o.removeChild(after.nextSibling);
  const ind = '\n' + ' '.repeat(8), list = has ? c : new Array(10).fill(0);
  list.forEach((v, i) => { o.appendChild(S.doc.createTextNode(ind)); const e = S.doc.createElement('coefficient'); e.setAttribute('index', i); e.setAttribute('value', fmt(v)); o.appendChild(e); });
  o.appendChild(S.doc.createTextNode('\n' + ' '.repeat(6)));
  if (info) { sv(info, 'inputfirloaded', String(has)); sv(info, 'inputfirfilename', has ? f.file.split(/[\\/]/).pop() : ''); sv(info, 'inputfirenable', String(en)); }
}
const inFirOn = p => p.apptype !== '1' && p.infir && p.infir.loaded && p.infir.enabled && (S.firData[p.infir.key] || []).length;
function firFileName(p, ch) { return ch.fir.src === 'gen' ? firGenName(p, ch) : ch.fir.file; }
function writeFir(o, p, ch, info) {
  if (p.apptype !== '1') { // IIR mode: the amp doesn't use the output FIRs – leave the objects exactly as HFD wrote them
    const n0 = ch.group; if (info && gv(info, `firch${n0}loaded`) === 'true') { sv(info, `firch${n0}loaded`, 'false'); sv(info, `firch${n0}enable`, 'false'); } return; }
  const f = ch.fir, fileKeep = p.apptype === '1' && f.src === 'file' && f.loaded && f.n > 0;
  const fc = fileKeep ? { c: S.firData[f.key] || [] } : firCoefs(p, ch), c = fc ? fc.c : [], has = c.length > 0, en = has && (fileKeep ? f.enabled : true);
  const fname = has ? firFileName(p, ch) : '';
  const n = ch.group;
  // only touch it if something changed
  const cur = kids(o, 'coefficient');
  const same = cur.length === c.length && (gv(o, 'filename') || '') === fname && (o.getAttribute('enabled') === 'true') === en && cur.every((e, i) => num(e.getAttribute('value')) === c[i]);
  if (same) return;
  o.setAttribute('enabled', String(en));
  sv(o, 'filename', fname); sv(o, 'loaded', String(has)); sv(o, 'ntaps', has ? c.length : 10); sv(o, 'firobjectused', String(has));
  // rewrite the coefficients
  let after = kid(o, 'firobjectused'); while (after.nextSibling) o.removeChild(after.nextSibling);
  const ind = '\n' + ' '.repeat(8), end = '\n' + ' '.repeat(6);
  if (has) c.forEach((v, i) => { o.appendChild(S.doc.createTextNode(ind)); const e = S.doc.createElement('coefficient'); e.setAttribute('index', i); e.setAttribute('value', fmt(v)); o.appendChild(e); });
  o.appendChild(S.doc.createTextNode(end));
  if (info) { sv(info, `firch${n}loaded`, String(has)); sv(info, `outputfirch${n}filename`, has ? fname.split(/[\\/]/).pop() : ''); sv(info, `firch${n}enable`, String(en)); }
}
function buildXML() {
  writeDoc();
  let s = S.head + new XMLSerializer().serializeToString(S.doc.documentElement) + S.tail;
  s = s.replace(/<(description|impulsedata)([^>]*)\/>/g, '<$1$2></$1>');
  s = s.replace(/\r\n/g, '\n'); if (S.crlf) s = s.replace(/\n/g, '\r\n');
  return s;
}
function nextName() {
  const base = S.fileName.replace(/\.xml$/i, '').replace(/_v\d+$/, '');
  const cnt = store.get('cnt', {}); const m = S.fileName.match(/_v(\d+)\.xml$/i);
  const n = Math.max((cnt[base] || 0), m ? +m[1] : 0) + 1; cnt[base] = n; store.set('cnt', cnt);
  return `${base}_v${String(n).padStart(3, '0')}.xml`;
}
function exportXML() {
  commit();
  const xml = buildXML(), name = nextName();
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([xml], { type: 'application/xml' })); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  S.fileName = name; $('#fname').textContent = name; toast(_t('Saved as') + ' ' + name);
}

// ---------- FIR / measurement files ----------
function parseFIR(text) {
  const out = [];
  for (let line of text.split(/\r?\n/)) {
    line = line.trim(); if (!line || /^[#*;%]/.test(line)) continue;
    if (/^-?\d+,\d+(e[-+]?\d+)?$/i.test(line)) line = line.replace(',', '.');
    for (const t of line.split(/[\s,;]+/)) { if (!t) continue; const v = parseFloat(t); if (isFinite(v)) out.push(v); else throw new Error(_t('Unreadable value:') + ' ' + t.slice(0, 20)); }
  }
  return out;
}
// ---- Measurements (REW): frequency response text (.frd/.txt) or impulse response text ----
function unwrapDeg(ph) { const out = []; let off = 0, last = null; ph.forEach(p => { if (last !== null) { while (p + off - last > 180) off -= 360; while (p + off - last < -180) off += 360; } out.push(p + off); last = p + off; }); return out; }
function parseMeas(text, name) {
  const lines = text.split(/\r?\n/);
  let rows, kind;
  if (lines.some(l => /sample interval/i.test(l))) { // REW: "Export impulse response as text"
    kind = 'IR'; let dt = null, t0 = 0; const x = [];
    for (const l of lines) { const s = l.trim(); if (!s || s.startsWith('*')) continue;
      if (s.includes('//')) { const v = parseFloat(s.split('//')[0]); if (/sample interval/i.test(s)) dt = v; else if (/start time/i.test(s)) t0 = v; continue; }
      const v = parseFloat(s); if (isFinite(v)) x.push(v); }
    if (!(dt > 0) || x.length < 64) throw new Error(_t('Impulse response incomplete (sample interval / data missing)'));
    let N = 1; while (N < x.length && N < (1 << 20)) N <<= 1;
    const re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < Math.min(N, x.length); i++) re[i] = x[i];
    fft(re, im, false);
    const fsM = 1 / dt, fmin = Math.max(5, 2 * fsM / N), fmax = fsM / 2 * 0.98; rows = [];
    for (let n = 0; n < 1600; n++) { const f = fmin * Math.pow(fmax / fmin, n / 1599), k = Math.max(1, Math.round(f * N * dt)), fk = k / (N * dt);
      const ph = -2 * Math.PI * fk * t0, c = Math.cos(ph), sn = Math.sin(ph), hr = re[k] * c - im[k] * sn, hi = re[k] * sn + im[k] * c;
      if (rows.length && rows[rows.length - 1][0] === fk) continue;
      rows.push([fk, 20 * Math.log10(Math.max(1e-12, Math.hypot(hr, hi))), Math.atan2(hi, hr) * 180 / Math.PI]); }
  } else {
    kind = 'FR'; rows = [];
    for (const line of lines) { const t = line.trim().split(/[\s,;]+/).map(Number); if (t.length >= 2 && t.every(isFinite) && t[0] > 0) rows.push([t[0], t[1], t.length > 2 ? t[2] : 0]); }
    if (rows.length < 10) throw new Error(_t('Too few measurement points found'));
    rows.sort((a, b) => a[0] - b[0]);
  }
  const ph = unwrapDeg(rows.map(r => r[2])); rows.forEach((r, i) => r[2] = ph[i]);
  return { name, kind, rows, lf: rows.map(r => Math.log(r[0])), maxDb: Math.max(...rows.map(r => r[1])), phase: rows.some(r => r[2] !== 0) };
}
function measAt(m, f) {
  const L = Math.log(f), lf = m.lf, rows = m.rows; let db, ph;
  if (L <= lf[0]) { db = rows[0][1]; ph = rows[0][2]; }
  else if (L >= lf[lf.length - 1]) { db = rows[rows.length - 1][1]; ph = rows[rows.length - 1][2]; }
  else { let lo = 0, hi = lf.length - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (lf[mid] <= L) lo = mid; else hi = mid; }
    const t = (L - lf[lo]) / (lf[hi] - lf[lo]); db = rows[lo][1] + t * (rows[hi][1] - rows[lo][1]); ph = rows[lo][2] + t * (rows[hi][2] - rows[lo][2]); }
  const a = Math.pow(10, db / 20), r = ph * Math.PI / 180; return [a * Math.cos(r), a * Math.sin(r)];
}
// Flight time of one measured way. A driver turns its phase by itself (its own high- and
// low-pass roll-off); that part is the minimum phase and follows from the magnitude alone
// (cepstrum). What's left after taking it out is pure delay: its slope where the way plays
// (within 6 dB of its peak) is the flight time.
function measTau(m) {
  if (m._tau != null) return m._tau;
  if (!m.phase) return (m._tau = 0);
  const N = 8192, fs = 48000, df = fs / N, R = m.rows, f0 = R[0][0], f1 = R[R.length - 1][0];
  const H = []; for (let k = 0; k <= N / 2; k++) H.push(measAt(m, Math.min(f1, Math.max(f0, Math.max(k, 1) * df))));
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let k = 0; k <= N / 2; k++) { re[k] = Math.log(Math.max(1e-9, Math.hypot(...H[k]))); if (k && k < N / 2) re[N - k] = re[k]; }
  fft(re, im, true); // real cepstrum
  for (let n = 1; n < N / 2; n++) { re[n] *= 2; im[n] = 0; } for (let n = N / 2 + 1; n < N; n++) { re[n] = 0; im[n] = 0; } im[0] = 0; im[N / 2] = 0;
  fft(re, im, false); // im = minimum phase (rad)
  const mx = Math.max(...R.map(r => r[1])), pts = []; let acc = 0, last = null;
  for (let k = 1; k <= N / 2; k++) { const f = k * df; let e = Math.atan2(H[k][1], H[k][0]) - im[k]; // excess phase, unwrapped bin by bin
    if (last !== null) { let d = e - last; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); acc += d; } else acc = e; last = e;
    if (f >= Math.max(40, f0) && f <= f1 && 20 * Math.log10(Math.max(1e-12, Math.hypot(...H[k]))) > mx - 6) pts.push([f, acc]); }
  let t = 0; if (pts.length > 8) { const n = pts.length, sx = pts.reduce((a, q) => a + q[0], 0) / n, sy = pts.reduce((a, q) => a + q[1], 0) / n;
    let num = 0, den = 0; pts.forEach(q => { num += (q[0] - sx) * (q[1] - sy); den += (q[0] - sx) ** 2; }); t = den ? -(num / den) / (2 * Math.PI) : 0; }
  return (m._tau = t);
}
function wayArrivals(p, ref) { // per way: arrival time (s) as the graph shows it, measured ways only
  return p.channels.map(ch => { const m = S.meas[p.index + '/' + ch.group]; if (!m || !m.phase) return null;
    let lat0 = 0; if (m.withFilt && m.snap) { try { lat0 = chLatency(m.snap.p, m.snap.ch); } catch (e) { lat0 = 0; } }
    const RP = typeof measReproj === 'function' ? measReproj(p, ch, m) : null;
    return measTau(m) + (RP ? RP.dt : 0) + (chLatency(p, ch) - lat0 - ref) * 1e-6; });
}
function phaseRef(p, ref) { // the earliest way's arrival = common delay taken out of the phase plot
  let best = null, fmax = Infinity;
  p.channels.forEach((ch, k) => { const m = S.meas[p.index + '/' + ch.group]; if (!m || !m.phase) return; fmax = Math.min(fmax, m.rows[m.rows.length - 1][0]); // all measured ways, shown or not, so a curve doesn't change when others are hidden
    let lat0 = 0; if (m.withFilt && m.snap) { try { lat0 = chLatency(m.snap.p, m.snap.ch); } catch (e) { lat0 = 0; } }
    const t = measTau(m) + (chLatency(p, ch) - lat0 - ref) * 1e-6; if (S.view.phWay && S.view.phWay !== '*' ? ch.name === S.view.phWay : (!best || t < best.t)) best = { t, name: ch.name }; });
  const off = (S.view.phOff || 0) / 1000;
  return best ? { t: best.t + off, name: best.name, fmax } : { t: off, name: null }; // fmax: no measured phase beyond the measurements' top end
}
function measRef(p) { let r = -Infinity; p.channels.forEach(ch => { const key = p.index + '/' + ch.group, A = S.meas.__ang && S.meas.__ang[key], m = (A && A['0']) || S.meas[key]; if (m) r = Math.max(r, m.maxDb); }); return isFinite(r) ? r : 0; } // 0 dB on the 0° measurements, so off-axis shows as quieter
function loadMeas(p, k, text, name) {
  const ch = p.channels[k], m = parseMeas(text, name);
  m.withFilt = true; m.snap = { p: { index: p.index, apptype: p.apptype, gdelay: p.gdelay, eq: clone(p.eq) }, ch: clone(ch) };
  if (typeof measPut === 'function') measPut(p, p.index + '/' + ch.group, m); else S.meas[p.index + '/' + ch.group] = m; renderAll();
  toast(`${ch.name}: ${m.kind === 'IR' ? _t('impulse response loaded') : _t('frequency response loaded')}${m.phase ? '' : ' – ' + _t('no phase, not usable for delay/time')}`, !m.phase);
}
function pickFile(accept, cb) { const i = $('#picker'); i.accept = accept; i.value = ''; i.onchange = () => { const f = i.files[0]; if (f) f.text().then(t => cb(t, f.name)); }; i.click(); }

// ---------- Linkwitz transform → low shelf + PEQ ----------
function ltTarget(f0, q0, fp, qp, f) { const w = f, a = (wn, q) => [wn * wn - w * w, w * wn / q]; const n = a(f0, q0), d = a(fp, qp);
  return 20 * Math.log10(Math.hypot(...n) / Math.hypot(...d)); } // HF = 0 dB, DC = +40·log(f0/fp)
function ltFit(f0, q0, fp, qp) {
  // exact: the low shelf puts zeros at f0 and poles at fp (both with Qp); the peak corrects Q0 → Qp
  const pg = 20 * Math.log10(qp / q0);
  const r4 = x => +x.toPrecision(4), r2 = x => Math.round(x * 100) / 100, r3 = x => Math.round(x * 1000) / 1000;
  const ls = { f: r4(Math.sqrt(f0 * fp)), gain: r2(40 * Math.log10(f0 / fp)), q: r3(qp) };
  const pk = { f: r4(f0), gain: r2(pg), q: r3(pg < 0 ? q0 : qp) };
  const fr = Array.from({ length: 80 }, (_, i) => 10 * Math.pow(40, i / 79));
  const err = Math.max(...fr.map(f => { let re = 1, im = 0;
    for (const b of [{ type: 'ftLowShelf', ...ls }, { type: 'ftBoostCut', ...pk }]) { const d = DSP.design(b, S.fs), h = DSP.biquadH(d.b, d.a, f, S.fs); [re, im] = [re * h[0] - im * h[1], re * h[1] + im * h[0]]; }
    return Math.abs(20 * Math.log10(Math.hypot(re, im)) - ltTarget(f0, q0, fp, qp, f)); }));
  return { ls, pk, err, boost: pk.gain > 0 };
}
// ---------- Events ----------
function chanOf(el) { const s = el.closest('.ch'); return s ? +s.dataset.c : null; }
function bindEvents() {
  $('#bOpen').onclick = () => pickFile('.xml,.json', (t, n) => { try { if (/\.json$/i.test(n) || t.trim().startsWith('{')) projectLoad(t, n); else loadXML(t, n); } catch (e) { toast(e.message, 1); } });
  $('#bOpen2').onclick = $('#bOpen').onclick;
  $('#bSave').onclick = exportXML; $('#bUndo').onclick = undo; $('#bRedo').onclick = redo;
  $('#bRestore').onclick = () => { const w = store.get('work'); if (w) try { loadXML(w.xml, w.name); } catch (e) { toast(e.message, 1); } };
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) { if (S.model) { e.preventDefault(); undo(); } }
    else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { if (S.model) { e.preventDefault(); redo(); } }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { if (S.model) { e.preventDefault(); exportXML(); } }
  });
  // drag & drop
  ['dragover', 'drop'].forEach(t => document.addEventListener(t, e => { e.preventDefault(); if (t === 'drop') {
    const f = e.dataTransfer.files[0]; if (!f) return;
    f.text().then(txt => { try {
      if (/\.xml$/i.test(f.name) || /^\s*<\?xml/.test(txt)) { loadXML(txt, f.name); if (DRV.tab === 'd') showTab('w'); }
      else if (DRV.tab === 'd' || (/\.csv$/i.test(f.name) && /deg/i.test(txt.split(/\r?\n/)[0]))) { drvAdd(txt, f.name); if (DRV.tab !== 'd') showTab('d'); }
      else if (S.model) { const k = chanOf(e.target) ?? S.ci; firOrMeasDrop(k, txt, f.name); }
    } catch (er) { toast(er.message, 1); } }); } }));
  $('#tabs').onclick = e => { const b = e.target.closest('[data-p]'); if (!b || b.querySelector('input') || +b.dataset.p === S.pi) return; commit(); S.pi = +b.dataset.p; S.ci = 0; renderAll(); };
  $('#tabs').ondblclick = e => { const b = e.target.closest('[data-p]'); if (b) pnEdit(b); };
  $('#gdelay').onchange = e => { const v = num(e.target.value); if (isFinite(v)) { S.model.presets[S.pi].gdelay = Math.round(Math.round(Math.max(0, Math.min(74, v)) * S.fs / 1000) * 1e6 / S.fs); commit(); draw(); } e.target.value = show(S.model.presets[S.pi].gdelay / 1000, 3); };
  $('#bMode').onclick = () => { const p = S.model.presets[S.pi]; setMode(p, p.apptype !== '1'); commit(); renderAll();
    toast(p.apptype === '1' ? _t('FIR mode: move individual filters to the FIR with “→ FIR” (+8 ms latency)') : _t('IIR mode: all filters run as biquads again; FIRs are removed when saving')); };
  $('#copyTo').onchange = e => { const t = e.target.value; if (t === '') return; copyPreset(S.pi, +t); e.target.value = ''; };
  $('#legend').onchange = e => { if (e.target.id === 'vSum') S.view.sum = e.target.checked; else S.view.hide[+e.target.dataset.hide] = !e.target.checked; draw(); };
  $('#vPhase').onchange = e => { S.view.phase = e.target.checked; $('#vPhRefL').hidden = !S.view.phase; $('#vPhRL').hidden = !S.view.phase; draw(); };
  $('#vPhR').onchange = e => { S.view.phR = +e.target.value || null; draw(); };
  $('#vTLow').onclick = e => { const b = e.target.closest('[data-tl]'); if (!b) return; S.view.tLow = b.dataset.tl; $$('#vTLow button').forEach(x => x.classList.toggle('on', x === b)); draw(); };
  $('#vRp').onchange = e => { const v = e.target.value; S.view.rp = v === 'lp' || v.startsWith('w:') ? v : v ? +v : null; renderAll(); };
  $('#vPhWay').onchange = e => { S.view.phWay = e.target.value || null; draw(); };
  $('#vPhRef').onchange = e => { const v = parseFloat(String(e.target.value).replace(',', '.')); S.view.phOff = Number.isFinite(v) ? Math.max(-5, Math.min(5, v)) : 0; e.target.value = show(S.view.phOff, 2); draw(); };
  $('#vPre').onchange = e => { S.view.pre = e.target.checked; draw(); };
  $('#vBaf2').onchange = e => { S.view.baf = e.target.checked; const c = $('#vBaf'); if (c) c.checked = e.target.checked; draw(); };
  $('#vMeas').onchange = e => { S.view.meas = e.target.checked; draw(); renderAssist(); };
  $('#vMode').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; S.view.time = b.dataset.v === 'time'; S.view.dist = b.dataset.v === 'dist'; $$('#vMode button').forEach(x => x.classList.toggle('on', x === b)); $('#fOnly').style.display = S.view.time || S.view.dist ? 'none' : ''; $('#tOnly').style.display = S.view.time ? '' : 'none'; draw(); };
  $('#vTAbs').onchange = e => { S.view.tRel = !e.target.checked; draw(); };
  $('#vTTgt').onchange = e => { S.view.tTgt = e.target.value; draw(); };
  $('#assist').onclick = e => { const b = e.target.closest('[data-assist]'); if (b) applyAssist(+b.dataset.assist); };
  const geoBox = $('#geobox');
  geoBox.addEventListener('change', e => { const t = e.target, g = geo(), B = baf();
    if (t.id === 'vBaf') { S.view.baf = t.checked; $('#vBaf2').checked = t.checked; draw(); return; }
    if (t.dataset.g) { const v = num(t.value); if (isFinite(v)) g[t.dataset.g] = v; }
    else if (t.dataset.gc) { const v = num(t.value); if (isFinite(v)) g.ch[t.dataset.gc] = Object.assign(g.ch[t.dataset.gc] || {}, { [t.dataset.f]: v }); }
    else if (t.dataset.bf) { if (t.type === 'checkbox') B[t.dataset.bf] = t.checked; else { const v = num(t.value); if (isFinite(v) && v >= 0) B[t.dataset.bf] = v; } }
    else if (t.dataset.bc) { const c = B.ch[t.dataset.bc] || (B.ch[t.dataset.bc] = { x: B.w / 2, sd: 50, on: false }); if (t.type === 'checkbox') c.on = t.checked; else { const v = num(t.value); if (isFinite(v) && v > 0) c[t.dataset.f] = v; } }
    else if (t.id === 'geoSim') { g.sim = t.checked; if (!g.sim) g.test = g.ear; }
    else return;
    store.set('geo', g); if (!t.dataset.bc || t.dataset.f !== 'on') renderGeo(); renderBaf(); renderTiming(); draw(); renderAssist(); });
  geoBox.addEventListener('input', e => { if (e.target.id !== 'geoTest') return; const g = geo(); g.test = +e.target.value; e.target.nextElementSibling.textContent = g.test + ' cm'; store.set('geo', g); renderBaf(); renderTiming(); draw(); });
  geoBox.addEventListener('click', e => {
    if (e.target.id === 'geoApply') { const p = S.model.presets[S.pi], g = geo(), ear = g.sim ? g.test : g.ear;
      const paths = p.channels.map(ch => pathCm(ch, ear)), mx = Math.max(...paths), base = Math.min(...p.channels.map(c => c.delay));
      p.channels.forEach((ch, k) => { ch.delay = Math.round(Math.round((base + (mx - paths[k]) / 0.0343) * S.fs / 1e6) * 1e6 / S.fs); });
      commit(); renderAll(); toast(_t('Delays set from the geometry (base = previous smallest delay)')); return; }
    const b = e.target.closest('[data-bsc]'); if (!b) return; const k = +b.dataset.bsc, ch = S.model.presets[S.pi].channels[k];
    const i = freeRow(ch); if (i < 0) { toast(_t('No free filter slot in {c}', { c: ch.name }), 1); return; }
    const r = bscFit(ch); Object.assign(ch.bq[i], { type: 'ftLowShelf', enabled: true, f: r.f, gain: r.gain, q: r.q, lin: false });
    S.ci = k; commit(); renderAll(); toast(`${ch.name} ${_t('slot')} ${i + 1}: ${_t('Low shelf')} ${fShow(r.f)} Hz · +${show(r.gain, 1)} dB · Q ${show(r.q, 2)} (Baffle Step)`); });
  $('#vRange').onchange = e => { S.view.range = +e.target.value; draw(); };
  const meq = $('#meq');
  meq.addEventListener('change', e => { const t = e.target, p = S.model.presets[S.pi];
    if (t.hasAttribute('data-eqon')) p.eq.on = t.checked; else if (t.dataset.eq != null) eqSet(+t.dataset.eq, t.dataset.k, t.type === 'checkbox' ? t.checked : t.value); else return;
    commit(); renderEq(); renderLim(); renderTiming(); draw(); });
  meq.addEventListener('keydown', e => { const t = e.target; if (!t.classList.contains('n') || t.dataset.eq == null) return; if (e.key === 'Enter') { t.blur(); return; }
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return; e.preventDefault(); const b = S.model.presets[S.pi].eq.bands[+t.dataset.eq], key = t.dataset.k;
    let v = stepVal(key, b[key], e.key === 'ArrowUp' ? 1 : -1, e); v = key === 'f' ? roundF(v) : key === 'q' ? Math.round(v * 1000) / 1000 : Math.round(v * 10) / 10;
    eqSet(+t.dataset.eq, key, v); t.value = key === 'f' ? fShow(b.f) : key === 'fp' ? fShow(b.fp) : key === 'q' ? show(b.q, b.type === 'ftLT' ? 2 : 3) : key === 'qp' ? show(b.qp, 2) : show(b.gain, 1); draw(); commitSoon(); });
  const chans = $('#chans');
  chans.addEventListener('mousedown', e => { const k = chanOf(e.target); if (k != null && k !== S.ci) { S.ci = k; $$('.ch').forEach(s => s.classList.toggle('sel', +s.dataset.c === k)); $('#ltCh').value = k; draw(); } });
  chans.addEventListener('focusin', e => { const k = chanOf(e.target); if (k != null && k !== S.ci) { S.ci = k; $$('.ch').forEach(s => s.classList.toggle('sel', +s.dataset.c === k)); $('#ltCh').value = k; draw(); } });
  chans.addEventListener('input', e => { const t = e.target, k = chanOf(t); if (k == null || !t.dataset.k) return;
    if (t.type === 'checkbox' || t.tagName === 'SELECT') return; if (t.dataset.k === 'name') { setField(k, null, 'name', t.value); return; }
    setField(k, t.dataset.b != null ? +t.dataset.b : null, t.dataset.k, t.value); });
  chans.addEventListener('change', e => { const t = e.target, k0 = chanOf(t);
    if (t.dataset.mm) { measMetaSet(t, k0); return; }
    if (t.dataset.lk) { limField(t); return; }
    if (t.hasAttribute('data-limsame')) { WS.cur.limSame = t.checked; return; }
    if (t.dataset.lsc) { const C = AMPS.find(x => serOf(x) === t.dataset.lsc); if (C) limSoftClip(C, t.checked); return; }
    const k = k0; if (k != null && t.dataset.pk) { peqField(k, +t.dataset.pq, t.dataset.pk, t.type === 'checkbox' ? t.checked : t.value); return; } if (k == null || !t.dataset.k) return;
    const i = t.dataset.b != null ? +t.dataset.b : null;
    setField(k, i, t.dataset.k, t.type === 'checkbox' ? t.checked : t.value); commit();
    if (t.classList.contains('n')) { if (i != null) refreshRow(k, i); else { const ch = S.model.presets[S.pi].channels[k]; t.value = t.dataset.k === 'gain' ? show(ch.gain, 1) : t.dataset.k === 'firTaper' ? show(ch.fir.taper, 2) : t.dataset.k === 'firBeta' ? show(ch.fir.beta || 8, 1) : show(ch.delay / 1000, 3); } } });
  chans.addEventListener('keydown', e => { const t = e.target; if (t.dataset.lk && e.key === 'Enter') { t.blur(); return; } if (!t.classList.contains('n')) return;
    if (e.key === 'Enter') { t.blur(); return; }
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return; e.preventDefault(); stepInput(t, e.key === 'ArrowUp' ? 1 : -1, e); });
  chans.addEventListener('wheel', e => { const t = e.target; if (!t.classList || !t.classList.contains('n') || !t.dataset.k || !wheelOk(t, e)) return; e.preventDefault(); stepInput(t, wheelDir(e), e); }, { passive: false });
  chans.addEventListener('click', e => {
    const t = e.target.closest('[data-tact]');
    if (t) { const k = +t.closest('[data-tab]').dataset.tab, p = S.model.presets[S.pi];
      if (t.dataset.tact === 'sel') { if (k !== S.ci) { commit(); S.ci = k; $('#ltCh').value = k; renderAll(); } return; }
    }
    const b = e.target.closest('[data-act]'); if (!b) return; const k = chanOf(b), p = S.model.presets[S.pi], ch = p.channels[k];
    if (b.dataset.act === 'sub') { S.view.sub = b.dataset.sub; renderAll(); return; }
    if (/^lim/.test(b.dataset.act)) { limAct(b); return; }
    if (decAct(b, p, ch, k)) return;
    if (b.dataset.act === 'toFirMode') { setMode(p, true); toast(_t('Preset {n} switched to FIR mode (+8 ms latency for all ways)', { n: p.index })); commit(); renderAll(); return; }
    if (b.dataset.act === 'addRow' || b.dataset.act === 'addXO') { const lin = b.dataset.lin === '1', i = freeRow(ch); if (i < 0) { toast(_t('No free row left'), 1); return; }
      if (b.dataset.act === 'addXO') { if (setField(k, i, 'type', 'xoHP') === false) return; } else { setField(k, i, 'type', 'ftBoostCut'); ch.bq[i].f = 1000; ch.bq[i].gain = 0; ch.bq[i].q = 1; }
      ch.bq[i].enabled = true; if (lin) setField(k, i, 'lin', true); else ch.bq[i].lin = false;
      commit(); renderAll(); const el = $(`.ch tr[data-row="${i}"] [data-k="f"]`); if (el) el.focus(); return; }
    if (b.dataset.act === 'lin') { const i = +b.dataset.b, q = ch.bq[i], toFir = !(p.apptype === '1' && q.lin);
      if (!toFir && FIR_ONLY(q.type)) { toast(_t('A 1st-order shelf only runs in the FIR'), 1); return; }
      if (toFir && p.apptype !== '1') { setMode(p, true); toast(_t('Preset {n} switched to FIR mode (+8 ms latency for all ways)', { n: p.index })); }
      setField(k, i, 'lin', toFir); commit(); renderAll(); return; }
    if (b.dataset.act === 'link') { toggleLink(p, k, +b.dataset.b); commit(); renderAll(); return; }
    if (b.dataset.act === 'srcGen' || b.dataset.act === 'srcFile') { ch.fir.src = b.dataset.act === 'srcGen' ? 'gen' : 'file'; if (ch.fir.src === 'gen' && typeof firSame === 'function' && firSame()) { const p2 = S.model.presets[S.pi], o = p2.channels.findIndex(c => c !== ch && c.fir && c.fir.src === 'gen'); if (o >= 0) firSameSync(p2, o); } commit(); renderAll(); return; }
    if (b.dataset.act === 'firTxt') { const g = genFir(p, ch), cnt = store.get('cntfir', 0) + 1; store.set('cntfir', cnt);
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([g.c.map(v => fmt(v)).join('\r\n')], { type: 'text/plain' }));
      a.download = firGenName(p, ch).replace(/\.txt$/, `_${String(cnt).padStart(3, '0')}.txt`); document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); return; }
    if (b.dataset.act === 'firLoad') pickFile('.txt,.csv,.dat', (t, n) => { try { setFir(k, t, n); } catch (er) { toast(er.message, 1); } });
    if (b.dataset.act === 'firClear') { ch.fir.loaded = false; ch.fir.enabled = false; ch.fir.n = 0; ch.fir.file = ''; commit(); renderAll(); }
    if (b.dataset.act === 'measLoad') pickFile('.frd,.txt,.csv', (t, n) => { try { loadMeas(p, k, t, n); } catch (er) { toast(er.message, 1); } });
    if (b.dataset.act === 'measRaw' || b.dataset.act === 'measFilt') { const m = S.meas[p.index + '/' + ch.group]; if (m) { m.withFilt = b.dataset.act === 'measFilt'; renderAll(); } return; }
    if (b.dataset.act === 'measClear') { const key = p.index + '/' + ch.group; delete S.meas[key]; if (S.meas.__ang && S.meas.__ang[key]) delete S.meas.__ang[key][S.view.ang || '0']; renderAll(); } });
  // graph interaction
  const c = cv();
  const hit = (px, py) => (G && G.handles || []).find(h => Math.hypot(h.X - px, h.Y - py) < 10);
  const pos = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  c.addEventListener('mousemove', e => { const [px, py] = pos(e); S.cursor = { px, py };
    if (S.drag) { const ch = S.model.presets[S.pi].channels[S.ci], b = ch.bq[S.drag.i];
      if (b.type === 'ftLT') { const boost = Math.max(0, Math.min(24, G.dy(py))), f0 = roundF(Math.max(8, Math.min(300, G.xf(px)))); // horizontal: f₀ (boost stays); vertical: boost → fp
        b.f = f0; b.fp = roundF(Math.max(LIM.fp[0], f0 / Math.pow(10, Math.round(boost * 10) / 10 / 40))); refreshRow(S.ci, S.drag.i); draw(); return; }
      b.f = roundF(Math.max(5, Math.min(40000, G.xf(px)))); if (b.link) propagateF(S.model.presets[S.pi], b).forEach(([kk, ii]) => refreshRow(kk, ii)); if (HAS_GAIN[b.type]) b.gain = Math.round(Math.max(LIM.gain[0], Math.min(LIM.gain[1], G.dy(py))) * 10) / 10;
      refreshRow(S.ci, S.drag.i); }
    else { const h = hit(px, py); S.hot = h ? h.i : null; c.style.cursor = h ? 'grab' : 'crosshair'; }
    draw(); });
  c.addEventListener('mouseleave', () => { S.cursor = null; if (!S.drag) S.hot = null; draw(); });
  c.addEventListener('mousedown', e => { const [px, py] = pos(e); const h = hit(px, py); if (h) { S.drag = { i: h.i }; c.style.cursor = 'grabbing'; e.preventDefault(); } });
  window.addEventListener('mouseup', () => { if (S.drag) { S.drag = null; commit(); } });
  c.addEventListener('wheel', e => { const [px, py] = pos(e); const h = hit(px, py); if (!h) return; e.preventDefault();
    const b = S.model.presets[S.pi].channels[S.ci].bq[h.i]; if (isXO(b.type)) return;
    if (b.type === 'ftLT') { b.qp = Math.round(Math.max(LIM.qp[0], Math.min(LIM.qp[1], b.qp * Math.pow(1.04, e.deltaY < 0 ? 1 : -1))) * 1000) / 1000; refreshRow(S.ci, h.i); draw(); commitSoon(); return; }
    b.q = Math.round(Math.max(LIM.q[0], Math.min(LIM.q[1], b.q * Math.pow(1.06, e.deltaY < 0 ? 1 : -1))) * 1000) / 1000;
    refreshRow(S.ci, h.i); draw(); commitSoon(); }, { passive: false });
  c.addEventListener('dblclick', e => { const [px, py] = pos(e); if (hit(px, py)) return; addPeqAt(G.xf(px), G.dy(py)); });
  window.addEventListener('resize', draw);
  // LT
  $('#ltCalc').onclick = () => { const v = ['ltF0', 'ltQ0', 'ltFp', 'ltQp'].map(id => num($('#' + id).value));
    if (v.some(x => !(x > 0))) { toast(_t('Please enter all four values'), 1); return; }
    store.set('lt', v); const r = ltFit(...v); S.lt = r; S.ltRaw = v;
    $('#ltOut').innerHTML = `<div class="mono">${_t('Low shelf')} ${fShow(r.ls.f)} Hz · ${show(r.ls.gain, 2)} dB · Q ${show(r.ls.q, 3)}<br>${_t('Peak')} ${fShow(r.pk.f)} Hz · ${show(r.pk.gain, 2)} dB · Q ${show(r.pk.q, 3)}</div>
      <div class="${r.err < 0.2 ? 'ok' : 'warn'}">${_t('max. deviation from a true LT (10–400 Hz):')} ${r.err < 0.01 ? '< ' + show(0.01, 2) : show(r.err, 2)} dB</div>${r.boost ? `<div class="warn">${_t("The peak is a boost here – HFD's Q definition for boosts hasn't been cross-checked yet (see the check report after loading an HFD file with a boost).")}</div>` : ''}<button id="ltOne" class="pri sm" title="${_t("A true Linkwitz transform in a single biquad – upload it with Fusion Master only, HFD doesn't know this type")}">${_t('Insert as LT biquad (1 slot)')}</button> <button id="ltIns" class="sm">${_t('Insert as shelf + peak (2 slots, HFD-compatible)')}</button>`; };
  $('#ltOut').onclick = e => { if (e.target.id === 'ltOne' && S.ltRaw) { const k = +$('#ltCh').value, ch = S.model.presets[S.pi].channels[k], i = freeRow(ch);
      if (i < 0) { toast(_t('No free filter slot in {c}', { c: ch.name }), 1); return; } const [f0, q0, fp, qp] = S.ltRaw;
      Object.assign(ch.bq[i], { type: 'ftLT', enabled: true, f: f0, q: q0, fp, qp, gain: 0, lin: false, known: true });
      S.ci = k; commit(); renderAll(); toast(`${ch.name} ${_t('slot')} ${i + 1}: Linkwitz-T. ${fShow(f0)} Hz/Q ${show(q0, 2)} → ${fShow(fp)} Hz/Q ${show(qp, 2)} · ${_t('bass')} +${show(40 * Math.log10(f0 / fp), 1)} dB`); return; }
    if (e.target.id !== 'ltIns' || !S.lt) return; const k = +$('#ltCh').value, ch = S.model.presets[S.pi].channels[k];
    freeRow(ch); if (ch.bq.filter((b, i) => i > 0 && b.known && b.type === 'ftUnity').length < 2 && ch.bq.length < MAX_ROWS) ch.bq.push(newRow());
    const free = ch.bq.map((b, i) => i).filter(i => i > 0 && ch.bq[i].known && ch.bq[i].type === 'ftUnity');
    if (free.length < 2) { toast(_t('Not enough free filter slots in {c}', { c: ch.name }), 1); return; }
    Object.assign(ch.bq[free[0]], { type: 'ftLowShelf', enabled: true, ...S.lt.ls }); Object.assign(ch.bq[free[1]], { type: 'ftBoostCut', enabled: true, ...S.lt.pk });
    S.ci = k; commit(); renderAll(); toast(_t('Inserted into {c}: slots {a} and {b}', { c: ch.name, a: free[0] + 1, b: free[1] + 1 })); };
  const lt = store.get('lt', null); if (lt) ['ltF0', 'ltQ0', 'ltFp', 'ltQp'].forEach((id, i) => $('#' + id).value = show(lt[i], 3));
  if (store.get('work', null)) $('#bRestore').hidden = false;
}
function setMode(p, toFir) {
  p.apptype = toFir ? '1' : '0';
  if (toFir) p.channels.forEach(ch => { if (ch.fir && !(ch.fir.loaded && ch.fir.n)) ch.fir.src = 'gen'; });
}
function stepInput(t, dir, e) {
  const k = chanOf(t), key = t.dataset.k, i = t.dataset.b != null ? +t.dataset.b : null;
  const ch = S.model.presets[S.pi].channels[k];
  let v = i != null ? ch.bq[i][key] : key === 'delay' ? ch.delay / 1000 : ch.gain;
  v = stepVal(key, v, dir, e);
  if (key === 'f' || key === 'fp') v = e.altKey ? Math.round(v) : e.shiftKey ? roundF4(v) : roundF(v); else if (key === 'q' || key === 'qp') v = Math.round(v * 1000) / 1000; else if (key === 'delay') v = Math.round(v * 1000) / 1000; else v = Math.round(v * 10) / 10;
  if (setField(k, i, key, v, true)) { if (i != null) { const b = ch.bq[i]; t.value = key === 'f' ? fShow(b.f) : key === 'fp' ? fShow(b.fp) : key === 'q' ? show(b.q, b.type === 'ftLT' ? 2 : 3) : key === 'qp' ? show(b.qp, 2) : show(b.gain, 1); } else t.value = key === 'delay' ? show(ch.delay / 1000, 3) : show(ch.gain, 1); commitSoon(); }
}
function setFir(k, text, name) {
  const p = S.model.presets[S.pi], ch = p.channels[k];
  if (!ch.fir || p.apptype !== '1') throw new Error(_t("This preset isn't running in FIR mode"));
  const c = parseFIR(text);
  if (!c.length) throw new Error(_t('No coefficients found'));
  if (c.length > ch.fir.maxtaps) throw new Error(_t('{n} taps – at most {m} are allowed', { n: c.length, m: ch.fir.maxtaps }));
  const key = ch.fir.key.split('#')[0] + '#' + (++S.firSeq); S.firData[key] = c;
  Object.assign(ch.fir, { key, loaded: true, enabled: true, n: c.length, file: name });
  const ad = firAutoDecode(p, ch);
  commit(); renderAll(); toast(`${name}: ${_t('{n} taps loaded into {c}', { n: c.length, c: ch.name })}${ad ? ` · ${_t('FPE FIR recognised')}, ${ad} – ${_t('filters editable in the FIR tab')}` : ''}`);
}
function firOrMeasDrop(k, txt, name) {
  const first = txt.split(/\r?\n/).map(l => l.trim()).find(l => l && !/^[*#;%"]/.test(l) && /\d/.test(l)) || '';
  const cols = first.split(/[\s,;]+/).filter(Boolean).length;
  if (/\.frd$/i.test(name) || /sample interval/i.test(txt) || cols >= 2) { loadMeas(S.model.presets[S.pi], k, txt, name); return; }
  setFir(k, txt, name);
}

function addPeqAt(f, g) {
  const ch = S.model.presets[S.pi].channels[S.ci]; const i = freeRow(ch);
  if (i < 0) { toast(_t('No free filter slot in {c}', { c: ch.name }), 1); return; }
  Object.assign(ch.bq[i], { type: 'ftBoostCut', enabled: true, f: roundF(f), gain: Math.round(Math.max(-15, Math.min(15, g)) * 10) / 10, q: 1 });
  commit(); renderAll();
}
function copyPreset(from, to) {
  const A = S.model.presets[from], B = S.model.presets[to];
  if (A.channels.length !== B.channels.length) { toast(_t('Different number of channels'), 1); return; }
  B.gdelay = A.gdelay; if (A.eq && B.eq) B.eq = clone(A.eq); let firSkipped = false;
  A.channels.forEach((a, k) => { const b = B.channels[k];
    Object.assign(b, { name: a.name, gain: a.gain, invert: a.invert, mute: a.mute, delay: a.delay });
    a.bq.forEach((q, i) => { if (b.bq[i] && b.bq[i].known && q.known) Object.assign(b.bq[i], Object.fromEntries(CONTENT.map(f => [f, q[f]]))); });
    if (a.fir && b.fir) { if (B.apptype === '1') { Object.assign(b.fir, { src: a.fir.src, taper: a.fir.taper, key: a.fir.key, enabled: a.fir.enabled, loaded: a.fir.loaded, n: a.fir.n, file: a.fir.file }); } else if (a.fir.loaded) firSkipped = true; } });
  commit(); toast(_t('Preset {a} → preset {b} copied', { a: A.index, b: B.index }) + (firSkipped ? ' (' + _t('FIR skipped: target is in IIR mode') + ')' : ''));
}
document.addEventListener('DOMContentLoaded', () => { bindEvents(); });
