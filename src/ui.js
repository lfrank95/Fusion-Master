// ---------- app shell: sidebar with speakers, grouped toolbar, speaker head, view tabs, status bar ----------
// The modules (editor, drivers, amp strip, amp tab) keep their own rendering; this file only places them in one frame.
const UI = { view: 'w' };

function uiBuild() {
  const top = $('.top'), strip = $('#ampStrip'), app = $('#app'), drv = $('#drv'), amp = $('#amp'), empty = $('#empty'), rew = $('#rewBar');
  const shell = document.createElement('div'); shell.id = 'shell';
  shell.innerHTML = `<aside id="side" aria-label="${_t('Speakers and amps')}"></aside>
    <div id="col"><div id="topSlot"></div><div id="spkHead"></div>
      <nav id="viewTabs" aria-label="${_t('View')}"></nav>
      <div id="views"><div id="vAmps" hidden></div><div id="vLim" hidden></div></div>
      <footer id="stbar"></footer></div>`;
  document.body.insertBefore(shell, top);
  $('#topSlot').replaceWith(top);
  const views = $('#views');
  [rew, empty, app, drv, amp].forEach(e => e && views.appendChild(e));
  { const sv = document.createElement('div'); sv.id = 'sysView'; $('#vAmps').appendChild(sv);
    const det = document.createElement('details'); det.id = 'sysOld'; det.innerHTML = `<summary data-i18n="Single amps – details">${_t('Single amps – details')}</summary>`; det.appendChild(strip); $('#vAmps').appendChild(det); sysBind(); }
  // boxes of the editor: each belongs to one part of the crossover view, geometry goes to planning, the check report to diagnostics
  const boxOf = id => $('#' + id) && $('#' + id).closest('.box');
  [['assist', 'time'], ['timing', 'time'], ['lim', 'lim'], ['ltOut', 'flt']].forEach(([id, sv]) => { const b = boxOf(id); if (b) b.dataset.sv = sv; });
  const meq = boxOf('meq'); if (meq) { meq.id = 'fqEq'; $('#chans').after(meq); }
  const geoB = $('#geobox'), dMain = $('#sysBox') && $('#sysBox').parentElement; if (geoB && drv) (dMain || drv).appendChild(geoB);
  const rep = boxOf('report'); if (rep && amp) amp.appendChild(rep);
  const nav = document.createElement('div'); nav.id = 'xoNav'; app.prepend(nav);
  // toolbar: file | import/measure | status + upload | language
  const brand = $('.top .brand'); if (brand) brand.remove();
  const keep = document.createElement('div'); keep.hidden = true; keep.id = 'uiKeep'; [$('#fname'), $('#mainTabs')].forEach(e => e && keep.appendChild(e)); document.body.appendChild(keep); // other modules still write to these
  uiGraphBar();
  const bSave = $('#bSave'), bProj = $('#bProj'), bVx = $('#bVx'), bRew = $('#bRew'), bOpen = $('#bOpen'), lang = $('#bLang'), undo = $('#bUndo'), redo = $('#bRedo');
  top.innerHTML = '';
  const grp = (...els) => { const g = document.createElement('span'); g.className = 'tgrp'; els.forEach(e => e && g.appendChild(e)); return g; };
  bProj.classList.remove('pri'); bSave.classList.remove('pri');
  const imp = document.createElement('details'); imp.className = 'tmenu'; imp.innerHTML = `<summary><span data-i18n="Import">${_t('Import')}</span> ▾</summary><div class="tmenu-b"></div>`;
  bVx.dataset.i18n = 'VituixCAD project (.vxp) …'; bProj.dataset.i18n = 'Save'; imp.querySelector('.tmenu-b').appendChild(bVx);
  imp.addEventListener('click', e => { if (e.target.closest('.tmenu-b button')) imp.open = false; });
  document.addEventListener('click', e => { if (!imp.contains(e.target)) imp.open = false; });
  bRew.dataset.i18n = 'Measure (REW)';
  const pill = document.createElement('div'); pill.id = 'upPill'; pill.hidden = true;
  const bRun = document.createElement('button'); bRun.id = 'bRun'; bRun.disabled = true; bRun.innerHTML = `↻ <span data-i18n="Update running preset">${_t('Update running preset')}</span>`;
  bRun.title = _t('Writes the preset that is running right now into every amp – only what changed; each amp is muted for that moment'); bRun.onclick = () => sysUpdateRunning();
  top.append(grp(undo, redo), grp(bOpen, bProj, bSave), grp(imp, bRew), grp(bRun), Object.assign(document.createElement('span'), { className: 'sp' }), pill, lang);
  // editor bar: the preset tabs move into the speaker head, the copy select goes (“Copy …” is in the head)
  const cp = $('#copyTo'); if (cp) cp.hidden = true;
  uiViewTabs(); uiHead(); uiSide(); uiStatus();
  // keep the frame in step with the modules
  const wrap = (name, after) => { const f = window[name]; if (typeof f !== 'function') return; window[name] = function (...a) { const r = f.apply(this, a); try { after(); } catch (e) {} return r; }; };
  wrap('wsStripRender', () => { uiSide(); uiHead(); uiPill(); uiStatus(); if (UI.view === 'p') sysRender(); });
  wrap('renderAll', () => { uiHead(); uiPill(); uiSubApply(); });
  wrap('metDraw', uiSideMeters);
  const st = showTab; showTab = function (t) { uiShow(t, st); };
  uiShow(S.model ? 'w' : (AMPS.length ? 'p' : 'w'), st);
  wrap('setLang', () => { uiViewTabs(); uiSide(); uiHead(); uiPill(); uiStatus(); });
  if (typeof i18nApply === 'function') i18nApply();
}

