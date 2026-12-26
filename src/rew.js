// ================= REW connection (test) =================
// Talks to the REST API that Room EQ Wizard serves on localhost (default port 4735).
// For now this only checks whether the browser is allowed to reach REW, lists the
// measurements and pulls one frequency response to prove the data can be decoded.
// Nothing is written to REW and nothing changes in the editor.

Object.assign(I18N_DE, {
  'REW connection': 'REW-Verbindung',
  'Connect to Room EQ Wizard (test)': 'Mit Room EQ Wizard verbinden (Test)',
  'Port': 'Port',
  'Connect': 'Verbinden',
  'Connecting …': 'Verbinde …',
  'Connected – {n} measurements in REW.': 'Verbunden – {n} Messungen in REW.',
  'Connected, but REW has no measurements yet.': 'Verbunden, aber REW hat noch keine Messungen.',
  'REW_CORS': 'REW antwortet, aber der Browser blockiert den Zugriff (CORS). REW erlaubt Webseiten offenbar nicht, die Daten zu lesen. Dann brauchen wir einen Umweg – schick mir den Text über „Details kopieren“.',
  'REW_DOWN': 'REW ist nicht erreichbar. Läuft REW, ist die API eingeschaltet (Einstellungen → API → Start, oder Start mit -api) und stimmt der Port?',
  'REW_HTTPS': 'Diese Seite läuft über https – Browser blockieren von dort aus oft Zugriffe auf http://localhost. Öffne die HTML-Datei lokal.',
  'REW answered with an error: {e}': 'REW hat mit einem Fehler geantwortet: {e}',
  'Click a measurement to fetch its frequency response.': 'Klick auf eine Messung, um ihren Frequenzgang zu holen.',
  'Fetching …': 'Hole Daten …',
  '{n} points · {a} – {b} Hz · level {lo} … {hi} dB · phase: {ph}': '{n} Punkte · {a} – {b} Hz · Pegel {lo} … {hi} dB · Phase: {ph}',
  'yes': 'ja', 'no': 'nein',
  'Could not decode the frequency response.': 'Frequenzgang ließ sich nicht entschlüsseln.',
  'Copy details': 'Details kopieren',
  'Details copied': 'Details kopiert',
  'REW_NOTE': 'Nur ein Test: Es wird nichts an REW geschickt und nichts im Editor geändert. Wenn etwas hakt, „Details kopieren“ und mir den Text schicken.',
});
Object.assign(I18N_EN, {
  'REW_CORS': 'REW answers, but the browser blocks access (CORS). REW apparently does not allow web pages to read its data. We will need a workaround – send me the text from “Copy details”.',
  'REW_DOWN': 'REW is not reachable. Is REW running, is the API switched on (Preferences → API → Start, or start REW with -api) and is the port right?',
  'REW_HTTPS': 'This page runs over https – browsers often block requests from there to http://localhost. Open the HTML file locally.',
  'REW_NOTE': 'Test only: nothing is sent to REW and nothing in the editor changes. If something goes wrong, use “Copy details” and send me the text.',
});

const REW = { port: +(localStorage.getItem('fpe.rewPort') || 4735), st: '', bad: false, list: null, sel: null, fr: null, busy: false, log: [] };
const rewBase = () => `http://127.0.0.1:${REW.port}`;
function rewLog(s) { REW.log.push(`[${new Date().toISOString().slice(11, 19)}] ${s}`); if (REW.log.length > 60) REW.log.shift(); }

async function rewGet(path, opt = {}) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 4000);
  try { return await fetch(rewBase() + path, { cache: 'no-store', signal: ac.signal, ...opt }); } finally { clearTimeout(t); }
}

