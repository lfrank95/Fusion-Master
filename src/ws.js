// ================= Speakers (workspaces), amp strip, linking =================
// Every speaker (a single amp or a linked group) gets its own config in the editor.
// Shared within a group: filters, way mapping, polarity, preset switching, upload.
// Per amp: volume, master delay, mute/solo and – if enabled – per-way gain and delay.
const CTX_KEYS = ['doc', 'fileName', 'crlf', 'model', 'refs', 'firData', 'meas', 'pi', 'ci', 'undo', 'redo', 'committed', 'verify',
  'head', 'tail', 'fs', 'orig', 'firSeq', 'origApp', 'origDesc', 'genCache', 'autoLinks', 'eqNodes', 'origEq', 'origInFir', 'limiter']; // everything loadXML sets up per document
const ROLES = ['–', 'L', 'R', 'C', 'Sub', 'SL', 'SR', 'SBL', 'SBR'];
const WS = { list: [], cur: null, n: 0, dlg: null, busy: false };
function wsPid(w) { if (!w.pid) w.pid = Array.from(crypto.getRandomValues(new Uint8Array(4)), b => b.toString(16).padStart(2, '0')).join(''); return w.pid; }
function wsNew(name, members) { const w = { id: 'w' + (++WS.n), name: name || '', members: (members || []).slice(), split: { gain: false, delay: false }, perAmp: {}, sent: {}, ctx: null }; WS.list.push(w); return w; }
const wsCtxEmpty = () => ({ doc: null, fileName: '', crlf: true, model: null, refs: {}, firData: {}, meas: {}, pi: 0, ci: 0, undo: [], redo: [], committed: '', verify: null,
  head: '', tail: '', fs: S.fs || 93750, orig: {}, firSeq: 0, origApp: {}, origDesc: {}, genCache: {}, autoLinks: {}, eqNodes: {}, origEq: {}, origInFir: {}, limiter: null });
function wsSave() { if (!WS.cur) return; const c = {}; CTX_KEYS.forEach(k => c[k] = S[k]); WS.cur.ctx = c; }
function wsLoad(w) { const c = w.ctx || wsCtxEmpty(); CTX_KEYS.forEach(k => S[k] = c[k]); WS.cur = w; }
WS.cur = wsNew('');
const serOf = C => C && C.info ? C.info.serial : '';
const wsOf = ser => WS.list.find(w => w.members.includes(ser));
const wsAmps = w => AMPS.filter(C => C.dev && w.members.includes(serOf(C)));
const ampRole = C => ampMeta(C).role || '–';
const ampTag = C => { const r = ampRole(C); return r && r !== '–' ? r : ampShort(C); };
const ampShort = C => ampNameOf(C) || ('…' + serOf(C).slice(-4));
const wsRoles = w => w.members.map(s => metaOf(s).role).filter(r => r && r !== '–').sort((a, b) => ROLES.indexOf(a) - ROLES.indexOf(b));
const wsSpkName = w => w.members.map(s => metaOf(s).spk).find(Boolean) || '';
const wsLabel = w => { const r = wsRoles(w).join('+'), m = wsSpkName(w) || w.name || wsAmps(w).map(ampShort).join(' + ') || _t('Speaker'); return r ? `${r} – ${m}` : m; };
const wsHash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };

// ---------- Mute/solo per amp (live) ----------
const ampEff = C => (C.um || 0) | (C.solo ? (~C.solo & 7) : 0);
function ampMuteTrack(C) { // adopt the amp's mute state: on the first status and whenever someone else (HFD, Amp tab) changes it
  if (!C.st) return; const b = C.st.mute & 7;
  if (C.um == null) { C.um = b; C.solo = 0; return; }
  if (!C.solo && !C.muteBusy && !C.muteWant) C.um = b;
}
function ampMuteApply(C) { ampSetMute(C, ampEff(C), 7); wsStripRender(); if (C === AMP && S.model) renderAll(); }

// ---------- Assign amps to speakers ----------
function wsAssign() {
  AMPS.forEach(C => { if (!C.dev || !serOf(C)) return; const md = ampModule(C), m = ampMeta(C); if (md && m.module !== md) { m.module = md; ampSetMeta(C, m); } });
  AMPS.forEach(C => { if (!C.dev || !serOf(C) || wsOf(serOf(C))) return;
    const w = WS.cur && !WS.cur.members.length ? WS.cur : wsNew('');
    w.members.push(serOf(C)); if (w !== WS.cur && !w.ctx) w.ctx = wsCtxEmpty(); });
}
function wsSync() { // after connect/disconnect: make sure the editor matches the selected amp
  wsAssign(); AMPS.forEach(C => { if (C.dev && !C._auto) { C._auto = 1; WS.q = (WS.q || Promise.resolve()).then(() => wsAutoRead(C)); } });
  if (!AMP.dev) { wsStripRender(); return; }
  if (!WS.cur.members.includes(serOf(AMP))) { const mine = wsAmps(WS.cur)[0]; if (mine) AMP = mine; else { wsSelectAmp(AMP, true); return; } }
  wsStripRender();
}
function wsStoreVals(w, ser) { if (!S.model || !ser || !(w.split.gain || w.split.delay)) return;
  w.perAmp[ser] = S.model.presets.map(p => p.channels.map(ch => ({ gain: ch.gain, delay: ch.delay }))); }
function wsApplyVals(w, ser) { const v = w.perAmp[ser]; if (!S.model || !v) return;
  S.model.presets.forEach((p, i) => p.channels.forEach((ch, k) => { const x = v[i] && v[i][k]; if (!x) return; if (w.split.gain) ch.gain = x.gain; if (w.split.delay) ch.delay = x.delay; }));
  S.committed = JSON.stringify(S.model); }
function wsShowEditor() {
  $('#fname').textContent = S.fileName || '';
  if (DRV.tab === 'a' || DRV.tab === 'd') return;
  $('#app').hidden = !S.model; $('#empty').hidden = !!S.model; wsEmptyNote();
  if (S.model) renderAll(); updUndo();
}
function wsSelectAmp(C, force) {
  if (!C || (!force && C === AMP && WS.cur.members.includes(serOf(C)))) return;
  const prev = AMP, tw = wsOf(serOf(C)) || WS.cur;
  if (WS.cur.members.includes(serOf(prev))) wsStoreVals(WS.cur, serOf(prev));
  if (tw !== WS.cur) { wsSave(); wsLoad(tw); }
  AMP = C; wsApplyVals(tw, serOf(C));
  if (typeof UP !== 'undefined') { UP.report = null; UP.src = null; }
  wsShowEditor(); renderAmp();
}
function wsEmptyNote() { // empty state for an amp that has no config yet
  const el = $('#emptyAmp'); if (!el) return;
  if (S.model || !AMP.dev) { el.hidden = true; return; }
  const others = WS.list.filter(w => w !== WS.cur && w.ctx && w.ctx.model);
  el.hidden = false;
  el.innerHTML = `<p>${_t('<b>{a}</b> has no config of its own yet.', { a: esc(ampRole(AMP)) + ' · ' + esc(ampShort(AMP)) })}</p>
    ${others.length ? `<div class="act">${others.map(w => `<button class="sm" data-wsfrom="${w.id}">${_t('Use the layout of “{n}” and read the running preset from the amp', { n: esc(w.name || w.ctx.fileName || _t('Speaker')) })}</button>`).join('')}</div>` : ''}
    <p class="muted">${_t('Or open the matching Config.xml / project above. To link with another amp: “⇄ Link …” in the amp strip.')}</p>`;
}
async function wsFrom(src) { // take another speaker's config layout, then read the running preset
  const cur = WS.cur; wsSave(); wsLoad(src); const xml = buildXML(), name = S.fileName, fd = Object.assign({}, S.firData); wsLoad(cur);
  loadXML(xml, name, true); S.firData = Object.assign(S.firData || {}, fd); wsSave(); wsShowEditor();
  await ampImport(AMP, AMP.st.preset, true); wsShowEditor();
}
function wsCloneCtx() { // independent copy of the current speaker (for amps leaving a group)
  if (!S.model) return wsCtxEmpty();
  const cur = WS.cur, xml = buildXML(), name = S.fileName, meas = JSON.parse(JSON.stringify(S.meas || {})), fd = Object.assign({}, S.firData);
  wsSave(); loadXML(xml, name, true); S.meas = meas; S.firData = Object.assign(S.firData || {}, fd);
  const c = {}; CTX_KEYS.forEach(k => c[k] = S[k]); wsLoad(cur); return c;
}