const UI_VIEWS = [['w', 'Crossover'], ['d', 'Planning'], ['p', 'System'], ['a', 'Diagnostics']];
const UI_SUBS = [['flt', 'Frequency', 'Amplitude & phase, corrections'], ['xo', 'Crossover', 'Transitions, slope, Q'], ['time', 'Time', 'Delays, phase EQ & impulse'], ['fir', 'FIR', 'Windowing & pre-ringing'], ['lim', 'Limiter', 'Level & headroom']];
const UI_SUB_ICO = {
  flt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M2.5 16c2.5 0 3.5-7 6.5-7s3.5 5 6 5 3-4 6.5-4"/><path d="M2.5 20.5h19" opacity=".45"/></svg>',
  xo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M2.5 7h5c3 0 4.5 10 9 10h5"/><path d="M2.5 17h5c3 0 4.5-10 9-10h5"/></svg>',
  time: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 15h6l1.5-9 2 14 1.5-5h8"/></svg>',
  fir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2.5 14h19" opacity=".45"/><path d="M4 14v-1M7.5 14v1.5M12 14V4.5M16.5 14v1.5M20 14v-1"/><circle cx="12" cy="4.5" r="1.4" fill="currentColor" stroke="none"/><circle cx="7.5" cy="15.5" r="1.1" fill="currentColor" stroke="none"/><circle cx="16.5" cy="15.5" r="1.1" fill="currentColor" stroke="none"/></svg>',
  lim: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M3 18 13 8h8"/><path d="M3 8h18" stroke-dasharray="2 3" opacity=".55"/></svg>' };
function uiSubNav() {
  const n = $('#xoNav'); if (!n || !S.model) return; const sub = S.view.sub || 'flt', p = S.model.presets[S.pi];
  n.innerHTML = `<div class="subsw" role="tablist" aria-label="${_t('Crossover view')}">${UI_SUBS.map(([k, l, d]) => `<button role="tab" class="${sub === k ? 'on' : ''}" aria-selected="${sub === k}" data-sub="${k}">${UI_SUB_ICO[k] || ''}<span><b>${_t(l)}</b><small>${_t(d)}</small></span></button>`).join('')}</div>`;
  n.onclick = e => { const b = e.target.closest('[data-sub]'); if (b) uiSub(b.dataset.sub); };
}
function uiSub(s) { if (!S.model) return; S.view.sub = s; const vm = v => { const b = $(`#vMode [data-v="${v}"]`); if (b) b.click(); };
  if (s === 'time') vm('time'); else if ((s === 'flt' || s === 'xo') && S.view.time) vm('freq');
  if (UI.view !== 'w') { showTab('w'); return; } renderAll(); }
function uiSubApply() { // which parts of the editor show in the chosen crossover view
  const sub = S.view.sub || 'flt', app = $('#app'); if (!app) return; app.dataset.sub = sub; uiSubNav();
  $$('.tools > .box', app).forEach(b => { b.hidden = !!b.dataset.sv && b.dataset.sv !== sub; if (!b.dataset.sv) b.hidden = true; });
  const eq = $('#fqEq'); if (eq) eq.hidden = !(sub === 'flt' && S.view.fq === 'eq');
  const gb = $('.graphbox', app); if (gb) gb.hidden = sub === 'lim' || sub === 'fir';
  const h = $('.hint', app); if (h) h.hidden = sub !== 'flt' || !S.view.hint;
  uiGraphBarSync(); if (typeof xoAfterRender === 'function') xoAfterRender();
}
function uiViewTabs() {
  const n = $('#viewTabs'); n.innerHTML = UI_VIEWS.map(([k, l]) => `<button class="vt ${UI.view === k ? 'on' : ''}" data-view="${k}" ${UI.view === k ? 'aria-current="page"' : ''}>${_t(l)}</button>`).join('');
  n.onclick = e => { const b = e.target.closest('[data-view]'); if (b) showTab(b.dataset.view); };
}
function uiShow(t, orig) {
  if (t === 'l') { S.view.sub = 'lim'; t = 'w'; }
  UI.view = t; document.body.dataset.view = t; uiViewTabs(); // set first: the CSS hides the editor in the System view, and the graph must be visible before it draws
  $('#vAmps').hidden = t !== 'p'; $('#vLim').hidden = t !== 'l';
  if (t === 'p' || t === 'l') { $('#app').hidden = true; $('#empty').hidden = true; $('#drv').hidden = true; $('#amp').hidden = true;
    if (t === 'l') { $('#vLim').classList.toggle('nomodel', !S.model); if (S.model && typeof renderLim === 'function') renderLim(); }
    if (t === 'p') { wsStripRender(); sysRender(); }
  } else orig(t === 'a' ? 'a' : t);
  document.body.dataset.view = t; uiHead();
}

// ---------- sidebar ----------
function uiSpeakers() {
  const live = AMPS.filter(C => C.dev);
  return WS.list.map(w => ({ w, a: live.filter(C => w.members.includes(serOf(C))), off: w.members.filter(s => !live.some(C => serOf(C) === s)) })).filter(g => g.a.length || g.off.length);
}
function uiSide() {
  const el = $('#side'); if (!el) return; const gs = uiSpeakers();
  const cur = WS.cur, proj = (typeof S !== 'undefined' && S.fileName) || '';
  el.innerHTML = `<div class="sbrand"><span class="brand">FM</span><b>Fusion Master</b><small class="mono">${esc(typeof FPE_VER !== 'undefined' ? FPE_VER : '')}</small></div>
    <div class="shd">${typeof sysSideHTML === 'function' && sysAmps().length ? _t('System') : _t('Speakers')}</div>
    <div class="slist">${typeof sysSideHTML === 'function' && sysAmps().length ? sysSideHTML() : gs.map(({ w, a, off }) => {
      const sel = w === cur, pend = a.some(M => { const s = typeof wsState === 'function' ? wsState(M) : 'ok'; return s === 'pending' || s === 'empty'; });
      const roles = (typeof wsRoles === 'function' ? wsRoles(w) : []).join(' + '), name = wsSpkName(w) || (a[0] ? ampShort(a[0]) : _t('Speaker'));
      const rows = a.sort((x, y) => ROLES.indexOf(ampRole(x)) - ROLES.indexOf(ampRole(y))).map(M => { const i = AMPS.indexOf(M);
        return `<span class="srl">${esc(ampRole(M) || '–')}</span><span class="snm">${esc(ampNameOf(M) || ampShort(M))} <small class="mono">${esc(ampModule(M))}</small></span><span class="mono spr">${M.st ? 'P' + M.st.preset : ''}</span><span></span><span class="smm" data-smm="${i}"><i></i></span><span></span>`; }).join('')
        + off.map(s => `<span class="srl">${esc((metaOf(s).role) || '–')}</span><span class="snm muted">${esc(metaOf(s).name || '…' + s.slice(-4))} <small>${_t('not connected')}</small></span><span></span>`).join('');
      return `<button class="sitem ${sel ? 'on' : ''}" data-side="${w.id}" ${sel ? 'aria-current="true"' : ''}><span class="stop"><b>${esc(name)}</b><small>${esc(roles || (a.length > 1 ? _t('{n} amps', { n: a.length }) : ''))}</small><span class="sp"></span>${a.length ? `<i class="sdot ${pend ? 'pd' : 'okd'}" title="${pend ? _t('Changed in the editor, not in the amp yet:') : _t('In the amp')}"></i>` : ''}</span><span class="sgrid">${rows}</span></button>`; }).join('')
      || `<div class="sempty">${_t('No amp connected yet.')}</div>`}</div>
    ${typeof CONN_ERR !== 'undefined' && CONN_ERR.length ? `<div class="serr"><b>${_t('Connecting failed')}</b><span>${esc(CONN_ERR[0].hint)}</span><button id="sideCopy">${_t('Copy details')}</button></div>` : ''}
    <div class="sadd">${'hid' in navigator ? `<button id="sideAdd">+ ${_t('Connect amp')}</button>` : `<small class="muted">${_t('WebHID is missing – please use Chrome or Edge')}</small>`}</div>
    <span class="sp"></span>
    <div class="sproj"><div class="shd">${_t('Project')}</div><div class="spn" title="${esc(proj)}">${esc(proj || _t('nothing loaded'))}</div><small class="muted">${S.model ? _t('{n} presets', { n: S.model.presets.length }) : ''}</small></div>`;
  el.onclick = e => { const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'sideAdd') { ampConnect(true).then(wsSync); return; }
    if (b.dataset.sysgo) { showTab('p'); return; }
    if (b.dataset.sysamp) { const M = AMPS[+b.dataset.sysamp]; if (M) { wsSelectAmp(M); if (UI.view === 'p') sysRender(); uiSide(); } return; }
    if (b.id === 'sideCopy') { const t = connDetails(); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast(_t('Copied – paste it into your message')), () => prompt(_t('Copy details'), t)); return; }
    if (b.dataset.side) { const w = WS.list.find(x => x.id === b.dataset.side), a = w ? wsAmps(w) : []; if (a.length) wsSelectAmp(a.includes(AMP) ? AMP : a.sort((x, y) => ROLES.indexOf(ampRole(x)) - ROLES.indexOf(ampRole(y)))[0]); } };
  uiSideMeters();
}
function uiSideMeters() { AMPS.forEach((A, i) => { const e = document.querySelector(`[data-smm="${i}"] i`); if (e && A.mt) e.style.width = `${metPos(A.mt[1].v)}%`; if (A.mt) metEl(document.querySelector(`[data-ssm="${i}"]`), A.mt[1]); }); }

