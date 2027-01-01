// ================= System: every connected speaker as one system =================
// Speakers of the same model share one tuning (a speaker group in ws.js). What belongs to each single speaker (instance):
// role, trim, delay, polarity and master EQ. Presets, volume, mute/solo work on the whole system.
const SYS_ORDER = ['L', 'R', 'C', 'Sub', 'SL', 'SR', 'SBL', 'SBR'];
const sysOrd = C => { const k = SYS_ORDER.indexOf(ampRole(C)); return k < 0 ? 99 : k; };
// channel colours as on AV receivers (Denon cable labels); surround back: beige/brown
const SYS_COL = { L: '#eef1f4', R: '#ef5350', C: '#3fb56b', Sub: '#000000', SL: '#7cc4f0', SR: '#3a78d8', SBL: '#d9b98c', SBR: '#9b6b43' };
const sysRole = r => !r || r === '–' ? '–' : r === 'Sub' ? 'SUB' : r;
const sysBadge = r => r === 'Sub' ? 'color:#d7dde3;background:#000;border-color:#5a6470' : SYS_COL[r] ? `color:${SYS_COL[r]};background:${SYS_COL[r]}1f;border-color:${SYS_COL[r]}77` : 'color:#9aa5b0;background:#1b2229;border-color:#2c353e';
const SYS_NAME = { L: 'Front L', R: 'Front R', C: 'Center', Sub: 'Subwoofer', SL: 'Surround L', SR: 'Surround R', SBL: 'Back L', SBR: 'Back R' };
const sysLabel = C => ampNameOf(C) || (SYS_NAME[ampRole(C)] ? _t(SYS_NAME[ampRole(C)]) : ampShort(C));
const SYS = { ui: Object.assign({ view: 'model', du: 'ms' }, store.get('sys', {})), sw: null, mute: {}, solo: null, t: {}, eq: null };
const sysSave = () => store.set('sys', SYS.ui);
const sysAmps = () => AMPS.filter(C => C.dev && serOf(C)).sort((a, b) => sysOrd(a) - sysOrd(b) || serOf(a).localeCompare(serOf(b)));
const sysLive = () => sysAmps().filter(C => C.st);
const SYS_FS = 93750, VOL = [-80, 12];
const fx = (v, d) => { const t = Math.abs(v).toFixed(d); return (v < 0 && +t ? '−' : '') + (typeof LANG !== 'undefined' && LANG === 'de' ? t.replace('.', ',') : t); };
const spkKey = s => String(s || '').toLowerCase().replace(/[\s\-_.]+/g, '');

// ---------- grouping by model: an amp whose speaker model matches a group joins it ----------
function sysGroupByModel(C) {
  const me = serOf(C), spk = (metaOf(me).spk || '').trim(); if (!spk) return; const w = wsOf(me);
  const G = WS.list.find(x => x !== w && x.members.length && wsSpkName(x) === spk); if (!G) return;
  if (w && w.members.length > 1) return; // already part of a group with others: leave it to the user
  if (w) { if (w.ctx && w.ctx.model && w !== WS.cur) (WS.backup = WS.backup || []).push({ name: w.name || w.ctx.fileName, serial: me, ctx: w.ctx, when: new Date().toISOString() });
    if (w === WS.cur) { wsSave(); wsLoad(G); } WS.list = WS.list.filter(x => x !== w); }
  G.members.push(me); G.gt = new Date().toISOString();
  (G.sent[me] = G.sent[me] || {}); toast(_t('{a} joins “{m}” – same model, same tuning', { a: sysLabel(C), m: spk }));
}
{ const _a = wsAssign; wsAssign = function () { const r = _a.apply(this, arguments); try { AMPS.forEach(C => { if (C.dev && serOf(C) && !C._sysg) { C._sysg = 1; sysGroupByModel(C); } }); } catch (e) { console.error('SYSG', e); } return r; }; }
function sysMerge(wFrom, wTo) { // “same model”: the amps of wFrom take over the tuning of wTo
  const spk = wsSpkName(wTo), all = ampMetaAll();
  wFrom.members.forEach(s => { const m = all[s] = all[s] || {}; m.spk = spk; if (!wTo.members.includes(s)) wTo.members.push(s); (wTo.sent[s] = wTo.sent[s] || {}); Object.keys(wTo.sent[s]).forEach(k => wTo.sent[s][k] = 'differs'); });
  try { localStorage.setItem('fpe.ampMeta', JSON.stringify(all)); } catch (e) {}
  if (wFrom.ctx && wFrom.ctx.model && wFrom !== WS.cur) (WS.backup = WS.backup || []).push({ name: wFrom.name || wFrom.ctx.fileName, serial: wFrom.members[0], ctx: wFrom.ctx, when: new Date().toISOString() });
  if (wFrom === WS.cur) { wsSave(); wsLoad(wTo); } WS.list = WS.list.filter(x => x !== wFrom); wTo.gt = new Date().toISOString();
  sysAmps().filter(C => wTo.members.includes(serOf(C))).forEach(C => { try { wsWith(wTo, () => wsCompareAll(wTo, C)); } catch (e) {} });
  toast(_t('“{m}”: {n} speakers share one tuning now – upload to bring them in line', { m: spk, n: wTo.members.length })); wsStripRender(); sysRender();
}
async function sysSplit(C) { // a rebuilt speaker becomes a model of its own (copy of the tuning, independent from now on)
  const me = serOf(C), w = wsOf(me); if (!w || w.members.length < 2) { toast(_t('{a} is already the only speaker of this model', { a: sysLabel(C) })); return; }
  const base = wsSpkName(w) || _t('Speaker'), name = `${base} (${sysLabel(C)})`;
  if (!confirm(_t('Split {a} off as the model “{m}”? It gets a copy of the tuning; changes to {b} no longer reach it.', { a: sysLabel(C), m: name, b: base }))) return;
  let ctx = null; await wsWith(w, () => { ctx = wsCloneCtx(); });
  w.members = w.members.filter(s => s !== me); delete w.perAmp[me];
  const nw = wsNew(''); nw.members = [me]; nw.ctx = ctx; nw.gt = new Date().toISOString(); nw.sent[me] = Object.assign({}, w.sent[me] || {}); delete w.sent[me]; w.gt = nw.gt;
  const m = ampMeta(C); m.spk = name; ampSetMeta(C, m);
  toast(_t('{a} has a model of its own now: “{m}”', { a: sysLabel(C), m: name })); wsStripRender(); sysRender();
}

