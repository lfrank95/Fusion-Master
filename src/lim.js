// ================= Limiter (device-wide, one set per way) =================
// Packet 66: read with 06 03, write with 66 01 + the whole block (byte 12 = 0). Reverse-engineered from HFD's "Update Limiter".
// Bytes 20/24/28 threshold Q8.24 = k·√(P·R) · 32/36/40 attack · 44/48/52 release · 56–58 impedance ×10 · 59–61 power ÷5
const LIM_K = [0.18907431, 0.18907431, 0.27009233];   // fitted to 6 captured values, error < 1e-6
const LIM_AMPMAX = { FA253: [250, 250, 100], FA123: [125, 125, 100] }; // rated power into 4 Ω per Hypex
const LIM_REL = [[10, 16106], [25, 4027], [30, 3221], [60, 1460], [90, 940]]; // captured: ms → 2^24·(1−coef)
const LIM_R = { pw: [5, 1275], imp: [1, 25.5], at: [1, 1000], rel: [10, 2000] };
const limI32 = (b, o) => new DataView(b.buffer, b.byteOffset).getInt32(o, true);
const limRelFit = ms => 206.6733 * ms + 0.0334444 * ms * ms - 1024.96;           // HFD's curve outside the captured points (≤ 0.3 % off)
function limRelN(ms) { const T = LIM_REL.map(([t, d]) => [t, 16777216 / d]);
  if (ms <= T[0][0] || ms >= T[T.length - 1][0]) return limRelFit(ms);
  for (let i = 1; i < T.length; i++) if (ms <= T[i][0]) { const [a, na] = T[i - 1], [b, nb] = T[i]; return na + (nb - na) * (ms - a) / (b - a); } }
function limRelMs(N) { const T = LIM_REL.map(([t, d]) => [t, 16777216 / d]);
  if (N >= T[0][1] && N <= T[T.length - 1][1]) for (let i = 1; i < T.length; i++) if (N <= T[i][1]) { const [a, na] = T[i - 1], [b, nb] = T[i]; return a + (b - a) * (N - na) / (nb - na); }
  const A = 0.0334444, B = 206.6733, Cc = -1024.96 - N; return (-B + Math.sqrt(B * B - 4 * A * Cc)) / (2 * A); }
const limRelDiff = ms => { const m = LIM_REL.find(([t]) => Math.abs(t - ms) < 1e-9); return m ? m[1] : Math.max(1, Math.round(16777216 / limRelN(ms))); };
const limAtDiff = ms => Math.max(1, Math.round(16777216 / (40 * ms)));
function limDecode(raw) { if (!raw) return null;
  return [0, 1, 2].map(k => ({ pw: raw[59 + k] * 5, imp: raw[56 + k] / 10, at: 16777216 / (16777216 - limI32(raw, 32 + 4 * k)) / 40,
    rel: limRelMs(16777216 / (16777216 - limI32(raw, 44 + 4 * k))), th: limI32(raw, 20 + 4 * k) / 16777216 })); }
const limRound = w => w.map(x => ({ pw: x.pw, imp: x.imp, at: Math.round(x.at * 10) / 10, rel: Math.round(x.rel * 10) / 10 }));
function limEncode(raw, ways) { // build the write packet the way HFD does: start from the read packet, byte 1 = 01, byte 12 = 0
  const p = new Uint8Array(64); p.set(raw.slice(0, 64)); p[1] = 1; p[12] = 0; const dv = new DataView(p.buffer), old = limDecode(raw);
  ways.forEach((w, k) => { const pw = Math.round(w.pw / 5), imp = Math.round(w.imp * 10);
    if (pw * 5 * imp !== old[k].pw * Math.round(old[k].imp * 10)) dv.setInt32(20 + 4 * k, Math.round(LIM_K[k] * Math.sqrt(pw * 5 * imp / 10) * 16777216), true); // same voltage: keep HFD's threshold bytes
    p[56 + k] = imp; p[59 + k] = pw;
    if (Math.abs(w.at - old[k].at) > 0.05) dv.setInt32(32 + 4 * k, 16777216 - limAtDiff(w.at), true);
    if (Math.abs(w.rel - old[k].rel) > 0.05) dv.setInt32(44 + 4 * k, 16777216 - limRelDiff(w.rel), true); });
  return p; }