// ---------- On connect: read every preset and bring the editor up to the amp's state ----------
function wsXmlOf(o) { wsSave(); const keep = WS.cur; wsLoad(o); const x = S.model ? { xml: buildXML(), name: S.fileName } : null; wsLoad(keep); return x; }
function wsTemplate(w) { // layout for an amp without a config: another speaker, or the last config edited
  const o = WS.list.find(x => x !== w && (x === WS.cur ? S.model : x.ctx && x.ctx.model)); if (o) return wsXmlOf(o);
  const k = store.get('work', null); return k && k.xml ? { xml: k.xml, name: k.name || 'Config.xml' } : null;
}
async function wsWith(w, fn) { if (w === WS.cur) return fn(); wsSave(); const keep = WS.cur; wsLoad(w); try { return await fn(); } finally { wsSave(); wsLoad(keep); } }
function wsSame(w, C, idx) { // does the editor preset (with this amp's values) match what's in the amp?
  const p = S.model.presets[idx], n = +p.index, P = C.presets[n]; if (!P) return null;
  if (!C.valid || !C.valid[n]) return 'empty';
  const plan = wsEncodeFor(w, C, idx, n), ampFir = !!(C.st && (C.st.raw[31] >> (n - 1) & 1));
  if (!!plan.isFir !== ampFir) return false;
  if (!plan.isFir) { const aIn = !!(C.st && (C.st.raw[27 + n] & 0x80) && P.inFir && P.inFir.ok), eIn = !!plan.inFir;
    if (plan.keepInFir) return true; // config has no input-FIR object: the amp keeps its own
    if (aIn !== eIn) return false; if (eIn && (plan.inFir.crc !== P.inFir.crc || plan.inFir.on !== !!(C.st.raw[27 + n] & 0x08))) return false; }
  if (!plan.ch.every((c, k) => !c || (P.ch[k] && P.ch[k].ok && P.ch[k].crc === c.crc))) return false;
  return !plan.isFir || plan.fir.every((f, k) => !f || (P.ch[k].fir && P.ch[k].fir.ok && P.ch[k].fir.crc === f.crc));
}
function wsCompareAll(w, C) { if (!S.model) return; const sent = w.sent[serOf(C)] = w.sent[serOf(C)] || {};
  S.model.presets.forEach((p, idx) => { let r = null; const P = C.presets && C.presets[+p.index], hv = wsPHash(wsVariant(w, C, idx));
    if (P && P.fpe && P.fpe.h && P.fpe.h === hv && C.valid && C.valid[+p.index]) { sent[p.index] = hv; return; } // FPE block in the amp says it's the same editor state – no need to re-encode
    try { r = wsSame(w, C, idx); } catch (e) { r = null; } if (r === true && pnDiff(C, p)) r = false; if (r === true) sent[p.index] = wsPHash(wsVariant(w, C, idx)); else if (r === false) sent[p.index] = 'differs'; else if (r === 'empty') sent[p.index] = 'empty:' + wsPHash(wsVariant(w, C, idx)); }); }
// ---------- Group membership in the amp (FPE data) ----------
// Every amp carries its speaker's members (serial, role, name). Another browser can rebuild the group from any one of them.
function wsGroupMeta(w) {
  const nm = ampNames(), o = { id: wsPid(w), m: w.members.map(s => { const m = metaOf(s), x = { s }; if (m.role && m.role !== '–') x.r = m.role; if (nm[s]) x.n = nm[s]; return x; }) };
  if (w.gt) o.t = w.gt; if (w.name) o.n = w.name; if (w.members.length > 1) o.sp = [w.split.gain ? 1 : 0, w.split.delay ? 1 : 0];
  return o;
}
function wsGroupFromAmp(C) { // adopt the newest group stored in the amp, unless this browser knows a newer state
  const gs = [1, 2, 3].map(n => C.presets && C.presets[n] && C.presets[n].fpe && C.presets[n].fpe.g).filter(g => g && g.id && Array.isArray(g.m) && g.m.length);
  if (!gs.length) return null;
  const g = gs.sort((a, b) => String(b.t || '').localeCompare(String(a.t || '')))[0], me = serOf(C), w = wsOf(me), mem = g.m.map(x => x.s).filter(Boolean);
  if (!w || !mem.includes(me) || (w.gt && (!g.t || g.t <= w.gt))) return null;
  { const all = ampMetaAll(), nm = ampNames(); g.m.forEach(x => { if (!x.s) return; const m = all[x.s] = all[x.s] || {}; if (x.r && (!m.role || m.role === '–')) m.role = x.r; if (x.n && !nm[x.s]) nm[x.s] = x.n; });
    try { localStorage.setItem('fpe.ampMeta', JSON.stringify(all)); localStorage.setItem('fpe.ampNames', JSON.stringify(nm)); } catch (e) {} }
  if (mem.length === 1) { // the amp says it's on its own
    if (w.members.length > 1 && w.gt && g.t > w.gt) { w.members = w.members.filter(x => x !== me); delete w.perAmp[me]; const nw = wsNew(''); nw.members = [me]; nw.ctx = wsCtxEmpty(); nw.pid = g.id; nw.gt = g.t; return nw; }
    if (w.members.length === 1) { w.pid = g.id; if (g.t) w.gt = g.t; } return null; }
  const G = WS.list.find(x => x.pid === g.id && x !== w) || w; let moved = 0;
  mem.forEach(s => { if (G.members.includes(s)) return; const ow = wsOf(s);
    if (ow) { if (ow.userOpened || (ow.gt && ow.gt > (g.t || ''))) return; // someone set this one up on purpose
      ow.members = ow.members.filter(x => x !== s);
      if (!ow.members.length) { if (ow === WS.cur) { wsSave(); wsLoad(G); } WS.list = WS.list.filter(x => x !== ow); if (ow.ctx && ow.ctx.model) (WS.backup = WS.backup || []).push({ name: ow.name || ow.ctx.fileName, serial: s, ctx: ow.ctx, when: new Date().toISOString() }); } }
    G.members.push(s); moved++; });
  G.pid = g.id; if (g.t) G.gt = g.t; if (g.n && !G.name) G.name = g.n; if (Array.isArray(g.sp)) G.split = { gain: !!g.sp[0], delay: !!g.sp[1] };
  if (moved) toast(_t('Group taken from the amp: {a}', { a: (g.n ? g.n + ' – ' : '') + g.m.map(x => x.r || x.n || '…' + String(x.s).slice(-4)).join(' + ') }));
  return G;
}
async function wsAutoRead(C) {
  if (!C.dev) return;
  try { for (const n of [1, 2, 3]) { C.reading = _t('Reading preset {n} of 3 from {a} …', { n, a: ampRole(C) + ' · ' + ampShort(C) }); wsStripRender(); C.busy = true; await ampReadOne(C, n); C.busy = false; } }
  catch (e) { C.busy = false; C.reading = null; toast(`${ampRole(C)}: ${_t('reading presets')} – ${e.message}`, 1); wsStripRender(); return; }
  C.reading = null; try { wsGroupFromAmp(C); } catch (e) {} try { ampModelCheck(C); } catch (e) {} const w = wsOf(serOf(C)); if (!w) { wsStripRender(); return; }
  let note = '', took = false;
  await wsWith(w, async () => {
    let fresh = false;
    if (!S.model) { let t = wsTemplate(w); if (!t && (ampModule(C) === 'FA253' || ampDsp213(C)) && typeof blankXml === 'function') { try { t = { xml: await blankXml(), name: 'Config.xml' }; } catch (e) {} } // nothing loaded: neutral FA253 layout, the rest comes from the amp
      if (!t) { note = _t('no template'); return; } loadXML(t.xml, t.name, true); fresh = true; }
    const lead = !w.userOpened && (fresh || !w.autoDone) && !wsAmps(w).some(M => M !== C && M._imported);
    if (lead) { let n0 = 0;
      for (const n of [1, 2, 3]) if (C.valid && C.valid[n] && S.model.presets.some(p => +p.index === n)) { await ampImport(C, n, false, true); n0++; }
      const run = S.model.presets.findIndex(p => +p.index === (C.st && C.st.preset)); if (run >= 0) S.pi = run;
      C._imported = true; w.autoDone = true; S.undo = []; S.redo = []; S.committed = JSON.stringify(S.model);
      note = _t(n0 === 1 ? '1 preset loaded into the editor' : '{n} presets loaded into the editor', { n: n0 }); took = true; }
    wsCompareAll(w, C); limFill(w, C);
  });
  if (w === WS.cur) { wsShowEditor(); updUndo(); }
  const diff = Object.values(w.sent[serOf(C)] || {}).filter(v => v === 'differs').length, empt = Object.values(w.sent[serOf(C)] || {}).filter(v => String(v).startsWith('empty')).length;
  toast(`${ampRole(C)} · ${ampShort(C)}: ${_t('presets read')}${note ? ' · ' + note : ''}${diff ? ' · ' + _t('{n} differ from the editor', { n: diff }) : ''}${empt ? ' · ' + _t(empt === 1 ? '1 slot empty' : '{n} slots empty', { n: empt }) : ''}`, diff > 0 && !took);
  wsStripRender(); renderAmp();
}
async function wsTakeFromAmp() { // replace the current editor preset with what's in the selected amp
  const p = S.model.presets[S.pi]; await ampImport(AMP, +p.index, true); wsCompareAll(WS.cur, AMP); wsStripRender(); }

