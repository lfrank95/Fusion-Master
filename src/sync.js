// ================= Sync: write only what differs, several amps in parallel =================
function wsMarkSentW(w, C, idx) { const M = wsModel(w); if (!M || !M.presets[idx]) return; const p = M.presets[idx];
  (w.sent[serOf(C)] = w.sent[serOf(C)] || {})[p.index] = wsPHash(wsVariant(w, C, idx, M)); }
async function syncEncode(job) { // build the plan inside the target speaker's workspace
  return wsWith(job.w, () => { const p = S.model.presets[job.idx]; const plan = wsEncodeFor(job.w, job.C, job.idx, +p.index);
    plan.h = wsPHash(wsVariant(job.w, job.C, job.idx)); plan.lim = limStored(job.w, job.idx, job.C) || undefined; return plan; }); }
const syncWhy = st => st === 'pending' ? _t('changed in the editor') : st === 'empty' ? _t('slot in the amp is empty') : _t('state unknown – will be compared, only differences get written');
function syncCollect() { // everything where the editor and the connected amps disagree
  wsStoreVals(WS.cur, serOf(AMP)); wsSave(); const out = [];
  for (const w of WS.list) { const M = wsModel(w); if (!M) continue;
    for (const C of wsAmps(w)) { if (!C.st) continue;
      M.presets.forEach((p, idx) => { const st = wsStateAt(w, C, idx); if (st === 'ok') return; const n = +p.index, run = C.st.preset === n;
        out.push({ kind: 'preset', w, C, idx, n, st, why: syncWhy(st), block: run ? _t('running right now – switch presets first') : null, on: !run && st !== 'empty' }); });
      const want = limWant(C); if (want && !limEq(want, limAmpVals(C))) out.push({ kind: 'lim', w, C, n: C.st.preset, ways: want, why: _t('Limiter of preset {n} (running)', { n: C.st.preset }), on: true }); } }
  out.forEach((j, i) => j.id = i); return out; }
async function syncRun(jobs) {
  if (WS.busy) return; jobs = jobs.filter(j => j.on && !j.block); if (!jobs.length) { toast(_t('Nothing to send')); return; }
  if (!ampUntestedOk([...new Set(jobs.map(j => j.C))])) { toast(_t('Not sent')); return; }
  wsStoreVals(WS.cur, serOf(AMP)); wsSave();
  for (const j of jobs) { j.res = ''; j.bad = false; if (j.kind !== 'preset') continue;
    try { j.plan = await syncEncode(j); const rep = ampValidate(j.plan); if (!rep.every(t => t.pass)) { j.res = _t('cannot be uploaded:') + ' ' + rep.filter(t => !t.pass).map(t => t.name).join(', '); j.bad = true; } }
    catch (e) { j.res = _t('encoding failed:') + ' ' + e.message; j.bad = true; } }
  [...new Set(jobs.map(j => j.C))].forEach(C => { C.allowWrite = true; });
  WS.busy = true; WS.sync = jobs; wsStripRender(); syncDlgRefresh();
  const amps = [...new Set(jobs.map(j => j.C))];
  await Promise.all(amps.map(async C => { const U = { running: false, log: [], prog: 0, msg: '' }; C.SU = U;
    for (const j of jobs.filter(x => x.C === C)) { if (j.bad) continue; j.run = true; syncDlgRefresh();
      if (j.kind === 'preset') {
        if (C.st && C.st.preset === j.n && !j.allowRun) { j.res = _t('running right now – skipped'); j.bad = true; j.run = false; continue; }
        const r = await ampUpload(C, j.plan, j.n, U), good = r && !r.err && !r.verr && r.verify.every(v => v.ok);
        j.res = good ? (r.skipped ? '✓ ' + _t('was already up to date') : '✓ ' + r.what) : '✗ ' + (r && r.err ? r.err.message : r && r.verr ? _t('verification interrupted:') + ' ' + r.verr.message : _t('read-back differs'));
        if (good) wsMarkSentW(j.w, C, j.idx); else j.bad = true;
        j.run = false; syncDlgRefresh(); if (!good) break; // stop this amp, let the others carry on
      } else { U.msg = 'Limiter …'; wsStripRender(); const ok = await limSend(C, j.ways); j.res = ok ? '✓ ' + _t('limiter in the amp') : '✗ ' + _t('limiter not applied'); j.bad = !ok; j.run = false; syncDlgRefresh(); }
    }
    C.SU = null; }));
  WS.busy = false; WS.sync = null; const bad = jobs.filter(j => j.bad);
  toast(bad.length ? _t('{a} of {b} done – {c} failed (details in the dialog or the Amp tab)', { a: jobs.length - bad.length, b: jobs.length, c: bad.length }) : _t(jobs.length === 1 ? 'In sync: 1 task done' : 'In sync: {n} tasks done', { n: jobs.length }), !!bad.length);
  wsStripRender(); syncDlgRefresh(); if (S.model) renderAll(); renderAmp();
  return jobs; }
