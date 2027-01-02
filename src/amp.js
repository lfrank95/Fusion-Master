// ================= Amp (USB) – any number of Fusion amps =================
// Hypex Fusion = HID 345e:03e8, 64-byte reports without a report ID.
// Only commands on the read/write whitelists below are ever sent (see ampSendC).
const newAmp = () => ({ dev: null, busy: false, wait: null, poll: null, info: {}, st: null, peak: [0, 0], presets: {}, log: [], lim: null, dly: null });
const AMPS = []; // every connected Fusion
let AMP = newAmp(); // the one currently shown
const ampNames = () => { try { return JSON.parse(localStorage.getItem('fpe.ampNames') || '{}'); } catch (e) { return {}; } };
const ampNameOf = C => ampNames()[C.info.serial] || '';
// outputs per amp: way, label, driver – stored per serial number
const ampMetaAll = () => { try { return JSON.parse(localStorage.getItem('fpe.ampMeta') || '{}'); } catch (e) { return {}; } };
function ampMeta(C) { const m = ampMetaAll()[C.info.serial] || {}; m.out = m.out || [{}, {}, {}]; while (m.out.length < 3) m.out.push({}); m.out.forEach(o => { if (o.way === 'Voll') o.way = 'Full'; }); return m; }
function ampSetMeta(C, m) { const all = ampMetaAll(); all[C.info.serial] = m; try { localStorage.setItem('fpe.ampMeta', JSON.stringify(all)); } catch (e) {} }
const WAYS = ['Sub', 'LF', 'MF', 'HF', 'SHF', 'Full'];
const ampWayLabel = (C, k) => { const o = ampMeta(C).out[k] || {}; return [o.way, o.label].filter(Boolean).join(' · '); };
function outputsHTML(C) {
  const M = ampMeta(C), drv = (typeof DRV !== 'undefined' ? DRV.list : []).map(d => d.name);
  return `<table class="gt outs"><tr><th>${_t('Output')}</th><th>${_t('Way')}</th><th>${_t('Label')}</th><th>${_t('Driver')}</th></tr>
  ${[0, 1, 2].map(k => { const o = M.out[k] || {}; return `<tr><td>${k + 1}</td>
    <td><select data-ow="${k}"><option value="">–</option>${WAYS.map(w => `<option value="${w}" ${o.way === w ? 'selected' : ''}>${_t(w)}</option>`).join('')}</select></td>
    <td><input data-ol="${k}" value="${(o.label || '').replace(/"/g, '&quot;')}" placeholder="${_t(['Woofer', 'Midrange', 'Tweeter'][k])}"></td>
    <td><input data-od="${k}" list="drvNames" value="${(o.drv || '').replace(/"/g, '&quot;')}" placeholder="${drv.length ? _t('from the driver list or free text') : _t('e.g. Scan-Speak 26W')}"></td></tr>`; }).join('')}</table>
  <datalist id="drvNames">${drv.map(n => `<option value="${n.replace(/"/g, '&quot;')}">`).join('')}</datalist>
  <div class="bar"><button class="sm" id="outToEd" ${S.model ? '' : 'disabled'} title="${_t('Write the ways as channel names into every editor preset and assign the drivers to the ways in the “Drivers & directivity” tab')}">${_t('Copy names &amp; drivers to the editor')}</button></div>`;
}
function outputsToEditor(C) {
  const M = ampMeta(C); let n = 0;
  S.model.presets.forEach(p => p.channels.forEach(ch => { const o = M.out[+ch.group - 1]; if (o && o.way) { ch.name = o.way; n++; } }));
  if (typeof DRV !== 'undefined') M.out.forEach(o => { if (!o.drv || !o.way) return; const d = DRV.list.find(x => x.name === o.drv); if (d) { DRV.list.forEach(x => { if (x !== d && x.assign === o.way) x.assign = ''; }); d.assign = o.way; } });
  if (typeof drvSave === 'function') drvSave();
  commit(); renderAll(); toast(_t('{n} channel names applied', { n }) + (M.out.some(o => o.drv) ? ', ' + _t('drivers assigned') : ''));
}
function ampSetName(C, n) { const m = ampNames(); if (n) m[C.info.serial] = n; else delete m[C.info.serial]; try { localStorage.setItem('fpe.ampNames', JSON.stringify(m)); } catch (e) {} }
const AMP_READ = ['0601', '0602', '0603', '0604', '0308']; // + 65 xx (memory read)
const AMP_WRITE = ['0500', '6a01', '6601', '6400', '6401', '6402', '6404']; // status, global delay, limiter, flash writes
const ampHex = u => [...u].map(b => b.toString(16).padStart(2, '0')).join('');
const ampLvl = v => v > 0 ? 20 * Math.log10(v / 4096) : -72;
const q824 = (b, o) => new DataView(b.buffer, b.byteOffset).getInt32(o, true) / 16777216;
function ampCrc(d) { let c = 0xFFFF; for (const b of d) { c ^= b << 8; for (let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF; } return c; }

const ampSend = (...a) => ampSendC(AMP, ...a);
// a status packet that differs from the current state only in the three way-mute bits (byte 6, bits 0–2)
function ampMuteOnly(C, bytes) {
  if (!C.st || bytes.length !== 40 || bytes[0] !== 0x05 || bytes[1] !== 0x00) return false;
  const ref = statusPacketOf(C);
  for (let i = 0; i < 40; i++) if (i === 6 ? (bytes[6] & 0xF8) !== (ref[6] & 0xF8) : bytes[i] !== ref[i]) return false;
  return true;
}
// set the mute bits. bits: bit 0 = output 1 … bit 2 = output 3; mask: which bits to touch
async function ampSetMute(C, bits, mask = 7) {
  if (!C.dev || !C.st) return;
  C.muteWant = { bits, mask };
  if (C.wbusy || C.muteBusy) return; // already busy: the request is picked up afterwards
  C.muteBusy = true; C.busy = true;
  try {
    while (C.muteWant) { const w = C.muteWant; C.muteWant = null;
      const p = statusPacketOf(C), nb = (p[6] & ~w.mask) | (w.bits & w.mask);
      if (nb === p[6]) continue;
      p[6] = nb; await ampSendC(C, [...p], [0x05]);
      await new Promise(r => setTimeout(r, 150));
      let st = null; for (let i = 0; i < 4 && !st; i++) { try { st = await ampSendC(C, [0x06, 0x02], [0x05], 600); } catch (e) { await new Promise(r => setTimeout(r, 200)); } }
      if (st) ampStatusC(C, st);
      if (st && ((C.st.mute ^ nb) & w.mask)) toast(`${ampNameOf(C) || "Amp " + C.info.serial}: ${_t('mute not applied')}`, 1); }
  } catch (e) { toast(`${ampNameOf(C) || "Amp " + C.info.serial}: Mute – ${e.message}`, 1); }
  C.muteBusy = false; C.busy = false; C._sk = null; if (C === AMP) renderCtl(); ampListUpdate(); wsStripRender();
}

function ampSendC(C, bytes, expect, ms = 600) {
  const k = ampHex(bytes.slice(0, 2));
  const isW = AMP_WRITE.includes(k);
  if (!(AMP_READ.includes(k) || bytes[0] === 0x65 || (isW && (C.allowWrite || ampMuteOnly(C, bytes))))) return Promise.reject(new Error(_t('Blocked:') + ' ' + (isW ? _t('writing is not enabled') : _t('unknown command')) + ' (' + k + ')'));
  if (isW && C.log.length < 4000) C.log.push([Math.round(performance.now()), 'OUT', ampHex(bytes)]);
  const run = () => new Promise((res, rej) => {
    const buf = new Uint8Array(64); buf.set(bytes);
    const t = setTimeout(() => { C.wait = null; rej(new Error(_t('No answer to') + ' ' + k)); }, ms);
    C.wait = { expect, res: d => { clearTimeout(t); C.wait = null; res(d); } };
    C.dev.sendReport(0, buf).catch(e => { clearTimeout(t); C.wait = null; rej(e); });
  });
  const p = (C.q || Promise.resolve()).then(run, run); C.q = p.catch(() => {}); return p;
}
function ampOnReport(C, e) {
  const d = new Uint8Array(e.data.buffer, e.data.byteOffset, e.data.byteLength);
  if (C.log.length < 4000) C.log.push([Math.round(performance.now()), 'IN', ampHex(d)]);
  const w = C.wait; if (w && w.expect.every((b, i) => d[i] === b)) w.res(d.slice());
}
const ampRead = (...a) => ampReadC(AMP, ...a);
async function ampReadC(C, addr, bank, len = 32) { // memory read: 65 <len> <addr16 LE> <bank16 LE>, up to 3 tries if there's no answer
  let err; for (let t = 0; t < 3; t++) { try { const d = await ampSendC(C, [0x65, len, addr & 255, addr >> 8, bank & 255, bank >> 8], [0x65, len]); return d.slice(2, 2 + len); }
    catch (e) { err = e; if (e.message.startsWith(_t('Blocked:'))) break; C.retries = (C.retries || 0) + 1; await new Promise(r => setTimeout(r, 60)); } }
  throw err;
}
const ampStr = u => { let s = ''; for (const b of u) { if (!b || b === 0xff) break; s += String.fromCharCode(b); } return s; };

async function ampOpen(d) { // open the device and add it as its own amp context
  if (AMPS.some(x => x.dev === d)) return AMPS.find(x => x.dev === d);
  const C = newAmp(); C.dev = d;
  let step = 'open', i1, st, nm, model, serial; // step names end up in the error message, so a failed connect says where it stopped
  try {
    if (!d.opened) await d.open();
    d.addEventListener('inputreport', e => ampOnReport(C, e));
    step = 'info 06 01'; i1 = await ampSendC(C, [0x06, 0x01], [0x06]);
    step = 'status 06 02'; st = await ampSendC(C, [0x06, 0x02], [0x05]);
    step = 'limiter 06 03'; C.lim = await ampSendC(C, [0x06, 0x03], [0x66]);
    step = 'delay 06 04'; C.dly = await ampSendC(C, [0x06, 0x04], [0x6a]);
    step = 'FIR name 03 08'; nm = await ampSendC(C, [0x03, 0x08], [0x03]);
    step = 'model 0x0120'; model = ampStr(await ampReadC(C, 0x0120, 0)); step = 'serial 0x0100'; serial = ampStr(await ampReadC(C, 0x0100, 0));
  } catch (e) { e.step = step; throw e; }
  let dsp = ''; try { dsp = ampStr(await ampReadC(C, 0x0140, 0)); } catch (e) {} // DSP id: empty on stock Fusion amps, set on retrofitted ones (amp id then reads 'OEM …')
  const u16 = o => i1[o] | i1[o + 1] << 8;
  C.info = { raw: ampHex(i1.slice(0, 16)), model, serial, name: ampStr(nm.slice(2)), product: d.productName, dsp: dsp || d.productName || '',
    caps: { outs: i1[12], ins: i1[13], fw: `${i1[15]}.${String(i1[17]).padStart(2, '0')}`, inTaps: u16(50), taps: [u16(52), u16(54), u16(56)] } };
  ampStatusC(C, st);
  await ampCheckValid(C);
  Object.defineProperty(C, 'allowWrite', { get: () => true, set: () => {}, configurable: true }); // write protection removed on request: writes are always allowed
  AMPS.push(C); AMPS.sort((x, y) => x.info.serial.localeCompare(y.info.serial)); // stable order by serial number
  ampStartPoll(C); return C;
}
let CONN_ERR = []; // last failed connects, shown in the strip with a hint and a copy button for support
function connHint(e) { const m = `${e.name} ${e.msg}`;
  if (e.step === 'open' || /NotAllowed|InvalidState|Failed to open/i.test(m)) return _t('The amp is in use by another program or tab – close the Hypex Filter Design (and other Fusion Master tabs), then try again.');
  if (/No answer|Keine Antwort/.test(m)) return _t('The amp did not answer – unplug and replug the USB cable (or switch the amp off and on) and try again.');
  return _t('Please send the details below to the Fusion Master author.'); }
function connDetails() { return ['Fusion Master ' + (typeof FPE_VER !== 'undefined' ? FPE_VER : '') + ' · ' + navigator.userAgent, ...CONN_ERR.map(x => `${x.dev} | step: ${x.step} | ${x.name}: ${x.msg}`), ...AMPS.map(C => `ok: ${C.info.model} / ${C.info.dsp} · ${JSON.stringify(C.info.caps || {})} · raw ${C.info.raw}`)].join('\n'); }
async function ampConnect(pick) { // pick: open the browser's device picker for another amp
  if (!('hid' in navigator)) { toast(_t('WebHID is missing – please use Chrome or Edge'), 1); return; }
  try {
    let list = (await navigator.hid.getDevices()).filter(d => d.vendorId === 0x345e && !AMPS.some(x => x.dev === d));
    if (pick || !list.length && !AMPS.length) list = list.concat((await navigator.hid.requestDevice({ filters: [{ vendorId: 0x345e }] })).filter(d => !AMPS.some(x => x.dev === d)));
    let last = null, first = null;
    CONN_ERR = [];
    for (const d of list) { try { last = await ampOpen(d); first = first || last; } catch (e) { const x = { dev: d.productName || 'Fusion', step: e.step || '', name: e.name || '', msg: e.message }; x.hint = connHint(x); CONN_ERR.push(x); toast(`USB (${x.dev}${x.step ? ', ' + x.step : ''}): ${e.message} – ${x.hint}`, 1); try { if (d.opened) await d.close(); } catch (y) {} } }
    if (pick && last) AMP = last; else if (!AMP.dev && AMPS.length) AMP = AMPS[0];
    if (last) toast(`${_t('Connected:')} ${AMPS.map(x => ampNameOf(x) || x.info.serial).join(', ')}`);
    else if (pick) toast(_t('No further Fusion selected'));
    renderAmp(); wsSync();
  } catch (e) { toast('USB: ' + e.message, 1); renderAmp(); }
}
async function ampDisconnect(C = AMP) { C.allowWrite = false; ampStopPoll(C); if (C.dev) { try { await C.dev.close(); } catch (e) {} }
  const i = AMPS.indexOf(C); if (i >= 0) AMPS.splice(i, 1); if (C === AMP) AMP = AMPS[0] || newAmp(); renderAmp(); wsSync(); }
const ampStatus = d => ampStatusC(AMP, d);
function ampStatusC(C, d) {
  const dv = new DataView(d.buffer, d.byteOffset);
  C.st = { preset: d[2], vol: dv.getInt16(3, true) / 100, volNow: dv.getInt16(52, true) / 100, inV: dv.getUint16(46, true), outV: dv.getUint16(48, true), sig: d[51], t1: d[55], t2: d[56], mute: d[6], off: [15, 17, 19].map(o => dv.getInt16(o, true) / 100), volStart: dv.getInt16(21, true) / 100, raw: d };
  const a = C.peak, now = performance.now(); [C.st.inV, C.st.outV].forEach((v, i) => { const db = ampLvl(v); if (!a[i] || db >= a[i].db || now - a[i].t > 1500) a[i] = { db, t: now }; });
}
function ampStatusChanged(C) { ampMuteTrack(C); const k = ampHex(C.st.raw.slice(0, 40)); if (k !== C._sk) { C._sk = k; if (typeof limOnStatus === 'function') limOnStatus(C); if (C === AMP) renderCtl(); ampListUpdate(); wsStripRender(); if (C === AMP && S.model && DRV.tab !== 'a') draw(); } }
function ampStartPoll(C = AMP) { ampStopPoll(C); const tick = async () => { if (!C.dev || C.busy || C.q_pending) return; C.q_pending = true; try { const r = await ampSendC(C, [0x06, 0x02], [0x05], 400); if (!C.busy) { ampStatusC(C, r); if (C === AMP) ampMeters(); ampListMeters(C); ampStatusChanged(C); } } catch (e) {} C.q_pending = false; }; C.poll = setInterval(tick, 80); }
function ampStopPoll(C = AMP) { clearInterval(C.poll); C.poll = null; }
// preset n: biquad pages at 0x10*(n+1) + 2*(way-1), checksum records from 0x0404 + 0x40*(n-1) + 4*(way-1)
async function ampReadOne(C, n, prog) { // read one preset: biquads, delays, checksums, FIRs
  const P = { ch: [] };
      for (let k = 0; k < 3; k++) {
        const pg = 0x10 * (n + 1) + 2 * k; let d = new Uint8Array(320);
        for (let o = 0; o < 320; o += 32) d.set(await ampReadC(C, ((pg + (o >> 8)) << 8) | (o & 255), 0x0102), o);
        const rec = await ampReadC(C, 0x0404 + 0x40 * (n - 1) + 4 * k, 0, 4);
        const dv = new DataView(d.buffer), bq = [];
        for (let i = 0; i < 15; i++) { const o = 4 + i * 20; bq.push({ b2: q824(d, o), b1: q824(d, o + 4), b0: q824(d, o + 8), a2: q824(d, o + 12), a1: q824(d, o + 16) }); }
        const crc = ampCrc(d.slice(0, 304)), stored = rec[0] | rec[1] << 8;
        const blank = d.slice(4, 304).every(b => b === 0) || d.slice(4, 304).every(b => b === 0xff);
        P.ch.push({ delay: dv.getInt32(0, true), bq, crc, stored, valid: rec[3] === 0x63, ok: rec[3] === 0x63 && crc === stored, blank });
      }
      const firMode = !!(C.st && (C.st.raw[31] >> (n - 1) & 1));
      for (let k = 0; k < 3; k++) { if (!firMode) { P.ch[k].fir = null; continue; } // FIR: record 0x0424 + 0x40·(n−1) + 4·k, data from 0x010000 + 0x6000·(n−1) + 0x2000·k, stored time-reversed
        const rec = await ampReadC(C, 0x0424 + 0x40 * (n - 1) + 4 * k, 0, 4); if (rec[3] !== 0x63) { P.ch[k].fir = null; continue; }
        const A = 0x010000 + 0x6000 * (n - 1) + 0x2000 * k, d = new Uint8Array(6016);
        for (let o = 0; o < 6016; o += 32) { const a = A + o; d.set(await ampReadC(C, a & 0xffff, (a >> 16) | 0x0100), o); }
        const raw = d.slice(0, 6000), crc = ampCrc(raw), stored = rec[0] | rec[1] << 8, c = [];
        for (let i = 1499; i >= 0; i--) c.push(q824(raw, i * 4));
        const nb = await ampReadC(C, 0x0220 + 0x80 * (n - 1) + 0x20 * k, 0, 32); let fname = ''; for (const x of nb) { if (!x || x === 0xff) break; fname += String.fromCharCode(x); }
        P.ch[k].fir = { c, crc, stored, ok: crc === stored, name: fname };
      }
      try { const h = await upRead(C, META_ADDR(n), true, 32); if (h[0] === 0x46 && h[1] === 0x50 && h[2] === 0x45 && h[3] === 0x31) { const L = h[4] | h[5] << 8; P.fpe = await fpeReadExt(C, n, fpeMetaParse(L + 8 <= 32 ? h : await upRead(C, META_ADDR(n), true, L + 8)));
        if (P.fpe && P.fpe.spk && !ampMeta(C).spk) { const m = ampMeta(C); m.spk = P.fpe.spk; ampSetMeta(C, m); }
        if (P.fpe) { fpeOutAdopt(C, P.fpe); fpeInstAdopt(C, P.fpe); } } } catch (e) {} // adopt the speaker model from the amp if none is set here yet
      try { const r = await ampReadC(C, INFIR_REC(n), 0, 4), f = C.st ? C.st.raw[27 + n] : 0;
        if (!firMode && r[3] === 0x63 && (f & 0x80)) { const nb = await ampReadC(C, INFIR_NAME(n), 0, 32); let nm = ''; for (const x of nb) { if (!x || x === 0xff) break; nm += String.fromCharCode(x); }
          const raw = await upRead(C, FIR_ADDR(n, 0), true, 18000), crc = ampCrc(raw), c = []; for (let i = 4499; i >= 0; i--) c.push(q824(raw, i * 4));
          P.inFir = { c, crc, stored: r[0] | r[1] << 8, ok: crc === (r[0] | r[1] << 8), name: nm, on: !!(f & 0x08) }; } } catch (e) {}
      C.presets[n] = P;
  return P;
}
// ---------- Memory probe (read-only): what's in the last sector of each slot? ----------
const PROBE = { res: null, busy: false, msg: '' };
async function ampProbe(C) {
  if (PROBE.busy || !C.dev) return; PROBE.busy = true; PROBE.res = []; C.busy = true; renderProbe();
  try { for (const n of [1, 2, 3]) {
      const base = 0x010000 + 0x6000 * (n - 1), b = new Uint8Array(4096);
      for (let o = 0; o < 4096; o += 256) { PROBE.msg = _t('Slot {n}: reading {a}/16 …', { n, a: o / 256 + 1 }); renderProbe(); b.set(await upRead(C, base + 0x5000 + o, true, 256), o); }
      const f = C.st ? C.st.raw[27 + n] : 0, firMode = !!(C.st && (C.st.raw[31] >> (n - 1) & 1)), inFir = !!(f & 0x80);
      const recs = []; for (let k = 0; k < 3; k++) { const r = await ampReadC(C, FIR_REC(n, k), 0, 4); recs.push({ ok: r[3] === 0x63, crc: r[0] | r[1] << 8 }); }
      const front = b.slice(0, 2048), back = b.slice(2048), nf = front.filter(x => x !== 0xff).length, nb = back.filter(x => x !== 0xff).length;
      const meta = await fpeReadExt(C, n, fpeMetaParse(back)), bind = meta && meta.ways ? meta.ways.map((w, k) => w ? (recs[k].ok && recs[k].crc === w.crc && firMode) : null) : null;
      PROBE.res.push({ n, raw: b, firMode, inFir, inOn: !!(f & 0x08), nf, nb, meta, bind, magic: back[0] === 0x46 && back[1] === 0x50 && back[2] === 0x45 }); }
  } catch (e) { PROBE.msg = _t('Error:') + ' ' + e.message; }
  PROBE.busy = false; C.busy = false; if (PROBE.res.length === 3) PROBE.msg = _t('read at') + ' ' + new Date().toLocaleTimeString(); renderProbe(); renderAmp();
}
function renderProbe() {
  const el = $('#ampProbe'); if (!el) return; const c = AMP.dev;
  const mode = r => r.firMode ? 'FIR 3×1500' : r.inFir ? `IIR + ${_t('input FIR')} 4500${r.inOn ? '' : ' (' + _t('off') + ')'}` : 'IIR';
  const front = r => r.nf === 0 ? `<span class="muted">${_t('empty (FF)')}</span>` : r.firMode ? `${r.nf} B · ${_t('way 3 taps')} <span class="muted">(${_t('belong there')})</span>` : `<b>${_t('{n} B of old data', { n: r.nf })}</b> <span class="muted">– ${_t('unused in this mode')}</span>`;
  const back = r => { if (r.meta) { const m = r.meta, w = (m.ways || []).map((x, k) => x ? `${esc(x.n || _t('Way') + ' ' + (k + 1))}: ${x.sp.lin.length} ${_t('filters')}${x.sp.peq && x.sp.peq.length ? ' + ' + x.sp.peq.length + ' ' + _t('phase EQ') : ''}${x.win ? ' · ' + esc(x.win.name || x.win.meth) + (x.win.taper != null ? ' ' + x.win.taper : '') + (x.win.beta != null ? ' β ' + x.win.beta : '') : ''} ${r.bind[k] ? `<span class="ok">✓ ${_t('matches')}</span>` : `<span class="warn">${_t('outdated')}</span>`}` : '').filter(Boolean).join(' · ');
      return `<span class="ok">${_t('FPE data')} ${esc(m.ver || 'v' + m.v)}</span>${m.spk ? ' · ' + _t('Model') + ' <b>' + esc(m.spk) + '</b>' : ''}${m.pid ? ' · ' + _t('project') + ' ' + esc(m.pid) + (m.rev ? ' ' + _t('rev.') + ' ' + m.rev : '') : ''}${m.g && m.g.m && m.g.m.length > 1 ? ' · ' + _t('group') + ' ' + esc((m.g.n ? m.g.n + ': ' : '') + m.g.m.map(x => x.r || x.n || '…' + String(x.s).slice(-4)).join(' + ')) : ''}${m.t ? ' · ' + esc(new Date(m.t).toLocaleString()) : ''}${m.cfg ? ' · ' + esc(m.cfg) : ''}${m.amp ? ' · ' + esc([m.amp.r, m.amp.n].filter(Boolean).join(' ') || m.amp.s) : ''}<br><small>${w}</small>`; }
    if (r.magic) return `<span class="warn">${_t('FPE tag, but wrong checksum')}</span>`;
    const st = probeStats(r.raw.slice(2048)); return r.nb === 0 ? `<span class="muted">${_t('empty (FF)')}</span>` : st.z === 2048 ? `<b>${_t('2048 B of zeros')}</b>` : `<b>${_t('{n} B of unknown data', { n: r.nb })}</b> <small class="muted">(${st.z} × 00, ${st.other} ${_t('other')})</small>`; };
  el.innerHTML = `<p class="muted">${_t('Reads the last sector (4 KB) of each slot’s FIR area. Writes nothing. Front half: in 3×1500 mode the end of the way-3 taps, otherwise free. Back half: the FPE area.')}</p>
    <div class="bar"><button class="sm" id="probeGo" ${!c || PROBE.busy || AMP.busy ? 'disabled' : ''}>${_t('Check memory (read-only)')}</button><span class="muted">${esc(PROBE.msg)}</span></div>
    ${PROBE.res && PROBE.res.length ? `<table class="bq probe"><thead><tr><th>${_t('Slot')}</th><th>${_t('Mode')}</th><th>${_t('2 KB front')}</th><th>${_t('2 KB back (FPE area)')}</th><th></th></tr></thead><tbody>${PROBE.res.map(r => `<tr><td>${r.n}${AMP.st && AMP.st.preset === r.n ? ' ▶' : ''}</td><td>${mode(r)}</td><td>${front(r)}</td><td>${back(r)}</td><td><button class="sm ghost" data-pv="${r.n}">${PROBE.view === r.n ? _t('close') : _t('view')}</button></td></tr>${PROBE.view === r.n ? `<tr><td colspan="5">${probeDetail(r)}</td></tr>` : ''}`).join('')}</tbody></table>
    <div class="bar"><button class="sm" id="probeDl">${_t('Save raw data (.bin)')}</button><span class="muted">${_t('for analysis, 12 KB')}</span></div>` : ''}`;
  const b = $('#probeGo'); if (b) b.onclick = () => ampProbe(AMP);
  el.querySelectorAll('[data-pv]').forEach(x => x.onclick = () => { PROBE.view = PROBE.view === +x.dataset.pv ? null : +x.dataset.pv; renderProbe(); });
  const d = $('#probeDl'); if (d) d.onclick = probeDownload;
}
function probeStats(u) { let ff = 0, z = 0; for (const x of u) { if (x === 0xff) ff++; else if (x === 0) z++; } return { ff, z, other: u.length - ff - z }; }
function probeHex(u, base, len) { let out = ''; for (let o = 0; o < Math.min(len, u.length); o += 16) { const row = [...u.slice(o, o + 16)];
  out += (base + o).toString(16).padStart(6, '0') + '  ' + row.map(x => x.toString(16).padStart(2, '0')).join(' ') + '  ' + row.map(x => x >= 32 && x < 127 ? String.fromCharCode(x) : '.').join('') + '\n'; } return out; }
function probeTaps(u) { const dv = new DataView(u.buffer, u.byteOffset, u.byteLength), t = []; for (let i = 0; i + 4 <= u.length; i += 4) t.push(dv.getInt32(i, true) / 16777216);
  const nz = t.filter(v => v !== 0 && v !== -1 / 16777216), mx = Math.max(0, ...t.map(Math.abs)); let lastNz = -1; t.forEach((v, i) => { if (v !== 0 && v !== -1 / 16777216) lastNz = i; });
  return { n: t.length, nz: nz.length, mx, lastNz }; }
function probeDetail(r) {
  const f = r.raw.slice(0, 2048), bk = r.raw.slice(2048), sf = probeStats(f), sb = probeStats(bk), tf = probeTaps(f), tb = probeTaps(bk);
  const line = (nm, s, t) => `<tr><td>${nm}</td><td class="mono">${s.ff}</td><td class="mono">${s.z}</td><td class="mono">${s.other}</td><td class="mono">${_t('{a} of {b} ≠ 0', { a: t.nz, b: t.n })} · max |${t.mx.toExponential(2)}| · ${_t('last ≠ 0 at')} ${t.lastNz < 0 ? '–' : '#' + t.lastNz}</td></tr>`;
  const base = 0x010000 + 0x6000 * (r.n - 1) + 0x5000;
  return `<div class="pdet"><table class="bq"><thead><tr><th>${_t('Slot')} ${r.n}</th><th>FF</th><th>00</th><th>${_t('other')}</th><th>${_t('read as Q8.24 values')}</th></tr></thead><tbody>${line(_t('2 KB front'), sf, tf)}${line(_t('2 KB back'), sb, tb)}</tbody></table>
    <pre class="hex">${esc(probeHex(bk, base + 2048, 256))}…\n${esc(probeHex(bk.slice(bk.length - 64), base + 4096 - 64, 64))}</pre></div>`;
}
function probeDownload() { if (!PROBE.res || !PROBE.res.length) return;
  const cnt = (+(store.get('probeCnt', 0)) || 0) + 1; store.set('probeCnt', cnt);
  const all = new Uint8Array(PROBE.res.length * 4096); PROBE.res.forEach((r, i) => all.set(r.raw, i * 4096));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([all], { type: 'application/octet-stream' }));
  a.download = `fusion-master-memory-${(AMP.info.serial || 'amp').slice(-4)}_${String(cnt).padStart(3, '0')}.bin`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast(_t('Saved: 4 KB per slot from 0x015000/0x01B000/0x021000 (last sector of the FIR area)')); }
async function ampReadPresets(only) { const C = AMP;
  if (!C.dev) return; C.busy = true; renderAmp(_t('Reading presets …'));
  try { for (const n of only ? [only] : [1, 2, 3]) await ampReadOne(C, n); toast(only ? _t('Preset {n} read', { n: only }) : _t('Presets read')); }
  catch (e) { toast(_t('Read:') + ' ' + e.message, 1); }
  C.busy = false; renderAmp();
}
function ampCompare(n) { // compare with the loaded config: delay in samples and biquad coefficients
  const P = AMP.presets[n]; if (!P || !S.model) return null;
  const p = S.model.presets.find(x => +x.index === n); if (!p) return null;
  try { writeDoc(); } catch (e) { return null; }
  const R = S.refs[p.index]; const val = (o, k) => { const e = [...o.children].find(c => c.tagName === k); return e ? num(e.getAttribute('value')) : NaN; };
  const out = {};
  p.channels.forEach(ch => { const A = P.ch[+ch.group - 1]; if (!A) return;
    const r = R.ch[ch.group]; let err = 0;
    r.bqs.forEach((o, i) => { const en = o.getAttribute('enabled') === 'true', a = A.bq[i];
      let c = en ? { b2: val(o, 'b2'), b1: val(o, 'b1'), b0: val(o, 'b0'), a2: val(o, 'a2'), a1: val(o, 'a1') } : { b2: 0, b1: 0, b0: 1, a2: 0, a1: 0 };
      if (!en && i === 0) c.b0 = Math.pow(10, ch.gain / 20);
      ['b2', 'b1', 'b0', 'a2', 'a1'].forEach(key => { if (isFinite(c[key])) err = Math.max(err, Math.abs(c[key] - a[key])); }); });
    let ferr = null; const fc = typeof firCoefs === 'function' ? firCoefs(p, ch) : null;
    if (fc && A.fir && fc.c && fc.c.length) { ferr = 0; for (let i = 0; i < 1500; i++) ferr = Math.max(ferr, Math.abs((fc.c[i] || 0) - A.fir.c[i])); }
    out[ch.group] = { name: ch.name, smpCfg: Math.round(ch.delay * S.fs / 1e6), err, ferr }; });
  return out;
}
function ampSaveDump() {
  const o = { info: AMP.info, status: AMP.st && ampHex(AMP.st.raw), limiter: AMP.lim && ampHex(AMP.lim), delays: AMP.dly && ampHex(AMP.dly), presets: AMP.presets, log: AMP.log.slice(-500) };
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(o, null, 1)], { type: 'application/json' }));
  AMP.dumpN = (AMP.dumpN || 0) + 1; a.download = `fusion-dump_${String(AMP.dumpN).padStart(3, '0')}.json`; a.click();
}

// ---- Level meters with studio-meter ballistics ----
// instant attack, smooth decay (≈ 20 dB/s), peak hold for 1.5 s, then a slow fall.
const MET = { lo: -72, rel: 20, pkHold: 1500, pkFall: 12 };
const metPos = db => Math.pow(Math.max(0, Math.min(1, (db - MET.lo) / -MET.lo)), 1.6) * 100; // more resolution near the top
const METER_TICKS = [-60, -40, -30, -20, -12, -6, -3, 0];
function metTarget(C) { if (!C.st) return; C.mt = C.mt || [{ v: MET.lo, pk: MET.lo, pt: 0 }, { v: MET.lo, pk: MET.lo, pt: 0 }];
  [C.st.inV, C.st.outV].forEach((v, i) => { C.mt[i].target = ampLvl(v); }); }
function metStep(C, dt, now) { if (!C.mt) return;
  C.mt.forEach(m => { const t = m.target == null ? MET.lo : m.target;
    m.v = t >= m.v ? m.v + (t - m.v) * Math.min(1, dt * 60) : Math.max(t, m.v - MET.rel * dt);   // fast up, slow down
    if (m.v >= m.pk) { m.pk = m.v; m.pt = now; } else if (now - m.pt > MET.pkHold) m.pk = Math.max(m.v, m.pk - MET.pkFall * dt); }); }
function metEl(el, m) { if (!el || !m) return;
  el.querySelector('i').style.clipPath = `inset(0 ${100 - metPos(m.v)}% 0 0)`; el.querySelector('b').style.left = `calc(${metPos(m.pk)}% - 1px)`;
  const txt = m.pk <= MET.lo + 0.5 ? '−∞' : (m.pk > 0 ? '+' : '') + m.pk.toFixed(1); const em = el.querySelector('em'); if (em.textContent !== txt) em.textContent = txt;
  el.classList.toggle('hot', m.pk > -3); el.classList.toggle('clip', m.pk > -0.5); }
function metDraw() {
  const C = AMP;
  if (C.mt) [['In', 0], ['Out', 1]].forEach(([n, i]) => metEl(document.getElementById('am' + n), C.mt[i]));
  AMPS.forEach((A, i) => { if (A.mt) metEl(document.querySelector(`[data-sm="${i}"]`), A.mt[1]); }); // strip: output meter per amp
  AMPS.forEach((A, i) => { if (!A.mt) return; [0, 1].forEach(k => { const e = document.querySelector(`[data-al="${i}:${k}"]`); if (e) e.style.clipPath = `inset(0 ${100 - metPos(A.mt[k].v)}% 0 0)`; }); });
}
let metLast = 0;
function metLoop(now) { const dt = Math.min(0.1, (now - (metLast || now)) / 1000); metLast = now; AMPS.forEach(C => metStep(C, dt, now)); metDraw(); requestAnimationFrame(metLoop); }
requestAnimationFrame(metLoop);
function meterHTML(n, label) { return `<div class="amet" id="am${n}"><span>${label}</span><div><i></i><b></b>${METER_TICKS.map(t => `<s style="left:${metPos(t)}%"></s>`).join('')}</div><em>−∞</em></div>`; }
function meterScale() { return `<div class="amscale"><span></span><div>${METER_TICKS.map(t => `<s style="left:${metPos(t)}%">${t}</s>`).join('')}</div><span>dBFS</span></div>`; }
function ampMeters() {
  const s = AMP.st; if (!s) return; metTarget(AMP);
  const t = $('#amStat'); if (t) t.innerHTML = `Preset <b>${s.preset}</b> · ${_t('master volume')} <b>${show(s.vol, 1)} dB</b>${Math.abs(s.volNow - s.vol) > 0.01 ? ` (${_t('now')} ${show(s.volNow, 1)})` : ''} · Mute ${s.mute ? ['LF', 'MF', 'HF'].filter((n, i) => s.mute >> i & 1).join('+') : _t('off')} · Start ${show(s.volStart, 1)} dB · ${_t('preset offsets')} ${s.off.map(x => show(x, 1)).join(' / ')} dB · ${s.sig ? _t('active') : _t('standby/no signal')} · ${_t('temperature?')} ${s.t1}/${s.t2}`;
}
function renderAmp(msg) {
  const el = $('#ampBody'); if (!el) return; const c = !!AMP.dev;
  $('#ampConn').textContent = AMPS.length ? _t('Add another Fusion') : _t('Connect Fusion'); $('#ampDisc').hidden = !c;
  renderAmpList(); wsStripRender();
  $('#ampRead').disabled = !c || AMP.busy; $('#ampDump').disabled = !c; $('#ampActImp').disabled = !c || AMP.busy; updEdAmpBtn();
  if (!c) { el.innerHTML = `<p class="muted">${'hid' in navigator ? _t('Plug the Fusion in via USB, close HFD (otherwise both talk at once) and click “Connect Fusion”.') : _t("This browser doesn't support WebHID. Please use Chrome or Edge.")}</p><p class="muted">${_t('Several Fusion amps at once: pick each one once via “Add another Fusion”. After that the tool finds them on its own at the next start. Names are stored per serial number.')}</p>`; return; }
  const I = AMP.info, L = AMP.lim, D = AMP.dly;
  const lim = L ? `<table class="gt"><tr><th></th><th>${_t('Way')} 1</th><th>${_t('Way')} 2</th><th>${_t('Way')} 3</th></tr>
    <tr><td>${_t('Impedance')}</td>${[56, 57, 58].map(o => `<td>${show(L[o] / 10, 1)} Ω</td>`).join('')}</tr>
    <tr><td>${_t('Power')}</td>${[59, 60, 61].map(o => `<td>${show(L[o] * 5, 1)} W</td>`).join('')}</tr>
    <tr><td>${_t('Threshold')}</td>${[20, 24, 28].map((o, k) => { const v = q824(L, o) / (k < 2 ? 0.189074 : 0.270094), P = v * v / (L[56 + k] / 10); return `<td><span class="mono">${show(q824(L, o), 4)}</span> <span class="muted">≙ ${show(v, 1)} V · ${show(P, 0)} W</span></td>`; }).join('')}</tr>
    <tr><td>${_t('Attack')}</td>${limDecode(L).map(w => `<td>${show(w.at, 1)} ms</td>`).join('')}</tr>
    <tr><td>${_t('Release')}</td>${limDecode(L).map(w => `<td>${show(w.rel, 1)} ms</td>`).join('')}</tr>
    <tr><td>Soft Clip</td><td colspan="3">${AMP.st && AMP.st.raw[9] & 0x10 ? _t('on') : _t('off')}</td></tr></table>
    <p class="muted">${_t('Set it in the editor: channel → “Limiter” tab.')}</p>` : '–';
  const dly = D ? [1, 2, 3].map(n => { const o = 4 + 12 * (n - 1), v = [4, 6, 8].map(j => D[o + j] | D[o + j + 1] << 8); const g = D[o] | D[o + 1] << 8; return `P${n}: global ${g} smp = ${show(g * 1e6 / 93750 / 1000, 3)} ms · ${_t('ways')} ${v.map(x => `${x} smp = ${show(x * 1e6 / 93750 / 1000, 3)} ms`).join(' · ')}`; }).join('<br>') : '–';
  let pr = '';
  if (Object.keys(AMP.presets).length) pr = [1, 2, 3].map(n => { const P = AMP.presets[n]; if (!P) return ''; const cmp = ampCompare(n);
    const filled = P.ch.some(a => a.valid || !a.blank);
    return `<tr><th colspan="5">Preset ${n}${cmp ? ' · ' + _t('compared with the loaded config') : S.model ? ' · ' + _t('not in the config') : ''}${filled && S.model ? ` <button class="sm" data-aimp="${n}" title="${_t('Take filters, gains, delays and FIR from the amp into editor preset {n}', { n })}">→ ${_t('to the editor')}</button>` : ''}</th></tr>` + P.ch.map((a, k) => { const m = cmp && cmp[k + 1];
      if (!a.valid && (a.blank || a.blank === undefined)) return `<tr><td>${ampWayLabel(AMP, k) || _t('Way') + ' ' + (k + 1)}</td><td colspan="3" class="muted">${_t('empty')}</td></tr>`;
      const V = ampChannelView(a), bad = V.filters.some(d => d.err > 1e-5);
      const det = `Gain <b>${V.gain >= 0 ? '+' : ''}${show(V.gain, 1)} dB</b>${V.invert ? ` · <b>${_t('polarity inverted')}</b>` : ''} · ${V.filters.length ? V.filters.map(ampFiltText).join(' · ') : `<span class="muted">${_t('no filters')}</span>`}${bad ? ` <span class="bad">(${_t('decoding inexact')})</span>` : ''}${a.fir ? ` · <b>FIR</b> ${a.fir.ok ? `<span class="ok">${_t('checksum ok')}</span>` : `<span class="bad">${_t('FIR checksum wrong')}</span>`}${m && m.ferr != null ? (m.ferr < 1e-6 ? ' <span class="ok">= Config</span>' : ` <span class="bad">${_t('differs')} (Δ ${show(m.ferr, 5)})</span>`) : ''}${(() => { const s = AMP.st && AMP.st.raw; if (!s) return ''; const f = s[27 + n]; return (f >> (k + 4) & 1) ? (f >> k & 1 ? ' · ' + _t('on') : ` · <b>${_t('switched off')}</b>`) : ''; })()}` : ''}`;
      return `<tr><td rowspan="2">${ampWayLabel(AMP, k) || _t('Way') + ' ' + (k + 1)}${m && m.name !== ampMeta(AMP).out[k].way ? ' <span class="muted">(Config: ' + m.name + ')</span>' : ''}</td><td colspan="3">${det}</td></tr><tr class="amps"><td>${a.delay} smp (${show(a.delay * 1e6 / 93750 / 1000, 3)} ms)${m ? (m.smpCfg === a.delay ? ' <span class="ok">= Config</span>' : ` <span class="bad">Config ${m.smpCfg}</span>`) : ''}</td>
      <td>${a.ok ? `<span class="ok">${_t('checksum ok')}</span>` : !a.valid ? `<span class="bad">${_t('data present (CRC {c}), but the valid record is missing', { c: a.crc.toString(16) })}</span>` : `<span class="bad">CRC ${a.crc.toString(16)} ≠ ${a.stored.toString(16)}</span>`}</td>
      <td>${m ? (m.err < 1e-6 ? `<span class="ok">Biquads = Config</span> (max Δ ${m.err.toExponential(1)})` : `<span class="bad">${_t('biquads differ')}</span> (max Δ ${show(m.err, 4)})`) : ''}</td></tr>`; }).join(''); }).join('');
  el.innerHTML = `${msg ? `<p class="muted">${msg}</p>` : ''}
  <div class="ampg">
    <div><h4>${_t('Device')}</h4><table class="gt"><tr><td>${_t('Name')}</td><td><input id="ampName" value="${(ampNameOf(AMP) || '').replace(/"/g, '&quot;')}" placeholder="${_t('e.g. SR310C left')}" style="width:200px;text-align:left"></td></tr><tr><td>${_t('Model')}</td><td>${I.model || I.product}</td></tr><tr><td>${_t('Serial number')}</td><td class="mono">${I.serial}</td></tr><tr><td>${_t('DSP name')}</td><td>${I.name}</td></tr><tr><td>${_t('Info (raw)')}</td><td class="mono" style="font-size:11px">${I.raw}</td></tr></table>
      <h4>${_t('Outputs')}</h4>${outputsHTML(AMP)}</div>
    <div><h4>${_t('Levels')}</h4>${meterHTML('In', 'In')}${meterHTML('Out', 'Out')}${meterScale()}<p id="amStat" class="muted"></p></div>
  </div>
  <h4>${_t('Control')}</h4><div id="ampCtl"></div>
  <h4>${_t('Limiter (device settings)')}</h4>${lim}
  <h4>Delays</h4><p class="mono" style="font-size:12px">${dly}</p>
  <h4>${_t('Upload preset')}</h4><div id="ampUp"></div><h4>${_t('Memory probe')}</h4><div id="ampProbe"></div>
  <h4>${_t('Presets in the amp')}</h4>${pr ? `<table class="gt">${pr}</table>` : `<p class="muted">${_t('“Read presets” reads delays, biquads and checksums of all three presets (takes a few seconds). With a config loaded, they are compared.')}</p>`}`;
  ampMeters(); bindCtl(); renderCtl(); renderUpload(); renderProbe();
  $$('[data-aimp]').forEach(b => b.onclick = () => ampImport(AMP, +b.dataset.aimp));
  const ob = $('.outs'); if (ob) ob.onchange = e => { const t = e.target, M = ampMeta(AMP), k = +(t.dataset.ow ?? t.dataset.ol ?? t.dataset.od);
    if (isNaN(k)) return; const o = M.out[k]; if (t.dataset.ow != null) o.way = t.value; if (t.dataset.ol != null) o.label = t.value.trim(); if (t.dataset.od != null) o.drv = t.value.trim();
    ampSetMeta(AMP, M); renderAmpList(); toast(`${_t('Output {n}', { n: k + 1 })}: ${ampWayLabel(AMP, k) || '–'}${o.drv ? ' · ' + o.drv : ''}`); };
  const oe = $('#outToEd'); if (oe) oe.onclick = () => outputsToEditor(AMP);
  const ni = $('#ampName'); if (ni) ni.onchange = () => { ampSetName(AMP, ni.value.trim()); renderAmpList(); toast(ni.value.trim() ? `${_t('Name saved:')} ${ni.value.trim()}` : _t('Name removed')); };
}
function renderAmpList() {
  const el = $('#ampList'); if (!el) return;
  el.hidden = !AMPS.length;
  el.innerHTML = AMPS.map((C, i) => `<button class="ampcard ${C === AMP ? 'on' : ''}" data-ai="${i}"><b>${ampNameOf(C) || _t('unnamed')}</b><small class="mono">${C.info.serial}</small><small>${[0, 1, 2].map(k => ampMeta(C).out[k].way || '–').join(' · ')}</small>
    <span class="aml"><i data-al="${i}:0"></i></span><span class="aml"><i data-al="${i}:1"></i></span><small data-as="${i}"></small></button>`).join('');
  AMPS.forEach(ampListMeters); ampListUpdate();
}
function ampListMeters(C) { metTarget(C); return;
  const i = AMPS.indexOf(C); if (i < 0 || !C.st) return; const pc = v => Math.max(0, Math.min(100, (ampLvl(v) + 72) / 72 * 100));
  [C.st.inV, C.st.outV].forEach((v, k) => { const e = document.querySelector(`[data-al="${i}:${k}"]`); if (e) e.style.width = pc(v) + '%'; });
}
function ampListUpdate() { AMPS.forEach((C, i) => { const e = document.querySelector(`[data-as="${i}"]`); if (e && C.st) e.textContent = `P${C.st.preset} · ${show(C.st.vol, 1)} dB${C.st.mute ? ' · Mute' : ''}`; }); }
function bindAmp() {
  const tabs = $('#mainTabs'); tabs.insertAdjacentHTML('beforeend', '<button class="sm" data-t="a">Amp (USB)</button>');
  const orig = showTab;
  showTab = function (t) { const isA = t === 'a'; $('#amp').hidden = !isA;
    if (isA) { DRV.tab = t; $$('#mainTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t)); $('#app').hidden = true; $('#empty').hidden = true; $('#drv').hidden = true; renderAmp(); }
    else orig(t); };
  $('#bProj').onclick = projectSave;
  $('#ampActImp').onclick = () => ampActiveToEditor(AMP);
  $('#bFromAmp').onclick = async () => { if (!AMP.dev) { toast(_t('No Fusion connected – connect one under “Amp (USB)”'), 1); return; } const p = S.model && S.model.presets[S.pi]; if (!p) return;
    await ampImport(AMP, +p.index, true); };
  $('#ampConn').onclick = () => ampConnect(AMPS.length > 0);
  $('#ampDisc').onclick = () => ampDisconnect(AMP);
  $('#ampList').onclick = e => { const b = e.target.closest('[data-ai]'); if (!b) return; const C = AMPS[+b.dataset.ai]; if (C && C !== AMP) wsSelectAmp(C); };
  if ('hid' in navigator) setTimeout(() => navigator.hid.getDevices().then(l => { if (l.some(d => d.vendorId === 0x345e)) ampConnect(false); }), 300);
  setTimeout(() => { if (typeof wsStripRender === 'function') wsStripRender(); }, 0); // show the connect button right away
  $('#ampRead').onclick = () => ampReadPresets(); $('#ampDump').onclick = ampSaveDump;
  if ('hid' in navigator) navigator.hid.addEventListener('disconnect', e => { const C = AMPS.find(x => x.dev === e.device); if (C) { C.dev = null; C.allowWrite = false; ampStopPoll(C); const i = AMPS.indexOf(C); AMPS.splice(i, 1); if (C === AMP) AMP = AMPS[0] || newAmp(); toast(`${_t('Fusion disconnected:')} ${ampNameOf(C) || C.info.serial}`, 1); renderAmp(); wsSync(); } });
}
document.addEventListener('DOMContentLoaded', () => { bindAmp(); });

// ---- Turn the amp's biquads back into filter parameters ----
function ampRoots(c1, c2) { // roots of z² − c1·z − c2 → s-plane (matched Z), returns f and Q
  const fs = 93750, disc = c1 * c1 + 4 * c2;
  let s1, s2; // complex logarithms
  if (disc < 0) { const r = Math.sqrt(-c2), th = Math.acos(Math.max(-1, Math.min(1, c1 / (2 * r)))); s1 = [Math.log(r), th]; s2 = [Math.log(r), -th]; }
  else { const z1 = (c1 + Math.sqrt(disc)) / 2, z2 = (c1 - Math.sqrt(disc)) / 2; if (z1 <= 0 || z2 <= 0) return null; s1 = [Math.log(z1), 0]; s2 = [Math.log(z2), 0]; }
  const p = s1[0] * s2[0] - s1[1] * s2[1], w0 = Math.sqrt(Math.abs(p)), sum = s1[0] + s2[0];
  return { f: w0 * fs / (2 * Math.PI), q: w0 / -sum };
}
const ampR = (x, d) => Math.round(x * Math.pow(10, d)) / Math.pow(10, d);
function ampDecode(c, first) { // c: {b0,b1,b2,a1,a2} → {type,f,q,gain,k}
  const e = 1e-6, A = [c.a1, c.a2];
  if (Math.abs(c.a1) < e && Math.abs(c.a2) < e && Math.abs(c.b1) < e && Math.abs(c.b2) < e) return { type: 'ftUnity', k: c.b0 };
  const P = ampRoots(c.a1, c.a2); if (!P) return { type: '?' };
  const fit = (type, f, q, gain) => { const d = DSP.design({ type, f, q, gain }, 93750); const k = c.b0 / d.b[0];
    const err = Math.max(Math.abs(d.b[1] * k - c.b1), Math.abs(d.b[2] * k - c.b2), Math.abs(d.a[0] - c.a1), Math.abs(d.a[1] - c.a2));
    return { type, f: ampR(f, 1), q: ampR(q, 3), gain: ampR(gain || 0, 2), k, err }; };
  if (Math.abs(c.b1) < e && Math.abs(c.b2) < e) return fit('ftLowPass2', P.f, P.q);
  if (Math.abs(c.b2 - c.b0) < e * Math.max(1, Math.abs(c.b0)) && Math.abs(c.b1 + 2 * c.b0) < 1e-5 * Math.max(1, Math.abs(c.b0))) return fit('ftHighPass2', P.f, P.q);
  const Z = ampRoots(-c.b1 / c.b0, -c.b2 / c.b0); if (!Z) return { type: '?' };
  if (Math.abs(Z.f - P.f) / P.f < 2e-3) { const G = P.q / Z.q; return fit('ftBoostCut', P.f, Math.max(P.q, Z.q), 20 * Math.log10(G)); }
  const f = Math.sqrt(P.f * Z.f), r = Z.f / P.f, lo = fit('ftLowShelf', f, P.q, 40 * Math.log10(r)), hi = fit('ftHighShelf', f, P.q, -40 * Math.log10(r));
  if (Math.min(lo.err, hi.err) > 1e-5 && Z.f > P.f) { // Linkwitz transform: zeros at f₀/Q₀, poles at fp/Qp
    const d = DSP.design({ type: 'ftLT', f: Z.f, q: Z.q, fp: P.f, qp: P.q }, 93750), k = c.b0 / d.b[0];
    const err = Math.max(Math.abs(d.b[1] * k - c.b1), Math.abs(d.b[2] * k - c.b2), Math.abs(d.a[0] - c.a1), Math.abs(d.a[1] - c.a2));
    if (err < 1e-5) return { type: 'ftLT', f: ampR(Z.f, 1), q: ampR(Z.q, 3), fp: ampR(P.f, 1), qp: ampR(P.q, 3), gain: 0, k, err }; }
  if (!first) return Math.abs(Math.abs(lo.k) - 1) < Math.abs(Math.abs(hi.k) - 1) ? lo : hi;
  const off = x => { const g = 20 * Math.log10(Math.abs(x.k)) * 10; return Math.abs(g - Math.round(g)); }; // BQ1: the gain usually sits on a 0.1 dB grid
  return off(lo) <= off(hi) ? lo : hi;
}
function ampChannelView(A) { // → { gain, invert, filters[] }
  let k = 1; const fl = [];
  A.bq.forEach((c, i) => { const d = ampDecode(c, i === 0); if (i === 0 && d.k != null) k = d.k; if (d.type !== 'ftUnity') fl.push(d); });
  // identical high/low-passes in a row → crossover (LR/BW)
  const out = []; for (let i = 0; i < fl.length; i++) { const d = fl[i];
    if (d.type === 'ftHighPass2' || d.type === 'ftLowPass2') { let j = i; const qs = [d.q]; while (j + 1 < fl.length && fl[j + 1].type === d.type && Math.abs(fl[j + 1].f - d.f) < 0.5) { j++; qs.push(fl[j].q); }
      const nm = Object.keys(XO).find(n => XO[n].length === qs.length && XO[n].every((q, m) => Math.abs(q - qs[m]) < 0.01));
      if (nm || qs.length > 1) { out.push({ xo: true, type: d.type, f: d.f, name: nm || `${qs.length}× Q ${qs.join('/')}`, err: Math.max(...fl.slice(i, j + 1).map(x => x.err || 0)) }); i = j; continue; } }
    out.push(d); }
  return { gain: 20 * Math.log10(Math.abs(k)), invert: k < 0, filters: out };
}
function ampFiltText(d) {
  if (d.xo) return `${d.type === 'ftHighPass2' ? _t('Crossover HP') : _t('Crossover LP')} ${d.name} ${show(d.f, 1)} Hz`;
  if (d.type === 'ftLT') return `Linkwitz-T. ${show(d.f, 1)} Hz Q ${show(d.q, 2)} → ${show(d.fp, 1)} Hz Q ${show(d.qp, 2)}`;
  if (d.type === '?') return `<span class="bad">${_t('unknown')}</span>`;
  const L = _t(TYPE_LABEL[d.type] || d.type), g = d.type === 'ftBoostCut' || d.type === 'ftLowShelf' || d.type === 'ftHighShelf' ? ` ${d.gain > 0 ? '+' : ''}${show(d.gain, 1)} dB` : '';
  return `${L} ${show(d.f, 1)} Hz Q ${show(d.q, 2)}${g}`;
}


// ================= Live control (writes to the amp) =================
const ampChans = C => { const am = ampFusionModel(C); if (am === 'DSP3-213') return 3; const m = am.match(/FA\d\d([123])/i); return m ? +m[1] : 0; }; // FA25x/FA12x/FA50x: last digit = amp channels; 0 = unknown (OEM)
async function ampCheckValid(C = AMP) { // a preset is valid when the biquad records of the amp's channels are valid (HFD leaves unused DSP outputs alone)
  C.valid = {}; const nw = ampChans(C) || 1;
  for (let n = 1; n <= 3; n++) { let ok = true;
    for (let k = 0; k < nw; k++) { const r = await ampReadC(C, 0x0404 + 0x40 * (n - 1) + 4 * k, 0, 4); if (r[3] !== 0x63) ok = false; }
    C.valid[n] = ok; }
}
function ampStatusPacket(C = AMP) { // current status as a write packet, the way HFD does it: byte 1 = 00, byte 26 = 00, live data from byte 40 dropped
  const r = C.st.raw, p = new Uint8Array(40); p.set(r.slice(0, 40)); p[1] = 0; p[26] = 0; return p;
}
async function ampWriteStatus(mod, label, C = AMP) {
  if (!C.dev || !C.st) return;
  if (!C.allowWrite) { toast(_t('writing is not enabled'), 1); return; }
  if (C.wbusy) return; // no second command while the first is still running
  const p = ampStatusPacket(C), before = ampHex(p); mod(p, new DataView(p.buffer));
  if (ampHex(p) === before) return;
  const presetChange = p[2] !== C.st.raw[2];
  C.wbusy = true; C.busy = true; if (C === AMP) renderCtl(); // pause polling, lock the controls
  try {
    await ampSendC(C, [...p], [0x05]);
    // after a change the amp sends more status packets (volume ramp; on a preset change the DSP program restarts).
    // so wait first, then read back cleanly and compare.
    await new Promise(r => setTimeout(r, presetChange ? 1500 : 250));
    let st = null; for (let i = 0; i < 5 && !st; i++) { try { st = await ampSendC(C, [0x06, 0x02], [0x05], 600); } catch (e) { await new Promise(r => setTimeout(r, 300)); } }
    if (!st) throw new Error(_t('amp stopped responding'));
    ampStatusC(C, st);
    if (presetChange) { try { C.dly = await ampSendC(C, [0x06, 0x04], [0x6a]); C.lim = await ampSendC(C, [0x06, 0x03], [0x66]); C.info.name = ampStr((await ampSendC(C, [0x03, 0x08], [0x03])).slice(2)); } catch (e) {} }
    const back = ampStatusPacket(C);
    const diff = [...p.keys()].filter(i => i > 1 && i !== 26 && p[i] !== back[i]);
    if (diff.length) toast(`${label}: ${_t('amp reports different values (byte {b})', { b: diff.join(', ') })}`, 1); else toast(label);
  } catch (e) { toast(label + ': ' + e.message, 1); }
  C.wbusy = false; C.busy = false; C._sk = null; renderAmp();
}
async function ampSwitchPreset(C, n, quiet) { // like HFD: switch while muted, wait until the amp reports the new preset, then unmute
  if (!C.allowWrite) { toast(_t('writing is not enabled'), 1); return; }
  if (C.wbusy || !C.st || C.st.preset === n) return;
  C.wbusy = true; C.busy = true; renderCtl(); const keepMute = C.st.mute & 0x80; let ok = false, err = null;
  try {
    let p = statusPacketOf(C); p[2] = n; p[6] |= 0x80;            // switch preset, muted
    C.log.push([Math.round(performance.now()), 'INFO', `preset change → ${n}`]);
    await ampSendC(C, [...p], [0x05], 1500);
    for (let t = 0; t < 20 && !ok; t++) {                            // wait up to 10 s for the amp to report the new preset
      await sleep(500);
      try { const r = await ampSendC(C, [0x06, 0x02], [0x05], 800); ampStatusC(C, r); ok = r[2] === n; } catch (e) {}
    }
    if (!ok) throw new Error(_t("amp doesn't report the new preset"));
    try { C.info.name = ampStr((await ampSendC(C, [0x03, 0x08], [0x03], 1500)).slice(2)); C.dly = await ampSendC(C, [0x06, 0x04], [0x6a]); C.lim = await ampSendC(C, [0x06, 0x03], [0x66]); } catch (e) {}
    await sleep(300);
  } catch (e) { err = e; }
  // unmute (even after an error), unless it was muted before
  if (!keepMute) for (let t = 0; t < 3; t++) { try { const r0 = await ampSendC(C, [0x06, 0x02], [0x05], 800); ampStatusC(C, r0); const p = statusPacketOf(C); p[6] &= 0x7f; ampStatusC(C, await ampSendC(C, [...p], [0x05], 1500)); break; } catch (e) { await sleep(400); } }
  C.wbusy = false; C.busy = false; C._sk = null;
  if (!quiet) toast(err ? `${_t('Preset change:')} ${err.message}` : _t('Preset {n} active', { n }), !!err); renderAmp();
  if (err && quiet) throw err; // only group switching wants the error back
}
async function ampSetGlobalDelay(n, us, C = AMP) {
  if (!C.allowWrite) { toast(_t('writing is not enabled'), 1); return; }
  const isFir = C.st && (C.st.raw[31] >> (n - 1) & 1), max = isFir ? 14000 : 7000;
  const smp = Math.max(0, Math.min(max, Math.round(us * 93750 / 1e6)));
  try { const r = await ampSendC(C, [0x6a, 0x01, 0x00, n, smp & 255, smp >> 8], [0x6a, 0x00]); C.dly = r;
    const o = 4 + 12 * (n - 1), g = r[o] | r[o + 1] << 8;
    toast(g === smp ? _t('Preset {n}: global delay {t} ms ({s} smp)', { n, t: show(smp * 1e6 / 93750 / 1000, 3), s: smp }) : _t('Preset {n}: amp reports {a} instead of {b} samples', { n, a: g, b: smp }), g !== smp);
  } catch (e) { toast(_t('Global delay:') + ' ' + e.message, 1); }
  renderAmp();
}
function ampAskUp(from, to, what) { // raise levels only in small steps, otherwise ask first
  if (to <= from + 3.01) return true;
  return confirm(_t('Raise {w} from {a} to {b} dB (+{d} dB)?', { w: what, a: show(from, 1), b: show(to, 1), d: show(to - from, 1) }));
}
function renderCtl() {
  const el = $('#ampCtl'); if (!el || !AMP.st) return; const s = AMP.st, w = AMP.allowWrite && !AMP.wbusy, dis = w ? '' : 'disabled';
  if (el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && document.activeElement.type !== 'checkbox') return;
  const fl = n => s.raw[27 + n], firBox = (n, k) => { const f = fl(n); if (!(f >> (k + 4) & 1)) return '<span class="muted">–</span>';
    return `<label class="lg"><input type="checkbox" data-afir="${n}:${k}" ${f >> k & 1 ? 'checked' : ''} ${dis}>${_t('on')}</label>`; };
  const D = AMP.dly, gd = n => D ? (D[4 + 12 * (n - 1)] | D[5 + 12 * (n - 1)] << 8) : 0;
  el.innerHTML = `${AMP.wbusy ? `\n  <p class="wr"><b>${_t('sending …')}</b></p>` : ''}
  <div class="ctlg">
    <div><span class="muted">${_t('Active preset')}</span><div class="seg">${[1, 2, 3].map(n => `<button class="sm ${s.preset === n ? 'on' : ''}" data-apre="${n}" ${dis} ${AMP.valid && !AMP.valid[n] ? `title="${_t('invalid – upload first')}" data-inv="1"` : ''}>${n}${AMP.valid && !AMP.valid[n] ? ' ⚠' : ''}</button>`).join('')}</div></div>
    <div><span class="muted">${_t('Master volume')}</span><div class="vol"><button class="sm" data-avol="-1" ${dis}>−1</button><input id="ampVol" class="n" value="${show(s.vol, 1)}" ${dis}> dB<button class="sm" data-avol="1" ${dis}>+1</button></div></div>
    <div><span class="muted">Mute</span><div>${['LF', 'MF', 'HF'].map((nm, k) => `<label class="lg"><input type="checkbox" data-amute="${k}" ${(AMP.um != null ? AMP.um : s.mute) >> k & 1 ? 'checked' : ''} ${AMP.wbusy ? 'disabled' : ''} title="${_t('Mute – takes effect on the amp immediately')}">${nm}</label>`).join(' ')}${s.mute & 0x80 ? ` <b class="bad">${_t('all muted')}</b>` : ''}</div></div>
  </div>
  <table class="gt"><tr><th>Preset</th><th>Offset</th><th>${_t('Global delay')}</th><th>FIR LF</th><th>FIR MF</th><th>FIR HF</th></tr>
  ${[1, 2, 3].map(n => `<tr><td>${n}${AMP.valid && !AMP.valid[n] ? ` <span class="bad">${_t('invalid')}</span>` : ''}</td>
    <td><input class="n" data-aoff="${n}" value="${show(s.off[n - 1], 1)}" ${dis}> dB</td>
    <td><input class="n" data-agd="${n}" value="${show(gd(n) * 1e6 / 93750 / 1000, 3)}" ${dis}> ms <span class="muted">${gd(n)} smp</span></td>
    <td>${firBox(n, 0)}</td><td>${firBox(n, 1)}</td><td>${firBox(n, 2)}</td></tr>`).join('')}</table>`;
}
function bindCtl() {
  const el = $('#ampCtl'); if (!el || el._b) return; el._b = 1;
  el.addEventListener('change', e => { const t = e.target;
    if (t.dataset.amute != null) { const k = +t.dataset.amute; AMP.um = t.checked ? (AMP.um | 1 << k) : (AMP.um & ~(1 << k)); ampMuteApply(AMP); return; }
    if (t.dataset.afir != null) { const [n, k] = t.dataset.afir.split(':').map(Number); ampWriteStatus(p => { p[27 + n] = t.checked ? p[27 + n] | 1 << k : p[27 + n] & ~(1 << k); }, `Preset ${n} FIR ${['LF', 'MF', 'HF'][k]} ${t.checked ? _t('on') : _t('off')}`); return; }
    if (t.id === 'ampVol') { const v = Math.max(-80, Math.min(12, num(t.value))); if (!isFinite(v) || !ampAskUp(AMP.st.vol, v, _t('Volume'))) { renderCtl(); return; }
      ampWriteStatus((p, dv) => dv.setInt16(3, Math.round(v * 100), true), `${_t('Volume')} ${show(v, 1)} dB`); return; }
    if (t.dataset.aoff != null) { const n = +t.dataset.aoff, v = Math.max(-40, Math.min(10, num(t.value))); if (!isFinite(v) || !ampAskUp(AMP.st.off[n - 1], v, `${_t('offset of preset')} ${n}`)) { renderCtl(); return; }
      ampWriteStatus((p, dv) => dv.setInt16(13 + 2 * n, Math.round(v * 100), true), `${_t('Offset preset')} ${n}: ${show(v, 1)} dB`); return; }
    if (t.dataset.agd != null) { const v = num(t.value); if (isFinite(v)) ampSetGlobalDelay(+t.dataset.agd, v * 1000); return; }
  });
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.avol) { const v = Math.max(-80, Math.min(12, Math.round((AMP.st.vol + +b.dataset.avol) * 10) / 10)); ampWriteStatus((p, dv) => dv.setInt16(3, Math.round(v * 100), true), `${_t('Volume')} ${show(v, 1)} dB`); }
    if (b.dataset.apre) { const n = +b.dataset.apre; if (b.dataset.inv && !confirm(_t("Preset {n} has no valid data. Switch anyway?", { n }))) return;
      ampSwitchPreset(AMP, n); }
  });
  el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur(); });
}

// ================= Preset upload =================
const UP = { plan: null, report: null, running: false, prog: 0, log: [] };
const i32 = v => { const x = Math.round(v * 16777216); return x; };
function putI32(u, o, v) { new DataView(u.buffer, u.byteOffset).setInt32(o, v, true); }
const BQ_REC = (n, k) => 0x0404 + 0x40 * (n - 1) + 4 * k, FIR_REC = (n, k) => 0x0424 + 0x40 * (n - 1) + 4 * k;
const BQ_ADDR = (n, k) => 0x022000 + 0x1000 * (n - 1) + 0x200 * k, FIR_ADDR = (n, k) => 0x010000 + 0x6000 * (n - 1) + 0x2000 * k;
const DLY_ADDR = n => 0x03d0 + 0x10 * (n - 1), NAME_ADDR = (n, k) => 0x0220 + 0x80 * (n - 1) + 0x20 * k;
// input FIR (4500 taps, IIR mode only): contiguous from FIR_ADDR(n,0) (18000 bytes, 71 pages), record 0x0420+0x40·(n−1), name 0x0200+0x80·(n−1)
const INFIR_REC = n => 0x0420 + 0x40 * (n - 1), INFIR_NAME = n => 0x0200 + 0x80 * (n - 1);
// FPE data: the last 2 KB of a preset's FIR area – unused in both 3×1500 and 1×4500 mode (HFD doesn't erase it in 4500 mode, so always check it against the FIR checksums)
// Only the FA253 has been tested. For other models ask once per session and model before writing anything.
const TESTED_MODELS = ['FA253'], UNTESTED = {};
// retrofitted amps (DSP id 'OEM DSP3-213') don't say which Fusion they are: the user tells us once, it's kept per serial and in the amp's FPE block
const AMP_MODELS = ['FA251', 'FA252', 'FA253', 'FA501', 'FA502', 'FA503', 'FA122', 'FA123', 'DSP3-213'];
const ampIsOem = C => !!(C && C.info && /OEM/i.test(C.info.model || '') && !/FA\d/i.test(C.info.model || ''));
const ampFusionModel = C => { if (!C || !C.info) return ''; const m = (C.info.model || '').match(/FA\d+/i); return m ? m[0].toUpperCase() : (ampIsOem(C) && ampMeta(C).ampModel) || ''; };
const ASKED_MODEL = {};
function ampModelCheck(C) { // after the presets are read: take the model from the FPE block, or ask
  if (typeof suCheck === 'function' && suCheck(C)) return; // new amp without FPE data: the set-up assistant asks everything
  if (!ampIsOem(C) || !ampDsp213(C)) return; const m = ampMeta(C);
  const f = [1, 2, 3].map(n => { const P = C.presets && C.presets[n]; return P && P.fpe && P.fpe.amp && P.fpe.amp.m; }).find(x => AMP_MODELS.includes(x));
  if (f) { if (m.ampModel !== f) { m.ampModel = f; ampSetMeta(C, m); wsStripRender(); } return; }
  if (!m.ampModel && !ASKED_MODEL[serOf(C)]) { ASKED_MODEL[serOf(C)] = 1; ampModelAsk(C); } // ask once per session; ✎ in the strip asks again
}
function ampModelAsk(C) { suOpen(C); } // the set-up assistant (setup.js) asks for the model, the outputs and the speaker
const ampModel = C => ((C && C.info && C.info.model || '').match(/FA\d+/i) || [''])[0].toUpperCase();
const ampTested = C => TESTED_MODELS.includes(ampModel(C));
// same DSP as the FA253: DSP3-213 with 3 outputs × 1500 taps, 4500-tap input FIR, firmware 5.81+ (FA252, retrofitted amps, bare modules)
const ampDsp213 = C => { const i = C && C.info, c = i && i.caps; return !!(c && /DSP3-213/i.test(i.dsp || i.product || '') && c.outs === 3 && c.inTaps === 4500 && c.taps.every(t => t === 1500) && parseFloat(c.fw) >= 5.81); };
function ampUntestedOk(list) {
  const bad = [...new Set(list.filter(C => C && C.info && !ampTested(C)).map(C => (C.info.model || '?')))].filter(m => !UNTESTED[m]);
  if (!bad.length) return true;
  const soft = list.filter(C => C && C.info && bad.includes(C.info.model || '?')).every(ampDsp213);
  if (!confirm(_t(soft ? 'DSP213_WARN' : 'UNTESTED_WARN', { m: bad.join(', ') }))) return false;
  bad.forEach(m => { UNTESTED[m] = Date.now(); }); return true;
}
const META_ADDR = n => 0x010000 + 0x6000 * (n - 1) + 0x5800, META_MAX = 2048;
const EXT_ADDR = (n, k) => FIR_ADDR(n, k) + 0x1800; // FIR mode: free 2 KB behind the 24 tap pages of way 1/2 (own FPE block per way)
const FPE_VER = '0.3.0'; // app version written into the FPE block
function fpeMetaObj(p, plan) { // what goes into the free 2 KB (JSON with a checksum)
  const ways = p.channels.map((ch, k) => { const F = plan.fir[k]; if (!F || !ch.fir || ch.fir.src !== 'gen') return null;
    const m = ch.fir.meth || 'tukey', win = { meth: m, name: (FIR_METHODS[m] || m) }; if (m === 'tukey') win.taper = ch.fir.taper; if (m === 'kaiser') win.beta = ch.fir.beta || 8;
    return { n: ch.name, d: (typeof chassisOf === 'function' && chassisOf(ch)) || '', crc: F.crc, win, sp: firSpec(p, ch) }; });
  if (!ways.some(Boolean)) return null;
  return { v: 3, app: 'FPE', ver: FPE_VER, by: 'Fusion Master', p: +p.index, fs: S.fs, cfg: S.fileName || '', cn: p.channels.map(c => c.name), ways }; }
function fpeMetaBytes(o, st) { if (!o) return null; let js = new TextEncoder().encode(JSON.stringify(o));
  if (8 + js.length > META_MAX) { const sh = w => w && { crc: w.crc, sp: w.sp }, o2 = o.w ? Object.assign({}, o, { w: sh(o.w) }) : Object.assign({}, o, { cfg: '', amp: undefined, ways: (o.ways || []).map(sh) }); js = new TextEncoder().encode(JSON.stringify(o2)); if (st) st.short = true; } // too big: drop the extras
  if (8 + js.length > META_MAX) return null;
  const out = new Uint8Array(Math.ceil((8 + js.length) / 256) * 256).fill(0xff); out.set([0x46, 0x50, 0x45, 0x31, js.length & 255, js.length >> 8]); const c = ampCrc(js); out[6] = c & 255; out[7] = c >> 8; out.set(js, 8);
  return out; }
// FIR mode: way 1 and 2 get their own block behind their taps; the main block (behind way 3) keeps the shared data + way 3 and lists them in x
function fpePack(plan) {
  const o = plan.metaObj, warn = [], ext = [null, null], extObj = [null, null]; plan.metaWarn = warn; plan.ext = ext; plan.extObj = extObj;
  if (!o) { plan.meta = null; plan.mainObj = null; return; }
  let main = o;
  if (plan.isFir && o.ways && o.ways.length) {
    const x = [];
    for (const k of [0, 1]) { const w = o.ways[k]; if (!w || !plan.fir[k]) continue; const e = { v: 3, app: 'FPE', p: o.p, k, w }, st = {}, b = fpeMetaBytes(e, st);
      if (b) { ext[k] = b; extObj[k] = e; x.push(k); if (st.short) warn.push(_t('way {k}: FPE data shortened (names, window)', { k: k + 1 })); }
      else warn.push(_t('way {k}: filter data too big for its 2 KB – not stored', { k: k + 1 })); }
    main = Object.assign({}, o, { ways: [null, null, o.ways[2] || null] }); if (x.length) main.x = x; }
  const st = {}; plan.mainObj = main; plan.meta = fpeMetaBytes(main, st);
  if (!plan.meta) { warn.push(_t('FPE main block too big – not stored')); plan.ext = [null, null]; }
  else if (st.short) warn.push(_t('FPE main block shortened (names, window, file name)'));
}
async function fpeReadAt(C, addr) { const h = await upRead(C, addr, true, 32); if (h[0] !== 0x46 || h[1] !== 0x50 || h[2] !== 0x45 || h[3] !== 0x31) return null; const L = h[4] | h[5] << 8; return fpeMetaParse(L + 8 <= 32 ? h : await upRead(C, addr, true, Math.min(META_MAX, L + 8))); }
async function fpeReadExt(C, n, m) { // merge the per-way blocks into the main block's ways (read-only)
  if (!m || !Array.isArray(m.x)) return m; m.ways = (m.ways || []).slice(); while (m.ways.length < 3) m.ways.push(null);
  for (const k of m.x) { if (k !== 0 && k !== 1) continue; try { const e = await fpeReadAt(C, EXT_ADDR(n, k)); if (e && e.k === k && e.w) m.ways[k] = e.w; } catch (e) {} }
  return m; }
const fpeWKey = e => e && e.w ? JSON.stringify([e.w.crc, e.w.sp, e.w.win, e.w.n, e.w.d]) : '';
function fpeMetaParse(b) { if (!b || b[0] !== 0x46 || b[1] !== 0x50 || b[2] !== 0x45 || b[3] !== 0x31) return null; const L = b[4] | b[5] << 8; if (L > META_MAX - 8) return null;
  const js = b.slice(8, 8 + L); if (ampCrc(js) !== (b[6] | b[7] << 8)) return null; try { return JSON.parse(new TextDecoder().decode(js)); } catch (e) { return null; } }
const metaOn = () => !!store.get('metaWrite', true); // write the FPE data (filters, group, models) into the free flash behind the FIR taps – on by default, can be switched off
function inFirPlan(p) { if (p.apptype === '1' || !p.infir || !p.infir.loaded) return null; const c = S.firData[p.infir.key] || []; if (!c.length) return null;
  const d = new Uint8Array(71 * 256); for (let i = 0; i < 4500; i++) putI32(d, i * 4, i32(c[4499 - i] || 0));
  return { data: d, crc: ampCrc(d.slice(0, 18000)), on: !!p.infir.enabled, name: String(p.infir.file || '').split(/[\\/]/).pop().slice(0, 31) }; }
const modeAmp = (C, n) => !C || !C.st ? '?' : (C.st.raw[31] >> (n - 1) & 1) ? 'FIR 3×1500' : (C.st.raw[27 + n] & 0x80) ? `IIR + ${_t('input FIR')}${C.st.raw[27 + n] & 0x08 ? '' : ' (' + _t('off') + ')'}` : 'IIR';
const modeEd = p => p.apptype === '1' ? 'FIR 3×1500' : p.infir && p.infir.loaded ? `IIR + ${_t('input FIR')}${p.infir.enabled ? '' : ' (' + _t('off') + ')'}` : 'IIR';
const inFirWarn = (C, n, p) => C && C.st && !(C.st.raw[31] >> (n - 1) & 1) && (C.st.raw[27 + n] & 0x80) && !(p.apptype !== '1' && p.infir && p.infir.loaded) && p.infir ? '\n' + _t("Note: slot {n} in the amp has an input FIR (4500 taps). The editor preset doesn't – it will be switched off.", { n }) : '';
function ampEncode(p, C) { const plan = ampFitPlan(ampEncode0(p), C); plan.pIdx = S.model ? S.model.presets.indexOf(p) : -1; plan.pName = p.name || ''; plan.unl = p.unl && p.unl.length ? p.unl.slice() : null; plan.inFir = inFirPlan(p); plan.keepInFir = !p.infir && p.apptype !== '1'; if (metaOn() && (!plan.isFir || plan.fir[2] || plan.nWays < 3)) { // FIR: needs way 3 (the FPE block sits behind its taps); IIR: the whole FIR area is free
    plan.metaObj = (plan.isFir && fpeMetaObj(p, plan)) || { v: 3, app: 'FPE', ver: FPE_VER, by: 'Fusion Master', p: +p.index, fs: S.fs, cfg: S.fileName || '', cn: p.channels.map(c => c.name), ways: [] }; fpePack(plan); } return plan; }
function ampFitPlan(plan, C) { // an amp with fewer channels gets only its ways, like HFD writes them (FA252: ways 1–2)
  const nw = C ? ampChans(C) : 0; plan.nWays = nw && nw < 3 ? nw : 3; plan.dropped = [];
  for (let k = plan.nWays; k < 3; k++) { if (plan.ch[k]) plan.dropped.push(`${k + 1} (${plan.ch[k].name})`); plan.ch[k] = null; plan.fir[k] = null; plan.names[k] = ''; }
  return plan; }
function ampEncode0(p) { // editor preset → bytes, exactly as HFD writes them
  writeDoc(); const R = S.refs[p.index], fs = 93750, isFir = p.apptype === '1';
  const val = (o, k) => { const e = [...o.children].find(c => c.tagName === k); return e ? num(e.getAttribute('value')) : NaN; };
  const chans = [1, 2, 3].map(g => p.channels.find(c => +c.group === g));
  const plan = { n: null, isFir, ch: [], fir: [], gdelay: Math.round(p.gdelay * fs / 1e6), names: [] };
  chans.forEach((ch, k) => {
    if (!ch) { plan.ch.push(null); plan.fir.push(null); return; }
    const r = R.ch[ch.group], bq = new Uint8Array(512).fill(0xff), coefs = [];
    const dS = Math.round(ch.delay * fs / 1e6); putI32(bq, 0, dS);
    r.bqs.forEach((o, i) => { const en = o.getAttribute('enabled') === 'true';
      let c = en ? [val(o, 'b2'), val(o, 'b1'), val(o, 'b0'), val(o, 'a2'), val(o, 'a1')] : [0, 0, 1, 0, 0];
      if (!en && i === 0) c = [0, 0, Math.pow(10, ch.gain / 20) * (ch.invert ? -1 : 1), 0, 0];
      coefs.push(c); c.forEach((v, j) => putI32(bq, 4 + i * 20 + j * 4, i32(v))); });
    plan.ch.push({ name: ch.name, delay: dS, bq, coefs, crc: ampCrc(bq.slice(0, 304)) });
    let fir = null;
    if (isFir) { const g = firCoefs(p, ch); if (g && g.c && g.c.length) { const d = new Uint8Array(6144), h = [];
      for (let i = 0; i < 1500; i++) { const v = g.c[1499 - i] || 0; h.push(v); putI32(d, i * 4, i32(v)); }
      fir = { data: d, taps: g.c.slice(0, 1500), crc: ampCrc(d.slice(0, 6000)) }; } }
    plan.fir.push(fir);
    const fn = isFir && fir ? String(firFileName(p, ch) || ch.name + '.txt').split(/[\\/]/).pop() : '';
    plan.names.push(fn.slice(0, 31));
  });
  const d = new Uint8Array(12); d.set([plan.gdelay & 255, plan.gdelay >> 8, 0x63, 0x64]);
  plan.ch.forEach((c, k) => { if (c) { d[4 + 2 * k] = c.delay & 255; d[5 + 2 * k] = c.delay >> 8; } }); d[10] = 0xc2; d[11] = 0x42; plan.dly = d;
  return plan;
}
function ampValidate(plan) { // checks before anything gets written
  const T = [], ok = (name, pass, info) => T.push({ name, pass: !!pass, info: info || '' });
  const nw = plan.nWays || 3;
  ok(nw === 3 ? _t('Three ways present') : _t('{n} ways present (amp has {n} channels)', { n: nw }), plan.ch.slice(0, nw).every(Boolean), plan.ch.slice(0, nw).map(c => c ? c.name : '–').join(' / ') + (plan.dropped && plan.dropped.length ? ' · ' + _t('not uploaded: way {w}', { w: plan.dropped.join(', ') }) : ''));
  if (plan.isFir) plan.fir.forEach((F, k) => { if (!F) return; const z = F.data.slice(0, 6000).every(b => b === 0); ok(_t('Way {k}: FIR not empty', { k: k + 1 }), !z, z ? _t('all 1500 coefficients are 0 – the way would be silent') : ''); });
  if (plan.inFir) { const z = plan.inFir.data.slice(0, 18000).every(b => b === 0); ok(_t('Input FIR not empty'), !z, z ? _t('all 4500 coefficients are 0') : plan.inFir.name); }
  if (plan.metaObj) ok(_t('FPE filter data'), true, [plan.meta ? _t('main block') + ' ' + plan.meta.length + ' B' : '', ...(plan.ext || []).map((b, k) => b ? `${_t('Way')} ${k + 1}: ${b.length} B` : ''), ...(plan.metaWarn || [])].filter(Boolean).join(' · '));
  plan.ch.forEach((c, k) => { if (!c) return; const W = `${_t('Way')} ${k + 1} (${c.name})`;
    const fin = c.coefs.every(a => a.every(v => isFinite(v) && Math.abs(v) < 127)); ok(`${W}: ${_t('coefficients valid')}`, fin);
    const unst = c.coefs.map((a, i) => { const c1 = -a[4], c2 = -a[3]; return Math.abs(c2) < 1 - 1e-9 && Math.abs(c1) < 1 + c2 - 1e-12 ? null : i + 1; }).filter(Boolean);
    ok(`${W}: ${_t('all biquads stable')}`, !unst.length, unst.length ? _t('unstable:') + ' BQ ' + unst.join(', ') : '');
    const maxD = plan.isFir ? 1000 : 3000; ok(`${W}: ${_t('delay in range')}`, c.delay >= 0 && c.delay <= maxD, `${c.delay} smp (max ${maxD})`);
    const dv = new DataView(c.bq.buffer); let e = 0; c.coefs.forEach((a, i) => a.forEach((v, j) => { e = Math.max(e, Math.abs(dv.getInt32(4 + i * 20 + j * 4, true) / 16777216 - v)); }));
    ok(`${W}: ${_t('encoding read back')}`, e < 1 / 16777216, `max Δ ${e.toExponential(1)}`);
    const f = [], gE = [], gD = [], dec = c.coefs.map((_, i) => [4, 8, 12, 16, 20].map(o => dv.getInt32(o - 4 + 4 + i * 20, true) / 16777216));
    for (let i = 0; i <= 120; i++) f.push(20 * Math.pow(1000, i / 120)); // 20 Hz … 20 kHz
    const resp = (cs, fr) => cs.reduce((m, a) => m * Math.hypot(...DSP.biquadH([a[2], a[1], a[0]], [a[4], a[3]], fr, 93750)), 1);
    let dd = 0, mx = -999; const A = f.map(fr => resp(c.coefs, fr)), B = f.map(fr => resp(dec, fr)), pk = Math.max(...A);
    f.forEach((fr, i) => { mx = Math.max(mx, 20 * Math.log10(A[i])); if (A[i] > pk * 0.03) dd = Math.max(dd, Math.abs(20 * Math.log10(A[i] / B[i]))); }); // ignore the stop band (< −30 dB)
    ok(`${W}: ${_t('response unchanged after encoding (20 Hz–20 kHz)')}`, dd < 0.2, _t('max {d} dB in the pass band (24-bit rounding)', { d: dd.toFixed(3) }));
    ok(`${W}: ${_t('level plausible')}`, mx < 24, _t('biquad chain peaks at {d} dB', { d: show(mx, 1) }));
    if (plan.isFir) { const F = plan.fir[k]; ok(`${W}: ${_t('FIR present')}`, !!F, F ? '1500 taps' : _t('the FIR preset is missing its FIR'));
      if (F) { const fdv = new DataView(F.data.buffer); let fe = 0, en = 0, fin2 = true;
        for (let i = 0; i < 1500; i++) { const v = F.taps[i]; if (!isFinite(v) || Math.abs(v) > 8) fin2 = false; en += v * v; fe = Math.max(fe, Math.abs(fdv.getInt32((1499 - i) * 4, true) / 16777216 - v)); }
        ok(`${W}: ${_t('FIR values valid')}`, fin2 && en > 1e-9, `${_t('energy')} ${en.toExponential(2)}`); ok(`${W}: ${_t('FIR encoded reversed, read back')}`, fe < 1 / 16777216, `max Δ ${fe.toExponential(1)}`); } }
  });
  ok(_t('Global delay in range'), plan.gdelay >= 0 && plan.gdelay <= (plan.isFir ? 14000 : 7000), `${plan.gdelay} smp`);
  // dry run: write into virtual memory, then recompute the checksums from it
  const mem = new Map(); const put = (a, b) => b.forEach((x, i) => mem.set(a + i, x)); const get = (a, l) => Uint8Array.from({ length: l }, (_, i) => mem.has(a + i) ? mem.get(a + i) : 0xff);
  plan.ch.forEach((c, k) => { if (!c) return; put(BQ_ADDR(1, k), c.bq); put(BQ_REC(1, k), [c.crc & 255, c.crc >> 8, 0, 0x63]); });
  const dry = plan.ch.every((c, k) => !c || (ampCrc(get(BQ_ADDR(1, k), 304)) === (get(BQ_REC(1, k), 2).reduce((a, b, i) => a | b << (8 * i), 0))));
  ok(_t('Dry run: checksums match'), dry);
  return T;
}

// ---- Writing, with an acknowledgement per packet ----
async function upCmd(C, bytes) { return ampSendC(C, bytes, [0x64, 0x00], 1500); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function upBlock(C, addr, flash, data) { // 64 00 address → 64 01 data (32 bytes each) → 64 02
  await upCmd(C, [0x64, 0x00, addr & 255, addr >> 8 & 255, addr >> 16 & 255, flash ? 1 : 0]);
  for (let o = 0; o < data.length; o += 32) { const ch = data.slice(o, o + 32); await upCmd(C, [0x64, 0x01, ch.length, ...ch]); }
  await upCmd(C, [0x64, 0x02]);
}
async function upRead(C, addr, flash, len) { const out = new Uint8Array(len);
  for (let o = 0; o < len; o += 32) { const l = Math.min(32, len - o), a = addr + o; out.set(await ampReadC(C, a & 0xffff, (a >> 16 & 255) | (flash ? 0x100 : 0), l), o); } return out; }
async function upErase(C, addr) { await upCmd(C, [0x64, 0x04, addr & 255, addr >> 8 & 255, addr >> 16 & 255, 1]); await sleep(450); }
async function upPage(C, addr, data) { // write one 256-byte page and verify it, up to 3 tries
  for (let t = 1; t <= 3; t++) { await upBlock(C, addr, true, data); await sleep(30);
    const back = await upRead(C, addr, true, 256); if (back.every((b, i) => b === data[i])) return;
    (C.U || UP).log.push(_t('page {a}: attempt {t} failed', { a: addr.toString(16), t })); }
  throw new Error(_t("page 0x{a} couldn't be written cleanly", { a: addr.toString(16) }));
}
async function upSmall(C, addr, data) { await upBlock(C, addr, false, data); const back = await upRead(C, addr, false, data.length);
  if (!back.every((b, i) => b === data[i])) throw new Error(_t('record 0x{a} read back wrong', { a: addr.toString(16) })); }
function statusPacketOf(C) { const r = C.st.raw, p = new Uint8Array(40); p.set(r.slice(0, 40)); p[1] = 0; p[26] = 0; return p; }

async function upState(C, n) { // what's in slot n? (checksum records, names, delays, FPE header) – read-only
  const r = { bq: [], fir: [], name: [] };
  for (let k = 0; k < 3; k++) { r.bq.push(await upRead(C, BQ_REC(n, k), false, 4)); r.fir.push(await upRead(C, FIR_REC(n, k), false, 4)); r.name.push(upStr(await upRead(C, NAME_ADDR(n, k), false, 32))); }
  r.inFir = await upRead(C, INFIR_REC(n), false, 4); r.inName = upStr(await upRead(C, INFIR_NAME(n), false, 32)); r.dly = await upRead(C, DLY_ADDR(n), false, 12);
  try { const h = await upRead(C, META_ADDR(n), true, 32); if (h[0] === 0x46 && h[1] === 0x50 && h[2] === 0x45 && h[3] === 0x31) { const L = h[4] | h[5] << 8; r.meta = fpeMetaParse(L + 8 <= 32 ? h : await upRead(C, META_ADDR(n), true, Math.min(META_MAX, L + 8))); } } catch (e) {}
  r.ext = [null, null]; if (r.meta && Array.isArray(r.meta.x)) for (const k of r.meta.x) if (k === 0 || k === 1) { try { r.ext[k] = await fpeReadAt(C, EXT_ADDR(n, k)); } catch (e) {} }
  return r; }
const upStr = b => { let s = ''; for (const c of b) { if (!c || c === 0xff) break; s += String.fromCharCode(c); } return s; };
const upRecOk = (r, crc) => !!r && r[3] === 0x63 && (r[0] | r[1] << 8) === crc;
const upMetaKey = o => o ? JSON.stringify({ a: o.amp ? [o.amp.r || '', o.amp.n || ''] : null, inst: o.inst || null, pn: o.pn || '', xu: o.xu || null, out: o.out || null, am: (o.amp && o.amp.m) || null, x: o.x || null, h: o.h, spk: o.spk, pid: o.pid, g: o.g || null, lim: o.lim, cfg: o.cfg, w: (o.ways || []).map(w => w && [w.crc, w.sp, w.win]) }) : '';
// Upload one preset. Only writes what differs from the amp (the amp's checksums vs. the new state).
// U: progress object (the global UP for the Amp tab, or one per amp when uploading in parallel)
async function ampUpload(C, plan, n, U = UP) {
  if (U.running) return; U.running = true; U.log = []; U.prog = 0; U.msg = _t('checking what changed …'); U.result = null; C.U = U;
  const show_ = () => { if (U === UP) renderUpload(); wsStripRender(); };
  const step = msg => { U.done++; U.prog = U.done / U.steps; U.msg = msg; show_(); };
  C.busy = true; let muted = false, err = null, have = null, W = null;
  try {
    if (!ampTested(C) && !UNTESTED[C.info.model || '?']) throw new Error(_t('{m} is untested – writing not confirmed', { m: C.info.model || '?' }));
    C.dly = await ampSendC(C, [0x06, 0x04], [0x6a]); ampStatusC(C, await ampSendC(C, [0x06, 0x02], [0x05]));
    { const o = 4 + 12 * (n - 1); plan.dly[10] = C.dly[o + 10]; plan.dly[11] = C.dly[o + 11]; } // leave the unknown field as it is (it's amp-specific)
    if (plan.metaObj) { const o = plan.metaObj, w = wsOf(C.info.serial); o.t = new Date().toISOString(); o.amp = { s: C.info.serial, r: (ampMeta(C).role || ''), n: ampNameOf(C) || '' };
      if (ampMeta(C).spk) o.spk = ampMeta(C).spk;
      if (plan.pName) o.pn = plan.pName; if (plan.unl) o.xu = plan.unl; // preset name, transitions separated by hand
      { const out = fpeOut(C); if (out) o.out = out; } // what the setup assistant recorded per output (driver name, role)
      { const ins = fpeInst(C); if (ins) o.inst = ins; } // this speaker's trim, delay, polarity, master EQ
      if (ampIsOem(C) && ampMeta(C).ampModel) o.amp.m = ampMeta(C).ampModel; // retrofitted amp: remember which Fusion it is
      if (w) { o.g = wsGroupMeta(w); o.pid = wsPid(w); o.rev = ((w.rev = w.rev || {})[n] || 0) + 1; if (plan.h) o.h = plan.h; else if (w === WS.cur && plan.pIdx >= 0) o.h = wsPHash(wsVariant(w, C, plan.pIdx)); }
      if (plan.lim) o.lim = plan.lim;
      fpePack(plan); if (plan.metaWarn.length) toast(plan.metaWarn.join(' · '), 1); }
    have = await upState(C, n);
    // delay record: bytes 10–11 are a per-device constant (FA253 c2 42, FA252 96 45) – keep the amp's own; keep its value for ways this preset doesn't have
    { let src = have.dly && have.dly[2] === 0x63 && have.dly[3] === 0x64 ? have.dly : null; // this slot empty? the constant is per device, so take it from another preset of the same amp
      for (let m = 1; m <= 3 && !src; m++) if (m !== n) { const d = await upRead(C, DLY_ADDR(m), false, 12); if (d[2] === 0x63 && d[3] === 0x64) src = d; }
      if (src) { plan.dly[10] = src[10]; plan.dly[11] = src[11]; plan.ch.forEach((c, k) => { if (!c) { plan.dly[4 + 2 * k] = src[4 + 2 * k]; plan.dly[5 + 2 * k] = src[5 + 2 * k]; } }); }
      else if (ampModel(C) !== 'FA253') throw new Error(_t('No valid delay record in this amp yet – upload one preset with HFD first, so Fusion Master can keep its device value.')); }
    const raw = C.st.raw, ampFir = !!(raw[31] >> (n - 1) & 1), ampIn = !ampFir && !!(raw[27 + n] & 0x80);
    const full = !!plan.isFir !== ampFir || (!plan.isFir && !plan.keepInFir && !!plan.inFir !== ampIn); // mode change: rewrite everything
    W = { full,
      bq: full || !plan.ch.every((c, k) => !c || upRecOk(have.bq[k], c.crc)),
      dly: full || !plan.dly.slice(0, 10).every((x, i) => x === have.dly[i]),
      fir: [0, 1, 2].map(k => !!(plan.isFir && plan.fir[k] && (full || !upRecOk(have.fir[k], plan.fir[k].crc)))),
      name: [0, 1, 2].map(k => !!(plan.isFir && plan.fir[k] && plan.names[k] && plan.names[k] !== have.name[k])),
      inFir: !!(!plan.isFir && plan.inFir && (full || !upRecOk(have.inFir, plan.inFir.crc) || plan.inFir.name !== have.inName)) };
    W.meta = !!(plan.meta && (plan.isFir ? W.fir[2] || upMetaKey(have.meta) !== upMetaKey(plan.mainObj) : full || upMetaKey(have.meta) !== upMetaKey(plan.mainObj)));
    W.mx = [0, 1].map(k => !!(plan.isFir && plan.meta && plan.ext && plan.ext[k] && (W.fir[k] || fpeWKey(have.ext && have.ext[k]) !== fpeWKey(plan.extObj[k])))); // way 1/2 blocks: rewritten with their taps, or alone (second sector of the way)
    W.metaOnly = W.meta && plan.isFir && !W.fir[2] && !!plan.fir[2]; // way-3 FIR unchanged: only rewrite its second sector (end of the taps + FPE data)
    W.metaIir = W.meta && (!plan.isFir || !plan.fir[2]); // IIR, or a 2-channel amp without way 3: the sector holding the FPE block is otherwise unused – erase it and write the block
    const p27 = plan.isFir ? 0x77 : plan.inFir ? (0x80 | (plan.inFir.on ? 0x08 : 0)) : plan.keepInFir ? (raw[27 + n] & 0x88) : 0;
    W.flags = full || raw[27 + n] !== p27 || !!(raw[31] >> (n - 1) & 1) !== !!plan.isFir;
    const any = W.bq || W.dly || W.fir.some(Boolean) || W.name.some(Boolean) || W.inFir || W.meta || W.mx.some(Boolean) || W.flags;
    U.what = [W.full ? _t('mode change – everything') : '', W.bq ? 'Biquads' : '', W.fir.map((f, k) => f ? `FIR ${k + 1}` : '').filter(Boolean).join(', '), W.inFir ? _t('input FIR') : '', W.meta || W.mx.some(Boolean) ? _t('FPE data') : '', W.dly && !W.bq ? 'Delays' : ''].filter(Boolean).join(' · ');
    if (!any) { U.skipped = true; U.what = _t('nothing – slot was already up to date'); }
    else {
      U.steps = 2 + (W.bq ? 9 : 0) + (W.dly ? 1 : 0) + W.fir.filter(Boolean).length * 26 + (W.inFir ? 73 : 0) + (W.meta ? (W.metaOnly ? 10 : W.metaIir ? 2 : 1) : 0) + W.mx.reduce((a, m, k) => a + (m ? (W.fir[k] ? 1 : 11) : 0), 0) + 2; U.done = 0;
      // 1. mute (bit 7); the active preset stays as it is
      let p = statusPacketOf(C); p[6] |= 0x80; await ampSendC(C, [...p], [0x05]); muted = true; step(_t('muted'));
      // 2. biquads (one shared sector for all three ways) + delays
      // ways the preset doesn't have (2-channel amps) are skipped like HFD does: no record change, their pages stay erased
      if (W.bq) { let first = true; for (let k = 0; k < 3; k++) { const c = plan.ch[k]; if (!c) continue;
        await upSmall(C, BQ_REC(n, k) + 3, [0xff]);
        if (first) await upErase(C, BQ_ADDR(n, 0));
        await upPage(C, BQ_ADDR(n, k), c.bq.slice(0, 256)); step(_t('way {k}: page {p}', { k: k + 1, p: 1 }));
        await upPage(C, BQ_ADDR(n, k) + 256, c.bq.slice(256, 512)); step(_t('way {k}: page {p}', { k: k + 1, p: 2 }));
        if (first) await upSmall(C, DLY_ADDR(n), plan.dly); first = false;
        await upSmall(C, BQ_REC(n, k), [c.crc & 255, c.crc >> 8, 0, 0x63]); step(_t('way {k}: checksum set', { k: k + 1 })); } }
      else if (W.dly) { await upSmall(C, DLY_ADDR(n), plan.dly); step('Delays'); }
      // 3. FIR per way – only the changed ones
      for (let k = 0; k < 3; k++) { if (!W.fir[k]) continue; const F = plan.fir[k], A = FIR_ADDR(n, k);
        await upSmall(C, FIR_REC(n, k) + 3, [0xff]);
        await upErase(C, A); await upErase(C, A + 0x1000); step(_t('FIR way {k}: erased', { k: k + 1 }));
        for (let pg = 0; pg < 24; pg++) { await upPage(C, A + pg * 256, F.data.slice(pg * 256, pg * 256 + 256)); step(_t('FIR way {k}: page {p}/24', { k: k + 1, p: pg + 1 })); }
        if (k < 2 && W.mx[k]) { const B = plan.ext[k]; for (let o = 0; o < B.length; o += 256) await upPage(C, EXT_ADDR(n, k) + o, B.slice(o, o + 256)); step(_t('FPE data way {k} written', { k: k + 1 })); }
        await upSmall(C, FIR_REC(n, k), [F.crc & 255, F.crc >> 8, 0, 0x63]); step(_t('FIR way {k}: checksum set', { k: k + 1 })); }
      for (let k = 0; k < 3; k++) if (W.name[k] || W.fir[k] && plan.names[k]) { const nm = new Uint8Array(32); [...plan.names[k]].forEach((ch, i) => nm[i] = ch.charCodeAt(0) & 0x7f); await upSmall(C, NAME_ADDR(n, k), nm); }
      // 3a. input FIR (4500 taps), the HFD way
      if (W.inFir) { const A = FIR_ADDR(n, 0), F = plan.inFir;
        await upSmall(C, INFIR_REC(n) + 3, [0xff]);
        for (let sc = 0; sc < 5; sc++) await upErase(C, A + sc * 0x1000); step(_t('input FIR: erased'));
        for (let pg = 0; pg < 71; pg++) { await upPage(C, A + pg * 256, F.data.slice(pg * 256, pg * 256 + 256)); step(_t('input FIR: page {p}/71', { p: pg + 1 })); }
        await upSmall(C, INFIR_REC(n), [F.crc & 255, F.crc >> 8, 0, 0x63]);
        const nm = new Uint8Array(32); [...F.name].forEach((ch, i) => nm[i] = ch.charCodeAt(0) & 0x7f); await upSmall(C, INFIR_NAME(n), nm); step(_t('input FIR: checksum set')); }
      // 3b'. way 1/2 FPE blocks whose taps stay: rewrite the way's second sector (taps pages 17–24 + its FPE block)
      for (const k of [0, 1]) { if (!W.mx[k] || W.fir[k]) continue; const F = plan.fir[k], A = FIR_ADDR(n, k), B = plan.ext[k];
        await upSmall(C, FIR_REC(n, k) + 3, [0xff]); await upErase(C, A + 0x1000); step(_t('FIR way {k}, second sector: erased', { k: k + 1 }));
        for (let pg = 16; pg < 24; pg++) { await upPage(C, A + pg * 256, F.data.slice(pg * 256, pg * 256 + 256)); step(_t('FIR way {k}: page {p}/24', { k: k + 1, p: pg + 1 })); }
        for (let o = 0; o < B.length; o += 256) await upPage(C, EXT_ADDR(n, k) + o, B.slice(o, o + 256)); step(_t('FPE data way {k} written', { k: k + 1 }));
        await upSmall(C, FIR_REC(n, k), [F.crc & 255, F.crc >> 8, 0, 0x63]); }
      // 3b. FPE filter data. If the way-3 FIR is unchanged, rewrite just its second sector (pages 17–24 + FPE data)
      if (W.metaOnly) { const F = plan.fir[2], A = FIR_ADDR(n, 2);
        await upSmall(C, FIR_REC(n, 2) + 3, [0xff]); await upErase(C, A + 0x1000); step(_t('FIR way 3, second sector: erased'));
        for (let pg = 16; pg < 24; pg++) { await upPage(C, A + pg * 256, F.data.slice(pg * 256, pg * 256 + 256)); step(_t('FIR way {k}: page {p}/24', { k: 3, p: pg + 1 })); }
        await upSmall(C, FIR_REC(n, 2), [F.crc & 255, F.crc >> 8, 0, 0x63]); }
      if (W.metaIir) { await upErase(C, FIR_ADDR(n, 2) + 0x1000); step(_t('FPE sector erased')); }
      if (W.meta) { for (let o = 0; o < plan.meta.length; o += 256) await upPage(C, META_ADDR(n) + o, plan.meta.slice(o, o + 256)); step(_t('FPE filter data written')); }
      // 4. FIR flags in the status packet (byte 27+n, byte 31)
      p = statusPacketOf(C); p[6] |= 0x80; p[27 + n] = p27; if (plan.isFir) p[31] |= 1 << (n - 1); else p[31] &= ~(1 << (n - 1));
      await ampSendC(C, [...p], [0x05]); step(_t('flags set'));
      if (W.meta) { const w = wsOf(C.info.serial); if (w) (w.rev = w.rev || {})[n] = plan.metaObj.rev; }
    }
  } catch (e) { err = e; U.log.push(_t('aborted:') + ' ' + e.message); }
  // 5. always unmute again
  if (muted) { try { await sleep(200); ampStatusC(C, await ampSendC(C, [0x06, 0x02], [0x05])); const p = statusPacketOf(C); p[6] &= 0x7f; ampStatusC(C, await ampSendC(C, [...p], [0x05])); } catch (e) { U.log.push(_t('unmuting failed:') + ' ' + e.message); } }
  // 6. read back: everything written in full, skipped parts via their checksum records
  let verify = [], verr = null;
  if (!err) try { U.msg = _t('reading back …'); show_();
    for (let k = 0; k < 3; k++) { if (!plan.ch[k]) continue; const r = await upRead(C, BQ_REC(n, k), false, 4);
      const b = W.bq ? await upRead(C, BQ_ADDR(n, k), true, 304) : null;
      verify.push({ what: `${_t('Way')} ${k + 1} Biquads${W.bq ? '' : ' (' + _t('unchanged') + ')'}`, ok: (!b || b.every((x, i) => x === plan.ch[k].bq[i])) && upRecOk(r, plan.ch[k].crc) }); }
    if (plan.isFir) for (let k = 0; k < 3; k++) { const F = plan.fir[k]; if (!F) continue; const r = await upRead(C, FIR_REC(n, k), false, 4);
      const b = W.fir[k] ? await upRead(C, FIR_ADDR(n, k), true, 6000) : (k === 2 ? W.metaOnly : W.mx[k]) ? await upRead(C, FIR_ADDR(n, k) + 4096, true, 6000 - 4096) : null, off = W.fir[k] ? 0 : 4096;
      verify.push({ what: `${_t('Way')} ${k + 1} FIR${W.fir[k] ? '' : ' (' + _t('unchanged') + ')'}`, ok: (!b || b.every((x, i) => x === F.data[off + i])) && upRecOk(r, F.crc) }); }
    if (!plan.isFir && plan.inFir) { const F = plan.inFir, r = await upRead(C, INFIR_REC(n), false, 4), b = W.inFir ? await upRead(C, FIR_ADDR(n, 0), true, 18000) : null;
      verify.push({ what: `${_t('Input FIR')}${W.inFir ? '' : ' (' + _t('unchanged') + ')'}`, ok: (!b || b.every((x, i) => x === F.data[i])) && upRecOk(r, F.crc) }); }
    if (W.meta) { const b = await upRead(C, META_ADDR(n), true, plan.meta.length); verify.push({ what: _t('FPE filter data'), ok: b.every((x, i) => x === plan.meta[i]) }); }
    for (const k of [0, 1]) if (W.mx[k]) { const b = await upRead(C, EXT_ADDR(n, k), true, plan.ext[k].length); verify.push({ what: `${_t('FPE filter data')} ${_t('Way')} ${k + 1}`, ok: b.every((x, i) => x === plan.ext[k][i]) }); }
    const d = await upRead(C, DLY_ADDR(n), false, 12); verify.push({ what: 'Delays', ok: d.slice(0, 10).every((x, i) => x === plan.dly[i]) });
    await ampCheckValid(C);
  } catch (e) { verr = e; }
  C.busy = false; C.U = null; U.running = false; U.result = { err, verr, verify, n, when: new Date().toLocaleTimeString(), what: U.what, skipped: !!U.skipped }; U.skipped = false;
  const good = !err && !verr && verify.every(v => v.ok);
  if (U === UP) { if (good && !WS.busy && UP.srcIdx != null) wsMarkSent(C, UP.srcIdx);
    toast(err ? _t('Upload aborted:') + ' ' + err.message : verr ? _t('Written, but verification was interrupted – please use “Verify”') : good ? `Preset ${n}: ${U.result.skipped ? _t('was already up to date') : _t('uploaded and verified') + ' (' + U.result.what + ')'}` : _t('Uploaded, but the read-back differs'), !good);
    renderAmp(); }
  return U.result;
}
async function ampVerify(C, plan, n) {
  if (UP.running) return; UP.running = true; UP.msg = _t('checking …'); UP.prog = 1; renderUpload(); C.busy = true; const verify = []; let verr = null;
  try {
    for (let k = 0; k < 3; k++) { if (!plan.ch[k]) continue; const b = await upRead(C, BQ_ADDR(n, k), true, 304), r = await upRead(C, BQ_REC(n, k), false, 4);
      verify.push({ what: `${_t('Way')} ${k + 1} Biquads`, ok: b.every((x, i) => x === plan.ch[k].bq[i]) && r[3] === 0x63 && (r[0] | r[1] << 8) === plan.ch[k].crc }); }
    if (plan.isFir) for (let k = 0; k < 3; k++) { const F = plan.fir[k]; if (!F) continue; const b = await upRead(C, FIR_ADDR(n, k), true, 6000), r = await upRead(C, FIR_REC(n, k), false, 4);
      verify.push({ what: `${_t('Way')} ${k + 1} FIR`, ok: b.every((x, i) => x === F.data[i]) && r[3] === 0x63 && (r[0] | r[1] << 8) === F.crc }); }
    const d = await upRead(C, DLY_ADDR(n), false, 12); verify.push({ what: 'Delays', ok: d.slice(0, 10).every((x, i) => x === plan.dly[i]) });
    await ampCheckValid(C);
  } catch (e) { verr = e; }
  C.busy = false; UP.running = false; UP.result = { err: null, verr, verify, n, when: new Date().toLocaleTimeString() };
  toast(verr ? _t('verification interrupted:') + ' ' + verr.message : verify.every(v => v.ok) ? _t('Slot {n} verified: everything matches', { n }) : _t('read-back differs'), !!verr || !verify.every(v => v.ok)); renderAmp();
}
function renderUpload() {
  const el = $('#ampUp'); if (!el) return;
  if (!S.model) { el.innerHTML = `<p class="muted">${_t('Load a config in the “Crossover” tab first; then a preset from it can go into the amp.')}</p>`; return; }
  const C = AMP, src = UP.src != null ? UP.src : S.pi, tgt = UP.tgt || 1, P = S.model.presets[src];
  const active = C.st && C.st.preset === tgt, R = UP.report, allPass = R && R.every(t => t.pass);
  const res = UP.result;
  el.innerHTML = `<div class="bar">
    <label class="field">${_t('from config')} <select id="upSrc">${S.model.presets.map((p, i) => `<option value="${i}" ${i === src ? 'selected' : ''}>Preset ${p.index} (${p.apptype === '1' ? 'FIR' : 'IIR'})</option>`).join('')}</select></label>
    <label class="field">→ ${_t('into {a}, slot', { a: ampNameOf(C) || C.info.serial || 'Amp' })} <select id="upTgt">${[1, 2, 3].map(n => `<option ${n === tgt ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <button id="upCheck" class="sm">${_t('Check')}</button>
    <label class="cb" title="${_t('FPE_META_TIP')}"><input type="checkbox" id="upMeta" ${metaOn() ? 'checked' : ''}> ${_t('Write FPE data to the amp – filters, speaker group and models')}</label>
    <button id="upGo" class="pri sm" ${allPass && !active && C.allowWrite && !UP.running ? '' : 'disabled'}>${_t('Upload')}</button></div>
    ${active ? `<p class="bad">${_t('Slot {n} is active right now. Switch to another preset first – nothing is ever written into a running preset.', { n: tgt })}</p>` : ''}
    ${R ? `<table class="gt">${R.map(t => `<tr><td>${t.pass ? '<span class="ok">✓</span>' : '<span class="bad">✗</span>'}</td><td>${t.name}</td><td class="muted">${t.info}</td></tr>`).join('')}</table>
      <p>${allPass ? `<span class="ok">${_t('All checks passed.')}</span>` : `<span class="bad">${_t('Cannot be uploaded – fix the points marked in red first.')}</span>`}</p>` : `<p class="muted">${_t('“Check” encodes the preset the way HFD does and tests it without sending anything.')}</p>`}
    ${UP.running ? `<div class="upbar"><i style="width:${Math.round(UP.prog * 100)}%"></i></div><p class="muted">${UP.msg || ''}</p>` : ''}
    ${res && !UP.running ? `<p>${res.err ? `<span class="bad">${_t('Aborted')} (${res.when}): ${res.err.message}</span> – ${_t("slot {n} stays invalid; the amp won't play it.", { n: res.n })}` : res.verr ? `<span class="bad">${_t('Everything was written, but the verification afterwards was interrupted ({e}).', { e: res.verr.message })}</span> <button id="upVerify" class="sm">${_t('Verify')}</button>` : `${_t('Result')} ${res.when}${res.what ? ` (${_t('written:')} ${res.what})` : ''}: ${res.verify.map(v => `${v.ok ? '<span class="ok">✓</span>' : '<span class="bad">✗</span>'} ${v.what}`).join(' · ')}`}</p>${UP.log.length ? `<p class="muted">${UP.log.join(' · ')}</p>` : ''}` : ''}`;
  const vb = $('#upVerify'); if (vb) vb.onclick = () => UP.plan && ampVerify(C, UP.plan, res.n);
  $('#upSrc').onchange = e => { UP.src = +e.target.value; UP.report = null; renderUpload(); };
  $('#upTgt').onchange = e => { UP.tgt = +e.target.value; renderUpload(); };
  $('#upMeta').onchange = e => { store.set('metaWrite', e.target.checked); UP.report = null; UP.plan = null; renderUpload(); wsStripRender(); };
  $('#upCheck').onclick = () => { try { UP.plan = ampEncode(S.model.presets[src], AMP); UP.report = ampValidate(UP.plan); } catch (e) { UP.report = [{ name: _t('Encoding'), pass: false, info: e.message }]; } renderUpload(); };
  $('#upGo').onclick = () => { const P = S.model.presets[src];
    if (!ampUntestedOk([C])) return;
    if (!confirm(_t('Write preset {p} ({m}) from the config into “{a}”, slot {n}?', { p: P.index, m: modeEd(P), a: ampNameOf(C) || C.info.serial, n: tgt }) + '\n\n' + _t('Only what differs from the amp gets written. The amp is muted meanwhile.') + inFirWarn(C, tgt, P))) return;
    UP.plan = ampEncode(P, AMP); UP.report = ampValidate(UP.plan); if (!UP.report.every(t => t.pass)) { renderUpload(); return; }
    UP.srcIdx = +P.index === tgt ? src : null; ampUpload(C, UP.plan, tgt); };
}

// ================= Amp → editor =================
function ampDecodeExact(c, first) { // find parameters whose 24-bit encoding gives exactly the amp's values – preferring "round" numbers
  const d = ampDecode(c, first); if (!d || d.type === 'ftUnity' || d.type === '?' || d.f == null) return d;
  const LSB = 3 / 16777216;
  if (d.type === 'ftLT') { // four parameters: look for round values that encode exactly
    const okLT = (f, q, fp, qp) => { const x = DSP.design({ type: 'ftLT', f, q, fp, qp }, 93750), k = first ? c.b0 / x.b[0] : 1;
      return [x.b[0] * k - c.b0, x.b[1] * k - c.b1, x.b[2] * k - c.b2, x.a[0] - c.a1, x.a[1] - c.a2].every(v => Math.abs(v) <= LSB); };
    const nr = (v, dec, n) => { const st = Math.pow(10, -dec), c0 = Math.round(v / st) * st, o = []; for (let i = -n; i <= n; i++) o.push(+(c0 + i * st).toFixed(dec)); return o.filter(x => x > 0); };
    for (const dec of [[0, 2], [1, 2], [1, 3]]) for (const f of nr(d.f, dec[0], dec[0] ? 4 : 1)) for (const fp of nr(d.fp, dec[0], dec[0] ? 4 : 1))
      for (const q of nr(d.q, dec[1], dec[1] === 2 ? 3 : 8)) for (const qp of nr(d.qp, dec[1], dec[1] === 2 ? 3 : 8)) if (okLT(f, q, fp, qp)) return Object.assign({}, d, { f, q, fp, qp, exact: true });
    return d; }
  const hasG = d.type === 'ftBoostCut' || d.type === 'ftLowShelf' || d.type === 'ftHighShelf';
  const fits = (f, q, g) => { const x = DSP.design({ type: d.type, f, q, gain: g }, 93750); if (!x) return false; const k = first ? c.b0 / x.b[0] : 1;
    return Math.abs(x.b[0] * k - c.b0) <= LSB && Math.abs(x.b[1] * k - c.b1) <= LSB && Math.abs(x.b[2] * k - c.b2) <= LSB && Math.abs(x.a[0] - c.a1) <= LSB && Math.abs(x.a[1] - c.a2) <= LSB; };
  const near = (v, dec, n) => { const st = Math.pow(10, -dec), c0 = Math.round(v / st) * st, out = [];
    for (let i = 0; i <= n; i++) { out.push(+(c0 + i * st).toFixed(dec)); if (i) out.push(+(c0 - i * st).toFixed(dec)); } return out; };
  const fC = [...near(d.f, 0, 1), ...near(d.f, 1, 3), ...near(d.f, 2, 3)].filter(x => x > 0), qC = [...near(d.q, 2, 2), ...near(d.q, 3, 12)].filter(x => x > 0);
  const gC = hasG ? [...near(d.gain, 1, 2), ...near(d.gain, 2, 6)].map(x => +x) : [0];
  for (const f of fC) for (const q of qC) for (const g of gC) if (fits(f, q, g)) return Object.assign({}, d, { f, q, gain: g, exact: true });
  return d;
}
async function ampImport(C, n, fresh, quiet) {
  if (!S.model) { toast(_t('Load a config first (as the layout template)'), 1); return; }
  const p = S.model.presets.find(x => +x.index === n); if (!p) { toast(_t("Preset {n} doesn't exist in the config", { n }), 1); return; }
  let P = C.presets[n]; if (!P || fresh) { C.busy = true; try { P = await ampReadOne(C, n); } catch (e) { toast(_t('Read:') + ' ' + e.message, 1); C.busy = false; return; } C.busy = false; } if (!P) return;
  if (P.ch.some(a => !a.valid && a.blank)) { toast(_t('Slot {n} in the amp is empty', { n }), 1); return; }
  const R = S.refs[p.index], warn = [], fs = S.fs, flags = C.st ? C.st.raw[27 + n] : 0, isFir = (flags >> 4 & 7) !== 0;
  p.channels.forEach(ch => { const k = +ch.group - 1, A = P.ch[k]; if (!A) return;
    const slots = R.ch[ch.group].bqs, bq = []; let gk = 1;
    A.bq.forEach((c, i) => { const o = slots[i]; if (!o) return; const d = ampDecodeExact(c, i === 0);
      if (i === 0 && d.k != null) gk = d.k;
      if (d.type === '?') { warn.push(`${ch.name} BQ${i + 1}: ${_t('not recognised – skipped')}`); }
      const base = { id: o.getAttribute('id'), title: o.getAttribute('title'), raw: null, rawG: 0, lin: false, known: true };
      if (d.type === 'ftUnity' || d.type === '?') bq.push(Object.assign(base, { enabled: false, type: 'ftUnity', f: 1000, gain: 0, q: 0.707 }));
      else { if (d.err > 1e-5) warn.push(`${ch.name} BQ${i + 1}: ${_t('decoding inexact')}`); bq.push(Object.assign(base, { enabled: true, type: d.type, f: d.f, gain: d.gain || 0, q: d.q }, d.type === 'ftLT' ? { fp: d.fp, qp: d.qp } : {})); } });
    ch.bq = bq; detectXO(ch); ch.bq.forEach(b => b.link = undefined);
    ch.gain = Math.round(20 * Math.log10(Math.abs(gk)) * 100) / 100; ch.invert = (gk < 0) !== !!ampMeta(C).inv; // the speaker's own polarity flip is not part of the model
    ch.delay = Math.round(A.delay * 1e6 / fs);
    if (isFir && ch.fir && A.fir) { const key = `amp:${C.info.serial}:${n}:${k}`; S.firData[key] = A.fir.c.slice();
      Object.assign(ch.fir, { src: 'file', key, loaded: true, enabled: !!(flags >> k & 1), n: 1500, file: A.fir.name || `Amp_${ch.name}.txt` });
      const mw = P.fpe && P.fpe.ways && P.fpe.ways[k]; if (mw && mw.crc === A.fir.crc && mw.sp) ch.fir._spec = mw.sp; }
    else if (ch.fir && !isFir) ch.fir.enabled = false;
  });
  if (C.dly) { const o = 4 + 12 * (n - 1); p.gdelay = Math.round((C.dly[o] | C.dly[o + 1] << 8) * 1e6 / fs); }
  p.apptype = isFir ? '1' : '0'; if (P.fpe) { if (P.fpe.pn) p.name = String(P.fpe.pn).slice(0, 20); if (Array.isArray(P.fpe.xu)) p.unl = P.fpe.xu.filter(x => typeof x === 'string'); } autoLink(p);
  if (P.fpe && Array.isArray(P.fpe.cn)) p.channels.forEach(ch => { const k = +ch.group - 1, nm = P.fpe.cn[k]; if (nm && /^Out \d$/.test(ch.name)) ch.name = String(nm).slice(0, 31); }); // neutral layout: take the way names stored in the amp
  if (!p.infir && P.inFir && typeof inFirEnsure === 'function') inFirEnsure(p);
  const keepGen = p.infir && P.inFir && P.inFir.ok && typeof inFirGen === 'function' && inFirGen(p) && (() => { const g = genInFir(p).c; return g.length === P.inFir.c.length && g.every((v, i) => Math.abs(v - P.inFir.c[i]) < 1e-6); })(); // our computed FIR came back: stay 'computed'
  if (p.infir && !keepGen) { if (!isFir && P.inFir && P.inFir.ok) { const key = p.index + '/in#' + (++S.firSeq); S.firData[key] = P.inFir.c.slice(); Object.assign(p.infir, { src: 'file', key, loaded: true, enabled: P.inFir.on, n: 4500, file: P.inFir.name || 'Amp_Input.txt' }); }
    else Object.assign(p.infir, { loaded: false, enabled: false, file: '', n: 0 }); }
  else if (P.inFir && !keepGen) warn.push(_t("slot {n} has an input FIR but the loaded config has no input-FIR object – it isn't taken over", { n }));
  if (P.inFir && !P.inFir.ok) warn.push(_t('input FIR in slot {n}: checksum mismatch', { n }));
  const ad = isFir ? firAutoAll(S.model, (pp, cc) => pp === p) : []; 
  S.pi = S.model.presets.indexOf(p); commit(); renderAll();
  // cross-check: re-encode the editor preset and compare with the amp
  let worst = 0; try { const pl = ampEncode(p, AMP); pl.ch.forEach((c, k) => { if (!c) return; c.coefs.forEach((a, i) => { const b = P.ch[k].bq[i]; [b.b2, b.b1, b.b0, b.a2, b.a1].forEach((v, j) => worst = Math.max(worst, Math.abs(v - a[j]))); }); }); } catch (e) { warn.push(_t('cross-check:') + ' ' + e.message); }
  const okTxt = worst < 2e-6 ? _t('identical') : `max Δ ${worst.toExponential(1)}`;
  if (!quiet) toast((ad.length ? `${_t('FPE FIR recognised')} (${ad.join(', ')}) · ` : '') + _t('Preset {n} from “{a}” in the editor ({m})', { n, a: ampNameOf(C) || C.info.serial, m: isFir ? 'FIR' : 'IIR' }) + ` · ${_t('cross-check')} ${okTxt} · ${_t('Ctrl+Z undoes it')}${warn.length ? ' · ' + _t('{n} notes', { n: warn.length }) : ''}`, worst >= 2e-6 || warn.length > 0);
  if (warn.length) console.warn(warn.join('\n'));
  UP.importNote = { n, worst, warn, when: new Date().toLocaleTimeString() };
  if (worst < 2e-6 && !warn.length) wsMarkSent(C, S.pi); wsStripRender();
}

// ================= Project file (.fm.json; .fpe.json from older versions still loads) =================
function projectSave() {
  if (!S.model) { toast(_t('No project loaded'), 1); return; }
  const o = { fpe: 1, saved: new Date().toISOString(), name: S.fileName, xml: buildXML(), geo: S.geo || store.get('geo', null), drivers: store.get('drivers', []),
    meas: S.meas || {}, ampNames: ampNames(), ampMeta: ampMetaAll() };
  Object.assign(o, wsProject()); o.xml = buildXML(); o.name = S.fileName; o.meas = S.meas || {};
  const cnt = store.get('cntprj', 0) + 1; store.set('cntprj', cnt);
  const base = (S.fileName || 'project').replace(/\.(xml|json)$/i, '').replace(/(\.fpe|\.fm)?(_p\d+)?$/i, '');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(o)], { type: 'application/json' }));
  a.download = `${base}_p${String(cnt).padStart(3, '0')}.fm.json`; a.click(); toast(_t('Project saved:') + ' ' + a.download);
}
function projectLoad(text, name) {
  const o = JSON.parse(text); if (!o || o.fpe !== 1 || !o.xml) throw new Error(_t('Not a Fusion Master project file'));
  if (o.ws && o.ws.length) wsProjectLoad(o.ws); else loadXML(o.xml, o.name || name);
  if (o.geo) { S.geo = o.geo; store.set('geo', o.geo); }
  if (o.drivers) { store.set('drivers', o.drivers); if (typeof DRV !== 'undefined') { DRV.list.length = 0; drvLoadStore(); } }
  if (o.meas) S.meas = o.meas;
  if (o.ampNames) { const m = Object.assign(ampNames(), o.ampNames); try { localStorage.setItem('fpe.ampNames', JSON.stringify(m)); } catch (e) {} }
  if (o.ampMeta) { const m = Object.assign(ampMetaAll(), o.ampMeta); try { localStorage.setItem('fpe.ampMeta', JSON.stringify(m)); } catch (e) {} }
  renderAll(); toast(`${_t('Project loaded:')} ${name}`);
}