// ---------- speaker head: name, presets, activate, copy ----------
function uiHead() {
  const el = $('#spkHead'); if (!el) return; const w = WS.cur, a = w ? wsAmps(w).filter(M => M.st) : [];
  const name = (w && wsSpkName(w)) || (S.model ? (S.fileName || '').replace(/\.(xml|json)$/i, '') : '') || _t('Fusion Master');
  const roles = w && typeof wsRoles === 'function' ? wsRoles(w).join(' + ') : '';
  let tabs = $('#tabs');
  { const fa = $('#bFromAmp'); if (fa && el.contains(fa)) $('#app .bar').append(fa); } // keep the button alive across the rebuild below
  el.innerHTML = `<h1>${esc(name)}</h1>${a.length > 1 ? `<span class="chip">${esc(roles)} ${_t('linked')}</span>` : a.length ? `<span class="chip">${esc(ampModule(a[0]))}</span>` : ''}<span class="sp"></span><span class="hpre" id="hpre"></span>`;
  if (S.model && tabs && UI.view !== 'd') { $('#hpre').append(tabs);
    const p = S.model.presets[S.pi], L = typeof sysLive === 'function' ? sysLive() : a, run = L.length && L.every(M => M.st.preset === +p.index);
    const act = document.createElement('button'); act.textContent = _t('Activate'); act.title = _t('Switch the active preset on every amp of the system at once'); act.disabled = !L.length || run || WS.busy;
    act.onclick = () => { if (typeof sysSwitch === 'function') { SYS.sel = +p.index; sysSwitch(+p.index).then(() => { if (SYS.sw && !SYS.sw.ok) { toast(SYS.sw.txt, 1); } }); } else wsSwitchPreset(+p.index); }; const cpy = document.createElement('button'); cpy.textContent = _t('Copy …'); cpy.onclick = () => wsCopyOpen();
    act.className = 'hbtn'; act.innerHTML = `<svg viewBox="0 0 16 16"><path d="M5 3.5v9l7-4.5z" fill="currentColor"/></svg>${_t('Activate')}`; cpy.className = 'hbtn cpy'; cpy.innerHTML = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="5" y="5" width="8.5" height="8.5" rx="1.5"/><path d="M3 10.5V3.8C3 3.3 3.3 3 3.8 3h6.7"/></svg>${_t('Copy …')}`;
    const lat = document.createElement('span'); lat.className = 'hlat'; const lm = typeof splitLatMs === 'function' ? splitLatMs(p) : 0; lat.title = _t('Latency of preset {n}', { n: p.index }); lat.innerHTML = `<small>${_t('LATENCY')}</small><b class="mono">${show(lm, 1)} ms</b>`;
    const fa = $('#bFromAmp'); if (fa) { fa.className = 'hbtn'; fa.hidden = !AMP.dev; fa.innerHTML = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M8 2.5v8M4.8 7.5 8 10.7l3.2-3.2M3 13.5h10"/></svg>${_t('From amp')}`; }
    $('#hpre').append(lat, Object.assign(document.createElement('i'), { className: 'hsep' }), act, cpy); if (fa) $('#hpre').append(fa);
    // mark the preset that runs in the amps
    $$('#tabs [data-p]').forEach(t => { const idx = S.model.presets[+t.dataset.p] && +S.model.presets[+t.dataset.p].index; t.classList.toggle('running', !!a.length && a.every(M => M.st.preset === idx)); });
  } else if (tabs && !$('#app .bar #tabs')) $('#app .bar').prepend(tabs);
}