const limMax = C => LIM_AMPMAX[(ampModule(C).match(/FA\d+/) || [''])[0]] || null;
// ---- Per-preset limiter: stored in the project (w.plim[editor preset][serial]) and pushed to the amp on preset change ----
const limIdxOf = (w, n) => { const M = wsModel(w); return M ? M.presets.findIndex(p => +p.index === n) : -1; };
function limStored(w, idx, C) { const o = w && w.plim && w.plim[idx]; return o && o[serOf(C)] || null; }
function limSet(w, idx, C, ways) { w.plim = w.plim || {}; (w.plim[idx] = w.plim[idx] || {})[serOf(C)] = ways; limMirror(w, idx, C, ways); }
function limMirror(w, idx, C, ways) { const M = wsModel(w), p = M && M.presets[idx]; if (!p) return; const all = store.get('plim', {}), s = serOf(C); (all[s] = all[s] || {})[p.index] = ways; if (!ways) delete all[s][p.index]; store.set('plim', all); }
function limFill(w, C) { // restore stored limiter values: browser storage first, then the FPE block in the amp
  const M = wsModel(w); if (!M) return; const all = store.get('plim', {})[serOf(C)] || {};
  M.presets.forEach((p, i) => { if (limStored(w, i, C)) return; const n = +p.index, P = C.presets && C.presets[n], v = all[n] || (P && P.fpe && P.fpe.lim);
    if (v && v.length === 3) { w.plim = w.plim || {}; (w.plim[i] = w.plim[i] || {})[serOf(C)] = v; } }); }
const limAmpVals = C => limRound(limDecode(C.lim));
const limShown = (C, idx = S.pi, w = WS.cur) => limStored(w, idx, C) || limAmpVals(C);
const limWant = C => { const H = C._limHold; // REW loop: the work slot plays with the limiter of the preset it stands in for
  if (H && C.st) { if (C.st.preset === H.n) return H.ways; if (!H.sw) C._limHold = null; }
  const w = wsOf(serOf(C)); if (!w || !C.st || !C.lim) return null; const i = limIdxOf(w, C.st.preset); return i >= 0 ? limStored(w, i, C) : null; };
const limEq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const limDirty = C => { const want = limWant(C); return !!want && !limEq(want, limAmpVals(C)); };
const limU = w => Math.sqrt(w.pw * w.imp);
function limLooser(C, ways) { const o = limDecode(C.lim), out = [];
  ways.forEach((w, k) => { if (limU(w) > limU(o[k]) + 1e-6) out.push(_t('Way {k}: limit {a} V → {b} V', { k: k + 1, a: show(limU(o[k]), 1), b: show(limU(w), 1) }));
    if (w.at > o[k].at + 0.05) out.push(_t('Way {k}: attack {a} → {b} ms (reacts more slowly)', { k: k + 1, a: show(o[k].at, 0), b: show(w.at, 0) })); });
  return out; }