// ---------- volume: system level plus a trim per speaker; the loudest speaker sits at the system level ----------
function sysEnsure() { // first time: take trims and level from what the amps are set to now, so nothing jumps
  const L = sysLive(); if (!L.length) return; const miss = L.filter(C => typeof ampMeta(C).trim !== 'number');
  if (miss.length) { const mx = Math.max(...L.map(C => C.st.vol)); if (typeof SYS.ui.master !== 'number') { SYS.ui.master = mx; sysSave(); }
    const mT = L.filter(C => !miss.includes(C)).map(C => ampMeta(C).trim), top = mT.length ? Math.max(...mT) : 0;
    miss.forEach(C => { const m = ampMeta(C); m.trim = Math.round((C.st.vol - SYS.ui.master + top) * 10) / 10; ampSetMeta(C, m); }); }
  if (typeof SYS.ui.master !== 'number') { SYS.ui.master = Math.max(...L.map(C => C.st.vol)); sysSave(); }
  L.forEach(C => { const m = ampMeta(C); if (typeof m.dly !== 'number') { m.dly = Math.round(ampGd(C)); ampSetMeta(C, m); } });
}
const sysTopTrim = () => { const L = sysLive().map(C => ampMeta(C).trim).filter(x => typeof x === 'number'); return L.length ? Math.max(...L) : 0; };
const sysRaw = C => SYS.ui.master + (ampMeta(C).trim || 0) - sysTopTrim();
const sysEff = C => Math.max(VOL[0], Math.min(VOL[1], sysRaw(C)));
async function sysVolApply(list) {
  const L = (list || sysLive()).filter(C => C.st && C.allowWrite);
  await Promise.all(L.map(C => { const v = Math.round(sysEff(C) * 100) / 100; if (Math.abs(C.st.vol - v) < 0.02) return null; SYS.t[serOf(C)] = Date.now(); return wsVolSet(C, v); }));
  sysRender(); }
function sysMaster(v) { v = Math.max(VOL[0], Math.min(VOL[1], Math.round(v * 2) / 2)); const from = SYS.ui.master;
  if (!ampAskUp(from, v, _t('System volume'))) { sysRender(); return; } SYS.ui.master = v; sysSave(); sysVolApply(); }
function sysTrim(C, d) { const m = ampMeta(C); m.trim = Math.max(-40, Math.min(20, Math.round(((m.trim || 0) + d) * 10) / 10)); ampSetMeta(C, m); sysVolApply(); }
const sysExt = C => { const m = ampMeta(C); if (!C.st || typeof m.trim !== 'number' || Date.now() - (SYS.t[serOf(C)] || 0) < 4000) return null;
  const want = Math.round(sysEff(C) * 10) / 10; return Math.abs(C.st.vol - want) > 0.15 ? { have: C.st.vol, want } : null; };

// ---------- delay per speaker: the amp's global delay, the same in all three presets ----------
const sysDly = C => { const m = ampMeta(C); return typeof m.dly === 'number' ? m.dly : ampGd(C); };
function sysDelay(C, dSmp) { const m = ampMeta(C), smp = Math.max(0, Math.min(7000, Math.round(sysDly(C) * SYS_FS / 1e6) + dSmp)); m.dly = smp * 1e6 / SYS_FS; ampSetMeta(C, m); sysRender();
  clearTimeout(C._sysDT); C._sysDT = setTimeout(() => sysDelayWrite(C), 350); }
async function sysDelayWrite(C) { if (!C.allowWrite || !C.dev) return; const smp = Math.round(sysDly(C) * SYS_FS / 1e6);
  try { for (const n of [1, 2, 3]) { const mx = C.st && (C.st.raw[31] >> (n - 1) & 1) ? 14000 : 7000, v = Math.min(mx, smp); C.dly = await ampSendC(C, [0x6a, 0x01, 0x00, n, v & 255, v >> 8], [0x6a, 0x00]); } }
  catch (e) { toast(`${sysLabel(C)}: ${_t('Global delay:')} ${e.message}`, 1); } sysRender(); }
const sysDlyTxt = us => { const ms = us / 1000, u = SYS.ui.du; return u === 'm' ? fx(ms * 0.343, 3) + ' m' : u === 'ft' ? fx(ms * 0.343 * 3.28084, 2) + ' ft' : fx(ms, 3) + ' ms'; };

// ---------- polarity per speaker: all ways flipped together, goes with the next upload ----------
function sysInv(C) { const m = ampMeta(C); m.inv = !m.inv; ampSetMeta(C, m); sysRender(); wsStripRender(); }
{ const _v = wsVariant; wsVariant = function (w, C, idx, model) { const p = _v.apply(this, arguments); if (C && C.info && ampMeta(C).inv) p.channels.forEach(ch => { ch.invert = !ch.invert; }); return p; }; }
{ const _e = wsEncodeFor; wsEncodeFor = function (w, C, idx, n) { const P = S.model.presets[idx], inv = C && C.info && ampMeta(C).inv, gd = P.gdelay, m = C && C.info ? ampMeta(C) : {};
    if (inv) P.channels.forEach(ch => { ch.invert = !ch.invert; }); if (inv) writeDoc();
    try { const plan = _e.apply(this, arguments);
      if (typeof m.dly === 'number') { const smp = Math.round(m.dly * SYS_FS / 1e6); plan.gdelay = smp; plan.dly[0] = smp & 255; plan.dly[1] = smp >> 8; } // the speaker's own delay
      return plan; }
    finally { if (inv) { P.channels.forEach(ch => { ch.invert = !ch.invert; }); writeDoc(); } P.gdelay = gd; } }; }

// ---------- mute / solo per speaker (whole amp) ----------
function sysMuteApply() { sysLive().forEach(C => { const s = serOf(C), off = !!SYS.mute[s] || (!!SYS.solo && SYS.solo !== s) || !!SYS.ui.allMute;
    if (off && C._sysPrev == null) C._sysPrev = { um: C.um || 0, solo: C.solo || 0 };
    const want = off ? { um: 7, solo: 0 } : C._sysPrev || { um: C.um || 0, solo: C.solo || 0 }; if (!off) C._sysPrev = null;
    if ((C.um || 0) !== want.um || (C.solo || 0) !== want.solo) { C.um = want.um; C.solo = want.solo; ampMuteApply(C); } }); sysRender(); }

// ---------- presets: switch every amp of the system, report a partial switch ----------
async function sysSwitch(n, retry) {
  const L = sysLive().filter(C => C.allowWrite), todo = L.filter(C => C.st.preset !== n); const old = {}; L.forEach(C => old[serOf(C)] = C.st.preset);
  if (!todo.length && !retry) { SYS.sw = { ok: true, n, txt: _t('All {c} amps run preset {n}.', { c: L.length, n }) }; sysRender(); return; }
  WS.busy = true; sysRender();
  const res = await Promise.allSettled(todo.map(C => ampSwitchPreset(C, n, true))); WS.busy = false;
  const bad = todo.filter((C, i) => res[i].status === 'rejected' || (C.st && C.st.preset !== n));
  const prev = Object.values(old).sort((a, b) => Object.values(old).filter(x => x === b).length - Object.values(old).filter(x => x === a).length)[0];
  SYS.sw = bad.length ? { ok: false, n, prev: retry && SYS.sw ? SYS.sw.prev : prev, bad: bad.map(serOf), txt: _t('{a} of {b} switched – {c} did not answer. The system is running mixed presets.', { a: L.length - bad.length, b: L.length, c: bad.map(C => `${sysLabel(C)} (…${serOf(C).slice(-4)})`).join(', ') }) }
    : { ok: true, n, txt: _t('All {c} amps run preset {n}.', { c: L.length, n }) };
  wsStripRender(); sysRender(); if (typeof renderAmp === 'function') renderAmp();
}

