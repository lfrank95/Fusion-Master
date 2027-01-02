// ================= Set-up assistant for amps Fusion Master doesn't know yet =================
// Opens after the presets of a new amp were read (read-only) when the amp carries no FPE data and this browser
// knows nothing about it. It only stores settings here; nothing is written to the amp, no sound is played.
// The bridge (BTL) switch is shown greyed out: its bytes are not known, Fusion Master never switches it.
const SU_MODELS = { FA122: 2, FA123: 3, FA251: 1, FA252: 2, FA253: 3, FA501: 1, FA502: 2, FA503: 3, 'DSP3-213': 3 };
const SU_ROWS = [['FA12x', 'small series', [null, 'FA122', 'FA123']], ['FA25x', 'medium series', ['FA251', 'FA252', 'FA253']], ['FA50x', 'large series', ['FA501', 'FA502', 'FA503']]];
// role → way label used everywhere else (ampMeta().out[].way), sort order, colour
const SU_ROLES = [['Woofer', 'LF', 1, '#e8873a'], ['Midrange', 'MF', 2, '#58c48b'], ['Tweeter', 'HF', 3, '#5aa9f0'], ['Subwoofer', 'Sub', 0, '#c58af0'], ['Full range', 'Full', 1.5, '#f0d35a'], ['unused output', '', 9, '#4a5561']];
const SU_DEF = { 1: ['Subwoofer'], 2: ['Woofer', 'Tweeter'], 3: ['Woofer', 'Midrange', 'Tweeter'] };
const SU_SUGG = { 1: [['Subwoofer', ['Subwoofer']], ['Full range', ['Full range']]], 2: [['Low + high', ['Woofer', 'Tweeter']], ['Low + mid', ['Woofer', 'Midrange']], ['Sub + sub', ['Subwoofer', 'Subwoofer']]], 3: [['Low + mid + high', ['Woofer', 'Midrange', 'Tweeter']], ['Sub + low + high', ['Subwoofer', 'Woofer', 'Tweeter']]] };
let SU = null; const SU_Q = [], SU_ASKED = {};
function suNeeded(C) { // new to this browser and no FPE data in the amp
  if (!C || !C.info || !serOf(C)) return false; const m = ampMeta(C);
  if (m.setup || m.spk || (m.role && m.role !== '–') || m.out.some(o => o && o.way)) return false;
  return ![1, 2, 3].some(n => C.presets && C.presets[n] && C.presets[n].fpe); }
function suCheck(C) { if (!suNeeded(C) || SU_ASKED[serOf(C)]) return false; SU_ASKED[serOf(C)] = 1; suOpen(C); return true; }
function suOpen(C) {
  if (SU && SU.C !== C) { if (!SU_Q.includes(C)) SU_Q.push(C); return; }
  const m = ampMeta(C), own = ampIsOem(C) ? '' : ampFusionModel(C), model = own || m.ampModel || '', n = SU_MODELS[model] || 0;
  const out = m.out.slice(0, n || 3), roles = n ? out.slice(0, n).map((o, k) => { const r = SU_ROLES.find(x => x[1] && x[1] === o.way); return r ? r[0] : SU_DEF[n][k]; }) : [];
  SU = { C, step: 1, own, model, dsp: model === 'DSP3-213', roles, chassis: n ? out.slice(0, n).map(o => o.drv || '') : [], spk: m.spk || '', grp: (() => { const w = wsOf(serOf(C)); return w && w.members.length > 1 ? w.id : 'new'; })(), grpName: '', role: m.role && m.role !== '–' ? m.role : 'Mono', done: false };
  suRender(); }
function suSetModel(x) { const n = SU_MODELS[x]; SU.model = x; SU.roles = SU_DEF[n].slice(); SU.chassis = Array(n).fill(''); }
function suWays() { // the connected outputs, sorted by role, with names (Sub 1, Sub 2 …)
  const R = SU.roles.map((r, i) => ({ r, i, d: SU_ROLES.find(x => x[0] === r) })).filter(x => x.d && x.d[1]); const cnt = {}, seen = {};
  R.forEach(x => cnt[x.d[1]] = (cnt[x.d[1]] || 0) + 1); R.forEach(x => { const b = x.d[1]; seen[b] = (seen[b] || 0) + 1; x.name = cnt[b] > 1 ? `${b} ${seen[b]}` : b; });
  return R.sort((a, b) => a.d[2] - b.d[2] || a.i - b.i); }