async function limSend(C, ways) {
  if (!C.dev || !C.lim || !ways) return false;
  if (!C.allowWrite) { toast(`${ampShort(C)}: ${_t('writing is not enabled')}`, 1); return false; }
  const p = limEncode(C.lim, ways); C.wbusy = true; const wasBusy = C.busy; C.busy = true;
  try {
    await ampSendC(C, [...p], [0x66, 0x00], 1000);
    await sleep(200);
    const back = await ampSendC(C, [0x06, 0x03], [0x66], 1000); C.lim = back;
    const diff = []; for (let i = 20; i < 62; i++) if (back[i] !== p[i]) diff.push(i);
    if (diff.length) throw new Error(_t('amp reports different values (byte {b})', { b: diff.join(', ') }));
    return true;
  } catch (e) { toast(`${ampShort(C)}: Limiter – ${e.message}`, 1); return false; }
  finally { C.wbusy = false; C.busy = wasBusy; C._sk = null; }
}
function limOnStatus(C) { // preset changed (from here, HFD or the amp itself, as long as we're connected) → push the stored limiter
  if (!C.st || !C.lim) return; const n = C.st.preset; if (C._limP === undefined) { C._limP = n; return; } if (C._limP === n) return; C._limP = n;
  const want = limWant(C); if (!want || limEq(want, limAmpVals(C)) || !C.allowWrite || WS.busy) return;
  setTimeout(() => limSend(C, want).then(ok => { if (ok) toast(`${ampTag(C)}: ${_t('limiter for preset {n} sent', { n })}`); if (S.model) renderAll(); wsStripRender(); }), 60); }
const limAmps = () => wsAmps(WS.cur).filter(C => C.lim);
function limTabHTML(p, k, ch) { // limiter tab for one way
  const way = ch.group - 1, amps = limAmps(), n = +p.index;
  if (!amps.length) return '';
  if (way < 0 || way > 2) return `<p class="muted">${_t('Not an amplifier output.')}</p>`;
  const same = WS.cur.limSame !== false, all = amps.length > 1;
  const rows = amps.map(C => { const st = limStored(WS.cur, S.pi, C), d = limShown(C)[way], o = limAmpVals(C)[way], mx = limMax(C), ser = serOf(C), dis = C.wbusy ? 'disabled' : '', run = C.st && C.st.preset === n;
    const f = (key, unit, dec) => `<td><input class="ln${Math.abs(d[key] - o[key]) > 1e-6 ? ' chg' : ''}" data-lk="${key}" data-ls="${ser}" value="${show(d[key], dec)}" inputmode="decimal" ${dis}> <small>${unit}</small></td>`;
    const warn = [mx && d.pw > mx[way] ? _t('above amp rating ({w} W into 4 Ω)', { w: mx[way] }) : '', d.at > 200 ? _t('very slow attack') : ''].filter(Boolean);
    const state = !st ? `<span class="muted">${_t('not tied to this preset – showing the amp')}</span>` : run ? (limEq(st, limAmpVals(C)) ? `<span class="ok">✓ ${_t('in the amp (running)')}</span>` : `<span class="warn">${_t('running – not sent yet')}</span>`)
      : `<span class="muted">${_t('P{a} is running – goes to the amp when you switch to P{b}', { a: C.st ? C.st.preset : '?', b: n })}</span>`;
    const sc = C.st ? C.st.raw[9] >> 4 & 1 : 0;
    return `<tr><td>${all ? `<b>${esc(ampTag(C))}</b>` : ''}</td>${f('pw', 'W', 0)}${f('imp', 'Ω', 1)}${f('at', 'ms', 1)}${f('rel', 'ms', 1)}
      <td class="mono">${show(limU(d), 1)} V</td><td>${state}${warn.length ? `<br><span class="warn">⚠ ${warn.join(' · ')}</span>` : ''}</td>
      <td><label class="cb" title="${_t('Status byte 9, bit 4 – device-wide, not tied to presets. Seen in one capture; switching it off is not verified yet')}"><input type="checkbox" data-lsc="${ser}" ${sc ? 'checked' : ''} ${C.allowWrite && !C.wbusy ? '' : 'disabled'}>Soft Clip</label></td></tr>`; }).join('');
  const send = amps.filter(C => C.st && C.st.preset === n && limDirty(C)), canSend = send.length && send.every(C => C.allowWrite && !C.wbusy), coupled = amps.some(C => limStored(WS.cur, S.pi, C));
  return `<table class="gt limt"><tr><th></th><th>${_t('Power')}</th><th>${_t('Impedance')}</th><th>${_t('Attack')}</th><th>${_t('Release')}</th><th title="${_t('Limit voltage U = √(P·Z)')}">${_t('Limit')}</th><th>Preset ${n}</th><th></th></tr>${rows}</table>
  <div class="adds">${all ? `<label class="cb"><input type="checkbox" data-limsame ${same ? 'checked' : ''}>${_t('same for all amps')}</label>` : ''}
    <button class="sm" data-act="limAR" title="${_t('Copy attack and release of this way to all three ways')}">${_t('Attack/release to all ways')}</button>
    <button class="sm" data-act="limAll" title="${_t('Store these limiter values for every preset of this speaker')}">${_t('to all presets')}</button>
    <button class="sm pri" data-act="limSend" ${canSend ? '' : 'disabled'}>${_t('Send limiter')}${send.length > 1 ? ` (${send.length} amps)` : ''}</button>
    <button class="sm ghost" data-act="limReset" ${coupled ? '' : 'disabled'} title="${_t('Delete the stored values of preset {n} – switching presets then leaves the limiter as it is', { n })}">${_t('Untie')}</button>
</div>
  <p class="muted">${_t('LIM_NOTE')}</p>`;
}
function limField(t) { const C = AMPS.find(x => serOf(x) === t.dataset.ls); if (!C) return; const key = t.dataset.lk, way = S.model.presets[S.pi].channels[S.ci].group - 1;
  let v = num(t.value); if (!isFinite(v)) { renderAll(); return; } const [lo, hi] = LIM_R[key];
  v = Math.max(lo, Math.min(hi, v)); v = key === 'pw' ? Math.round(v / 5) * 5 : Math.round(v * 10) / 10;
  const targets = WS.cur.limSame !== false ? limAmps() : [C];
  targets.forEach(X => { const w = clone(limShown(X)); w[way][key] = v; limSet(WS.cur, S.pi, X, w); });
  autosave(); renderAll(); wsStripRender(); }