// ---------- master EQ per speaker (kept with the speaker; the amp's master EQ can't be written yet) ----------
const SYS_EQT = { 0: 'Peak' };
function sysEqOpen(C) { SYS.eq = serOf(C); sysEqRender(); }
function sysEqRender() {
  let el = $('#sysEq'); const C = SYS.eq && AMPS.find(x => serOf(x) === SYS.eq);
  if (!C) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'sysEq'; document.body.appendChild(el); sysEqBind(el); }
  const m = ampMeta(C), B = (m.meq && m.meq.bands) || [];
  const W = 640, H = 150, fx = f => Math.log(f / 20) / Math.log(1000) * W, yd = d => H / 2 - d * (H / 2 - 8) / 12;
  const sum = f => B.reduce((a, b) => { if (!b.enabled) return a; const d = DSP.design({ type: 'ftBoostCut', f: b.f, gain: b.gain, q: b.q }, S.fs || SYS_FS), h = DSP.biquadH(d.b, d.a, f, S.fs || SYS_FS); return a + 20 * Math.log10(Math.hypot(h[0], h[1])); }, 0);
  let pts = ''; for (let k = 0; k <= 160; k++) { const f = 20 * Math.pow(1000, k / 160); pts += `${fx(f).toFixed(1)},${yd(Math.max(-12, Math.min(12, sum(f)))).toFixed(1)} `; }
  const grid = [-12, -6, 6, 12].map(d => `<line x1="0" x2="${W}" y1="${yd(d)}" y2="${yd(d)}"/>`).join('') + [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000].map(f => `<line y1="0" y2="${H}" x1="${fx(f)}" x2="${fx(f)}"/>`).join('');
  const lab = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000].map(f => `<text x="${fx(f)}" y="${H + 12}">${f >= 1000 ? f / 1000 + 'k' : f}</text>`).join('') + [-12, -6, 0, 6, 12].map(d => `<text x="-6" y="${yd(d) + 3}" class="l">${d > 0 ? '+' : ''}${d}</text>`).join('');
  const stp = (k, key, txt) => `<span class="sst"><button data-qk="${k}" data-qf="${key}" data-qd="-1" aria-label="−">−</button><span class="mono">${txt}</span><button data-qk="${k}" data-qf="${key}" data-qd="1" aria-label="+">+</button></span>`;
  el.innerHTML = `<div class="sqbg" data-qx="close"></div><div class="sqd" role="dialog" aria-modal="true" aria-label="${_t('Master EQ')} · ${esc(sysLabel(C))}">
    <div class="sqh"><div><b>${_t('Master EQ')} · ${esc(sysLabel(C))}</b><small>${esc(sysRole(ampRole(C)))} · ${esc(ampModule(C))} · …${esc(serOf(C).slice(-4))} · ${_t('acts before the crossover on every way of this speaker')}</small></div><span class="sp"></span><span class="mono muted">${B.length} / 6</span><button class="ghost" data-qx="close" aria-label="${_t('Close')}">×</button></div>
    <svg class="sqg" viewBox="-28 -4 ${W + 34} ${H + 20}" role="img" aria-label="${_t('Frequency response of the master EQ')}"><g class="gr">${grid}</g><line class="z" x1="0" x2="${W}" y1="${yd(0)}" y2="${yd(0)}"/><polyline points="${pts}"/><g class="lb">${lab}</g></svg>
    <div class="sqr sqth"><span>#</span><span>${_t('Type')}</span><span>f</span><span>Gain</span><span>Q</span><span></span></div>
    ${B.length ? B.map((b, k) => `<div class="sqr ${b.enabled ? '' : 'off'}"><button class="sqn" data-qk="${k}" data-qx="on" title="${_t('Band on/off')}">${k + 1}</button><span class="sqty">${_t('Peak')}</span>
      ${stp(k, 'f', b.f >= 1000 ? fx(b.f / 1000, 2) + ' kHz' : Math.round(b.f) + ' Hz')}${stp(k, 'gain', (b.gain > 0 ? '+' : '') + fx(b.gain, 1) + ' dB')}${stp(k, 'q', fx(b.q, 2))}
      <button class="ghost sqx" data-qk="${k}" data-qx="del" aria-label="${_t('Delete band {n}', { n: k + 1 })}">×</button></div>`).join('') : `<p class="muted sqe">${_t('No bands yet – e.g. a peak against a room mode.')}</p>`}
    <div class="sqf"><button class="sm" data-qx="add" ${B.length >= 6 ? 'disabled' : ''}>+ Band</button><small class="muted">${_t('SYS_EQ_NOTE')}</small><span class="sp"></span><button class="pri" data-qx="close">${_t('Done')}</button></div></div>`;
}
function sysEqBind(el) {
  el.addEventListener('click', e => { const b = e.target.closest('[data-qx],[data-qd]'); if (!b) return; const C = AMPS.find(x => serOf(x) === SYS.eq); if (!C) return;
    const m = ampMeta(C); m.meq = m.meq || { on: true, bands: [] }; const B = m.meq.bands, k = +b.dataset.qk, a = b.dataset.qx;
    if (a === 'close') { SYS.eq = null; sysEqRender(); sysRender(); return; }
    if (a === 'add') { if (B.length < 6) B.push({ type: 0, enabled: true, f: 1000, gain: -2, q: 1.4 }); }
    else if (a === 'del') B.splice(k, 1);
    else if (a === 'on') B[k].enabled = !B[k].enabled;
    else if (b.dataset.qd) { const d = +b.dataset.qd, q = B[k], f = b.dataset.qf;
      if (f === 'f') q.f = Math.max(15, Math.min(20000, Math.round(q.f * Math.pow(2, d / (e.shiftKey ? 24 : 6)))));
      if (f === 'gain') q.gain = Math.max(-15, Math.min(6, Math.round((q.gain + d * (e.shiftKey ? 0.1 : 0.5)) * 10) / 10));
      if (f === 'q') q.q = Math.max(0.3, Math.min(12, Math.round(q.q * Math.pow(e.shiftKey ? 1.02 : 1.12, d) * 100) / 100)); }
    ampSetMeta(C, m); sysEqRender(); });
  el.addEventListener('keydown', e => { if (e.key === 'Escape') { SYS.eq = null; sysEqRender(); sysRender(); } });
}
const sysEqShort = C => { const B = ((ampMeta(C).meq || {}).bands || []).filter(b => b.enabled); if (!B.length) return ''; const b = B[0];
  return `${_t('Peak')} ${b.f >= 1000 ? fx(b.f / 1000, 1) + ' kHz' : Math.round(b.f) + ' Hz'} ${b.gain > 0 ? '+' : ''}${fx(b.gain, 1)} dB${B.length > 1 ? ' +' + (B.length - 1) : ''}`; };