// ---------- What's in the amp? ----------
const wsModel = w => w === WS.cur ? S.model : w.ctx && w.ctx.model;
function wsVariant(w, C, idx, model) { // editor preset with this amp's per-way values
  const M = model || S.model, p = JSON.parse(JSON.stringify(M.presets[idx])), v = w.perAmp[serOf(C)];
  if (!(w === WS.cur && C === AMP) && v && v[idx]) p.channels.forEach((ch, k) => { const x = v[idx][k]; if (!x) return; if (w.split.gain) ch.gain = x.gain; if (w.split.delay) ch.delay = x.delay; });
  return p;
}
const wsPHash = p => { const q = Object.assign({}, p, { gdelay: 0 }); return wsHash(JSON.stringify(q)); };
function wsStateAt(w, C, idx) { // 'ok' | 'pending' | 'empty' | 'unknown' for one preset of a speaker
  const M = wsModel(w); if (!M || !M.presets[idx]) return 'unknown'; const p = M.presets[idx], s = (w.sent[serOf(C)] || {})[p.index];
  const h = wsPHash(wsVariant(w, C, idx, M));
  return s == null ? 'unknown' : String(s).startsWith('empty') ? (s === 'empty:' + h ? 'empty' : 'pending') : s === h ? 'ok' : 'pending';
}
const wsState = C => wsStateAt(WS.cur, C, S.pi);
function wsPendingList(C) { const w = wsOf(serOf(C)), M = w && wsModel(w); if (!M) return []; return M.presets.map((p, i) => wsStateAt(w, C, i) === 'pending' ? 'P' + p.index : null).filter(Boolean); }
function wsMarkSent(C, idx) { const w = wsOf(serOf(C)); if (!w || w !== WS.cur || !S.model) return; const p = S.model.presets[idx];
  (w.sent[serOf(C)] = w.sent[serOf(C)] || {})[p.index] = wsPHash(wsVariant(w, C, idx)); }

// ---------- Upload ----------
function wsEncodeFor(w, C, idx, n) { // ampEncode reads coefficients from the document, so temporarily swap in this amp's values, encode, then restore
  const P = S.model.presets[idx], v = wsVariant(w, C, idx), keep = P.channels.map(ch => [ch.gain, ch.delay]), gd = P.gdelay;
  try { P.channels.forEach((ch, k) => { ch.gain = v.channels[k].gain; ch.delay = v.channels[k].delay; });
    if (C.dly) { const o = 4 + 12 * (n - 1); P.gdelay = Math.round((C.dly[o] | C.dly[o + 1] << 8) * 1e6 / 93750); } // keep the amp's master delay
    return ampEncode(P, C);
  } finally { P.channels.forEach((ch, k) => { ch.gain = keep[k][0]; ch.delay = keep[k][1]; }); P.gdelay = gd; writeDoc(); }
}
async function wsUpload() { // strip button: push the current preset to every amp of this speaker that differs, in parallel
  if (WS.busy || !S.model) return; const w = WS.cur, idx = S.pi, p = S.model.presets[idx], n = +p.index;
  wsStoreVals(w, serOf(AMP));
  const list = wsAmps(w).filter(C => wsStateAt(w, C, idx) !== 'ok');
  if (!list.length) { toast(_t('Preset {n} is already up to date everywhere', { n })); return; }
  const run = list.filter(C => C.st && C.st.preset === n);
  if (run.length) { toast(_t('Slot {n} is running in {a} – switch to another preset first. Nothing is ever written into a running preset.', { n, a: run.map(ampTag).join(', ') }), 1); return; }
  const names = list.map(C => `${ampRole(C)} (${ampShort(C)})`).join(', ');
  const skip = wsAmps(w).filter(C => !list.includes(C)), locked = list.filter(C => !C.allowWrite);
  if (!confirm(_t('Write preset {n} ({m}) to slot {n}: {a}', { n, m: modeEd(p), a: names }) + (list.length > 1 ? ' – ' + _t('in parallel') : '') + '.' + (skip.length ? '\n' + _t('{a} is already up to date and stays untouched.', { a: skip.map(ampTag).join(', ') }) : '') + list.map(C => inFirWarn(C, n, p)).join('') + '\n\n' + _t('Only what differs from the amp gets written. The amp is muted meanwhile.'))) return;
  await syncRun(list.map(C => ({ kind: 'preset', w, C, idx, n, on: true })));
}