// ---------- upload status in the toolbar ----------
function uiPill() {
  { const r = $('#bRun'); if (r && typeof sysRunJobs === 'function') { const J = sysLive().length ? sysRunJobs() : [], pend = J.some(j => j.st !== 'ok');
      r.disabled = !J.length || !!WS.busy; r.classList.toggle('pri', pend && !r.disabled); } }
  const el = $('#upPill'); if (!el) return;
  { const L = typeof sysStale === 'function' && !WS.busy ? sysStale() : []; // presets or FPE data not in the amps: one button for all of it, flashes once when it appears or grows
    { const r = $('#bRun'); if (r) r.parentElement.style.display = L.length ? 'none' : ''; } // “update everything” covers the running preset too – room in the bar
    if (L.length) { const sig = L.map(x => serOf(x.C) + x.n + x.why).sort().join('|'), txt = _t('Not everything in the amps:') + ' ' + sysStaleText(L);
      el.hidden = false; el.className = 'pend' + (Date.now() < (UI.flashUntil || 0) ? ' flash' : ''); const pre = [...new Set(L.filter(x => x.why === 'pre').map(x => 'P' + x.n))], fp = [...new Set(L.filter(x => x.why === 'fpe').map(x => sysLabel(x.C)))];
      const short = _t('Not in the amp:') + ' ' + [pre.join(', '), fp.length ? 'FPE ' + (fp.length > 2 ? _t('{n} speakers', { n: fp.length }) : fp.join(', ')) : ''].filter(Boolean).join(' · ');
      el.innerHTML = `<i></i><span title="${esc(txt)}">${esc(short)}</span><button class="pri" id="pillAll" title="${esc(txt)}">${_t('Update everything')}</button>`;
      $('#pillAll').onclick = () => sysUpdateAll();
      const old = UI.staleSig || ''; if (sig !== old && sig.split('|').some(k => !old.split('|').includes(k))) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); UI.flashUntil = Date.now() + 2500; clearTimeout(UI.flashT); UI.flashT = setTimeout(() => { const p = $('#upPill'); if (p) p.classList.remove('flash'); }, 2600); }
      UI.staleSig = sig; return; }
    UI.staleSig = ''; }
  const row = $('#ampStrip .aup'), btn = $('#ampStrip #wsUp');
  if (!row) { el.hidden = true; return; } el.hidden = false;
  const txt = (row.querySelector('span') || row).textContent.trim();
  el.className = row.classList.contains('ok') ? 'ok' : row.classList.contains('run') ? 'run' : 'pend';
  el.innerHTML = `<i></i><span title="${esc(txt)}">${esc(txt)}</span>${btn ? `<button class="pri" id="pillUp">${_t('Upload')}</button>` : ''}`;
  const b = $('#pillUp'); if (b) b.onclick = () => wsUpload();
}