// Both a refused connection and a CORS block look the same to fetch(). An opaque
// no-cors request tells them apart: it succeeds whenever something answers on the port.
async function rewConnect() {
  REW.busy = true; REW.st = _t('Connecting …'); REW.bad = false; REW.list = null; REW.sel = null; REW.fr = null; rewRender();
  rewLog(`origin ${location.origin || location.protocol} → ${rewBase()}/measurements`);
  try {
    const r = await rewGet('/measurements');
    const txt = await r.text(); rewLog(`HTTP ${r.status}, ${txt.length} bytes: ${txt.slice(0, 300)}`);
    if (!r.ok) { REW.bad = true; REW.st = _t('REW answered with an error: {e}', { e: `HTTP ${r.status}` }); }
    else {
      const j = txt ? JSON.parse(txt) : [];
      const ent = Array.isArray(j) ? j.map((m, i) => [m && (m.index ?? m.id) != null ? m.index ?? m.id : i + 1, m]) : Object.entries(j);
      REW.list = ent.map(([id, m]) => ({ id: String(id), title: (m && (m.title || m.name)) || `#${id}`, notes: m && m.notes || '' }));
      REW.st = REW.list.length ? _t('Connected – {n} measurements in REW.', { n: REW.list.length }) : _t('Connected, but REW has no measurements yet.');
    }
  } catch (e) {
    rewLog(`cors fetch failed: ${e.name}: ${e.message}`);
    let alive = false;
    try { await rewGet('/measurements', { mode: 'no-cors' }); alive = true; rewLog('no-cors fetch: something answers on the port'); }
    catch (e2) { rewLog(`no-cors fetch failed: ${e2.name}: ${e2.message}`); }
    REW.bad = true;
    REW.st = location.protocol === 'https:' && !alive ? _t('REW_HTTPS') : alive ? _t('REW_CORS') : _t('REW_DOWN');
  }
  REW.busy = false; rewRender();
}

// REW sends arrays as Base64 of big-endian float32.
function rewF32(b64) {
  const bin = atob(b64), n = bin.length >> 2, dv = new DataView(new ArrayBuffer(n * 4));
  for (let i = 0; i < n * 4; i++) dv.setUint8(i, bin.charCodeAt(i));
  const out = new Float32Array(n); for (let i = 0; i < n; i++) out[i] = dv.getFloat32(i * 4, false);
  return out;
}

async function rewFetchFR(id) {
  REW.sel = id; REW.fr = { msg: _t('Fetching …') }; rewRender();
  try {
    let r = await rewGet(`/measurements/${encodeURIComponent(id)}/frequency-response?ppo=48`);
    if (!r.ok) { rewLog(`FR with ppo=48: HTTP ${r.status}, retrying without parameters`); r = await rewGet(`/measurements/${encodeURIComponent(id)}/frequency-response`); }
    const txt = await r.text(); rewLog(`FR #${id}: HTTP ${r.status}, ${txt.length} bytes: ${txt.slice(0, 200)}`);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = JSON.parse(txt); rewLog(`FR keys: ${Object.keys(j).join(', ')}`);
    const mag = j.magnitude && rewF32(j.magnitude), ph = j.phase ? rewF32(j.phase) : null;
    if (!mag || !mag.length) throw new Error(_t('Could not decode the frequency response.'));
    const f0 = +(j.startFreq ?? j.startFrequency ?? 0), ppo = +(j.ppo || j.pointsPerOctave || 0), step = +(j.freqStep || 0);
    const f = Array.from(mag, (_, i) => ppo ? f0 * Math.pow(2, i / ppo) : f0 + i * step);
    REW.fr = { f, mag: Array.from(mag), ph: ph && Array.from(ph), unit: j.unit || 'dB' };
  } catch (e) { rewLog(`FR failed: ${e.message}`); REW.fr = { msg: _t('REW answered with an error: {e}', { e: e.message }), bad: true }; }
  rewRender();
}