// ---------- Amp strip ----------
// one tab per speaker (a single amp or a linked group)
function wsTabHTML(g) {
  const { w, a } = g, sel = w === WS.cur, roles = wsRoles(w).filter(r => a.some(C => ampRole(C) === r)).join('+'), model = wsSpkName(w);
  const pre = [...new Set(a.map(C => C.st ? C.st.preset : '?'))].join('/'), mu = a.some(C => C.st && (ampEff(C) & 7));
  const pl = [...new Set(a.flatMap(wsPendingList))], lim = typeof limDirty === 'function' && a.some(C => limDirty(C)), un = a.filter(C => !ampTested(C));
  return `<button class="atab ${sel ? 'on' : ''}" role="tab" aria-selected="${sel}" data-wsel="${w.id}" title="${esc(a.map(C => `${ampRole(C)} · ${ampShort(C)} · ${ampModule(C)}`).join('\n'))}"><b class="rl">${esc(roles || '–')}</b><span class="sep">–</span><b class="nm ${model ? '' : 'none'}">${esc(model || (a.length > 1 ? a.map(ampShort).join(' + ') : ampShort(a[0])))}</b>${un.length ? `<i class="bad" title="${esc(un.map(ampModule).join(', '))}: ${_t('untested model – writing at your own risk')}">⚠</i>` : ''}<small class="mono">P${pre}</small>${mu ? `<i class="mb" title="${_t('A way is muted')}">M</i>` : ''}${lim ? `<small class="pdl" title="${_t('Limiter of the running preset is not in the amp yet')}">Lim</small>` : ''}${pl.length ? `<i class="pd" title="${_t('Changed in the editor, not in the amp yet:')} ${pl.join(', ')}"></i>` : ''}</button>`;
}
function wsStripRender() {
  const el = $('#ampStrip'); if (!el) return;
  const live = AMPS.filter(C => C.dev);
  if (!live.length) { // nothing connected yet: big connect button (browsers only open the device picker on a click)
    el.hidden = false; const hid = 'hid' in navigator;
    el.innerHTML = `<div class="aconn">${hid ? `<button class="pri" id="wsAdd">${_t('Connect Fusion amp')}</button><div><b>${_t('Pick your amp in the browser window and click “Connect”.')}</b><br><small>${_t('One amp per click – press “+ Amp” for the next one. Amps you allowed once connect by themselves next time. Close the Hypex Filter Design first.')}</small></div>` : `<b>${_t('WebHID is missing – please use Chrome or Edge')}</b>`}</div>${CONN_ERR.length ? `<div class="cerr"><b>${_t('Connecting failed')}:</b> ${esc(CONN_ERR.map(x => `${x.dev}${x.step ? ' (' + x.step + ')' : ''}: ${x.msg}`).join(' · '))}<br>${esc(CONN_ERR[0].hint)} <button class="sm ghost" id="connCopy">${_t('Copy details')}</button></div>` : ''}`; return; }
  el.hidden = false; wsAssign();
  if (el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && document.activeElement.type !== 'checkbox') return; // don't redraw while the user is typing
  const groups = WS.list.map(w => ({ w, a: live.filter(C => w.members.includes(serOf(C))) })).filter(g => g.a.length);
  const C = AMP.dev ? AMP : live[0], w = WS.cur, p = S.model ? S.model.presets[S.pi] : null;
  const grp = wsAmps(w).filter(M => M.st).sort((a, b) => ROLES.indexOf(ampRole(a)) - ROLES.indexOf(ampRole(b))), many = grp.length > 1;
  const wr = M => M.allowWrite && !M.wbusy, mates = grp.filter(x => x !== C);
  // members: role, amp, running preset, volume and master delay – the only things that are per amp
  const offl = w.members.filter(s => !live.some(M => serOf(M) === s));
  const rows = grp.map(M => { const i = AMPS.indexOf(M), mu = ampEff(M) & 7;
    return `<tr class="${M === C ? 'sel' : ''}"><td><select data-role="${i}" aria-label="${_t('Role')}">${ROLES.map(r => `<option ${r === ampRole(M) ? 'selected' : ''}>${r}</option>`).join('')}</select></td>
      <td><input class="anm" data-aname="${i}" value="${esc(ampNameOf(M))}" placeholder="${esc('…' + serOf(M).slice(-4))}" aria-label="${_t('Name of this amp')}"></td>
      <td><button class="ghost amb" data-asel="${i}" title="${esc(serOf(M))}${many ? ' · ' + _t('reference amp for “take from amp” and the Amp tab') : ''}"><span class="mono">${esc(ampModule(M))} · ${esc(serOf(M).slice(-4))}</span>${true ? `<i class="oemset" data-amset="${i}" title="${_t('Set up this amp: model, outputs, speaker')}">✎</i>` : ''}${M.info && M.info.caps ? `<small class="mono" title="${esc((M.info.dsp || '') + ' · ' + M.info.caps.outs + ' out · FIR ' + M.info.caps.taps.join('/') + ' + ' + M.info.caps.inTaps)}"> fw ${esc(M.info.caps.fw)}</small>` : ''}${ampTested(M) ? '' : ` <i class="bad" title="${_t('untested model – writing at your own risk')}">⚠</i>`}</button></td>
      <td class="mono">P${M.st.preset}${mu ? ` <i class="mb" title="${_t('A way is muted')}">M</i>` : ''}</td>
      <td><input class="n" data-vol="${i}" value="${show(M.st.vol, 1)}" ${wr(M) ? '' : 'disabled'} aria-label="${_t('Volume')}"> <small>dB</small></td>
      <td><input class="n" data-gd="${i}" value="${show(ampGd(M) / 1000, 3)}" ${wr(M) ? '' : 'disabled'} aria-label="${_t('Master delay')}"> <small>ms</small></td>
      <td class="smc"><div class="amet smet" data-sm="${i}" title="${_t('Output level (peak, dBFS)')}"><div><i></i><b></b>${METER_TICKS.map(t => `<s style="left:${metPos(t)}%"></s>`).join('')}</div><em>−∞</em></div></td></tr>`; }).join('')
    + offl.map(s => `<tr class="muted"><td>${esc((metaOf(s).role) || '–')}</td><td colspan="6">…${esc(s.slice(-4))} · ${_t('not connected')}</td></tr>`).join('');
  const allRow = many ? `<tr class="all"><td></td><td colspan="2">${_t('all')} <small class="muted">${_t('(balance stays)')}</small></td><td></td><td><input class="n" data-volall="1" value="${show(grp[0].st.vol, 1)}" ${grp.every(wr) ? '' : 'disabled'} title="${_t('All amps of the group by the same step – the balance stays')}"> <small>dB</small></td><td></td><td></td></tr>` : '';
  // ways: shared by the whole speaker; M/S act on every amp of it
  const tiles = [0, 1, 2].slice(0, typeof spkWays === 'function' ? spkWays() : 3).map(o => {
    const k = p ? p.channels.findIndex(ch => +ch.group === o + 1) : -1, ch = k >= 0 ? p.channels[k] : null, G = grp.length ? grp : [C];
    const bit = key => { const n = G.filter(M => ((M[key] || 0) >> o) & 1).length; return n === G.length ? 'on' : n ? 'part' : ''; };
    const um = bit('um'), so = bit('solo'), dim = G.every(M => (ampEff(M) >> o) & 1);
    let diff = '';
    if (ch && (w.split.gain || w.split.delay)) diff = mates.map(M => { const v = w.perAmp[serOf(M)], x = v && v[S.pi] && v[S.pi][k]; if (!x) return '';
      const d = []; if (w.split.gain && Math.abs(x.gain - ch.gain) > 1e-6) d.push(`Gain ${show(x.gain, 1)} dB (${x.gain - ch.gain > 0 ? '+' : ''}${show(x.gain - ch.gain, 1)})`);
      if (w.split.delay && Math.abs(x.delay - ch.delay) > 0.5) d.push(`Delay ${show(x.delay / 1000, 3)} ms`);
      return d.length ? `<small class="df">${esc(ampTag(M))}: ${d.join(' · ')}</small>` : ''; }).join('');
    return `<div class="wt ${dim ? 'dim' : ''}" style="--c:${ch ? CH_COL[k % 6] : '#3b4654'}">
      <div class="wh"><i></i><b>${ch ? esc(ch.name) : _t('Output {n}', { n: o + 1 })}</b><small>${ch ? esc(chassisOf(ch) || _t('Output {n}', { n: o + 1 })) : ''}</small>
        <button class="ms m ${um}" data-wm="${o}" aria-pressed="${um === 'on'}" aria-label="${_t('Mute output {n}', { n: o + 1 })}" title="${_t('Mute – takes effect on the amp immediately')}${many ? ' · ' + _t('all amps of the group') : ''}">M</button>
        <button class="ms s ${so}" data-wso="${o}" aria-pressed="${so === 'on'}" aria-label="${_t('Solo output {n}', { n: o + 1 })}" title="${_t("Solo – mutes this amp's other outputs")}${many ? ' · ' + _t('all amps of the group') : ''}">S</button></div>
      ${ch ? `<div class="wf"><label><i class="up"></i>Gain <input class="n" data-wg="${k}" value="${show(ch.gain, 1)}" inputmode="decimal"> dB</label><label>Delay <input class="n" data-wd="${k}" value="${show(ch.delay / 1000, 3)}" inputmode="decimal"> ms</label></div>${diff}` : `<div class="wf muted">${_t('no config')}</div>`}
    </div>`; }).join('');
  let upRow = '';
  if (p) { const all = wsAmps(w), sts = all.map(M => ({ M, st: wsState(M) })), pend = sts.filter(x => x.st !== 'ok');
    const who = all.length > 1 ? ` (${all.map(ampTag).join(', ')})` : '';
    const rd = all.find(M => M.reading);
    upRow = rd ? `<div class="aup run"><span>${esc(rd.reading)}</span></div>` : WS.busy ? `<div class="aup run">${AMPS.filter(M => M.SU).map(M => `<div class="syr"><span><b>${esc(ampTag(M))}</b> – ${esc(M.SU.msg || '…')}</span><div class="upbar"><i style="width:${Math.round((M.SU.prog || 0) * 100)}%"></i></div></div>`).join('') || `<span>${_t('syncing …')}</span>`}</div>`
      : pend.length && all.some(M => M.st && M.st.preset === +p.index) ? `<div class="aup"><span>Preset ${p.index}: ${pend.some(x => x.st === 'pending') ? _t('changes not in the amp yet') : _t("amp's state unknown")}. ${_t('Slot {n} is running in {a} – switch to another preset before uploading.', { n: p.index, a: all.filter(M => M.st && M.st.preset === +p.index).map(ampTag).join(', ') })}</span></div>`
      : pend.length ? `<div class="aup"><span>${pend.some(x => x.st === 'empty') && !pend.some(x => x.st === 'pending') ? _t('Slot {n} is empty or invalid in {a}', { n: p.index, a: pend.filter(x => x.st === 'empty').map(x => ampTag(x.M)).join(', ') }) : pend.some(x => x.st === 'pending') ? `${_t('Preset {n}: the editor and {a} differ', { n: p.index, a: pend.filter(x => x.st === 'pending').map(x => ampTag(x.M)).join(', ') })}${(() => { const M = pend.find(x => x.st === 'pending'); if (!M) return ''; const a = modeAmp(M.M, +p.index), e = modeEd(p); return a !== e && a !== '?' ? ` <small>(Amp: ${a} · Editor: ${e})</small>` : ''; })()}` : _t("Preset {n}: amp's state unknown (not uploaded or read in this session)", { n: p.index })}</span><span class="sp"></span>${C.presets && C.presets[p.index] && C.valid && C.valid[p.index] ? `<button class="sm" id="wsTake" title="${_t('Read preset {n} from {a} and overwrite the editor with it (Ctrl+Z undoes it)', { n: p.index, a: esc(ampTag(C)) })}">↓ ${_t('Take from {a}', { a: esc(ampTag(C)) })}</button>` : ''}<button class="pri sm" id="wsUp">${_t('Upload → slot {n}', { n: p.index })}${who}</button></div>`
      : `<div class="aup ok"><span>✓ ${_t('Preset {n} in {a} matches the editor.', { n: p.index, a: all.map(ampTag).join(', ') })}</span></div>`; }
  el.innerHTML = `<div class="ainner">
    <div class="atabs" role="tablist" aria-label="${_t('Speakers')}">${groups.map(wsTabHTML).join('')}<button class="sm ghost addb" id="wsAdd" title="${_t('Connect another Fusion')}">+ Amp</button><span class="sp"></span>
      <span class="aleg"><i class="lv"></i> live · <i class="up"></i> ${_t('with the next upload')}</span><button class="sm" id="wsSync" title="${_t('Bring all amps and presets in line with the editor – only differences get written')}">⟳ ${_t('Sync everything')}</button></div>
    <div class="apanel">
      <div class="ahead">
        ${(() => { const v = wsSpkName(w) || ampMeta(C).spk || '', ph = _t('Speaker model …'); return `<label class="spkt" title="${_t('Speaker model – applies to every amp of this speaker; presets can be copied between identical models')}"><input id="wsSpk" list="wsSpkL" value="${esc(v)}" placeholder="${esc(ph)}" size="${Math.max(v.length, ph.length) + 1}" autocomplete="off" aria-label="${_t('Speaker model')}"><span class="pen" aria-hidden="true">✎</span></label>`; })()}<datalist id="wsSpkL">${knownSpk().map(v => `<option value="${esc(v)}">`).join('')}</datalist>
        ${many ? `<small class="muted">${_t('linked · {n} amps act as one speaker', { n: grp.length })}</small>` : ''}
        <span class="sp"></span>
        ${wsPreSeg(grp)}
        ${S.model ? `<button class="sm" id="wsCopy" title="${_t('Copy a preset to another speaker (same model or same amp module) or to another preset')}">⧉ ${_t('Copy preset …')}</button>` : ''}<button class="sm cpl" id="wsCpl">⇄ ${_t('Link …')}</button>
      </div>
      <table class="amem"><thead><tr><th>${_t('Role')}</th><th>${_t('Name')}</th><th>Amp</th><th>${_t('running')}</th><th><i class="lv"></i>${_t('Volume')}</th><th><i class="lv"></i>${_t('Master delay')}</th><th class="smc"><div class="smh"><div>${METER_TICKS.filter(t => t !== -3).map(t => `<s style="left:${metPos(t)}%">${t}</s>`).join('')}</div><span><i class="lv"></i>${_t('Output')}</span></div></th></tr></thead><tbody>${rows}${allRow}</tbody></table>
      <div class="atiles">${tiles}</div>
      ${upRow}
      ${metaOn() ? `<small class="muted anote" title="${_t('Can be switched in the Amp tab')}">${_t('FPE data is written too')}</small>` : ''}
    </div></div>`;
}
// active preset of the whole speaker: one click switches every amp of the group
function wsPreSeg(grp) {
  const G = grp.filter(M => M.st), busy = WS.busy || G.some(M => M.wbusy), dis = !G.length || busy || G.some(M => !M.allowWrite);
  return `<span class="pseg" title="${_t('Switch the active preset on every amp of this speaker at once')}"><span>${_t('Active preset')}</span><span class="seg">${[1, 2, 3].map(n => { const k = G.filter(M => M.st.preset === n).length, inv = G.filter(M => M.valid && !M.valid[n]);
    return `<button class="sm ${k && k === G.length ? 'on' : k ? 'part' : ''}" data-wpre="${n}" ${dis ? 'disabled' : ''}${inv.length ? ` data-inv="${esc(inv.map(ampTag).join(', '))}" title="${_t('invalid – upload first')}: ${esc(inv.map(ampTag).join(', '))}"` : ''}>${n}${inv.length ? ' ⚠' : ''}</button>`; }).join('')}</span></span>`;
}
async function wsSwitchPreset(n, inv) {
  const G = wsAmps(WS.cur).filter(M => M.st && M.dev), todo = G.filter(M => M.st.preset !== n);
  if (!todo.length) { toast(_t('Preset {n} active', { n })); return; }
  if (inv && !confirm(_t('Preset {n} has no valid data in {a}. Switch anyway?', { n, a: inv }))) return;
  WS.busy = true; wsStripRender();
  const res = await Promise.allSettled(todo.map(M => ampSwitchPreset(M, n, true)));
  WS.busy = false;
  const bad = todo.filter((M, i) => res[i].status === 'rejected');
  toast(bad.length ? `${_t('Preset change:')} ${bad.map((M) => `${ampTag(M)}: ${res[todo.indexOf(M)].reason.message}`).join(' · ')}` : _t('Preset {n} active on {a}', { n, a: G.map(ampTag).join(', ') }), !!bad.length);
  wsStripRender(); if (typeof renderAmp === 'function') renderAmp();
}
// a linked pair/group acts like one box: per amp only volume and master delay, side by side
const ampGd = M => { const n = M.st ? M.st.preset : 1; return M.dly ? (M.dly[4 + 12 * (n - 1)] | M.dly[5 + 12 * (n - 1)] << 8) * 1e6 / 93750 : 0; };
function wsPairCtl(grp) {
  const lab = M => esc(ampRole(M) !== '–' ? ampRole(M) : ampShort(M)), wr = M => M.allowWrite && !M.wbusy, all = grp.every(wr);
  return `<span class="pair"><i class="lv"></i>${_t('Volume')} <label title="${_t('All amps of the group by the same step – the balance stays')}">${_t('all')} <input class="n" data-volall="1" value="${show(grp[0].st.vol, 1)}" ${all ? '' : 'disabled'}></label>${grp.map(M => `<label>${lab(M)} <input class="n" data-vol="${AMPS.indexOf(M)}" value="${show(M.st.vol, 1)}" ${wr(M) ? '' : 'disabled'}></label>`).join('')} dB</span>
    <span class="pair" title="${_t('Global delay of the running preset, per amp')}"><i class="lv"></i>${_t('Master delay')} ${grp.map(M => `<label>${lab(M)} <input class="n" data-gd="${AMPS.indexOf(M)}" value="${show(ampGd(M) / 1000, 3)}" ${wr(M) ? '' : 'disabled'}></label>`).join('')} ms</span>`;
}
async function wsVolSet(M, v) { if (!M || !M.st) return; return ampWriteStatus((p, dv) => dv.setInt16(3, Math.round(v * 100), true), `${ampRole(M)}: ${_t('Volume')} ${show(v, 1)} dB`, M); }
function wsBind() {
  const el = $('#ampStrip'); if (!el || el._b) return; el._b = 1;
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.asel != null && e.target.closest('[data-amset]')) { const M = AMPS[+e.target.closest('[data-amset]').dataset.amset]; if (M) ampModelAsk(M); return; }
    if (b.dataset.asel != null) { wsSelectAmp(AMPS[+b.dataset.asel]); return; }
    if (b.dataset.wsel != null) { const w = WS.list.find(x => x.id === b.dataset.wsel), a = w ? wsAmps(w) : []; if (a.length) wsSelectAmp(a.includes(AMP) ? AMP : a.sort((x, y) => ROLES.indexOf(ampRole(x)) - ROLES.indexOf(ampRole(y)))[0]); return; }
    if (b.id === 'wsAdd') { ampConnect(true).then(wsSync); return; }
    if (b.id === 'connCopy') { const t = connDetails(); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast(_t('Copied – paste it into your message')), () => prompt(_t('Copy details'), t)); return; }
    if (b.id === 'wsCpl') { wsDlgOpen(); return; }
    if (b.id === 'wsCopy') { wsCopyOpen(); return; }
    if (b.id === 'wsUp') { wsUpload(); return; }
    if (b.dataset.wpre != null) { wsSwitchPreset(+b.dataset.wpre, b.dataset.inv); return; }
    if (b.id === 'wsSync') { syncOpen(); return; }
    if (b.id === 'wsTake') { wsTakeFromAmp(); return; }
    if (b.dataset.wm != null || b.dataset.wso != null) { const o = +(b.dataset.wm != null ? b.dataset.wm : b.dataset.wso), key = b.dataset.wm != null ? 'um' : 'solo', G0 = wsAmps(WS.cur).filter(M => M.st), on = !(G0.length ? G0 : [AMP]).every(M => ((M[key] || 0) >> o) & 1);
      wsAmps(WS.cur).concat(wsAmps(WS.cur).includes(AMP) ? [] : [AMP]).forEach(M => { M[key] = on ? (M[key] || 0) | (1 << o) : (M[key] || 0) & ~(1 << o); ampMuteApply(M); }); return; } // the whole group, like one box
  });
  el.addEventListener('change', e => { const t = e.target, C = AMP;
    if (t.id === 'wsSpk') { wsSetSpk(C, t.value.trim()); wsStripRender(); return; }
    if (t.dataset.aname != null) { const M = AMPS[+t.dataset.aname]; ampSetName(M, t.value.trim()); wsStripRender(); if (typeof renderAmpList === 'function') renderAmpList(); if (typeof renderAmp === 'function') renderAmp(); return; }
    if (t.dataset.role != null) { const M = AMPS[+t.dataset.role], m = ampMeta(M); m.role = t.value === '–' ? '' : t.value; ampSetMeta(M, m); wsStripRender(); renderAmpList(); return; }
    if (t.id === 'wsRole') { const m = ampMeta(C); m.role = t.value === '–' ? '' : t.value; ampSetMeta(C, m); wsStripRender(); renderAmpList(); return; }
    if (t.id === 'wsVol') { const v = Math.max(-80, Math.min(12, num(t.value))); t.blur(); if (!isFinite(v) || !ampAskUp(C.st.vol, v, _t('Volume'))) { wsStripRender(); return; }
      ampWriteStatus((p, dv) => dv.setInt16(3, Math.round(v * 100), true), `${ampRole(C)}: ${_t('Volume')} ${show(v, 1)} dB`).then(wsStripRender); return; }
    if (t.id === 'wsGd') { const v = num(t.value); t.blur(); if (isFinite(v)) ampSetGlobalDelay(C.st.preset, v * 1000).then(wsStripRender); return; }
    if (t.dataset.vol != null) { const M = AMPS[+t.dataset.vol], v = Math.max(-80, Math.min(12, num(t.value))); t.blur();
      if (!M || !isFinite(v) || !ampAskUp(M.st.vol, v, `${ampRole(M)} ${_t('Volume')}`)) { wsStripRender(); return; } wsVolSet(M, v).then(wsStripRender); return; }
    if (t.dataset.volall != null) { const grp = wsAmps(WS.cur).filter(M => M.st), v = num(t.value); t.blur(); if (!grp.length || !isFinite(v)) { wsStripRender(); return; }
      const d = v - grp[0].st.vol, to = grp.map(M => Math.max(-80, Math.min(12, M.st.vol + d)));
      if (!ampAskUp(Math.max(...grp.map(M => M.st.vol)), Math.max(...to), _t('Volume'))) { wsStripRender(); return; }
      Promise.all(grp.map((M, i) => wsVolSet(M, to[i]))).then(wsStripRender); return; }
    if (t.dataset.gd != null) { const M = AMPS[+t.dataset.gd], v = num(t.value); t.blur(); if (M && M.st && isFinite(v)) ampSetGlobalDelay(M.st.preset, v * 1000, M).then(wsStripRender); return; }
    if (t.dataset.wg != null || t.dataset.wd != null) { const p = S.model.presets[S.pi], k = +(t.dataset.wg != null ? t.dataset.wg : t.dataset.wd), ch = p.channels[k], v = num(t.value); t.blur();
      if (isFinite(v)) { if (t.dataset.wg != null) ch.gain = Math.max(-60, Math.min(20, Math.round(v * 100) / 100)); else ch.delay = Math.max(0, Math.round(v * 1000)); commit(); renderAll(); }
      wsStripRender(); }
  });
  el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur(); });
  const em = $('#emptyAmp'); if (em) em.addEventListener('click', e => { const b = e.target.closest('[data-wsfrom]'); if (b) wsFrom(WS.list.find(w => w.id === b.dataset.wsfrom)); });
}