const suGroupWays = w => { const ns = w.members.map(s => { const m = metaOf(s); const k = (m.out || []).filter(o => o && o.way).length; if (k) return k;
  const C = AMPS.find(x => serOf(x) === s); return C ? ampChans(C) : 0; }).filter(Boolean); return ns.length ? Math.max(...ns) : 0; };
const suGroups = () => WS.list.filter(w => w.members.length && !(w.members.length === 1 && w.members[0] === serOf(SU.C))); // the amp's own group counts when others are in it
function suHTML() {
  const s = SU, C = s.C, n = SU_MODELS[s.model] || 0, W = suWays(), st = (k, l) => { const on = k === s.step && !s.done, ok = k < s.step || s.done;
    return `${k > 1 ? '<i class="suln"></i>' : ''}<button class="sustp ${on ? 'on' : ok ? 'ok' : ''}" data-su="go" data-v="${k}"><span>${ok ? '✓' : k}</span>${_t(l)}</button>`; };
  const head = `<div class="suh"><span class="muted">${_t('Set up new amp')}</span><span class="sp"></span>${st(1, 'Model')}${st(2, 'Outputs')}${st(3, 'FIR')}${st(4, 'Speaker')}<span class="sp"></span><button class="ghost sux" data-su="later" aria-label="${_t('Close')}">×</button></div>`;
  const dev = `<div class="sudev"><span>${_t('Device')} <b class="mono">…${esc(serOf(C).slice(-4))}</b></span><span>${_t('reports')} <b class="mono">${esc(C.info.model || '?')}</b></span>${C.info.caps ? `<span>Firmware <b class="mono">${esc(C.info.caps.fw)}</b></span>` : ''}<span class="sp"></span><span>${_t('no Fusion Master data in the amp')}</span></div>`;
  let body = '', can = true, next = '';
  if (s.done) {
    body = `<div class="sudone"><span class="suok">✓</span><b>${esc(s.doneTitle)}</b><span class="muted">${_t('Fusion Master now shows only these ways.')}</span><div class="suchips">${W.map(w => `<span class="suchip"><i style="background:${w.d[3]}"></i>${esc(w.name)} · ${_t('Output {n}', { n: w.i + 1 })}${s.chassis[w.i] ? ' · ' + esc(s.chassis[w.i]) : ''}</span>`).join('')}</div></div>`;
  } else if (s.step === 1) {
    const cell = x => { if (!x) return `<div class="sunone">${_t('does not exist')}</div>`; const on = s.model === x, k = SU_MODELS[x], dim = s.own && !on;
      return `<button class="sucard ${on ? 'on' : ''}" data-su="model" data-v="${x}" ${dim ? 'disabled' : ''} role="radio" aria-checked="${on}"><span class="suct"><b class="mono">${x}</b><span class="sp"></span><i class="surad">${on ? '✓' : ''}</i></span><span class="sucb"><span class="sudots">${'<i></i>'.repeat(k)}</span><small>${k === 1 ? _t('1 output') : _t('{n} outputs', { n: k })}</small></span></button>`; };
    body = `<div class="sut"><b>${s.own ? _t('Detected: {m}', { m: esc(s.own) }) : _t('Which Fusion amp is this?')}</b><p>${s.own ? _t('The amp reports its model itself – nothing to do here.') : _t('SU_OEM_NOTE')}</p></div>${dev}
      <div class="sugrid"><span></span><span class="sucol"><b>${_t('1 way')}</b><small>${_t('sub, full range')}</small></span><span class="sucol"><b>${_t('2 ways')}</b><small>${_t('low/high or low/mid')}</small></span><span class="sucol"><b>${_t('3 ways')}</b><small>${_t('low/mid/high')}</small></span>
      ${SU_ROWS.map(([l, sub, ms]) => `<span class="surow"><b class="mono">${l}</b><small>${_t(sub)}</small></span>${ms.map(cell).join('')}`).join('')}</div>
      ${s.own ? '' : `<details class="sudsp" ${s.dsp ? 'open' : ''}><summary>${_t('No Fusion amp? The DSP module sits on its own in another device …')}</summary><button class="sm ${s.dsp ? 'on' : ''}" data-su="model" data-v="DSP3-213"><b class="mono">DSP3-213</b> ${_t('on its own · 3 outputs')}</button> <small class="muted">${_t('only pick this if there is no Fusion amp behind it')}</small></details>`}`;
    can = !!s.model; next = _t('Next: outputs →');
  } else if (s.step === 2) {
    const sug = (SU_SUGG[n] || []).map(([l, r], j) => `<button class="sm" data-su="sugg" data-v="${j}">${_t(l)}</button>`).join('');
    const rows = s.roles.map((r, i) => { const d = SU_ROLES.find(x => x[0] === r), w = W.find(x => x.i === i);
      return `<div class="suout"><div><b>${_t('Output {n}', { n: i + 1 })}</b><small>${_t('amp channel {n}', { n: i + 1 })}</small></div><div class="suor">
        <div class="suchips">${SU_ROLES.map(([l]) => `<button class="surole ${l === r ? 'on' : ''}" data-su="role" data-k="${i}" data-v="${l}">${_t(l)}</button>`).join('')}</div>
        <div class="sunm"><span>${_t('Name')}</span><span class="sunam mono"><i style="background:${d[3]}"></i>${w ? esc(w.name) : '–'}</span><span>${_t('Driver')}</span><input data-su="drv" data-k="${i}" value="${esc(s.chassis[i] || '')}" placeholder="${_t('e.g. Scan-Speak 26W/4534')}" ${d[1] ? '' : 'disabled'}><small class="muted">${_t('optional, free text')}</small></div></div></div>`; }).join('');
    const jacks = s.roles.map((r, i) => { const d = SU_ROLES.find(x => x[0] === r); return `<span class="sujack" style="--c:${d[3]};opacity:${d[1] ? 1 : .4}"><i></i><small class="mono">OUT ${i + 1}</small></span>`; }).join('');
    body = `<div class="sut"><b>${_t('What is connected to which output?')}</b><p>${_t('SU_OUT_NOTE')}</p></div>
      <div class="su2"><div class="supanel"><small>${_t('REAR · {m}', { m: esc(s.model) })}</small><div class="sujacks">${jacks}</div><small>${n === 1 ? _t('1 output per the model') : _t('{n} outputs per the model', { n })}</small></div>
        <div class="su2r"><div class="susug">${_t('Suggestion:')} ${sug}</div>${rows}</div></div>
      ${n >= 2 ? `<div class="subridge" aria-disabled="true"><span class="sw"><i></i></span><span><b>${_t('Bridge outputs 1 + 2 (BTL)')}</b><small>${_t('not available yet – the bytes for bridged mode are not known')}</small></span></div>` : ''}
      <div class="suwarn">⚠ <span><b>${_t('Bridged mode')}</b> – ${_t('SU_BRIDGE_NOTE')}</span></div>`;
    can = W.length > 0; next = _t('Next: FIR →');
  } else if (s.step === 3) {
    if (!s.fir) s.fir = 'fir'; const cap = typeof splitCaps === 'function' ? splitCaps(C) : { fir: true, in: true }, lat = { iir: '0 ms', fir: '8 ms', in: '24 ms' };
    const opt = (k, t, d, off) => `<button class="sufir ${s.fir === k ? 'on' : ''}" data-su="fir" data-v="${k}" role="radio" aria-checked="${s.fir === k}" ${off ? 'disabled' : ''}><i class="surad">${s.fir === k ? '✓' : ''}</i><span><b>${t} <span class="lat">${lat[k]}</span></b><small>${d}</small></span></button>`;
    body = `<div class="sut"><b>${_t('How should the amp use its FIR taps?')}</b><p>${_t('SU_FIR_NOTE')}</p></div>
      <div class="sufirs">${opt('iir', _t('IIR only'), _t('Classic crossover, no latency. Good for live use and video.'))}${opt('fir', _t('Per way · 3 × 1500 taps'), _t('Every output has its own FIR: linear-phase crossovers and phase EQ per driver. Recommended for multi-way speakers.'), !cap.fir)}${opt('in', _t('Input · 1 × 4500 taps'), _t('One long FIR before the IIR crossover, for the whole speaker. Finer in the bass, but no linear-phase crossover per way.'), !cap.in)}</div>
      <div class="sunote">ⓘ ${C.info.caps ? _t('The amp reports {i} taps at the input and {o} at the outputs. What it cannot do is greyed out.', { i: C.info.caps.inTaps || 0, o: (C.info.caps.taps || []).join(' / ') }) : _t('The amp did not report its taps – all options are offered.')}</div>`;
    can = !!s.fir; next = _t('Next: speaker →');
  } else {
    const gs = suGroups(), own = wsOf(serOf(C)), fit = gs.filter(w => w === own || !suGroupWays(w) || suGroupWays(w) === W.length), no = gs.filter(w => !fit.includes(w)); // staying in its own group is always possible
    if (s.grp !== 'new' && !fit.some(w => w.id === s.grp)) s.grp = 'new';
    const radio = on => `<i class="surad">${on ? '✓' : ''}</i>`, seg = suRolePick(s.grp === 'new' ? null : WS.list.find(w => w.id === s.grp), C);
    const gname = s.grpName || suGName(s);
    const opt = (id, title, sub, extra, off) => { const on = !off && s.grp === id; return `<div class="sugrp ${on ? 'on' : ''} ${off ? 'off' : ''}"><button data-su="grp" data-v="${id}" ${off ? 'disabled' : ''}>${radio(on)}<b>${title}</b><small>${sub}</small></button>${on ? `<div class="sugx">${extra}</div>` : ''}</div>`; };
    const pairHint = w => { const p = SU_PAIR[s.role], mate = p && w.members.find(x => x !== serOf(C) && metaOf(x).role === p); return mate ? `<span class="ok">→ ${_t('becomes a pair with {a}', { a: esc(p + ' …' + mate.slice(-4)) })}</span>` : ''; };
    body = `<div class="sut"><b>${_t('Which speaker is this?')}</b><p>${_t('SU_SPK_NOTE')}</p></div>
      <div class="suspk"><label>${_t('Speaker model')}</label><input data-su="spk" value="${esc(s.spk)}" placeholder="${_t('e.g. SR310C')}" list="suSpkList"><datalist id="suSpkList">${knownSpk().map(x => `<option value="${esc(x)}">`).join('')}</datalist><small class="muted">${_t('shown in the sidebar and stored in the amp')}</small></div>
      <div class="sugrps">${opt('new', _t('New group'), _t('own entry in the sidebar'), `<span>${_t('Group name')}</span><input data-su="gname" value="${esc(gname)}"><span>${_t('Role in the group')}</span>${seg}`)}
        ${fit.map(w => opt(w.id, _t(w === wsOf(serOf(C)) ? 'Stay in “{g}”' : 'Add to “{g}”', { g: esc(w.name || wsLabel(w)) }), esc([wsSpkName(w), wsAmps(w).map(M => `${ampTag(M)} …${serOf(M).slice(-4)}`).join(', '), suGroupWays(w) ? _t('{n} ways', { n: suGroupWays(w) }) : _t('not set up yet')].filter(Boolean).join(' · ')), `<span>${_t('Role in the group')}</span>${seg}${pairHint(w)}${wsSpkName(w) && s.spk && wsSpkName(w) !== s.spk ? `<span class="hint">${_t('the group holds {m}', { m: esc(wsSpkName(w)) })}</span>` : ''}`)).join('')}
        ${no.map(w => opt(w.id, esc(w.name || wsLabel(w)), _t('does not fit – {n} ways', { n: suGroupWays(w) }), '', true)).join('')}</div>
      <dl class="susum"><dt>Amp</dt><dd>${esc(s.dsp ? _t('DSP3-213 on its own') : s.model)}${s.own ? '' : ' (' + _t('with DSP3-213 OEM') + ')'} · …${esc(serOf(C).slice(-4))}</dd>
        <dt>${_t('Ways')}</dt><dd class="suchips">${W.map(w => `<span class="suchip"><i style="background:${w.d[3]}"></i>${esc(w.name)} · ${_t('Output {n}', { n: w.i + 1 })}${s.chassis[w.i] ? ' · ' + esc(s.chassis[w.i]) : ''}</span>`).join('')}</dd>
        <dt>FIR</dt><dd>${esc({ iir: _t('IIR only'), fir: _t('Per way · 3 × 1500 taps'), in: _t('Input · 1 × 4500 taps') }[s.fir || 'fir'])}${s.grp === 'new' ? '' : ' · ' + _t('only for a new group – an existing group keeps its presets')}</dd>
        <dt>${_t('Speaker')}</dt><dd>${esc(s.spk || '–')}</dd><dt>${_t('Group')}</dt><dd>${s.grp === 'new' ? _t('new:') + ' ' + esc(gname || '–') : esc((WS.list.find(w => w.id === s.grp) || {}).name || '')} · ${esc(suRoleName(s.role))}</dd>
        <dt>${_t('Then')}</dt><dd>${_t('SU_THEN')}</dd></dl>`;
    can = !!s.spk.trim(); next = _t('Done');
  }
  const foot = s.done ? _t('Everything can be changed later under “Amps & levels”.') : s.step === 1 ? _t('Nothing is written to the amp, no sound is played.') : s.step === 3 ? _t('Applies to all three presets; later per preset in the FIR tab.') : s.step === 2 ? `${esc(s.model)} · ${n === 1 ? _t('1 output') : _t('{n} outputs', { n })} · ${W.length === 1 ? _t('1 way connected') : _t('{n} ways connected', { n: W.length })}` : _t('Everything can be changed later under “Amps & levels”.');
  return `<div class="dlg sudlg" role="dialog" aria-label="${_t('Set up new amp')}">${head}<div class="sub">${body}</div>
    <div class="suf"><small class="muted">${foot}</small><span class="sp"></span>${s.done ? '' : `<button data-su="back">${s.step === 1 ? _t('Later') : '← ' + _t('Back')}</button>`}<button class="pri" data-su="${s.done ? 'close' : 'next'}" ${can || s.done ? '' : 'disabled'}>${s.done ? _t('Close') : next}</button></div></div>`;
}
function suRender() {
  const el = $('#amDlg'); if (!el || !SU) return; const a = document.activeElement, keep = a && el.contains(a) && a.dataset && a.dataset.su ? [a.dataset.su, a.dataset.k, a.selectionStart] : null;
  el.innerHTML = suHTML(); el.hidden = false;
  if (keep) { const x = el.querySelector(`[data-su="${keep[0]}"]${keep[1] != null ? `[data-k="${keep[1]}"]` : ''}`); if (x && x.tagName === 'INPUT') { x.focus(); try { x.setSelectionRange(keep[2], keep[2]); } catch (e) {} } }
  el.onclick = e => { const b = e.target.closest('[data-su]'); if (!b || b.disabled || b.tagName === 'INPUT') return; const a = b.dataset.su, v = b.dataset.v, s = SU;
    if (a === 'later' || a === 'close') { suClose(); return; }
    if (a === 'go') { const k = +v; if (k < s.step || (k === 2 && s.model) || (k >= 3 && s.model && suWays().length && (k === 3 || s.fir))) { s.step = k; s.done = false; } }
    if (a === 'model' && !s.own) { suSetModel(v); s.dsp = v === 'DSP3-213'; }
    if (a === 'sugg') { const L = SU_SUGG[SU_MODELS[s.model]]; if (L && L[+v]) s.roles = L[+v][1].slice(); }
    if (a === 'role') s.roles[+b.dataset.k] = v;
    if (a === 'grp') s.grp = v;
    if (a === 'srole') s.role = v;
    if (a === 'back') { if (s.step === 1) { suClose(); return; } s.step--; }
    if (a === 'fir') s.fir = v;
    if (a === 'next') { if (s.step < 4) s.step++; else { suFinish(); return; } }
    suRender(); };
  el.oninput = e => { const t = e.target, a = t.dataset && t.dataset.su; if (!a) return;
    if (a === 'drv') SU.chassis[+t.dataset.k] = t.value; if (a === 'spk') SU.spk = t.value; if (a === 'gname') SU.grpName = t.value;
    if (a === 'spk') { const btn = el.querySelector('[data-su="next"]'); if (btn) btn.disabled = !t.value.trim(); } };
  el.onchange = e => { const t = e.target; if (t.dataset && (t.dataset.su === 'spk' || t.dataset.su === 'drv')) suRender(); };
}
function suClose() { const el = $('#amDlg'); if (el) { el.hidden = true; el.innerHTML = ''; } SU = null; const C = SU_Q.shift(); if (C) setTimeout(() => suOpen(C), 200); }
function suFinish() {
  const s = SU, C = s.C, ser = serOf(C), W = suWays(), now = new Date().toISOString();
  // 1. what this amp is and what hangs on it – stored per serial, goes into the FPE block with the next upload
  const m = ampMeta(C); if (!s.own) m.ampModel = s.model;
  m.out = [0, 1, 2].map(k => { const o = Object.assign({}, m.out[k] || {}); const w = W.find(x => x.i === k); o.way = w ? w.name.replace(/ \d+$/, '') : ''; o.label = w && w.name !== o.way ? w.name : ''; o.drv = (s.chassis[k] || '').trim(); return o; });
  m.spk = s.spk.trim(); m.role = s.role === 'Mono' ? '–' : s.role; m.setup = now; ampSetMeta(C, m);
  // 2. group
  const cur = wsOf(ser); let G;
  if (s.grp === 'new') {
    if (cur && cur.members.length === 1) G = cur; else { if (cur) { cur.members = cur.members.filter(x => x !== ser); delete cur.perAmp[ser]; } G = wsNew(''); G.members = [ser]; G.ctx = wsCtxEmpty(); }
    G.name = (s.grpName || suGName(s)).trim(); G.gt = now; G.userOpened = true;
  } else {
    G = WS.list.find(w => w.id === s.grp);
    if (G && cur !== G) { if (cur) { cur.members = cur.members.filter(x => x !== ser); delete cur.perAmp[ser];
        if (!cur.members.length) { if (cur === WS.cur) { wsSave(); wsLoad(G); } WS.list = WS.list.filter(x => x !== cur); if (cur.ctx && cur.ctx.model) (WS.backup = WS.backup || []).push({ name: cur.name || cur.ctx.fileName, serial: ser, ctx: cur.ctx, when: now }); } }
      const ref = G.members.find(x => G.perAmp[x]), mdl = G === WS.cur ? S.model : G.ctx && G.ctx.model;
      G.members.push(ser); if (ref || mdl) G.perAmp[ser] = JSON.parse(JSON.stringify(ref ? G.perAmp[ref] : mdl.presets.map(p => p.channels.map(ch => ({ gain: ch.gain, delay: ch.delay })))));
      G.gt = now; }
  }
  // 3. a new group takes the way names into its editor presets (an existing group keeps its own)
  if (G) { wsSelectAmp(C, true);
    if (s.grp === 'new' && S.model) { S.model.presets.forEach(p => p.channels.forEach(ch => { const w = W.find(x => x.i === +ch.group - 1); if (w) ch.name = w.name; }));
      if (typeof setSplit === 'function' && s.fir) S.model.presets.forEach(p => setSplit(p, s.fir));
      S.committed = JSON.stringify(S.model); } }
  s.done = true; s.doneTitle = _t('{a} set up: {s} · {g} · {r}', { a: s.model, s: m.spk, g: G ? (G.name || wsLabel(G)) : '', r: suRoleName(s.role) });
  if (S.model) autosave();
  wsStripRender(); if (S.model) renderAll(); suRender();
  toast(_t('{a}: set up – the details go into the amp with the next upload', { a: ampTag(C) }));
}