// ---------- test: write the running preset again, in full and without mute, to see what the amp does ----------
async function sysRewriteRunning(C) {
  if (!C || !C.st || !C.allowWrite) { toast(_t('No amp ready to write'), 1); return; }
  const n = C.st.preset, w = wsOf(serOf(C)), M = w && wsModel(w), idx = M ? M.presets.findIndex(p => +p.index === n) : -1;
  if (idx < 0) { toast(_t('Preset {n} is not in the editor for this speaker', { n }), 1); return; }
  if (!confirm(_t('REWRITE_WARN', { a: sysLabel(C), n }))) return;
  const before = { preset: C.st.preset, vol: C.st.vol, muted: !!(C.st.raw[6] & 0x80), valid: C.valid ? C.valid[n] : null };
  SYS.rw = { run: true, a: sysLabel(C), n, log: [] }; sysRender();
  let plan = null, r = null, err = null; const t0 = performance.now();
  try { plan = await syncEncode({ kind: 'preset', w, C, idx, n }); const rep = ampValidate(plan); if (!rep.every(t => t.pass)) throw new Error(_t('cannot be uploaded:') + ' ' + rep.filter(t => !t.pass).map(t => t.name).join(', '));
    plan.force = true; plan.noMute = true; plan.trace = true; const U = { running: false, log: [], prog: 0, msg: '' }; C.SU = U; WS.busy = true;
    r = await ampUpload(C, plan, n, U); SYS.rw.log = U.log.slice(); }
  catch (e) { err = e; } finally { C.SU = null; WS.busy = false; }
  try { ampStatusC(C, await ampSendC(C, [0x06, 0x02], [0x05])); } catch (e) {}
  const after = { preset: C.st && C.st.preset, vol: C.st && C.st.vol, muted: !!(C.st && C.st.raw[6] & 0x80), valid: C.valid ? C.valid[n] : null };
  const good = !err && r && !r.err && !r.verr && r.verify.every(v => v.ok);
  SYS.rw = { run: false, ok: good, a: sysLabel(C), n, ms: Math.round(performance.now() - t0), what: r ? r.what : '', err: err ? err.message : r && r.err ? r.err.message : r && r.verr ? r.verr.message : '',
    verify: r ? r.verify : [], before, after, log: SYS.rw.log };
  if (good) wsMarkSentW(w, C, idx); wsStripRender(); sysRender();
}
function sysRwHTML() { const R = SYS.rw; if (!R) return '';
  if (R.run) return `<div class="sysrw run"><b>${_t('Writing preset {n} into {a} while it runs …', { n: R.n, a: esc(R.a) })}</b><small>${_t('listen now')}</small></div>`;
  const st = x => `P${x.preset} · ${fx(x.vol, 1)} dB · ${x.muted ? _t('muted') : _t('not muted')} · ${x.valid === false ? _t('slot invalid') : x.valid ? _t('slot valid') : '?'}`;
  return `<div class="sysrw ${R.ok ? 'ok' : 'bad'}"><div class="sysrwh"><b>${R.ok ? '✓' : '✗'} ${_t('Running preset {n} rewritten on {a}', { n: R.n, a: esc(R.a) })} · ${R.ms} ms</b><span class="sp"></span><button class="ghost" data-sy="rwx" aria-label="${_t('Close')}">×</button></div>
    <small>${esc(R.what || '')}${R.err ? ' · ' + esc(R.err) : ''}</small>
    <div class="sysrwg"><span>${_t('before')}</span><span class="mono">${st(R.before)}</span><span>${_t('after')}</span><span class="mono">${st(R.after)}</span>
      <span>${_t('read back')}</span><span>${R.verify.map(v => `${v.ok ? '✓' : '✗'} ${esc(v.what)}`).join(' · ') || '–'}</span></div>
    ${R.log.length ? `<details><summary>${_t('Timeline ({n} steps)', { n: R.log.length })}</summary><pre class="mono">${esc(R.log.join('\n'))}</pre></details>` : ''}
    <small class="muted">${_t('What did you hear? A dropout, a click, noise, nothing? That decides whether Fusion Master may write the running preset.')}</small></div>`; }

// ---------- the system page (view “System”) ----------
function sysModels() { // groups with at least one speaker, in channel order of their first speaker
  const L = sysAmps(); return WS.list.map(w => ({ w, a: L.filter(C => w.members.includes(serOf(C))) })).filter(g => g.a.length).sort((x, y) => sysOrd(x.a[0]) - sysOrd(y.a[0])); }