async function limAct(b) {
  const way = S.model.presets[S.pi].channels[S.ci].group - 1, amps = limAmps(), n = +S.model.presets[S.pi].index, a = b.dataset.act;
  if (a === 'limAR') { amps.forEach(C => { const d = clone(limShown(C)), s = d[way]; d.forEach(w => { w.at = s.at; w.rel = s.rel; }); limSet(WS.cur, S.pi, C, d); }); autosave(); renderAll(); return; }
  if (a === 'limAll') { amps.forEach(C => { const d = limShown(C); S.model.presets.forEach((p, i) => limSet(WS.cur, i, C, clone(d))); }); autosave(); renderAll(); wsStripRender(); toast(_t('Limiter stored for all presets')); return; }
  if (a === 'limReset') { amps.forEach(C => { const o = WS.cur.plim && WS.cur.plim[S.pi]; if (o) delete o[serOf(C)]; limMirror(WS.cur, S.pi, C, null); }); autosave(); renderAll(); wsStripRender(); return; }
  if (a === 'limSend') { const list = amps.filter(C => C.st && C.st.preset === n && limDirty(C));
    const loose = list.flatMap(C => limLooser(C, limWant(C)).map(s => (list.length > 1 ? ampTag(C) + ' ' : '') + s));
    if (loose.length && !confirm(_t('This loosens the limiter:') + '\n\n' + loose.join('\n') + '\n\n' + _t('Send?'))) return;
    await Promise.all(list.map(C => limSend(C, limWant(C)).then(ok => ok && toast(`${ampTag(C)}: ${_t('limiter applied')}`))));
    renderAll(); wsStripRender(); if (typeof renderAmp === 'function' && DRV.tab === 'a') renderAmp(); }
}
async function limSoftClip(C, on) { await ampWriteStatus(p => { p[9] = on ? p[9] | 0x10 : p[9] & ~0x10; }, `Soft Clip ${on ? _t('on') : _t('off')}`, C); renderAll(); }