// ---------- status bar ----------
function uiStatus() {
  const el = $('#stbar'); if (!el) return; const live = AMPS.filter(C => C.dev), C = AMP && AMP.info ? AMP : live[0];
  el.innerHTML = `<span><i class="${live.length ? 'okd' : 'offd'}"></i> ${live.length ? _t('{n} amps connected', { n: live.length }) : _t('No amp connected')}</span>
    ${C && C.info && C.info.caps ? `<span>${esc(C.info.dsp || '')} · FW ${esc(C.info.caps.fw)}</span>` : ''}
    ${live.length && typeof metaOn === 'function' ? `<span>${metaOn() ? _t('FPE data is written too') : _t('FPE data off')}</span>` : ''}
    <span class="sp"></span><span class="muted">Ctrl+Z · Ctrl+S</span>`;
}

document.addEventListener('DOMContentLoaded', () => { try { uiBuild(); } catch (e) { console.error('UI', e); } });

// ---------- Mouse wheel on number fields (all views) ----------
// Wheel changes a number field when the pointer is on it, unless the page was just being scrolled
// (so scrolling past a field never changes it). Shift = fine steps. Shift+wheel arrives as deltaX in Chromium on Windows.
let WHEEL_PAGE = 0; const WHEEL_CHG = new WeakMap();
const wheelDir = e => ((e.deltaY || e.deltaX) < 0 ? 1 : -1);
function wheelNum(t) {
  if (!t || t.tagName !== 'INPUT' || t.disabled || t.readOnly) return null;
  if (!/^(text|number|search|)$/.test(t.type || '')) return null;
  const m = String(t.value).match(/^\s*([−-]?)(\d+)(?:([.,])(\d+))?\s*(.*)$/);
  if (!m || !/^(k?hz|db|ms|µs|us|%|°|smp|samples?|s|cm|mm|m)?$/i.test(m[5].trim())) return null;
  return m;
}
function wheelOk(t, e) { return t === document.activeElement || Date.now() - WHEEL_PAGE > 400; }
function wheelGeneric(t, e) {
  const m = wheelNum(t); if (!m) return false;
  const neg = !!m[1], dec = m[4] ? m[4].length : 0, sep = m[3] || (LANG === 'de' ? ',' : '.');
  const unit = m[5] || '', v = (neg ? -1 : 1) * parseFloat(m[2] + '.' + (m[4] || '0')), dir = wheelDir(e);
  let step, d = dec;
  if (/hz/i.test(unit) && v > 0) { let nv = v * Math.pow(2, dir / (e.shiftKey ? 96 : 24)); if (e.altKey) nv = v + dir; return wheelSet(t, nv, Math.max(d, nv < 100 ? 1 : 0), sep, unit, m[1]); }
  if (dec === 0) step = 1; else { step = Math.pow(10, -dec) * (e.shiftKey ? 1 : 10); if (!e.shiftKey && dec === 1) step = 0.5; }
  let nv = v + dir * step;
  const mn = t.min !== '' && t.min != null ? parseFloat(t.min) : null, mx = t.max !== '' && t.max != null ? parseFloat(t.max) : null;
  if (mn != null && isFinite(mn)) nv = Math.max(mn, nv); if (mx != null && isFinite(mx)) nv = Math.min(mx, nv);
  return wheelSet(t, nv, d, sep, unit, m[1]);
}
function wheelSet(t, nv, d, sep, unit, minus) {
  let s = Math.abs(nv).toFixed(d).replace('.', sep); if (nv < 0 && +Math.abs(nv).toFixed(d) !== 0) s = (minus === '−' ? '−' : '-') + s;
  t.value = s + (unit ? ' ' + unit : '');
  t.dispatchEvent(new Event('input', { bubbles: true }));
  clearTimeout(WHEEL_CHG.get(t)); WHEEL_CHG.set(t, setTimeout(() => t.dispatchEvent(new Event('change', { bubbles: true })), 300));
  return true;
}
document.addEventListener('wheel', e => {
  const t = e.target;
  if (e.defaultPrevented) return;
  if (!wheelNum(t) || !wheelOk(t, e)) { if (!(t && t.tagName === 'INPUT')) WHEEL_PAGE = Date.now(); return; }
  if (t.closest && t.closest('#chans') && t.classList.contains('n') && t.dataset.k) return; // handled in app.js
  if (wheelGeneric(t, e)) e.preventDefault();
}, { passive: false });