// ---------- Link dialog ----------
function wsDlgOpen() { const w = WS.cur; WS.dlg = { name: w.name || '', sel: new Set(w.members), split: w.members.length > 1 ? Object.assign({}, w.split) : { gain: false, delay: false } }; wsDlgRender(); } // new pair: one box, only volume and master delay per amp
function wsDlgRender() {
  const el = $('#wsDlg'); if (!el) return; const D = WS.dlg; if (!D) { el.hidden = true; return; } el.hidden = false;
  if (D.type === 'copy') { el.innerHTML = wsCopyHTML(); return; }
  if (D.type === 'sync') { el.innerHTML = syncHTML(); return; }
  const me = serOf(AMP), cands = AMPS.filter(C => C.dev);
  const off = WS.cur.members.filter(s => !cands.some(C => serOf(C) === s));
  el.innerHTML = `<div class="dlg" role="dialog" aria-label="${_t('Link')}">
    <div class="dh"><b>${_t('Link')}</b><span class="sp"></span><button class="ghost" id="wdX" aria-label="${_t('Close')}">×</button></div>
    <h5>${_t('Members')}</h5>
    ${cands.map(C => { const s = serOf(C), ow = wsOf(s), other = ow && ow !== WS.cur && ow.members.length > 1;
      return `<label class="mem"><input type="checkbox" data-wdm="${esc(s)}" ${D.sel.has(s) ? 'checked' : ''} ${s === me ? 'disabled' : ''}><b class="rl">${esc(ampRole(C))}</b>${esc(ampShort(C))} ${s === me ? `<small class="muted">(${_t('this one')})</small>` : other ? `<small class="muted">– ${_t('currently in “{n}”', { n: esc(wsLabel(ow)) })}</small>` : ''}</label>`; }).join('')}
    ${off.map(s => `<label class="mem muted"><input type="checkbox" checked disabled><b class="rl">?</b>${esc(s)} <small>(${_t('not connected')})</small></label>`).join('')}
    <div class="cols"><div><h5 class="bl">${_t('Shared')}</h5><p>${_t('Filters IIR + FIR')}</p><p>${_t('Way mapping, polarity')}</p><p>${_t('Preset switching')}</p><p>${_t('Upload – all amps at once')}</p><p>Mute / Solo</p></div>
      <div><h5>${_t('Per amp')}</h5><p>${_t('Volume (e.g. L / R)')}</p><p>${_t('Master delay (e.g. L / R)')}</p>
        <small class="muted">${_t('Only if the boxes differ:')}</small>
        <label class="cb"><input type="checkbox" id="wdG" ${D.split.gain ? 'checked' : ''}> ${_t('Separate gain per way')}</label>
        <label class="cb"><input type="checkbox" id="wdD" ${D.split.delay ? 'checked' : ''}> ${_t('Separate delay per way')}</label></div></div>
    ${[...D.sel].some(s => !WS.cur.members.includes(s)) ? `<p class="note">${_t('Amps joining the group take over the filters of <b>{a}</b>. Their previous config is not deleted but kept in the project as a backup.', { a: esc(ampRole(AMP)) })}</p>` : ''}
    <div class="db">${WS.cur.members.length > 1 ? `<button class="sm warnb" id="wdOff">${_t('Unlink')}</button>` : ''}<span class="sp"></span><button class="sm" id="wdNo">${_t('Cancel')}</button><button class="sm blue" id="wdOk">${_t('Apply')}</button></div>
  </div>`;
}
function wsDlgBind() {
  const el = $('#wsDlg'); if (!el || el._b) return; el._b = 1;
  el.addEventListener('click', e => { const D = WS.dlg; if (!D) return;
    if (e.target === el || e.target.closest('#wdX') || e.target.closest('#wdNo')) { if (WS.busy && D.type === 'sync') return; WS.dlg = null; wsDlgRender(); return; }
    if (D.type === 'sync') { syncClick(e); return; }
    if (D.type === 'copy') { if (e.target.closest('#cpGo')) wsCopyDo(); return; }
    if (e.target.closest('#wdOff')) { D.sel = new Set([serOf(AMP)]); wsDlgApply(); return; }
    if (e.target.closest('#wdOk')) { wsDlgApply(); return; } });
  el.addEventListener('change', e => { const D = WS.dlg, t = e.target; if (!D) return;
    if (D.type === 'sync') { if (t.dataset.syi) syncChange(t); return; }
    if (D.type === 'copy') { if (t.id === 'cpSrc') { D.src = +t.value; Object.values(D.t).forEach(T => { T.idx = null; }); } if (t.dataset.cpw) D.t[t.dataset.cpw].on = t.checked; if (t.dataset.cpi) { D.t[t.dataset.cpi].idx = +t.value; }
      if (t.id === 'cpGd') D.gd = t.checked; if (t.id === 'cpNm') D.names = t.checked; if (t.id === 'cpUp') D.up = t.checked; if (t.id === 'cpSelf') D.self = t.checked; wsDlgRender(); return; }
    if (t.dataset.wdm) { t.checked ? D.sel.add(t.dataset.wdm) : D.sel.delete(t.dataset.wdm); wsDlgRender(); }
    if (t.id === 'wdG') D.split.gain = t.checked; if (t.id === 'wdD') D.split.delay = t.checked; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && WS.dlg && !(WS.busy && WS.dlg.type === 'sync')) { WS.dlg = null; wsDlgRender(); } });
}
function wsDlgApply() {
  const D = WS.dlg, w = WS.cur, me = serOf(AMP); D.sel.add(me);
  wsStoreVals(w, me);
  const leave = w.members.filter(s => !D.sel.has(s) && AMPS.some(C => serOf(C) === s && C.dev)), join = [...D.sel].filter(s => !w.members.includes(s));
  if (join.length && !S.model) { toast(_t('Load a config for this amp first – the others will take it over'), 1); return; }
  if (join.length && !confirm(_t('{a} will take over the filters of {b}. Continue?', { a: join.map(s => ampRole(AMPS.find(C => serOf(C) === s))).join(', '), b: ampRole(AMP) }))) return;
  const now = new Date().toISOString(); if (leave.length || join.length || D.name !== w.name || JSON.stringify(D.split) !== JSON.stringify(w.split)) w.gt = now;
  leave.forEach(s => { w.members = w.members.filter(x => x !== s); const nw = wsNew(''); nw.gt = now; nw.members = [s]; nw.ctx = wsCloneCtx(); nw.split = Object.assign({}, w.split);
    if (w.perAmp[s]) { nw.perAmp[s] = w.perAmp[s]; nw.ctx.model.presets.forEach((p, i) => p.channels.forEach((ch, k) => { const x = w.perAmp[s][i] && w.perAmp[s][i][k]; if (x) { ch.gain = x.gain; ch.delay = x.delay; } })); nw.ctx.committed = JSON.stringify(nw.ctx.model); }
    delete w.perAmp[s]; delete w.sent[s]; });
  join.forEach(s => { const ow = wsOf(s); if (ow) { ow.members = ow.members.filter(x => x !== s);
      if (!ow.members.length) { WS.list = WS.list.filter(x => x !== ow); if (ow.ctx && ow.ctx.model) (WS.backup = WS.backup || []).push({ name: ow.name || ow.ctx.fileName, serial: s, ctx: ow.ctx, when: new Date().toISOString() }); } }
    { const sp = ampMeta(AMP).spk; if (sp) { const all = ampMetaAll(); all[s] = Object.assign(all[s] || {}, { spk: sp }); try { localStorage.setItem('fpe.ampMeta', JSON.stringify(all)); } catch (e) {} } }
    w.members.push(s); w.perAmp[s] = JSON.parse(JSON.stringify(w.perAmp[me] || S.model.presets.map(p => p.channels.map(ch => ({ gain: ch.gain, delay: ch.delay }))))); });
  w.name = D.name; w.split = D.split; WS.dlg = null; wsDlgRender(); wsStripRender(); if (S.model) renderAll();
  toast(w.members.length > 1 ? `${_t('Linked:')} ${wsAmps(w).map(ampTag).join(' + ')}` : _t('Unlinked'));
}