// ---------- role in the group: positions like a room plan (front, surround, back, sub) ----------
const SU_POS = [['Front', [['L', 'Left'], ['C', 'Centre'], ['R', 'Right']]], ['Surround', [['SL', 'Surround left'], ['SR', 'Surround right']]], ['Rear', [['SBL', 'Back left'], ['SBR', 'Back right']]], ['', [['Sub', 'Subwoofer'], ['Mono', 'Mono / on its own']]]];
const SU_PAIR = { L: 'R', R: 'L', SL: 'SR', SR: 'SL', SBL: 'SBR', SBR: 'SBL' };
const suRoleName = r => { for (const [, rs] of SU_POS) for (const [k, l] of rs) if (k === r) return `${k === 'Mono' ? _t('Mono') : k} · ${_t(l)}`; return r; };
function suGName(s) { if (!s.spk) return ''; const r = s.role; return s.spk + (r === 'L' || r === 'R' ? ' ' + _t('stereo') : r === 'Sub' ? '' : /^S/.test(r) ? ' ' + _t('surround') : ''); }
function suRolePick(G, C) { // taken roles of the chosen group are shown, but stay clickable (two subs can share 'Sub')
  const taken = {}; if (G) G.members.forEach(x => { if (x === serOf(C)) return; const r = metaOf(x).role; if (r && r !== '–') taken[r] = (taken[r] || 0) + 1; });
  return `<span class="supos">${SU_POS.map(([h, rs]) => `<span class="suposg">${h ? `<small>${_t(h)}</small>` : '<small>&nbsp;</small>'}<span class="seg">${rs.map(([k, l]) =>
    `<button class="sm ${SU.role === k ? 'on' : ''} ${taken[k] ? 'taken' : ''}" data-su="srole" data-v="${k}" title="${esc(_t(l))}${taken[k] ? ' · ' + _t('already in this group') : ''}">${k === 'Mono' ? _t('Mono') : k}</button>`).join('')}</span></span>`).join('')}</span>`; }