// ---- One click: the amp's running preset into the editor ----
async function ampActiveToEditor(C) {
  if (!C || !C.dev || !C.st) { toast(_t('No Fusion connected'), 1); return; }
  if (!S.model) { toast(_t('Open a config or project once – after that it works without HFD'), 1); return; }
  const n = C.st.preset; toast(_t('Reading preset {n} from “{a}” …', { n, a: ampNameOf(C) || C.info.serial }));
  await ampImport(C, n, true);
  if (typeof showTab === 'function') showTab('w');
}

function updEdAmpBtn() { const b = document.getElementById('bFromAmp'); if (!b) return; const c = !!AMP.dev; b.hidden = !c;
  if (c && S.model) { const p = S.model.presets[S.pi]; b.className = 'hbtn'; b.innerHTML = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M8 2.5v8M4.8 7.5 8 10.7l3.2-3.2M3 13.5h10"/></svg>${_t('From amp')}`; b.title = _t('Read slot {n} from “{a}” into this preset (Ctrl+Z undoes it)', { n: p.index, a: ampNameOf(AMP) || AMP.info.serial }); } }
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#tabs')) setTimeout(updEdAmpBtn, 0); });

// outputs as the setup assistant recorded them: [{ d: driver name, w: role }] – compact, empty entries as null
function fpeOut(C) { const o = (ampMeta(C).out || []).slice(0, ampChans(C) || 3).map(x => x && (x.drv || x.way) ? Object.fromEntries(Object.entries({ d: x.drv ? String(x.drv).slice(0, 40) : undefined, w: x.way || undefined }).filter(([, v]) => v !== undefined)) : null);
  return o.some(Boolean) ? o : null; }
function fpeOutAdopt(C, f) { // another browser wrote it: take it over where nothing is set here yet
  if (!Array.isArray(f.out)) return; const m = ampMeta(C); let ch = false;
  f.out.forEach((x, k) => { if (!x || !m.out[k]) return; if (x.d && !m.out[k].drv) { m.out[k].drv = String(x.d).slice(0, 40); ch = true; } if (x.w && !m.out[k].way) { m.out[k].way = x.w; ch = true; } });
  if (ch && !m.setup) m.setup = Date.now(); if (ch) ampSetMeta(C, m); }
function fpeInstAdopt(C, f) { // trim, delay, polarity and master EQ of this speaker, written by another browser
  const x = f.inst; if (!x || typeof x !== 'object') return; const m = ampMeta(C); let ch = false;
  if (typeof x.t === 'number' && typeof m.trim !== 'number') { m.trim = x.t; ch = true; } if (typeof x.d === 'number' && typeof m.dly !== 'number') { m.dly = x.d; ch = true; }
  if (x.i && m.inv == null) { m.inv = true; ch = true; } if (Array.isArray(x.e) && !m.meq) { m.meq = { on: true, bands: x.e.slice(0, 6).map(a => ({ type: 0, enabled: !!a[0], f: +a[1] || 1000, gain: +a[2] || 0, q: +a[3] || 1 })) }; ch = true; }
  if (ch) ampSetMeta(C, m); }
function fpeInst(C) { const am = ampMeta(C), ins = {}; if (typeof am.trim === 'number') ins.t = am.trim; if (typeof am.dly === 'number') ins.d = Math.round(am.dly); if (am.inv) ins.i = 1;
  if (am.meq && am.meq.bands && am.meq.bands.length) ins.e = am.meq.bands.map(b => [b.enabled ? 1 : 0, b.f, b.gain, b.q]); return Object.keys(ins).length ? ins : null; }
// what the FPE block of a slot should say about this speaker vs. what the amp's block says (for “not everything in the amp”)
const fpeKeyWant = (C, p) => JSON.stringify({ i: fpeInst(C), o: fpeOut(C) || null, s: ampMeta(C).spk || '', r: ampMeta(C).role || '', n: ampNameOf(C) || '', pn: (p && p.name) || '' });
const fpeKeyHave = f => f ? JSON.stringify({ i: f.inst || null, o: f.out || null, s: f.spk || '', r: (f.amp && f.amp.r) || '', n: (f.amp && f.amp.n) || '', pn: f.pn || '' }) : null;
{ const _u = ampUpload; ampUpload = async function (C, plan, n) { const r = await _u.apply(this, arguments); // keep our picture of the amp's FPE block current
    try { if (r && !r.err && !r.verr && r.verify.every(v => v.ok) && plan.metaObj && C.presets && C.presets[n]) C.presets[n].fpe = JSON.parse(JSON.stringify(plan.metaObj)); } catch (e) {} return r; }; }