// ---------- Project: save/load every speaker ----------
function wsProject() { // used by projectSave
  wsSave(); const cur = WS.cur, me = serOf(AMP); if (cur.members.includes(me)) wsStoreVals(cur, me);
  const out = WS.list.map(w => { if (w !== cur) wsLoad(w); const o = { name: w.name, members: w.members, split: w.split, perAmp: w.perAmp, pid: wsPid(w), gt: w.gt, rev: w.rev || {}, plim: w.plim || {}, cur: w === cur, xml: S.model ? buildXML() : null, fname: S.fileName, meas: S.meas || {}, firOrig: Object.fromEntries(Object.entries(S.firData || {}).filter(([k]) => k.startsWith('orig:'))), firLib: wsFirLib() }; return o; });
  wsLoad(cur); return { ws: out, backup: (WS.backup || []).map(b => ({ name: b.name, serial: b.serial, when: b.when })) };
}
function wsProjectLoad(list) {
  WS.list = []; let pick = null;
  list.forEach(o => { const w = wsNew(o.name, o.members); w.split = o.split || w.split; w.perAmp = o.perAmp || {}; if (o.pid) w.pid = o.pid; if (o.gt) w.gt = o.gt; w.rev = o.rev || {}; w.plim = o.plim || {};
    if (o.firLib) Object.assign(firLib, o.firLib);
    if (o.xml) { WS.cur = w; loadXML(o.xml, o.fname || 'Config.xml', true); S.meas = o.meas || {}; Object.assign(S.firData, o.firOrig || {}); wsSave(); }
    if (o.firLib) { Object.assign(firLib, o.firLib); firLibSave(); } else w.ctx = wsCtxEmpty();
    if (o.cur) pick = w; });
  wsLoad(pick || WS.list[0]); wsSync(); wsShowEditor();
}
document.addEventListener('DOMContentLoaded', () => { wsBind(); wsDlgBind(); });