Object.assign(I18N_DE, {
  'FIR': 'FIR', 'Next: FIR →': 'Weiter: FIR →', 'How should the amp use its FIR taps?': 'Wie soll der Amp seine FIR-Taps nutzen?',
  'SU_FIR_NOTE': 'Gilt als Vorgabe für alle drei Presets. Später pro Preset im Reiter FIR änderbar.',
  'Classic crossover, no latency. Good for live use and video.': 'Klassische Weiche, keine Latenz. Gut für Live und Video.',
  'Every output has its own FIR: linear-phase crossovers and phase EQ per driver. Recommended for multi-way speakers.': 'Jeder Ausgang hat sein eigenes FIR: linearphasige Weichen und Phase-EQ je Chassis. Empfohlen für Mehrwege-Lautsprecher.',
  'One long FIR before the IIR crossover, for the whole speaker. Finer in the bass, but no linear-phase crossover per way.': 'Ein langes FIR vor der IIR-Weiche, für den ganzen Lautsprecher. Feiner im Bass, aber keine linearphasige Weiche je Weg.',
  'The amp reports {i} taps at the input and {o} at the outputs. What it cannot do is greyed out.': 'Der Amp meldet {i} Taps am Eingang und {o} an den Ausgängen. Was er nicht kann, ist ausgegraut.',
  'The amp did not report its taps – all options are offered.': 'Der Amp hat seine Taps nicht gemeldet – alle Varianten stehen zur Wahl.',
  'Applies to all three presets; later per preset in the FIR tab.': 'Gilt für alle drei Presets; später pro Preset im Reiter FIR.',
  'only for a new group – an existing group keeps its presets': 'nur bei neuer Gruppe – eine vorhandene Gruppe behält ihre Presets'
});
Object.assign(I18N_EN, { 'SU_FIR_NOTE': 'Default for all three presets. Can be changed per preset later in the FIR tab.' });