function sysTwins(g, gs) { const k = spkKey(wsSpkName(g.w)); return k ? gs.find(o => o !== g && spkKey(wsSpkName(o.w)) === k) : null; }
function sysRowHTML(C, w, showModel) {
  const i = AMPS.indexOf(C), s = serOf(C), m = ampMeta(C), st = C.st, ext = sysExt(C), r = ampRole(C), p = S.model && WS.cur === w ? S.model.presets[S.pi] : null;
  const pend = typeof wsPendingList === 'function' ? wsPendingList(C) : [], off = !!SYS.mute[s] || (SYS.solo && SYS.solo !== s) || SYS.ui.allMute, raw = st ? sysRaw(C) : 0, eff = st ? sysEff(C) : 0;
  const clamp = !st ? '' : raw > VOL[1] + 0.01 ? _t('upper limit') : raw < VOL[0] - 0.01 ? _t('lower limit') : '', eq = sysEqShort(C), pos = v => Math.max(0, Math.min(100, (v - VOL[0]) / (VOL[1] - VOL[0]) * 100));
  const dot = !st ? 'offd' : SYS.sw && !SYS.sw.ok && SYS.sw.bad.includes(s) ? 'bad' : pend.length ? 'pd' : 'okd';
  return `<div class="syr ${off ? 'off' : ''}" data-sys="${i}">
    <div class="syg"><span class="rb" style="${sysBadge(r)}">${esc(sysRole(r))}</span>
      <span class="syn"><span><i class="sdot ${dot}" title="${st ? 'P' + st.preset + (pend.length ? ' · ' + _t('Changed in the editor, not in the amp yet:') + ' ' + pend.join(', ') : '') : _t('not connected')}"></i><b>${esc(sysLabel(C))}</b></span><small class="mono" title="${esc(s)}">${showModel ? esc(wsSpkName(w) || _t('no model')) + ' · ' : ''}${esc(ampModule(C))} · …${esc(s.slice(-4))}</small></span>
      <span class="sst"><button data-st="-1" aria-label="${_t('Trim down')}" ${st ? '' : 'disabled'}>−</button><span class="mono ${m.trim ? 'nz' : ''}">${typeof m.trim === 'number' ? (m.trim > 0 ? '+' : m.trim < 0 ? '−' : '±') + fx(Math.abs(m.trim), 1) : '–'} dB</span><button data-st="1" aria-label="${_t('Trim up')}" ${st ? '' : 'disabled'}>+</button></span>
      <span class="sst"><button data-sd="-1" aria-label="${_t('Delay shorter')}" ${st ? '' : 'disabled'}>−</button><span class="mono">${sysDlyTxt(sysDly(C))}</span><button data-sd="1" aria-label="${_t('Delay longer')}" ${st ? '' : 'disabled'}>+</button></span>
      <button class="spol ${m.inv ? 'on' : ''}" data-sp="1" title="${_t('Flips every way of this speaker – goes with the next upload')}">${m.inv ? '⇄ ' + _t('inverted') : _t('normal')}</button>
      <button class="seq ${eq ? '' : 'none'}" data-se="1"><span>${esc(eq || _t('no bands'))}</span><span aria-hidden="true">↗</span></button>
      <span class="slv"><span><span class="mono">${st ? (off ? _t('muted') : fx(st.vol, 1) + ' dB') : '–'}</span><small>${clamp}</small></span><span class="bar"><i style="width:${off || !st ? 0 : pos(st.vol)}%"></i></span></span>
      <span class="sbt"><button class="ms m ${SYS.mute[s] ? 'on' : ''}" data-sm2="1" aria-pressed="${!!SYS.mute[s]}" aria-label="${_t('Mute')}">M</button><button class="ms s ${SYS.solo === s ? 'on' : ''}" data-ss="1" aria-pressed="${SYS.solo === s}" aria-label="Solo">S</button><button class="ghost sfk" data-sk="1" title="${_t('Split off as a model of its own – e.g. after a driver swap')}" aria-label="${_t('Split off as a model of its own')}"><svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="4" cy="3" r="1.6"/><circle cx="10" cy="3" r="1.6"/><circle cx="7" cy="11.5" r="1.6"/><path d="M4 4.6v1.4q0 2 3 2.5 3-.5 3-2.5V4.6M7 8.5v1.4"/></svg></button></span></div>
    ${ext ? `<div class="sext"><span>${_t('Changed at the amp: {a} dB instead of {b} dB. New trim would be {t} dB.', { a: fx(ext.have, 1), b: fx(ext.want, 1), t: ((m.trim + ext.have - ext.want) > 0 ? '+' : '') + fx(m.trim + ext.have - ext.want, 1) })}</span><button class="pri sm" data-sx="take">${_t('Take as trim')}</button><button class="sm" data-sx="reset">${_t('Reset')}</button></div>` : ''}
  </div>`;
}
function sysRender() {
  const root = $('#sysView'); if (!root || root.hidden) return; if (root.contains(document.activeElement) && document.activeElement.type === 'range') return;
  sysEnsure(); const L = sysAmps(), gs = sysModels(), live = sysLive();
  if (!L.length) { root.innerHTML = ''; return; }
  const P = S.model ? S.model.presets : null, pend = [...new Set(L.filter(C => (wsPendingList(C) || []).length).map(serOf))];
  const runOf = n => live.length && live.every(C => C.st.preset === n), sel = SYS.sel || (live[0] ? live[0].st.preset : 1);
  const top = L.filter(C => typeof ampMeta(C).trim === 'number' && ampMeta(C).trim === sysTopTrim()).map(sysLabel).join(', ');
  const hdr = `<div class="syh"><h2>${esc(SYS.ui.name || _t('System'))}</h2><span class="chip">${_t('{a} amps · {m} models', { a: L.length, m: gs.length })}</span><span class="sp"></span>
    ${pend.length ? `<span class="sypend"><i></i>${_t(pend.length === 1 ? '1 amp with changes' : '{n} amps with changes', { n: pend.length })}<button class="pri sm" data-sy="sync">${_t('Upload')}</button></span>` : `<span class="muted">✓ ${_t('everything in the amps')}</span>`}
    <button class="sm" data-sy="copy">⧉ ${_t('Copy preset …')}</button><button class="sm" data-sy="add">+ ${_t('Connect amp')}</button>
    <button class="sm danger" data-sy="rw" ${AMP && AMP.st && !WS.busy ? '' : 'disabled'} title="${_t('Test: writes the preset running right now on the selected amp again – in full, even if nothing changed, and without mute')}">⚠ ${_t('Rewrite running preset')}${AMP && AMP.st ? ` · ${esc(sysLabel(AMP))} P${AMP.st.preset}` : ''}</button></div>${sysRwHTML()}`;
  const pres = [1, 2, 3].map(n => { const p = P && P.find(x => +x.index === n), run = runOf(n);
    return `<button role="tab" aria-selected="${n === sel}" class="${n === sel ? 'on' : ''}" data-pre="${n}"><span class="mono">${n}</span><b>${esc(p && p.name || 'Preset ' + n)}</b>${run ? `<small class="run">${_t('running')}</small>` : ''}</button>`; }).join('');
  const sw = SYS.sw ? `<div class="sysw ${SYS.sw.ok ? 'ok' : 'bad'}"><span>${esc(SYS.sw.txt)}</span>${SYS.sw.ok ? '' : `<button class="sm" data-sy="retry">${_t('Try again')}</button><button class="sm" data-sy="back">${_t('All back to preset {n}', { n: SYS.sw.prev })}</button>`}</div>` : '';
  const vol = `<div class="syv"><div class="sysl"><b>${_t('System volume')}</b><small>${_t('all speakers together · the balance stays')}</small></div>
    <div class="syvr"><button data-sv="-1" aria-label="${_t('quieter')}">−</button><input type="range" min="${VOL[0]}" max="${VOL[1]}" step="0.5" value="${SYS.ui.master}" id="sysVol" aria-label="${_t('System volume')}"><button data-sv="1" aria-label="${_t('louder')}">+</button><span class="mono big" id="sysVolT">${fx(SYS.ui.master, 1)} dB</span><button class="sm ${SYS.ui.allMute ? 'mon' : ''}" data-sy="mute">${SYS.ui.allMute ? _t('Muted') : _t('Mute')}</button></div>
    <small class="muted">${_t('The value is the level of the loudest speaker ({a}); every other one sits its trim below. So each reaches its trim even at the top.', { a: esc(top || '–') })}</small></div>`;
  const head = `<div class="syrh"><span>${_t('Role')}</span><span>Amp</span><span>Trim</span><span>Delay</span><span>${_t('Polarity')}</span><span>${_t('Master EQ')}</span><span>${_t('Level at the amp')}</span><span></span></div>`;
  const byModel = SYS.ui.view !== 'ch';
  const cards = byModel ? gs.map(g => { const w = g.w, name = wsSpkName(w), tw0 = sysTwins(g, gs), tw = tw0 && gs.indexOf(tw0) < gs.indexOf(g) ? tw0 : null, M = wsModel(w), nw = typeof spkWays === 'function' ? Math.max(...g.a.map(C => ampChans(C) || 3)) : 3;
      const p = M && M.presets[Math.max(0, M.presets.findIndex(x => +x.index === sel))];
      const info = p ? [p.channels.slice(0, nw).map(c => c.name).join(' · '), p.apptype === '1' ? 'FIR' : 'IIR'].join(' · ') : _t('no config yet');
      return `<section class="sym" data-w="${w.id}"><div class="symh"><span class="syi">${g.a.length}</span><div><b>${esc(name || _t('no model'))}</b><small>${g.a.length === 1 ? _t('1 speaker') : _t('{n} speakers', { n: g.a.length })} · ${esc(info)}</small></div><span class="sp"></span><button class="sm" data-sy="edit" data-w="${w.id}">${_t('Edit tuning')} →</button></div>
        ${tw ? `<div class="sytw"><span>${_t('“{a}” looks like “{b}” – the same model?', { a: esc(name), b: esc(wsSpkName(tw.w)) })}</span><button class="pri sm" data-sy="merge" data-w="${w.id}" data-to="${tw.w.id}">${_t('Merge')}</button><button class="sm" data-sy="keep" data-w="${w.id}">${_t('Own model')}</button></div>` : ''}
        ${head}${g.a.map(C => sysRowHTML(C, w, false)).join('')}</section>`; }).join('')
    : `<section class="sym"><div class="symh"><span class="syi">≡</span><div><b>${_t('All speakers')}</b><small>${_t('in channel order · the tuning is edited in the model view')}</small></div></div>${head}${L.map(C => sysRowHTML(C, wsOf(serOf(C)), true)).join('')}</section>`;
  const seg = (name, list, cur) => `<span class="seg" role="radiogroup" aria-label="${name}">${list.map(([k, l]) => `<button class="sm ${cur === k ? 'on' : ''}" role="radio" aria-checked="${cur === k}" data-sview="${name}" data-k="${k}">${l}</button>`).join('')}</span>`;
  root.innerHTML = `${hdr}<section class="sysb"><div class="syp"><div class="sysl"><b>${_t('Presets')}</b><small>${_t('for the whole system · double-click a tab in the crossover view to rename')}</small></div>
      <div class="syprow"><div class="sypt" role="tablist" aria-label="Preset">${pres}</div><button class="${runOf(sel) ? 'sm' : 'pri sm'}" data-sy="act" ${WS.busy || runOf(sel) ? 'disabled' : ''}>${runOf(sel) ? _t('running') : _t('Activate preset {n}', { n: sel })}</button></div>${sw}</div><i class="sydiv"></i>${vol}</section>
    <div class="sylh"><b>${_t('Speakers')}</b><small>${_t('same models share the tuning · per speaker only trim, delay, polarity and master EQ')}</small><span class="sp"></span>${seg('view', [['model', _t('By model')], ['ch', _t('By channel')]], SYS.ui.view)}<small class="muted">${_t('Delay in')}</small>${seg('du', [['ms', 'ms'], ['m', 'm'], ['ft', 'ft']], SYS.ui.du)}</div>
    <div class="syms">${cards}</div>
    <p class="muted syfoot">${_t('SYS_NOTE')}</p>`;
}
function sysBind() {
  const root = $('#sysView'); if (!root || root._b) return; root._b = 1;
  root.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; const row = b.closest('[data-sys]'), C = row ? AMPS[+row.dataset.sys] : null;
    if (b.dataset.pre) { SYS.sel = +b.dataset.pre; SYS.sw = null; sysRender(); return; }
    if (b.dataset.sview) { SYS.ui[b.dataset.sview] = b.dataset.k; sysSave(); sysRender(); return; }
    if (b.dataset.sv) { sysMaster(SYS.ui.master + +b.dataset.sv); return; }
    const a = b.dataset.sy;
    if (a === 'act') { sysSwitch(SYS.sel || 1); return; }
    if (a === 'retry') { sysSwitch(SYS.sw.n, true); return; }
    if (a === 'back') { SYS.sel = SYS.sw.prev; sysSwitch(SYS.sw.prev, true); return; }
    if (a === 'mute') { SYS.ui.allMute = !SYS.ui.allMute; sysSave(); sysMuteApply(); return; }
    if (a === 'rw') { sysRewriteRunning(AMP); return; }
    if (a === 'rwx') { SYS.rw = null; sysRender(); return; }
    if (a === 'sync') { if (typeof syncOpen === 'function') syncOpen(); return; }
    if (a === 'copy') { if (S.model) wsCopyOpen(); else toast(_t('No project loaded'), 1); return; }
    if (a === 'add') { ampConnect(true).then(wsSync); return; }
    if (a === 'edit') { const w = WS.list.find(x => x.id === b.dataset.w), M = w && wsAmps(w).sort((x, y) => sysOrd(x) - sysOrd(y))[0]; if (M) wsSelectAmp(M); showTab('w'); return; }
    if (a === 'merge') { const f = WS.list.find(x => x.id === b.dataset.w), t = WS.list.find(x => x.id === b.dataset.to); if (f && t && confirm(_t('“{a}” takes over the tuning of “{b}”. Upload afterwards to bring the amps in line. Go on?', { a: wsSpkName(f), b: wsSpkName(t) }))) sysMerge(f, t); return; }
    if (a === 'keep') { const w = WS.list.find(x => x.id === b.dataset.w); if (w) { const n = prompt(_t('Name of this model'), wsSpkName(w)); if (n && n.trim()) { const all = ampMetaAll(); w.members.forEach(s => { (all[s] = all[s] || {}).spk = n.trim(); }); try { localStorage.setItem('fpe.ampMeta', JSON.stringify(all)); } catch (er) {} sysRender(); } } return; }
    if (!C) return; const s = serOf(C);
    if (b.dataset.st) { sysTrim(C, +b.dataset.st * (e.shiftKey ? 0.5 : 0.1)); return; }
    if (b.dataset.sd) { sysDelay(C, +b.dataset.sd * (e.shiftKey ? 10 : 1)); return; }
    if (b.dataset.sp) { sysInv(C); return; }
    if (b.dataset.se) { sysEqOpen(C); return; }
    if (b.dataset.sm2) { SYS.mute[s] = !SYS.mute[s]; sysMuteApply(); return; }
    if (b.dataset.ss) { SYS.solo = SYS.solo === s ? null : s; sysMuteApply(); return; }
    if (b.dataset.sk) { sysSplit(C); return; }
    if (b.dataset.sx === 'take') { const x = sysExt(C); if (x) { const m = ampMeta(C); m.trim = Math.round((m.trim + x.have - x.want) * 10) / 10; ampSetMeta(C, m); SYS.t[s] = Date.now(); toast(_t('Trim of {a} taken over', { a: sysLabel(C) })); sysRender(); } return; }
    if (b.dataset.sx === 'reset') { SYS.t[s] = 0; sysVolApply([C]); return; }
  });
  root.addEventListener('input', e => { if (e.target.id === 'sysVol') { const t = $('#sysVolT'); if (t) t.textContent = fx(+e.target.value, 1) + ' dB'; } });
  root.addEventListener('change', e => { if (e.target.id === 'sysVol') { const v = +e.target.value; e.target.blur(); sysMaster(v); } });
}