function wsFirLib() { const o = {}; if (S.model) S.model.presets.forEach(p => p.channels.forEach(ch => { if (p.apptype === '1' && ch.fir && ch.fir.src === 'gen') { const sp = firSpec(p, ch), k = 'h' + firSig(sp); o[k] = sp; } })); return o; }

// ---------- Speaker model per amp, copying presets between speakers ----------
const ampModule = C => { const i = C && C.info; if (!i) return ''; return ampIsOem(C) && ampMeta(C).ampModel ? `${ampMeta(C).ampModel} (OEM)` : (i.model || ''); };
const metaOf = ser => ampMetaAll()[ser] || {};
function wsInfo(w) { // model(s) and amp module(s) of a speaker (remembered ones too, for members that aren't connected)
  const spk = new Set(), mod = new Set(), roles = [];
  w.members.forEach(s => { const m = metaOf(s), C = AMPS.find(x => serOf(x) === s && x.dev); if (m.spk) spk.add(m.spk); const md = (C && ampModule(C)) || m.module; if (md) mod.add(md); roles.push(m.role || '–'); });
  return { spk: [...spk], mod: [...mod], roles };
}
function wsCompat(a, b) { if (a === b) return { ok: true, why: _t('same speaker') };
  const A = wsInfo(a), B = wsInfo(b);
  if (A.spk.length === 1 && B.spk.length === 1 && A.spk[0] === B.spk[0]) return { ok: true, why: _t('same model {m}', { m: A.spk[0] }) };
  if (A.mod.length === 1 && B.mod.length === 1 && A.mod[0] === B.mod[0]) return { ok: true, why: _t('same amp module {m}', { m: A.mod[0] }) + (A.spk.length && B.spk.length ? ' – ' + _t("different models, filters may not fit") : '') };
  if (!A.mod.length || !B.mod.length) return { ok: false, why: _t('amp module unknown – connect it once') };
  return { ok: false, why: _t('different amp module ({a} ↔ {b})', { a: A.mod.join('/'), b: B.mod.join('/') }) };
}
function wsSetSpk(C, v) { const w = wsOf(serOf(C)), list = w ? w.members : [serOf(C)], all = ampMetaAll();
  list.forEach(s => { const m = all[s] || {}; m.spk = v; all[s] = m; }); try { localStorage.setItem('fpe.ampMeta', JSON.stringify(all)); } catch (e) {} }