function rewPlot(F) { // small log-frequency magnitude preview
  const W = 440, H = 120, fa = Math.max(10, F.f[0] || 10), fb = Math.max(fa * 2, F.f[F.f.length - 1]);
  const ok = F.mag.filter(Number.isFinite), hi = Math.ceil(Math.max(...ok) / 5) * 5, lo = hi - 50;
  const x = v => Math.log(v / fa) / Math.log(fb / fa) * W, y = v => (hi - v) / (hi - lo) * H;
  const pts = F.f.map((v, i) => v >= fa && Number.isFinite(F.mag[i]) ? `${x(v).toFixed(1)},${Math.min(H, Math.max(0, y(F.mag[i]))).toFixed(1)}` : '').filter(Boolean).join(' ');
  const grid = [20, 100, 1000, 10000].filter(v => v > fa && v < fb).map(v => `<line x1="${x(v)}" x2="${x(v)}" y1="0" y2="${H}" stroke="#2a323b"/><text x="${x(v) + 2}" y="${H - 3}" fill="#6c7884" font-size="9">${v >= 1000 ? v / 1000 + 'k' : v}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;background:#0f1418;border-radius:6px">${grid}<polyline points="${pts}" fill="none" stroke="#5aa9e6" stroke-width="1.4"/><text x="4" y="11" fill="#6c7884" font-size="9">${hi} dB</text></svg>`;
}

function rewHTML() {
  const F = REW.fr, list = REW.list;
  const info = F && F.f ? (() => { const ok = F.mag.filter(Number.isFinite);
    return `<p><small>${_t('{n} points · {a} – {b} Hz · level {lo} … {hi} dB · phase: {ph}', { n: F.f.length, a: show(F.f[0], 1), b: show(F.f[F.f.length - 1], 0), lo: show(Math.min(...ok), 1), hi: show(Math.max(...ok), 1), ph: F.ph ? _t('yes') : _t('no') })}</small></p>${rewPlot(F)}`; })()
    : F ? `<p class="${F.bad ? 'bad' : 'muted'}"><small>${esc(F.msg)}</small></p>` : '';
  return `<div class="dlg" role="dialog" aria-label="${_t('REW connection')}">
    <div class="dh"><b>${_t('REW connection')}</b><span class="sp"></span><button class="ghost" id="rwX" aria-label="${_t('Close')}">×</button></div>
    <div class="db"><label>${_t('Port')} <input id="rwPort" class="n" type="number" min="1024" max="65535" value="${REW.port}" style="width:80px"></label><span class="sp"></span><button class="sm blue" id="rwGo" ${REW.busy ? 'disabled' : ''}>${_t('Connect')}</button></div>
    ${REW.st ? `<p class="${REW.bad ? 'bad' : 'ok'}">${esc(REW.st)}</p>` : ''}
    ${list && list.length ? `<p class="muted"><small>${_t('Click a measurement to fetch its frequency response.')}</small></p>
      <div style="max-height:180px;overflow:auto;display:flex;flex-direction:column;gap:2px">${list.map(m => `<button class="sm ${REW.sel === m.id ? 'on' : ''}" data-rwm="${esc(m.id)}" style="text-align:left">${esc(m.id)} · ${esc(m.title)}</button>`).join('')}</div>` : ''}
    ${info}
    <p class="note">${_t('REW_NOTE')}</p>
    <div class="db"><button class="sm" id="rwCopy" ${REW.log.length ? '' : 'disabled'}>${_t('Copy details')}</button><span class="sp"></span><button class="sm" id="rwNo">${_t('Close')}</button></div></div>`;
}

function rewRender() { const el = $('#rewDlg'); if (!el) return; if (el.hidden) return; el.innerHTML = rewHTML(); }
function rewOpen() { const el = $('#rewDlg'); el.hidden = false; rewRender(); }
function rewClose() { const el = $('#rewDlg'); el.hidden = true; }

function rewBind() {
  const el = $('#rewDlg'), b = $('#bRew'); if (!el || !b) return;
  b.onclick = rewOpen;
  const lg = $('#bLang'); if (lg) lg.addEventListener('change', () => setTimeout(rewRender));
  el.addEventListener('click', e => {
    if (e.target === el || e.target.closest('#rwX') || e.target.closest('#rwNo')) { rewClose(); return; }
    if (e.target.closest('#rwGo')) { const p = +$('#rwPort').value; if (p >= 1024 && p <= 65535) { REW.port = p; localStorage.setItem('fpe.rewPort', p); } rewConnect(); return; }
    const m = e.target.closest('[data-rwm]'); if (m && !REW.busy) { rewFetchFR(m.dataset.rwm); return; }
    if (e.target.closest('#rwCopy')) {
      const txt = [`Fusion Master ${FPE_VER} · ${navigator.userAgent}`, ...REW.log].join('\n');
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast(_t('Details copied')), () => { prompt(_t('Copy details'), txt); });
    } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !el.hidden) rewClose(); });
}
document.addEventListener('DOMContentLoaded', rewBind);