// ---------- sidebar: the system and every speaker with its output meter ----------
function sysSideHTML() {
  const L = sysAmps(), gs = sysModels(); if (!L.length) return '';
  return `<button class="sitem sysitem ${UI.view === 'p' ? 'on' : ''}" data-sysgo="1"><span class="stop"><b>${esc(SYS.ui.name || _t('System'))}</b><small>${_t('{a} amps · {m} models', { a: L.length, m: gs.length })}</small></span></button>
    <div class="sysls">${L.map(C => { const i = AMPS.indexOf(C), r = ampRole(C), pend = (wsPendingList(C) || []).length, sel = C === AMP;
      return `<button class="syli ${sel ? 'on' : ''}" data-sysamp="${i}" title="${esc(wsSpkName(wsOf(serOf(C)) || { members: [] }) || '')} · ${esc(ampModule(C))} · …${esc(serOf(C).slice(-4))}"><span class="rb" style="${sysBadge(r)}">${esc(sysRole(r))}</span><span class="sln"><span><i class="sdot ${!C.st ? 'offd' : pend ? 'pd' : 'okd'}"></i>${esc(sysLabel(C))}</span><span class="amet smet sysm" data-ssm="${i}"><div><i></i><b></b></div><em>−∞</em></span></span></button>`; }).join('')}</div>`;
}