// ---------- graph toolbar as in the mockup: Amplitude | Phase | Distortion, way chips, FIR real, + Measurement, reference, “Display ▾”, help ----------
function uiGraphBar() {
  const gt = $('.graphbox .gtools'); if (!gt || gt._ui) return; gt._ui = 1;
  const keep = $('#uiKeep'), vMode = $('#vMode'), ph = $('#vPhase') && $('#vPhase').closest('label'), fOnly = $('#fOnly'), meas = $('#vMeas') && $('#vMeas').closest('label'), rp = $('#vRp') && $('#vRp').closest('label');
  const seg = document.createElement('span'); seg.className = 'seg gseg'; seg.id = 'gSeg';
  seg.innerHTML = `<button class="sm" data-g="a" data-i18n="Amplitude">${_t('Amplitude')}</button><button class="sm" data-g="ph" data-i18n="Phase">${_t('Phase')}</button><button class="sm" data-g="dist" data-i18n="Distortion">${_t('Distortion')}</button>`;
  seg.onclick = e => { const b = e.target.closest('[data-g]'); if (!b) return; const g = b.dataset.g, cb = $('#vPhase');
    if (g === 'dist') { $('#vMode [data-v="dist"]').click(); }
    else { if (S.view.dist || S.view.time) $('#vMode [data-v="freq"]').click(); if (cb && cb.checked !== (g === 'ph')) { cb.checked = g === 'ph'; cb.dispatchEvent(new Event('change')); } }
    uiGraphBarSync(); };
  const fr = document.createElement('label'); fr.className = 'lg chip'; fr.title = _t('Where the FIR misses its target by more than 0.3 dB: target dashed, difference red');
  fr.innerHTML = `<input type="checkbox" id="vFirDev" checked><i class="frd"></i><span data-i18n="FIR real">${_t('FIR real')}</span>`;
  fr.querySelector('input').onchange = e => { S.view.firDev = e.target.checked; draw(); };
  const mb = document.createElement('button'); mb.className = 'sm dashed'; mb.id = 'gMeas'; mb.dataset.i18n = '+ Measurement'; mb.textContent = _t('+ Measurement');
  mb.onclick = () => { const p = S.model && S.model.presets[S.pi]; if (!p) return; pickFile('.frd,.txt,.csv', (t, n) => { try { loadMeas(p, S.ci, t, n); } catch (er) { toast(er.message, 1); } }); };
  const menu = document.createElement('details'); menu.className = 'tmenu gmenu'; menu.innerHTML = `<summary><span data-i18n="Display">${_t('Display')}</span> ▾</summary><div class="tmenu-b"></div>`;
  const mbody = menu.querySelector('.tmenu-b'); if (meas) mbody.appendChild(meas); if (fOnly) [...fOnly.children].forEach(c => { if (c !== ph) mbody.appendChild(c); });
  document.addEventListener('click', e => { if (!menu.contains(e.target)) menu.open = false; });
  const help = document.createElement('button'); help.className = 'sm ghost'; help.id = 'gHelp'; help.textContent = '?'; help.title = _t('Show operating hints');
  help.onclick = () => { S.view.hint = !S.view.hint; const h = $('#app .hint'); if (h) h.hidden = !S.view.hint; help.classList.toggle('on', !!S.view.hint); };
  if (vMode) keep.appendChild(vMode); if (ph) keep.appendChild(ph); if (fOnly) keep.appendChild(fOnly);
  const sp = document.createElement('span'); sp.className = 'sp';
  const legend = $('#legend'), ang = $('#vAng'), tOnly = $('#tOnly');
  gt.innerHTML = ''; [seg, ang, legend, fr, mb, sp, rp, tOnly, menu, help].forEach(e => e && gt.appendChild(e));
}
function uiGraphBarSync() {
  const seg = $('#gSeg'); if (!seg) return; const g = S.view.dist ? 'dist' : S.view.phase ? 'ph' : 'a';
  $$('button', seg).forEach(b => b.classList.toggle('on', b.dataset.g === g)); seg.hidden = !!S.view.time;
  const fr = $('#vFirDev'); if (fr) { fr.checked = S.view.firDev !== false; fr.closest('label').hidden = !!(S.view.time || S.view.dist); }
  const m = $('#gMeas'); if (m) m.hidden = !!S.view.time;
}