const knownSpk = () => [...new Set(Object.values(ampMetaAll()).map(m => m.spk).filter(Boolean))].sort();
function copyPresetInto(src, srcFd, tP, tFd, opt) { // copy a preset's contents into another preset of the same layout; the target keeps its slot ids
  tP.apptype = src.apptype;
  tP.channels.forEach(T => { const Sc = src.channels.find(c => +c.group === +T.group); if (!Sc) return;
    const ids = T.bq.filter(b => b.id).map(b => ({ id: b.id, title: b.title }));
    T.bq = clone(Sc.bq).map((b, i) => { const r = Object.assign({}, b); if (i < ids.length) { r.id = ids[i].id; r.title = ids[i].title; } else { delete r.id; delete r.title; } r.link = undefined; return r; });
    T.invert = Sc.invert; if (opt.gd) { T.gain = Sc.gain; T.delay = Sc.delay; } if (opt.names) T.name = Sc.name;
    if (Sc.fir && T.fir) { const key = T.fir.key, f = clone(Sc.fir); f.key = key;
      if (Sc.fir.src === 'file' && srcFd[Sc.fir.key]) tFd[key] = srcFd[Sc.fir.key].slice();
      if (Sc.fir.orig) { f.orig = Object.assign({}, Sc.fir.orig, { key: 'orig:' + tP.index + '/' + T.group }); if (srcFd[Sc.fir.orig.key]) tFd[f.orig.key] = srcFd[Sc.fir.orig.key].slice(); }
      T.fir = f; }
  });
  if (src.infir && tP.infir) { const key = tP.index + '/in#c' + Date.now().toString(36); tP.infir = Object.assign(clone(src.infir), { key }); if (srcFd[src.infir.key]) tFd[key] = srcFd[src.infir.key].slice(); }
  autoLink(tP);
}
function wsCopyOpen() { if (!S.model) return; const t = {}; WS.list.forEach(w => { t[w.id] = { on: false, idx: null }; });
  WS.dlg = { type: 'copy', src: S.pi, t, gd: true, names: true, up: false, self: true }; wsDlgRender(); }
function wsCopyHTML() {
  const D = WS.dlg, cur = WS.cur, pres = S.model.presets;
  const rows = WS.list.filter(w => w.members.length || (w === cur ? S.model : w.ctx && w.ctx.model)).map(w => {
    const c = wsCompat(cur, w), I = wsInfo(w), m = w === cur ? S.model : w.ctx && w.ctx.model, T = D.t[w.id];
    const idxs = m ? m.presets.map((p, i) => ({ i, l: p.index })) : [1, 2, 3].map(n => ({ i: n - 1, l: String(n) }));
    if (T.idx == null) T.idx = w === cur ? idxs.find(x => x.i !== D.src) ? idxs.find(x => x.i !== D.src).i : 0 : D.src;
    const same = w === cur && T.idx === D.src; if (same || !c.ok) T.on = false;
    return `<label class="mem ${c.ok ? '' : 'muted'}"><input type="checkbox" data-cpw="${w.id}" ${T.on && c.ok && !same ? 'checked' : ''} ${c.ok && !same ? '' : 'disabled'}>
      <b class="rl">${esc(I.roles.join('+') || '–')}</b><span>${esc(wsLabel(w))}${w === cur ? ` <small class="muted">(${_t('this one')})</small>` : ''}<br><small class="muted">${esc([I.spk.join('/'), I.mod.join('/')].filter(Boolean).join(' · ') || _t('no model set'))} – ${esc(c.why)}${m ? '' : ' · ' + _t("gets this speaker's layout for it")}</small></span>
      <span class="sp"></span>→ Preset <select data-cpi="${w.id}" ${c.ok ? '' : 'disabled'}>${idxs.map(x => `<option value="${x.i}" ${x.i === T.idx ? 'selected' : ''}>${esc(x.l)}</option>`).join('')}</select></label>`; }).join('');
  const n = Object.entries(D.t).filter(([id, T]) => T.on).length;
  return `<div class="dlg" role="dialog" aria-label="${_t('Copy preset')}">
    <div class="dh"><b>${_t('Copy preset')}</b><span class="sp"></span><button class="ghost" id="wdX" aria-label="${_t('Close')}">×</button></div>
    <label class="mem">${_t('Source:')} <b>${esc(wsLabel(cur))}</b> · Preset <select id="cpSrc">${pres.map((p, i) => `<option value="${i}" ${i === D.src ? 'selected' : ''}>${esc(p.index)}${p.apptype === '1' ? ' (FIR)' : ' (IIR)'}</option>`).join('')}</select></label>
    <h5>${_t('Targets')}</h5>${rows}
    <h5>${_t('Also copy')}</h5>
    <label class="cb"><input type="checkbox" id="cpGd" ${D.gd ? 'checked' : ''}> ${_t('Level and delay of the ways')}</label>
    <label class="cb"><input type="checkbox" id="cpNm" ${D.names ? 'checked' : ''}> ${_t('Channel names')}</label>
    <h5>${_t('Afterwards')}</h5>
    <label class="cb"><input type="checkbox" id="cpUp" ${D.up ? 'checked' : ''}> ${_t('write to the amps right away – all targets in parallel')}</label>
    ${D.up ? `<label class="cb"><input type="checkbox" id="cpSelf" ${D.self ? 'checked' : ''}> ${_t('the source too (preset {n} of {a}) if it differs', { n: esc(pres[D.src].index), a: esc(wsLabel(cur)) })}</label>` : ''}
    <p class="note">${_t('COPY_NOTE')}</p>
    <div class="db"><span class="sp"></span><button class="sm" id="wdNo">${_t('Cancel')}</button><button class="sm blue" id="cpGo" ${n ? '' : 'disabled'}>${D.up ? _t('Copy and send') : _t('Copy')}${n ? ` (${n})` : ''}</button></div></div>`;
}
async function wsCopySend(D) { // write the copied presets straight into all target amps
  const T = (D.jobsT || []).slice(); if (D.self) T.push({ w: WS.cur, idx: D.src, n: +S.model.presets[D.src].index });
  const jobs = [], notes = [];
  T.forEach(t => wsAmps(t.w).forEach(C => { if (wsStateAt(t.w, C, t.idx) === 'ok') return;
    if (C.st && C.st.preset === t.n) { notes.push(_t('{a} P{n} is running', { a: ampTag(C), n: t.n })); return; } jobs.push({ kind: 'preset', w: t.w, C, idx: t.idx, n: t.n, on: true }); }));
  const off = T.filter(t => !wsAmps(t.w).length).map(t => wsLabel(t.w));
  if (!jobs.length) { toast(_t('Copied. Nothing to send') + (notes.length ? ' – ' + notes.join(', ') : '') + (off.length ? ' · ' + _t('not connected:') + ' ' + off.join(', ') : ''), !!notes.length); return; }
  if (!confirm(_t('Copied. Write now, in parallel:') + '\n\n' + jobs.map(j => `${ampTag(j.C)} (${wsLabel(j.w)}) → ${_t('slot')} ${j.n}`).join('\n') + (notes.length ? '\n\n' + _t('Skipped:') + ' ' + notes.join(', ') : '') + (off.length ? '\n' + _t('Not connected:') + ' ' + off.join(', ') : '') + '\n\n' + _t('Only differences get written; the amps are muted meanwhile.'))) { toast(_t('Copied, not uploaded yet')); return; }
  WS.dlg = { type: 'sync', items: jobs.map((j, i) => Object.assign(j, { id: i, why: _t('copied') })), done: false }; wsDlgRender();
  await syncRun(WS.dlg.items); WS.dlg.done = true; wsDlgRender(); }
function wsCopyDo() {
  const D = WS.dlg, cur = WS.cur; wsStoreVals(cur, serOf(AMP)); wsSave();
  const src = clone(S.model.presets[D.src]), srcFd = Object.assign({}, S.firData), srcXml = buildXML(), srcName = S.fileName, done = [];
  for (const w of WS.list) { const T = D.t[w.id]; if (!T || !T.on || (w === cur && T.idx === D.src)) continue;
    if (w !== cur) wsLoad(w);
    try {
      if (!S.model) { loadXML(srcXml, srcName, true); S.firData = Object.assign(S.firData || {}, srcFd); }
      const tP = S.model.presets[T.idx]; if (!tP) continue;
      copyPresetInto(src, srcFd, tP, S.firData, D);
      if (D.gd) Object.keys(w.perAmp).forEach(s => { const v = w.perAmp[s]; if (v && v[T.idx]) tP.channels.forEach((ch, k) => { v[T.idx][k] = { gain: ch.gain, delay: ch.delay }; }); });
      const j = JSON.stringify(S.model); if (j !== S.committed) { S.undo.push(S.committed); S.redo = []; S.committed = j; }
      done.push(`${wsLabel(w)} P${tP.index}`); (D.jobsT = D.jobsT || []).push({ w, idx: T.idx, n: +tP.index });
    } finally { wsSave(); if (w !== cur) wsLoad(cur); }
  }
  WS.dlg = null; wsDlgRender(); wsShowEditor(); wsStripRender(); autosave();
  if (D.up && done.length) { wsCopySend(D); return; }
  toast(done.length ? _t('Preset {n} copied to: {a} – not uploaded yet', { n: S.model.presets[D.src].index, a: done.join(', ') }) : _t('Nothing copied'));
}