// ---------- "Sync everything" dialog ----------
function syncOpen() { WS.dlg = { type: 'sync', items: syncCollect(), done: false }; wsDlgRender(); }
function syncDlgRefresh() { if (WS.dlg && WS.dlg.type === 'sync') wsDlgRender(); }
function syncHTML() {
  const D = WS.dlg, it = D.items, run = WS.busy;
  const rows = it.length ? it.map(j => `<label class="mem ${j.block ? 'muted' : ''}"><input type="checkbox" data-syi="${j.id}" ${j.on && !j.block ? 'checked' : ''} ${j.block || run || D.done ? 'disabled' : ''}>
      <b class="rl">${esc(ampTag(j.C))}</b><span>${esc(wsLabel(j.w))} · ${j.kind === 'preset' ? `Preset ${j.n}` : 'Limiter'}<br><small class="muted">${esc(j.block || j.why)}</small></span><span class="sp"></span>
      <small class="${j.bad ? 'bad' : j.res ? 'ok' : 'muted'}">${j.run ? (j.C.SU ? esc(j.C.SU.msg || '…') + ` ${Math.round((j.C.SU.prog || 0) * 100)} %` : '…') : esc(j.res || '')}</small></label>`).join('')
    : `<p class="muted">${_t('Everything is in sync – the editor and all connected amps match.')}</p>`;
  const n = it.filter(j => j.on && !j.block).length, locked = [...new Set(it.filter(j => j.on && !j.block && !j.C.allowWrite).map(j => ampTag(j.C)))];
  return `<div class="dlg" role="dialog" aria-label="${_t('Sync everything')}">
    <div class="dh"><b>${_t('Sync everything')}</b><span class="sp"></span><button class="ghost" id="wdX" aria-label="${_t('Close')}" ${run ? 'disabled' : ''}>×</button></div>
    ${rows}
    <p class="note">${_t('SYNC_NOTE')}</p>
    <div class="db">${D.done ? '' : `<button class="sm" id="syRe">${_t('Check again')}</button>`}<span class="sp"></span><button class="sm" id="wdNo" ${run ? 'disabled' : ''}>${D.done ? _t('Close') : _t('Cancel')}</button>${D.done ? '' : `<button class="sm blue" id="syGo" ${n && !run ? '' : 'disabled'}>${run ? _t('running …') : `${_t('Sync')}${n ? ` (${n})` : ''}`}</button>`}</div></div>`; }
function syncClick(e) { const D = WS.dlg; if (e.target.closest('#syRe')) { D.items = syncCollect(); wsDlgRender(); return; }
  if (e.target.closest('#syGo')) { syncRun(D.items).then(() => { D.done = true; wsDlgRender(); }); } }
function syncChange(t) { const D = WS.dlg, j = D.items.find(x => String(x.id) === t.dataset.syi); if (j) j.on = t.checked; wsDlgRender(); }