Object.assign(I18N_DE, {
  'Front L': 'Front L', 'Front R': 'Front R', 'Center': 'Center', 'Subwoofer': 'Subwoofer', 'Surround L': 'Surround L', 'Surround R': 'Surround R', 'Back L': 'Hinten L', 'Back R': 'Hinten R',
  'System': 'System', 'Single amps – details': 'Einzelne Amps – Details', 'Switch the active preset on every amp of the system at once': 'Schaltet das aktive Preset auf allen Amps des Systems gleichzeitig um', 'System volume': 'Systemlautstärke', '{a} amps · {m} models': '{a} Amps · {m} Modelle', '1 amp with changes': '1 Amp mit Änderungen', '{n} amps with changes': '{n} Amps mit Änderungen', 'everything in the amps': 'alles in den Amps',
  'Presets': 'Presets', 'for the whole system · double-click a tab in the crossover view to rename': 'gelten fürs ganze System · umbenennen per Doppelklick auf den Reiter in der Weiche',
  'Activate preset {n}': 'Preset {n} aktivieren', 'Try again': 'Erneut versuchen', 'All back to preset {n}': 'Alle zurück auf Preset {n}',
  'All {c} amps run preset {n}.': 'Alle {c} Amps laufen auf Preset {n}.', '{a} of {b} switched – {c} did not answer. The system is running mixed presets.': '{a} von {b} umgeschaltet – {c} antwortet nicht. Das System läuft gerade gemischt.',
  'System volume': 'Systemlautstärke', 'all speakers together · the balance stays': 'alle Lautsprecher gemeinsam · Abstände bleiben erhalten', 'quieter': 'leiser', 'louder': 'lauter', 'Muted': 'Stumm an', 'Mute': 'Stumm',
  'The value is the level of the loudest speaker ({a}); every other one sits its trim below. So each reaches its trim even at the top.': 'Der Wert gilt für den lautesten Lautsprecher ({a}); alle anderen liegen um ihren Trim darunter. So erreicht jeder seinen Trim auch ganz oben.',
  'Speakers': 'Lautsprecher', 'same models share the tuning · per speaker only trim, delay, polarity and master EQ': 'gleiche Modelle teilen sich die Abstimmung · pro Lautsprecher nur Trim, Delay, Polarität und Master-EQ',
  'By model': 'Nach Modell', 'By channel': 'Nach Kanal', 'Delay in': 'Delay in', 'Role': 'Rolle', 'Polarity': 'Polarität', 'Level at the amp': 'Pegel am Amp', 'Edit tuning': 'Abstimmung bearbeiten',
  '1 speaker': '1 Lautsprecher', '{n} speakers': '{n} Lautsprecher', 'no config yet': 'noch keine Config', 'no model': 'kein Modell', 'All speakers': 'Alle Lautsprecher', 'in channel order · the tuning is edited in the model view': 'in Kanalreihenfolge · die Abstimmung bearbeitet man in der Modell-Ansicht',
  '“{a}” looks like “{b}” – the same model?': '„{a}“ sieht aus wie „{b}“ – dasselbe Modell?', 'Merge': 'Zusammenführen', 'Own model': 'Eigenes Modell', 'Name of this model': 'Name dieses Modells',
  '“{a}” takes over the tuning of “{b}”. Upload afterwards to bring the amps in line. Go on?': '„{a}“ übernimmt die Abstimmung von „{b}“. Danach hochladen, damit die Amps gleichziehen. Weiter?',
  '“{m}”: {n} speakers share one tuning now – upload to bring them in line': '„{m}“: {n} Lautsprecher teilen sich jetzt eine Abstimmung – hochladen, damit sie gleichziehen',
  '{a} joins “{m}” – same model, same tuning': '{a} kommt zu „{m}“ – gleiches Modell, gleiche Abstimmung',
  '{a} is already the only speaker of this model': '{a} ist schon der einzige Lautsprecher dieses Modells', 'Split {a} off as the model “{m}”? It gets a copy of the tuning; changes to {b} no longer reach it.': '{a} als Modell „{m}“ abspalten? Er bekommt eine Kopie der Abstimmung; Änderungen an {b} erreichen ihn danach nicht mehr.',
  '{a} has a model of its own now: “{m}”': '{a} hat jetzt ein eigenes Modell: „{m}“', 'Split off as a model of its own – e.g. after a driver swap': 'Als eigenes Modell abspalten – z. B. nach einem Chassis-Umbau', 'Split off as a model of its own': 'Als eigenes Modell abspalten',
  'Trim down': 'Trim leiser', 'Trim up': 'Trim lauter', 'Delay shorter': 'Delay kürzer', 'Delay longer': 'Delay länger', 'inverted': 'invertiert', 'normal': 'normal', 'no bands': 'keine Bänder', 'muted': 'stumm',
  'upper limit': 'Obergrenze', 'lower limit': 'Untergrenze', 'Flips every way of this speaker – goes with the next upload': 'Dreht alle Wege dieses Lautsprechers um – geht mit dem nächsten Hochladen in den Amp',
  'Changed at the amp: {a} dB instead of {b} dB. New trim would be {t} dB.': 'Am Amp verstellt: {a} dB statt {b} dB. Neuer Trim wäre {t} dB.', 'Take as trim': 'Als Trim übernehmen', 'Reset': 'Zurücksetzen', 'Trim of {a} taken over': 'Trim von {a} übernommen',
  'acts before the crossover on every way of this speaker': 'wirkt vor der Weiche auf alle Wege dieses Lautsprechers', 'Frequency response of the master EQ': 'Frequenzgang des Master-EQ', 'Band on/off': 'Band an/aus',
  'No bands yet – e.g. a peak against a room mode.': 'Noch keine Bänder – z. B. eine Glocke gegen eine Raummode.', 'Done': 'Fertig', 'Close': 'Schließen',
  'SYS_EQ_NOTE': 'Gehört zu diesem Lautsprecher, nicht zum Modell. Fusion Master kann den Master-EQ noch nicht in den Amp schreiben – die Werte liegen vorerst hier und in der Projektdatei.',
  'No amp ready to write': 'Kein Amp bereit zum Schreiben', 'Preset {n} is not in the editor for this speaker': 'Preset {n} ist für diesen Lautsprecher nicht im Editor',
  'REWRITE_WARN': 'TEST: {a} spielt gerade Preset {n}. Fusion Master schreibt dieses Preset jetzt komplett neu in den Amp – auch wenn nichts geändert ist, und OHNE Stummschaltung.\n\nWas der Amp dabei macht, ist unbekannt: nichts, ein Aussetzer, ein Knacken, Rauschen oder ein lauter Schlag. Dreh die Lautstärke vorher herunter und lass keine Musik laut laufen – es geht um die Hochtöner.\n\nJetzt schreiben?',
  'Writing preset {n} into {a} while it runs …': 'Schreibe Preset {n} in {a}, während es läuft …', 'listen now': 'jetzt hinhören',
  'Running preset {n} rewritten on {a}': 'Laufendes Preset {n} auf {a} neu geschrieben', 'before': 'vorher', 'after': 'nachher', 'read back': 'zurückgelesen', 'not muted': 'nicht stumm', 'slot invalid': 'Platz ungültig', 'slot valid': 'Platz gültig',
  'Timeline ({n} steps)': 'Ablauf ({n} Schritte)', 'What did you hear? A dropout, a click, noise, nothing? That decides whether Fusion Master may write the running preset.': 'Was war zu hören? Aussetzer, Knacken, Rauschen, nichts? Davon hängt ab, ob Fusion Master künftig ins laufende Preset schreiben darf.',
  'Rewrite running preset': 'Laufendes Preset neu schreiben', 'Test: writes the preset running right now on the selected amp again – in full, even if nothing changed, and without mute': 'Test: schreibt das gerade laufende Preset auf dem ausgewählten Amp komplett neu – auch ohne Änderung und ohne Stummschaltung',
  'not muted (test)': 'nicht stummgeschaltet (Test)', 'everything (test)': 'alles (Test)',
  'SYS_NOTE': 'Trim, Systemlautstärke und Delay gehen sofort an die Amps. Die Polarität wird pro Amp ins Preset geschrieben. Die Abstimmung eines Modells (Weiche, Korrekturen, FIR, Limiter) bearbeitet man einmal; sie geht an alle Amps dieses Modells. Shift + −/+ macht größere Schritte.',
});
Object.assign(I18N_EN, {
  'REWRITE_WARN': 'TEST: {a} is playing preset {n} right now. Fusion Master will now write this preset into the amp again in full – even if nothing changed, and WITHOUT muting.\n\nWhat the amp does then is unknown: nothing, a dropout, a click, noise or a loud bang. Turn the volume down first and don\'t play loud music – the tweeters are at stake.\n\nWrite now?',
  'SYS_EQ_NOTE': 'Belongs to this speaker, not to the model. Fusion Master can\'t write the master EQ into the amp yet – the values stay here and in the project file for now.',
  'No amp ready to write': 'Kein Amp bereit zum Schreiben', 'Preset {n} is not in the editor for this speaker': 'Preset {n} ist für diesen Lautsprecher nicht im Editor',
  'REWRITE_WARN': 'TEST: {a} spielt gerade Preset {n}. Fusion Master schreibt dieses Preset jetzt komplett neu in den Amp – auch wenn nichts geändert ist, und OHNE Stummschaltung.\n\nWas der Amp dabei macht, ist unbekannt: nichts, ein Aussetzer, ein Knacken, Rauschen oder ein lauter Schlag. Dreh die Lautstärke vorher herunter und lass keine Musik laut laufen – es geht um die Hochtöner.\n\nJetzt schreiben?',
  'Writing preset {n} into {a} while it runs …': 'Schreibe Preset {n} in {a}, während es läuft …', 'listen now': 'jetzt hinhören',
  'Running preset {n} rewritten on {a}': 'Laufendes Preset {n} auf {a} neu geschrieben', 'before': 'vorher', 'after': 'nachher', 'read back': 'zurückgelesen', 'not muted': 'nicht stumm', 'slot invalid': 'Platz ungültig', 'slot valid': 'Platz gültig',
  'Timeline ({n} steps)': 'Ablauf ({n} Schritte)', 'What did you hear? A dropout, a click, noise, nothing? That decides whether Fusion Master may write the running preset.': 'Was war zu hören? Aussetzer, Knacken, Rauschen, nichts? Davon hängt ab, ob Fusion Master künftig ins laufende Preset schreiben darf.',
  'Rewrite running preset': 'Laufendes Preset neu schreiben', 'Test: writes the preset running right now on the selected amp again – in full, even if nothing changed, and without mute': 'Test: schreibt das gerade laufende Preset auf dem ausgewählten Amp komplett neu – auch ohne Änderung und ohne Stummschaltung',
  'not muted (test)': 'nicht stummgeschaltet (Test)', 'everything (test)': 'alles (Test)',
  'SYS_NOTE': 'Trim, system volume and delay go to the amps right away. Polarity is written into the preset per amp. A model\'s tuning (crossover, corrections, FIR, limiter) is edited once and goes to every amp of that model. Shift + −/+ takes bigger steps.',
});
