// ================= REW: measure → see → adjust → measure again =================
// Talks to the REST API that Room EQ Wizard serves on localhost (default port 4735).
// While connected, REW's measurement list is polled; a new measurement lands on the
// chosen way (or as the measured sum) and the previous one stays as a faint ghost.
// "Send & switch" writes the edited preset into whichever of two amp slots is idle
// (the preset's own slot and a work slot) and switches to it, so the next sweep hears
// the change. Nothing is ever written into the slot that is playing.

Object.assign(I18N_DE, {
  'REW connection': 'REW-Verbindung',
  'Connect to Room EQ Wizard': 'Mit Room EQ Wizard verbinden',
  'Port': 'Port',
  'Connect': 'Verbinden',
  'Disconnect': 'Trennen',
  'Connecting …': 'Verbinde …',
  'Connected – {n} measurements in REW.': 'Verbunden – {n} Messungen in REW.',
  'Connected, but REW has no measurements yet.': 'Verbunden, aber REW hat noch keine Messungen.',
  'REW_CORS': 'REW antwortet, aber der Browser blockiert den Zugriff (CORS). REW erlaubt Webseiten offenbar nicht, die Daten zu lesen. Dann brauchen wir einen Umweg – schick mir den Text über „Details kopieren“.',
  'REW_DOWN': 'REW ist nicht erreichbar. Läuft REW, ist die API eingeschaltet (Einstellungen → API → Start, oder Start mit -api) und stimmt der Port?',
  'REW_HTTPS': 'Diese Seite läuft über https – Browser blockieren von dort aus oft Zugriffe auf http://localhost. Öffne die HTML-Datei lokal.',
  'REW answered with an error: {e}': 'REW hat mit einem Fehler geantwortet: {e}',
  'Click a measurement to preview it.': 'Klick auf eine Messung für eine Vorschau.',
  'Fetching …': 'Hole Daten …',
  '{n} points · {a} – {b} Hz · level {lo} … {hi} dB · phase: {ph}': '{n} Punkte · {a} – {b} Hz · Pegel {lo} … {hi} dB · Phase: {ph}',
  'yes': 'ja', 'no': 'nein',
  'Could not decode the frequency response.': 'Frequenzgang ließ sich nicht entschlüsseln.',
  'Copy details': 'Details kopieren',
  'Details copied': 'Details kopiert',
  'Use as:': 'Übernehmen als:',
  'Measured sum': 'Gemessene Summe',
  'New measurement →': 'Neue Messung →',
  'selected way ({n})': 'ausgewählter Weg ({n})',
  'ask each time': 'jedes Mal fragen',
  'ignore': 'ignorieren',
  'REW not reachable': 'REW nicht erreichbar',
  'New in REW: “{t}” – use as:': 'Neu in REW: „{t}“ – übernehmen als:',
  '“{t}” → {w}': '„{t}“ → {w}',
  'Load a config first.': 'Erst eine Config laden.',
  'Ghost': 'Vorher',
  'Show the previous measurement of each way as a faint line': 'Vorige Messung jedes Wegs als blasse Linie zeigen',
  'Work slot': 'Arbeits-Slot',
  'Send & switch → slot {n}': 'Senden & umschalten → Slot {n}',
  'Writes this preset into the idle slot and switches the amp to it. The slot that is playing is never written.': 'Schreibt dieses Preset in den freien Slot und schaltet den Amp darauf um. Der laufende Slot wird nie beschrieben.',
  'Connect an amp to send.': 'Zum Senden einen Amp verbinden.',
  'REW_SCRATCH': 'Messschleife für Preset {p}:\n\n„Senden & umschalten“ schreibt deine Änderungen abwechselnd in Slot {p} und in den Arbeits-Slot {s} von „{a}“ und schaltet jeweils auf den gerade beschriebenen Slot um. Der laufende Slot wird nie beschrieben.\n\nWas jetzt in Slot {s} liegt, wird überschrieben. Im Arbeits-Slot gilt der Limiter von Preset {p}.\n\nFür diese Sitzung freigeben?',
  'Writing slot {n} …': 'Schreibe Slot {n} …',
  'Slot {n} playing – measure now': 'Slot {n} läuft – jetzt messen',
  'Send failed: {e}': 'Senden fehlgeschlagen: {e}',
  'The amp did not switch to slot {n}.': 'Der Amp hat nicht auf Slot {n} umgeschaltet.',
  'REW_UNSYNCED': 'Achtung: Der Amp spielt Slot {n}, der nicht dem Editor entspricht. Die Messung wird so verrechnet, als liefen die Editor-Filter. Erst „Senden & umschalten“, dann messen.',
  'Could not decode the impulse response.': 'Impulsantwort ließ sich nicht entschlüsseln.',
  'REW_NOREF': '„{t}“ wurde ohne Zeitreferenz gemessen – Frequenzgang stimmt, aber Laufzeiten zwischen den Wegen fehlen. In REW Loopback oder Akustik-Referenz einschalten.',
  'Distortion': 'Klirr',
  'Click a way to use the measurement there; click the name for a preview.': 'Klick auf einen Weg übernimmt die Messung dorthin, Klick auf den Namen zeigt die Vorschau.',
  'hor. angles': 'hor. Winkel', 'One set of measurements per horizontal angle, separated by commas': 'Je horizontalem Winkel ein Satz Messungen, mit Komma getrennt',
  'Show the measurements taken at this mic angle': 'Messungen dieses Mikrowinkels zeigen',
  'Use all as suggested': 'Alle wie vorgeschlagen', 'suggested': 'vorgeschlagen', 'in use here': 'hier in Verwendung',
  'Convert to': 'Umrechnen auf', '1 m in front of {w}': '1 m vor {w}', '(same axis)': '(gleiche Achse)', 'own axis': 'eigene Achse',
  'each driver on its own axis (datasheet)': 'je Treiber auf eigener Achse (Datenblatt)', 'one shared mic': 'ein gemeinsames Mikro',
  'DEMO_OWN_TIP': 'Datenblatt: jede Solo-Messung genau die Datenblattkurve, 1 m vor ihrem eigenen Treiber – zusammenführen mit „Umrechnen auf“ (z. B. 1 m vor HF oder Hörplatz). Gemeinsames Mikro: ein Mikro an Entfernung/angepeilt/Winkel, alle Treiber von dort gesehen, mit gemessener Summe.', 'as measured': 'wie gemessen', 'listening position': 'Hörplatz', 'needs distance and aimed-at way to convert': 'zum Umrechnen fehlen Entfernung und angepeilter Weg',
  'RP_TIP': 'Rechnet Laufzeit und Pegel jedes Wegs so um, als wäre auf diese Entfernung (gleiche Achse und Winkel) oder am Hörplatz gemessen worden. Nutzt die Mikro-Angaben der Messung und die Treiberpositionen unter „Treiber & Abstrahlung“. Zeiten exakt, Pegel nach Entfernung (nah dran nur ungefähr), Abstrahlung bei anderem Winkel wird nicht umgerechnet.',
  'Demo data': 'Demo-Daten', 'Create demo': 'Demo erzeugen', 'sum, all ways': 'Summe, alle Wege', 'skip': 'überspringen', '(+{n} more)': '(+{n} weitere)',
  'New measurement: “{t}” – use as:': 'Neue Messung: „{t}“ – übernehmen als:', 'REW not connected – demo only': 'REW nicht verbunden – nur Demo',
  '{n} demo measurements are waiting – made up, not measured.': '{n} Demo-Messungen warten auf Zuordnung – erfunden, nicht gemessen.',
  'DEMO_TIP': 'Demo-Messungen für alle Wege ohne REW: Bei drei Wegen die Datenblatt-Frequenzgänge (Scan-Speak 26W, D7608, D3004) mit Minimalphase und echter Laufzeit zum Mikro aus Entfernung, Winkeln und Treiberpositionen; Klirr und Raum sind erfunden. Nochmal erzeugen = „neu gemessen“ mit Vorher-Kurve.',
  'Mic': 'Mikro', 'Distance': 'Entfernung', 'aimed at': 'angepeilt', 'between ways': 'zwischen Wegen', 'hor.': 'hor.', 'vert.': 'vert.',
  'Horizontal angle off the aimed-at axis (+ = to the right)': 'Horizontaler Winkel zur Achse des angepeilten Treibers (+ = rechts)',
  'Vertical angle off the aimed-at axis (+ = above)': 'Vertikaler Winkel zur Achse des angepeilten Treibers (+ = oberhalb)',
  'Demo measurements loaded – they are made up, not measured.': 'Demo-Messungen geladen – erfunden, nicht gemessen.',
  'Harmonic distortion from REW sweeps': 'Klirrfaktor aus REW-Sweeps',
  'DIST_EMPTY': 'Keine Klirrdaten. Klirr kommt mit jeder Sweep-Messung, die aus REW übernommen wird.',
  'DIST_NOTE': 'Klirr in % des Grundtons (rechts in dB). Gilt nur für den Messpegel – unter etwa 0,1 % misst man oft eher Mikro und Interface.',
  'at': 'bei',
  'REW_NOTE': 'Messen in REW, Fusion Master übernimmt jede neue Messung automatisch. Für Laufzeiten zwischen den Wegen in REW mit fester Zeitreferenz messen (Loopback oder Akustik-Referenz).',
});
Object.assign(I18N_EN, {
  'REW_CORS': 'REW answers, but the browser blocks access (CORS). REW apparently does not allow web pages to read its data. We will need a workaround – send me the text from “Copy details”.',
  'REW_DOWN': 'REW is not reachable. Is REW running, is the API switched on (Preferences → API → Start, or start REW with -api) and is the port right?',
  'REW_HTTPS': 'This page runs over https – browsers often block requests from there to http://localhost. Open the HTML file locally.',
  'REW_SCRATCH': 'Measuring loop for preset {p}:\n\n“Send & switch” writes your changes alternately into slot {p} and into work slot {s} of “{a}”, and switches to whichever slot was just written. The slot that is playing is never written.\n\nWhatever is in slot {s} now gets overwritten. The work slot plays with the limiter of preset {p}.\n\nAllow this for the session?',
  'REW_NOREF': '“{t}” was measured without a timing reference – the frequency response is fine, but the timing between the ways is missing. Switch on loopback or the acoustic reference in REW.',
  'DEMO_TIP': 'Demo measurements for every way without REW: with three ways the datasheet curves (Scan-Speak 26W, D7608, D3004) with minimum phase and the real flight time to the mic from distance, angles and driver positions; distortion and room are made up. Create again = “measured again”, with a ghost.',
  'DEMO_OWN_TIP': 'Datasheet: each solo measurement is exactly the datasheet curve, 1 m in front of its own driver – bring them together with “Convert to” (e.g. 1 m in front of HF, or the listening position). Shared mic: one mic at distance/aimed-at/angles, every driver seen from there, with a measured sum.',
  'RP_TIP': 'Converts each way’s timing and level as if measured at this distance (same axis and angles) or at the listening position. Uses the measurement’s mic data and the driver positions under “Drivers & directivity”. Times exact, level by distance (only approximate close up); directivity at a different angle is not converted.',
  'DIST_EMPTY': 'No distortion data. Distortion comes with every sweep measurement taken over from REW.',
  'DIST_NOTE': 'Distortion in % of the fundamental (dB on the right). Only valid for the measuring level – below about 0.1 % you are often measuring the mic and interface instead.',
  'REW_UNSYNCED': 'Heads-up: the amp is playing slot {n}, which does not match the editor. The measurement is treated as if the editor filters were playing. Use “Send & switch” first, then measure.',
  'REW_NOTE': 'Measure in REW; Fusion Master picks up every new measurement by itself. For timing between the ways, measure in REW with a fixed timing reference (loopback or acoustic reference).',
});

const REW = { port: +(localStorage.getItem('fpe.rewPort') || 4735), st: '', bad: false, list: null, sel: null, fr: null, busy: false, log: [],
  on: false, down: 0, timer: null, seen: [], target: localStorage.getItem('fpe.rewTarget') || 'sel', pend: null, last: null, ghost: true,
  loop: { ok: {}, sent: {}, U: null }, mRef: null, pq: [], demoList: [], demoOn: false, asg: {} };
const rewBase = () => `http://127.0.0.1:${REW.port}`;
function rewLog(s) { REW.log.push(`[${new Date().toISOString().slice(11, 19)}] ${s}`); if (REW.log.length > 80) REW.log.shift(); }

async function rewGet(path, opt = {}) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 4000);
  try { return await fetch(rewBase() + path, { cache: 'no-store', signal: ac.signal, ...opt }); } finally { clearTimeout(t); }
}
function rewParseList(j) {
  const ent = Array.isArray(j) ? j.map((m, i) => [m && (m.index ?? m.id) != null ? m.index ?? m.id : i + 1, m]) : Object.entries(j || {});
  return ent.map(([key, m]) => ({ id: String(m && m.uuid || key), key: String(key), title: (m && (m.title || m.name)) || `#${key}`, sig: JSON.stringify(m) }));
}

// Both a refused connection and a CORS block look the same to fetch(). An opaque
// no-cors request tells them apart: it succeeds whenever something answers on the port.
async function rewConnect() {
  rewStop(); REW.busy = true; REW.st = _t('Connecting …'); REW.bad = false; REW.list = null; REW.sel = null; REW.fr = null; rewRender();
  rewLog(`origin ${location.origin || location.protocol} → ${rewBase()}/measurements`);
  try {
    const r = await rewGet('/measurements');
    const txt = await r.text(); rewLog(`HTTP ${r.status}, ${txt.length} bytes: ${txt.slice(0, 400)}`);
    if (!r.ok) { REW.bad = true; REW.st = _t('REW answered with an error: {e}', { e: `HTTP ${r.status}` }); }
    else {
      REW.list = rewParseList(txt ? JSON.parse(txt) : []);
      REW.st = REW.list.length ? _t('Connected – {n} measurements in REW.', { n: REW.list.length }) : _t('Connected, but REW has no measurements yet.');
      REW.seen = REW.list.map(m => m.sig); REW.on = true; REW.down = 0; REW.timer = setInterval(rewPoll, 2000);
    }
  } catch (e) {
    rewLog(`cors fetch failed: ${e.name}: ${e.message}`);
    let alive = false;
    try { await rewGet('/measurements', { mode: 'no-cors' }); alive = true; rewLog('no-cors fetch: something answers on the port'); }
    catch (e2) { rewLog(`no-cors fetch failed: ${e2.name}: ${e2.message}`); }
    REW.bad = true;
    REW.st = location.protocol === 'https:' && !alive ? _t('REW_HTTPS') : alive ? _t('REW_CORS') : _t('REW_DOWN');
  }
  REW.busy = false; rewRender(); rewBarRender();
}
function rewStop() { clearInterval(REW.timer); REW.timer = null; REW.on = false; REW.pq = REW.pq.filter(m => m.demo); }

// New measurements show up at the end of REW's list. Anything not seen before is new;
// if several arrive at once, only the newest is taken.
async function rewPoll() {
  if (REW.polling || !REW.on) return; REW.polling = true;
  try {
    const r = await rewGet('/measurements'); if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const list = rewParseList(await r.json()), wasDown = REW.down; REW.down = 0; REW.list = list;
    const fresh = list.filter(m => !REW.seen.includes(m.sig)); REW.seen = list.map(m => m.sig);
    if (fresh.length) { const m = fresh[fresh.length - 1]; rewLog(`new measurement ${m.key} (${m.id}) “${m.title}”${fresh.length > 1 ? ` (+${fresh.length - 1} more)` : ''}`); await rewArrived(m); }
    else if (wasDown) rewBarRender();
  } catch (e) { if (!REW.down++) { rewLog(`poll failed: ${e.message}`); rewBarRender(); } }
  REW.polling = false;
}

// REW sends arrays as Base64 of big-endian float32.
function rewF32(b64) {
  const bin = atob(b64), n = bin.length >> 2, dv = new DataView(new ArrayBuffer(n * 4));
  for (let i = 0; i < n * 4; i++) dv.setUint8(i, bin.charCodeAt(i));
  const out = new Float32Array(n); for (let i = 0; i < n; i++) out[i] = dv.getFloat32(i * 4, false);
  return out;
}
async function rewFR(id) {
  let r = await rewGet(`/measurements/${encodeURIComponent(id)}/frequency-response?ppo=48`);
  if (!r.ok) { rewLog(`FR with ppo=48: HTTP ${r.status}, retrying without parameters`); r = await rewGet(`/measurements/${encodeURIComponent(id)}/frequency-response`); }
  const txt = await r.text(); rewLog(`FR #${id}: HTTP ${r.status}, ${txt.length} bytes: ${txt.slice(0, 200)}`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = JSON.parse(txt); rewLog(`FR keys: ${Object.keys(j).join(', ')} · startFreq ${j.startFreq} · ppo ${j.ppo} · freqStep ${j.freqStep}`);
  const mag = j.magnitude && rewF32(j.magnitude), ph = j.phase ? rewF32(j.phase) : null;
  if (!mag || !mag.length) throw new Error(_t('Could not decode the frequency response.'));
  const f0 = +(j.startFreq ?? j.startFrequency ?? 0), ppo = +(j.ppo || j.pointsPerOctave || 0), step = +(j.freqStep || 0);
  const f = Array.from(mag, (_, i) => ppo ? f0 * Math.pow(2, i / ppo) : f0 + i * step);
  return { f, mag: Array.from(mag), ph: ph && ph.some(v => v !== 0) ? Array.from(ph) : null };
}
// Impulse response: keeps the full delay to the timing reference, so phase and timing hold up
// to 20 kHz (a 1/48-octave frequency response can't follow a phase that turns this fast).
async function rewIR(id) {
  let r = await rewGet(`/measurements/${encodeURIComponent(id)}/impulse-response?windowed=true`);
  if (!r.ok) { rewLog(`IR windowed: HTTP ${r.status}, retrying without parameters`); r = await rewGet(`/measurements/${encodeURIComponent(id)}/impulse-response`); }
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json(), x = j.data ? rewF32(j.data) : null, dt = +j.sampleInterval || (j.sampleRate ? 1 / j.sampleRate : 0);
  rewLog(`IR #${id}: ${x ? x.length : 0} samples · dt ${dt} · startTime ${j.startTime} · timingReference ${j.timingReference} · timingRefTime ${j.timingRefTime} · delay ${j.delay} · unit ${j.unit}`);
  if (!x || x.length < 64 || !(dt > 0)) throw new Error(_t('Could not decode the impulse response.'));
  return { x, dt, t0: +j.startTime || 0, tref: j.timingReference || '' };
}
function rewIRSpec(I) { // same maths as the impulse-response import in parseMeas()
  let N = 1; while (N < I.x.length && N < (1 << 20)) N <<= 1;
  const re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < Math.min(N, I.x.length); i++) re[i] = I.x[i];
  fft(re, im, false);
  const fsM = 1 / I.dt, fmin = Math.max(5, 2 * fsM / N), fmax = Math.min(24000, fsM / 2 * 0.98), rows = [];
  for (let n = 0; n < 1600; n++) { const f = fmin * Math.pow(fmax / fmin, n / 1599), k = Math.max(1, Math.round(f * N * I.dt)), fk = k / (N * I.dt);
    const ph = -2 * Math.PI * fk * I.t0, c = Math.cos(ph), sn = Math.sin(ph), hr = re[k] * c - im[k] * sn, hi = re[k] * sn + im[k] * c;
    if (rows.length && rows[rows.length - 1][0] === fk) continue;
    rows.push([fk, 20 * Math.log10(Math.max(1e-12, Math.hypot(hr, hi))), Math.atan2(hi, hr) * 180 / Math.PI]); }
  return rows;
}
// Distortion of a sweep: a table with columnHeaders like "Freq (Hz)", "Fundamental (dB)", "THD (%)",
// "Noise (%)", "H2 (%)" … "H9 (%)". Kept as percent of the fundamental, whatever unit REW sends.
async function rewDist(id) {
  const r = await rewGet(`/measurements/${encodeURIComponent(id)}/distortion`); if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json(), hd = j.columnHeaders || []; let rows = j.data || [];
  if (rows.length && !Array.isArray(rows[0])) { const n = hd.length, o = []; for (let i = 0; i + n <= rows.length; i += n) o.push(rows.slice(i, i + n)); rows = o; }
  rewLog(`distortion #${id}: ${rows.length} rows · ${hd.join(' | ')}`);
  const col = re => hd.findIndex(h => re.test(h)), unit = i => ((hd[i] || '').match(/\(([^)]*)\)/) || [])[1] || '';
  const iF = col(/^\s*freq/i), iFu = col(/^\s*fund/i), iT = col(/^\s*thd(?!\s*\+)/i), iN = col(/^\s*noise/i);
  if (iF < 0 || !rows.length) return null;
  const pct = (v, u, fu) => { if (!Number.isFinite(v)) return NaN; if (/%/.test(u) || !u) return v;
    const rel = /db/i.test(u) && v > 0 && Number.isFinite(fu) ? v - fu : v; return 100 * Math.pow(10, rel / 20); }; // dB: relative, or absolute SPL above 0
  const get = i => i < 0 ? null : rows.map(r => pct(+r[i], unit(i), iFu >= 0 ? +r[iFu] : NaN));
  const h = {}; hd.forEach((t, i) => { const mm = /^\s*H(\d+)/i.exec(t); if (mm) h[mm[1]] = get(i); });
  return { f: rows.map(r => +r[iF]), fund: iFu >= 0 ? rows.map(r => +r[iFu]) : null, thd: get(iT), noise: get(iN), h };
}
async function rewFetchMeas(m) {
  if (m.demo) return JSON.parse(JSON.stringify(m.demo)); // a fresh copy each time, so ghosts keep the old one
  const M = await rewFetchMeas0(m);
  try { M.dist = await rewDist(m.id); } catch (e) { rewLog(`distortion failed: ${e.message}`); }
  return M;
}
// Phase from the impulse response, absolute level (dB SPL) from REW's own frequency response
async function rewFetchMeas0(m) {
  let F = null, rows = null, tref = '', src = 'FR';
  try { F = await rewFR(m.id); } catch (e) { rewLog(`FR failed: ${e.message}`); }
  try { const I = await rewIR(m.id); rows = rewIRSpec(I); tref = I.tref; src = 'IR'; } catch (e) { rewLog(`IR failed: ${e.message} – using the frequency response`); }
  if (!rows) { if (!F) throw new Error(_t('Could not decode the frequency response.')); return rewMeas(F, m.title); }
  if (F) { const M0 = rewMeas(F, m.title), d = [];
    rows.forEach(r => { if (r[0] >= 200 && r[0] <= 5000) { const L = Math.log(r[0]); if (L > M0.lf[0] && L < M0.lf[M0.lf.length - 1]) d.push(20 * Math.log10(Math.hypot(...measAt(M0, r[0]))) - r[1]); } });
    if (d.length) { d.sort((a, b) => a - b); const off = d[d.length >> 1]; rows.forEach(r => r[1] += off); rewLog(`IR level matched to REW's SPL: ${off.toFixed(1)} dB`); } }
  const ph = unwrapDeg(rows.map(r => r[2])); rows.forEach((r, i) => r[2] = ph[i]);
  const out = { name: `REW: ${m.title}`, kind: 'REW IR', rows, lf: rows.map(r => Math.log(r[0])), maxDb: Math.max(...rows.map(r => r[1])), phase: true };
  if (/none/i.test(tref)) out.noRef = true;
  rewLog(`“${m.title}” from ${src}${tref ? `, timing reference: ${tref}` : ''}`);
  return out;
}
// Same shape as parseMeas() in app.js, so the rest of the app treats it like a loaded .frd
function rewMeas(F, title) {
  let idx = F.f.map((_, i) => i).filter(i => F.f[i] > 0 && Number.isFinite(F.mag[i]));
  if (idx.length > 3000) { const a = F.f[idx[0]], b = F.f[idx[idx.length - 1]], keep = new Set(); let k = 0; // thin out a linear grid to ~2000 log-spaced points
    for (let n = 0; n < 2000; n++) { const t = a * Math.pow(b / a, n / 1999); while (k < idx.length - 1 && F.f[idx[k + 1]] <= t) k++; keep.add(idx[k]); } idx = [...keep]; }
  const rows = idx.map(i => [F.f[i], F.mag[i], F.ph ? F.ph[i] : 0]);
  if (rows.length < 10) throw new Error(_t('Too few measurement points found'));
  const ph = unwrapDeg(rows.map(r => r[2])); rows.forEach((r, i) => r[2] = ph[i]);
  return { name: `REW: ${title}`, kind: 'REW', rows, lf: rows.map(r => Math.log(r[0])), maxDb: Math.max(...rows.map(r => r[1])), phase: !!F.ph };
}

// ---------- where a measurement goes ----------
const rewCur = () => S.model && S.model.presets[S.pi];
function rewTargets() { const p = rewCur(); if (!p) return [];
  return [...p.channels.map((ch, k) => ({ v: 'k' + k, label: ch.name })), { v: 'sum', label: _t('Measured sum') }]; }
const rewTargetLabel = v => { const t = rewTargets().find(x => x.v === v); return t ? t.label : v; };

// What was playing when the sweep ran: the last state sent through the loop, else the editor
function rewSnap(p, ch) {
  const s = REW.loop.sent[p.index], C = AMP;
  if (s && C && C.st && C.st.preset === s.slot) return { p: s.p, ch: s.ch[ch.group] || clone(ch) };
  if (C && C.dev && C.st && WS.cur) { const st = wsStateAt(WS.cur, C, S.pi); if (C.st.preset !== +p.index || st === 'pending') toast(_t('REW_UNSYNCED', { n: C.st.preset }), 1); }
  return { p: { index: p.index, apptype: p.apptype, gdelay: p.gdelay, eq: clone(p.eq) }, ch: clone(ch) };
}
function rewApply(m, v) {
  const p = rewCur(); if (!p) { toast(_t('Load a config first.'), 1); return false; }
  rewGhostReset();
  let key; if (v === 'sum') key = 'sum/' + p.index;
  else { const k = +v.slice(1), ch = p.channels[k]; if (!ch) return false; key = p.index + '/' + ch.group;
    if (m.withFilt !== false) { m.withFilt = true; m.snap = rewSnap(p, ch); } }
  measPut(p, key, m);
  if (!S.view.meas) { S.view.meas = true; const cb = $('#vMeas'); if (cb) cb.checked = true; }
  REW.last = { title: m.name.replace(/^REW: /, ''), to: rewTargetLabel(v), t: new Date() };
  renderAll(); rewBarRender(); toast(m.noRef ? _t('REW_NOREF', { t: REW.last.title }) : _t('“{t}” → {w}', { t: REW.last.title, w: REW.last.to }), !!m.noRef); return true;
}
async function rewArrived(m) {
  if (REW.target === 'off') { rewBarRender(); return; }
  if (REW.target === 'ask' || !rewCur()) { REW.pq.push(m); rewBarRender(); return; }
  const v = REW.target === 'sel' ? 'k' + S.ci : REW.target;
  try { await rewAssign(m, v); } catch (e) { toast(_t('REW answered with an error: {e}', { e: e.message }), 1); }
}
function rewGhostReset() { if (REW.mRef !== S.meas) { REW.mRef = S.meas; S.measPrev = {}; S.measSum = {}; REW.angVer = (REW.angVer || 0) + 1; } } // new config or project: old ghosts don't belong to it

// Called from draw(): ghosts of the previous measurements and the measured sum
function rewDraw(p, line) {
  if (!S.view.meas) return; rewGhostReset();
  const sc = Math.pow(10, -measRef(p) / 20), anyWay = p.channels.some(ch => S.meas[p.index + '/' + ch.group]);
  const pts = (m, s) => FREQS.map(f => { const h = measAt(m, Math.max(f, 1)); return [h[0] * s, h[1] * s]; });
  const ref = Math.min(...p.channels.map(ch => chLatency(p, ch)));
  if (REW.ghost) p.channels.forEach((ch, k) => { const key = p.index + '/' + ch.group, g = S.measPrev[key]; if (!g || S.view.hide[k]) return;
    if (g.withFilt === false) { const cur = S.meas[key], r0 = measRef(p); S.meas[key] = g; // raw driver: show it through today's filters,
      try { const c = Math.pow(10, (measRef(p) - r0) / 20); line(chResp(p, ch, true, ref).map(h => [h[0] * c, h[1] * c]), CH_COL[k % 6] + '66', 1.1, [2, 3]); } finally { S.meas[key] = cur; } } // on the same 0 dB as the current curves
    else line(pts(g, sc), CH_COL[k % 6] + '66', 1.1, [2, 3]); });
  const ms = S.measSum[p.index]; if (!ms) return; const ss = anyWay ? sc : Math.pow(10, -ms.maxDb / 20);
  const g = REW.ghost && S.measPrev['sum/' + p.index]; if (g) line(pts(g, ss), '#e9edf155', 1.1, [2, 3]);
  line(pts(ms, ss), '#e9edf1', 1.5);
}

// ---------- Send & switch ----------
const rewScratchAll = () => { try { return JSON.parse(localStorage.getItem('fpe.rewScratch') || '{}'); } catch (e) { return {}; } };
function rewScratch(C, home) { const v = +rewScratchAll()[serOf(C)]; return v && v !== home && v >= 1 && v <= 3 ? v : [1, 2, 3].find(n => n !== home); }
function rewSetScratch(C, n) { const a = rewScratchAll(); a[serOf(C)] = n; localStorage.setItem('fpe.rewScratch', JSON.stringify(a)); }
function rewSendInfo() { const p = rewCur(), C = AMP; if (!p || !C || !C.dev || !C.st) return null;
  const home = +p.index; if (!(home >= 1 && home <= 3)) return null; const scr = rewScratch(C, home);
  return { p, C, home, scr, tgt: C.st.preset === home ? scr : home }; }
const rewBusy = () => { const U = REW.loop.U; return !!(U && !U.fin && !U.fail); };
async function rewSend() {
  const I = rewSendInfo(); if (!I || rewBusy() || WS.busy || I.C.wbusy || I.C.busy) return;
  const { p, C, home, scr, tgt } = I, okKey = `${serOf(C)}/${home}/${scr}`;
  if (tgt === C.st.preset) return; // never write into the slot that is playing
  if (!REW.loop.ok[okKey]) { if (!confirm(_t('REW_SCRATCH', { p: home, s: scr, a: ampNameOf(C) || C.info.serial }))) return; REW.loop.ok[okKey] = true; }
  const U = REW.loop.U = { running: false, log: [], prog: 0, msg: _t('Writing slot {n} …', { n: tgt }), tgt };
  const tick = setInterval(rewBarRender, 250); rewBarRender();
  try {
    wsStoreVals(WS.cur, serOf(C)); wsSave();
    const snap = { slot: tgt, p: { index: p.index, apptype: p.apptype, gdelay: p.gdelay, eq: clone(p.eq) }, ch: Object.fromEntries(p.channels.map(ch => [ch.group, clone(ch)])) };
    const plan = await syncEncode({ w: WS.cur, C, idx: S.pi }), rep = ampValidate(plan);
    if (!rep.every(t => t.pass)) throw new Error(rep.filter(t => !t.pass).map(t => t.name).join(', '));
    const r = await ampUpload(C, plan, tgt, U), good = r && !r.err && !r.verr && r.verify.every(v => v.ok);
    if (!good) throw new Error(r && r.err ? r.err.message : r && r.verr ? r.verr.message : _t('read-back differs'));
    if (tgt === home) wsMarkSentW(WS.cur, C, S.pi);
    REW.loop.sent[p.index] = snap;
    C._limHold = tgt === home ? null : { n: tgt, ways: limStored(WS.cur, S.pi, C) || limAmpVals(C), sw: true };
    U.msg = `Preset → ${tgt} …`; U.prog = 1; await ampSwitchPreset(C, tgt);
    if (C._limHold) C._limHold.sw = false;
    if (!C.st || C.st.preset !== tgt) throw new Error(_t('The amp did not switch to slot {n}.', { n: tgt }));
    U.fin = true;
  } catch (e) { U.fail = e.message; toast(_t('Send failed: {e}', { e: e.message }), 1); if (C._limHold && C._limHold.sw) C._limHold = null; }
  clearInterval(tick); rewBarRender(); wsStripRender(); if (S.model) renderAll();
}

// ---------- bar under the top bar (visible while connected) ----------
function rewBarRender() {
  const el = $('#rewBar'); if (!el) return; const vis = REW.on || REW.demoOn; el.hidden = !vis; if (!vis) { el.innerHTML = ''; return; }
  const p = rewCur(), tg = rewTargets(), I = rewSendInfo(), U = REW.loop.U, busy = rewBusy(), sel = p ? p.channels[S.ci] : null;
  const tip = _t('Writes this preset into the idle slot and switches the amp to it. The slot that is playing is never written.');
  const opts = [['sel', _t('selected way ({n})', { n: sel ? sel.name : '–' })], ...tg.map(t => [t.v, t.label]), ['ask', _t('ask each time')], ['off', _t('ignore')]];
  const q = REW.pq[0], pend = q ? `<span>${_t(q.demo ? 'New measurement: “{t}” – use as:' : 'New in REW: “{t}” – use as:', { t: esc(q.title) })} ${tg.map(t => `<button class="sm ${q.suggest === t.v ? 'on' : ''}" data-rwa="${t.v}">${esc(t.label)}</button>`).join(' ')}<button class="sm ghost" data-rwa="" title="${_t('skip')}">×</button>${REW.pq.length > 1 ? ` <small class="muted">${_t('(+{n} more)', { n: REW.pq.length - 1 })}</small>` : ''}${REW.pq.length > 1 && REW.pq.every(m => m.suggest) ? ` <button class="sm blue" id="rwAllB">${_t('Use all as suggested')}</button>` : ''}</span>` : '';
  const last = REW.last ? `<small class="muted">${esc(_t('“{t}” → {w}', { t: REW.last.title, w: REW.last.to }))} · ${REW.last.t.toTimeString().slice(0, 5)}</small>` : '';
  const send = I ? `<label class="field" title="${tip}">${_t('Work slot')} <select id="rwScr" ${busy ? 'disabled' : ''}>${[1, 2, 3].filter(n => n !== I.home).map(n => `<option ${n === I.scr ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <button class="sm blue" id="rwSend" ${busy || WS.busy ? 'disabled' : ''} title="${tip}">${_t('Send & switch → slot {n}', { n: I.tgt })}</button>`
    : `<small class="muted">${_t('Connect an amp to send.')}</small>`;
  const prog = busy ? `<span class="rwp"><div class="upbar"><i style="width:${Math.round((U.prog || 0) * 100)}%"></i></div><small class="muted">${esc(U.msg || '')}</small></span>`
    : U && U.fin && I ? `<small class="ok">${_t('Slot {n} playing – measure now', { n: I.C.st.preset })}</small>` : '';
  el.innerHTML = `<span class="dot ${REW.down || !REW.on ? 'off' : ''}" title="${!REW.on ? _t('REW not connected – demo only') : REW.down ? _t('REW not reachable') : 'REW'}"></span><button class="sm ghost" id="rwOpen">REW</button>
    <label class="field">${_t('New measurement →')} <select id="rwTgt">${opts.map(([v, l]) => `<option value="${v}" ${v === REW.target ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
    ${pend || last}<span class="sp"></span>${send}${prog}
    <label class="lg" title="${_t('Show the previous measurement of each way as a faint line')}"><input type="checkbox" id="rwGhost" ${REW.ghost ? 'checked' : ''}>${_t('Ghost')}</label>
    <button class="sm ghost" id="rwOff">${_t('Disconnect')}</button>`;
}

// ---------- dialog ----------
function rewPlot(F) { // small log-frequency magnitude preview
  const W = 440, H = 120, fa = Math.max(10, F.f[0] || 10), fb = Math.max(fa * 2, F.f[F.f.length - 1]);
  const ok = F.mag.filter(Number.isFinite), hi = Math.ceil(Math.max(...ok) / 5) * 5, lo = hi - 50;
  const x = v => Math.log(v / fa) / Math.log(fb / fa) * W, y = v => (hi - v) / (hi - lo) * H;
  const pts = F.f.map((v, i) => v >= fa && Number.isFinite(F.mag[i]) ? `${x(v).toFixed(1)},${Math.min(H, Math.max(0, y(F.mag[i]))).toFixed(1)}` : '').filter(Boolean).join(' ');
  const grid = [20, 100, 1000, 10000].filter(v => v > fa && v < fb).map(v => `<line x1="${x(v)}" x2="${x(v)}" y1="0" y2="${H}" stroke="#2a323b"/><text x="${x(v) + 2}" y="${H - 3}" fill="#6c7884" font-size="9">${v >= 1000 ? v / 1000 + 'k' : v}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;background:#0f1418;border-radius:6px">${grid}<polyline points="${pts}" fill="none" stroke="#5aa9e6" stroke-width="1.4"/><text x="4" y="11" fill="#6c7884" font-size="9">${hi} dB</text></svg>`;
}
function rewHTML() {
  const F = REW.fr, list = rewAllList(), tg = rewTargets();
  const info = F && F.f ? (() => { const ok = F.mag.filter(Number.isFinite);
    return `<p><small>${_t('{n} points · {a} – {b} Hz · level {lo} … {hi} dB · phase: {ph}', { n: F.f.length, a: show(F.f[0], 1), b: show(F.f[F.f.length - 1], 0), lo: show(Math.min(...ok), 1), hi: show(Math.max(...ok), 1), ph: F.ph ? _t('yes') : _t('no') })}</small></p>${rewPlot(F)}
      ${tg.length ? `<div class="db"><small>${_t('Use as:')}</small>${tg.map(t => `<button class="sm" data-rwu="${t.v}">${esc(t.label)}</button>`).join('')}</div>` : ''}`; })()
    : F ? `<p class="${F.bad ? 'bad' : 'muted'}"><small>${esc(F.msg)}</small></p>` : '';
  return `<div class="dlg" role="dialog" aria-label="${_t('REW connection')}">
    <div class="dh"><b>${_t('REW connection')}</b><span class="sp"></span><button class="ghost" id="rwX" aria-label="${_t('Close')}">×</button></div>
    <div class="db"><label>${_t('Port')} <input id="rwPort" class="n" type="number" min="1024" max="65535" value="${REW.port}" style="width:80px"></label><span class="sp"></span>${REW.on ? `<button class="sm" id="rwDis">${_t('Disconnect')}</button>` : ''}<button class="sm blue" id="rwGo" ${REW.busy ? 'disabled' : ''}>${_t('Connect')}</button></div>
    ${REW.st ? `<p class="${REW.bad ? 'bad' : 'ok'}">${esc(REW.st)}</p>` : ''}
    ${list && list.length ? `<div class="db"><small class="muted">${_t('Click a way to use the measurement there; click the name for a preview.')}</small><span class="sp"></span>${REW.pq.some(m => m.suggest) ? `<button class="sm blue" id="rwAll">${_t('Use all as suggested')}</button>` : ''}</div>
      <div style="max-height:220px;overflow:auto;display:flex;flex-direction:column;gap:3px">${list.map(m => `<div style="display:flex;gap:4px;align-items:center">
        <button class="sm ghost ${REW.sel === m.id ? 'on' : ''}" data-rwm="${esc(m.id)}" style="text-align:left;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(m.title)}">${m.demo ? '' : esc(m.key) + ' · '}${esc(m.title)}</button>
        ${tg.map(t => `<button class="sm ${REW.asg[m.id] === t.v ? 'blue' : ''}" data-rwas="${esc(m.id)}" data-v="${t.v}" title="${REW.asg[m.id] === t.v ? _t('in use here') : m.suggest === t.v ? _t('suggested') : ''}" style="min-width:34px;${m.suggest === t.v && REW.asg[m.id] !== t.v ? 'border-style:dashed;border-color:#7d8896' : ''}">${esc(t.v === 'sum' ? 'Σ' : t.label)}</button>`).join('')}</div>`).join('')}</div>` : ''}
    ${info}
    <p class="note">${_t('REW_NOTE')}</p>
    ${demoFormHTML()}
    <div class="db"><button class="sm" id="rwCopy" ${REW.log.length ? '' : 'disabled'}>${_t('Copy details')}</button><span class="sp"></span><button class="sm" id="rwNo">${_t('Close')}</button></div></div>`;
}
async function rewAssign(it, v) {
  const M = await rewFetchMeas(it); if (!rewApply(M, v)) return false;
  const a = angKey(M.meta); REW.asgA = REW.asgA || {};
  for (const id in REW.asg) if (REW.asg[id] === v && (REW.asgA[id] || '0') === a) delete REW.asg[id]; // one measurement per way and angle
  REW.asg[it.id] = v; REW.asgA[it.id] = a; REW.pq = REW.pq.filter(x => x !== it); rewRender(); rewBarRender(); return true;
}
async function rewAssignAll() { for (const it of REW.pq.filter(m => m.suggest)) { try { await rewAssign(it, it.suggest); } catch (e) { toast(e.message, 1); } } }
const rewAllList = () => [...(REW.on && REW.list || []), ...REW.demoList];
async function rewPreview(id) {
  const dm = REW.demoList.find(x => x.id === id);
  if (dm) { const R = dm.demo.rows; REW.sel = id; REW.fr = { f: R.map(r => r[0]), mag: R.map(r => r[1]), ph: R.map(r => r[2]), title: dm.title }; rewRender(); return; }
  REW.sel = id; REW.fr = { msg: _t('Fetching …') }; rewRender();
  try { REW.fr = await rewFR(id); REW.fr.title = (REW.list.find(m => m.id === id) || {}).title || id; }
  catch (e) { rewLog(`FR failed: ${e.message}`); REW.fr = { msg: _t('REW answered with an error: {e}', { e: e.message }), bad: true }; }
  rewRender();
}
function rewRender() { const el = $('#rewDlg'); if (!el || el.hidden) return; el.innerHTML = rewHTML(); }
function rewOpen() { const el = $('#rewDlg'); el.hidden = false; rewRender(); }
function rewClose() { const el = $('#rewDlg'); el.hidden = true; }

function rewBind() {
  const el = $('#rewDlg'), b = $('#bRew'), bar = $('#rewBar'); if (!el || !b || !bar) return;
  S.measPrev = {}; S.measSum = {};
  b.onclick = rewOpen;
  const lg = $('#bLang'); if (lg) lg.addEventListener('change', () => setTimeout(() => { rewRender(); rewBarRender(); }));
  el.addEventListener('click', e => {
    if (e.target === el || e.target.closest('#rwX') || e.target.closest('#rwNo')) { rewClose(); return; }
    if (e.target.closest('#rwGo')) { const p = +$('#rwPort').value; if (p >= 1024 && p <= 65535) { REW.port = p; localStorage.setItem('fpe.rewPort', p); } rewConnect(); return; }
    if (e.target.closest('#rwDis')) { rewStop(); REW.st = ''; REW.list = null; REW.fr = null; rewRender(); rewBarRender(); return; }
    const as = e.target.closest('[data-rwas]'); if (as) { const it = rewAllList().find(x => x.id === as.dataset.rwas); if (it) rewAssign(it, as.dataset.v).catch(er => toast(er.message, 1)); return; }
    if (e.target.closest('#rwAll')) { rewAssignAll(); return; }
    const m = e.target.closest('[data-rwm]'); if (m && !REW.busy) { rewPreview(m.dataset.rwm); return; }
    const u = e.target.closest('[data-rwu]'); if (u && REW.fr && REW.fr.f) { const it = rewAllList().find(x => x.id === REW.sel) || { id: REW.sel, title: REW.fr.title }; rewAssign(it, u.dataset.rwu).catch(er => toast(er.message, 1)); return; }
    if (e.target.closest('#rwDemo')) { const nv = (id, lo, hi, d) => { const v = parseFloat(String($(id).value).replace(',', '.')); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
      const angs = [...new Set(String($('#dmA').value).split(/[,;\s]+/).map(x => parseFloat(x.replace(',', '.'))).filter(Number.isFinite).map(x => Math.max(-90, Math.min(90, Math.round(x)))))];
      if (rewDemo({ own: $('#dmOwn').value === '1', dist: nv('#dmDist', 0.1, 10, 1), aim: $('#dmAim').value, angs: angs.length ? angs : [0], h: 0, v: nv('#dmV', -90, 90, 0) })) rewClose(); return; }
    if (e.target.closest('#rwCopy')) {
      const txt = [`Fusion Master ${FPE_VER} · ${navigator.userAgent}`, ...REW.log].join('\n');
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast(_t('Details copied')), () => { prompt(_t('Copy details'), txt); });
    } });
  bar.addEventListener('click', e => {
    if (e.target.closest('#rwOpen')) { rewOpen(); return; }
    if (e.target.closest('#rwOff')) { rewStop(); REW.demoOn = false; REW.pq = []; rewBarRender(); return; }
    if (e.target.closest('#rwSend')) { rewSend(); return; }
    if (e.target.closest('#rwAllB')) { rewAssignAll(); return; }
    const a = e.target.closest('[data-rwa]'); if (a) { const m = REW.pq[0]; if (!m) return; if (!a.dataset.rwa) { REW.pq.shift(); rewBarRender(); return; }
      rewAssign(m, a.dataset.rwa).catch(er => toast(_t('REW answered with an error: {e}', { e: er.message }), 1)); } });
  bar.addEventListener('change', e => { const t = e.target;
    if (t.id === 'rwTgt') { REW.target = t.value; localStorage.setItem('fpe.rewTarget', t.value); }
    if (t.id === 'rwGhost') { REW.ghost = t.checked; if (S.model) draw(); }
    if (t.id === 'rwScr') { const I = rewSendInfo(); if (I) rewSetScratch(I.C, +t.value); }
    rewBarRender(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !el.hidden) rewClose(); });
  setInterval(() => { if (!REW.on || rewBusy()) return; // follow preset/way/amp changes made elsewhere
    const k = `${S.pi}/${S.ci}/${AMP && AMP.st ? AMP.st.preset : ''}/${!!(AMP && AMP.dev)}/${WS.busy}/${LANG}`; if (k !== REW._bk) { REW._bk = k; rewBarRender(); } }, 500);
}
document.addEventListener('DOMContentLoaded', rewBind);

// ---------- distortion view ----------
// Log % axis (0.01 … 100 %, i.e. −80 … 0 dB below the fundamental). Per way: THD solid,
// H2 dashed, H3 dotted; the previous measurement's THD as a ghost; the measured sum in white.
function rewDrawDist(x, W, H, p) {
  G = { handles: [] };
  const padL = 52, padR = 44, padT = 10, padB = 22, mH = H - padT - padB, P0 = 0.01, P1 = 100;
  const fx = f => padL + (W - padL - padR) * Math.log(f / FMIN) / Math.log(FMAX / FMIN), yp = v => padT + mH * Math.log(P1 / v) / Math.log(P1 / P0);
  G.xf = px => FMIN * Math.pow(FMAX / FMIN, (px - padL) / (W - padL - padR));
  x.font = '11px ui-monospace, Consolas, monospace'; x.textBaseline = 'middle';
  for (let d = 1; d <= 10000; d *= 10) for (let k = 1; k < 10; k++) { const f = d * k; if (f < FMIN || f > FMAX) continue;
    x.strokeStyle = k === 1 ? '#2c3540' : '#1c232b'; x.beginPath(); x.moveTo(fx(f) + .5, padT); x.lineTo(fx(f) + .5, padT + mH); x.stroke(); }
  for (let e = -2; e <= 2; e++) for (const m of [1, 2, 5]) { const v = m * Math.pow(10, e); if (v < P0 || v > P1) continue; const y = Math.round(yp(v)) + .5;
    x.strokeStyle = m === 1 ? '#2c3540' : '#1a2027'; x.beginPath(); x.moveTo(padL, y); x.lineTo(W - padR, y); x.stroke();
    if (m === 1) { x.fillStyle = '#7d8896'; x.textAlign = 'right'; x.fillText(show(v, Math.max(0, -e)) + ' %', padL - 6, y); x.textAlign = 'left'; x.fillText(20 * (e - 2) + ' dB', W - padR + 6, y); } }
  x.fillStyle = '#7d8896'; x.textAlign = 'center';
  for (const f of [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000]) x.fillText(f >= 1000 ? f / 1000 + 'k' : f, fx(f), H - 10);
  const curve = (D, arr, col, w, dash) => { if (!arr) return; x.save(); x.beginPath(); x.rect(padL, padT, W - padL - padR, mH); x.clip(); x.strokeStyle = col; x.lineWidth = w; x.setLineDash(dash || []); x.beginPath(); let on = false;
    D.f.forEach((f, i) => { const v = arr[i]; if (!(f >= FMIN && f <= FMAX) || !(v > 0)) { on = false; return; } const X = fx(f), Y = yp(Math.max(P0 / 2, Math.min(P1 * 2, v))); on ? x.lineTo(X, Y) : x.moveTo(X, Y); on = true; }); x.stroke(); x.restore(); };
  const ser = [];
  p.channels.forEach((ch, k) => { if (S.view.hide[k]) return; const key = p.index + '/' + ch.group, m = S.meas[key], g = S.measPrev && S.measPrev[key];
    if (REW.ghost && g && g.dist) curve(g.dist, g.dist.thd, CH_COL[k % 6] + '55', 1.1, [2, 3]);
    if (m && m.dist) ser.push({ D: m.dist, col: CH_COL[k % 6], w: k === S.ci ? 2.2 : 1.5, name: ch.name }); });
  const ms = S.measSum && S.measSum[p.index], gs = S.measPrev && S.measPrev['sum/' + p.index];
  if (REW.ghost && gs && gs.dist) curve(gs.dist, gs.dist.thd, '#e9edf155', 1.1, [2, 3]);
  if (ms && ms.dist) ser.push({ D: ms.dist, col: '#e9edf1', w: 1.6, name: 'Σ' });
  ser.forEach(s => { curve(s.D, s.D.h[2], s.col + 'cc', 1.1, [5, 3]); curve(s.D, s.D.h[3], s.col + 'cc', 1.1, [1.5, 3]); curve(s.D, s.D.thd, s.col, s.w); });
  if (!ser.length) { x.fillStyle = '#7d8896'; x.textAlign = 'center'; x.fillText(_t('DIST_EMPTY'), padL + (W - padL - padR) / 2, padT + mH / 2); }
  else { x.textAlign = 'left'; x.fillStyle = '#aab4bf'; const lx = padL + 8; let ly = padT + 10; // key to the line styles
    [['THD', []], ['H2', [5, 3]], ['H3', [1.5, 3]]].forEach(([t, d]) => { x.strokeStyle = '#aab4bf'; x.lineWidth = 1.3; x.setLineDash(d); x.beginPath(); x.moveTo(lx, ly); x.lineTo(lx + 22, ly); x.stroke(); x.setLineDash([]); x.fillText(t, lx + 28, ly); ly += 14; }); }
  const fmt = v => !(v > 0) ? '–' : v >= 10 ? show(v, 0) : v >= 1 ? show(v, 1) : v >= 0.1 ? show(v, 2) : show(v, 3);
  if (S.cursor && ser.length) { const f = G.xf(S.cursor.px);
    if (f >= FMIN && f <= FMAX) { x.strokeStyle = '#56616e'; x.setLineDash([2, 3]); x.beginPath(); x.moveTo(S.cursor.px + .5, padT); x.lineTo(S.cursor.px + .5, padT + mH); x.stroke(); x.setLineDash([]);
      const parts = [fShow(f) + ' Hz'];
      ser.forEach(s => { const D = s.D; let i = 0, bd = 1e9; D.f.forEach((v, j) => { const d = Math.abs(Math.log(v / f)); if (d < bd) { bd = d; i = j; } }); if (bd > 0.2) return;
        parts.push(`<b style="color:${s.col}">${esc(s.name)}</b> THD ${fmt(D.thd && D.thd[i])} % (H2 ${fmt(D.h[2] && D.h[2][i])}, H3 ${fmt(D.h[3] && D.h[3][i])})${D.fund ? ` ${_t('at')} ${show(D.fund[i], 0)} dB` : ''}`); });
      $('#readout').innerHTML = parts.join(' &nbsp;·&nbsp; '); return; } }
  $('#readout').innerHTML = _t('DIST_NOTE');
}

// ---------- demo data ----------
// Made-up measurements for every way of the current preset, so the loop, phase, timing and
// distortion views can be tried without REW. Clearly named "Demo" and never sent anywhere.
// With three ways they come from datasheet curves (DEMO_DRIVERS); otherwise from simple models.
function demoMake(p, k, set, run) { // one demo driver measurement for a mic position
  const n = p.channels.length, sheet = n === DEMO_DRIVERS.length, G = demoGeom(p, set)[k], aimName = (p.channels.find(c => c.name === set.aim) || p.channels[n - 1]).name;
  const edge = i => 40 * Math.pow(20000 / 40, i / n), [lo, hi] = sheet ? [[30, 2000], [200, 9000], [1500, 30000]][k] : [k ? edge(k) * 0.6 : 42, Math.min(26000, edge(k + 1) * (k === n - 1 ? 1.3 : 3))];
  const cm = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], cd = (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
  const hp2 = (f, fc, q) => { const s = [0, f / fc]; const s2 = cm(s, s); return cd(s2, [s2[0] + s[0] / q + 1, s2[1] + s[1] / q]); };
  const lp2 = (f, fc, q) => { const s = [0, f / fc]; const s2 = cm(s, s); return cd([1, 0], [s2[0] + s[0] / q + 1, s2[1] + s[1] / q]); };
  let rows;
  if (sheet) rows = demoRows(DEMO_DRIVERS[k], G.ang, G.tau, G.db);
  else { const FR = Array.from({ length: 2400 }, (_, i) => 10 * Math.pow(2400, i / 2399)), lvl = [88, 86, 91, 87, 89, 86][k % 6] + G.db - 3 * Math.pow(Math.min(90, G.ang) / 60, 2);
    rows = FR.map(f => { let h = cm(hp2(f, lo, k ? 0.8 : 0.62), lp2(f, hi / (1 + G.ang / 60), 0.75)); const w = -2 * Math.PI * f * G.tau; h = cm(h, [Math.cos(w), Math.sin(w)]);
      return [f, lvl + 20 * Math.log10(Math.hypot(h[0], h[1])), Math.atan2(h[1], h[0]) * 180 / Math.PI]; }); }
  const ph = unwrapDeg(rows.map(r => r[2])); rows.forEach((r, i) => r[2] = ph[i]);
  const df = Array.from({ length: 121 }, (_, i) => 20 * Math.pow(2, i / 12)).filter(f => f <= 20000);
  const h2 = df.map(f => 0.08 + 2.5 * Math.pow(lo / f, 2) + 0.6 * Math.pow(f / (hi * 2.2), 3)), h3 = df.map(f => 0.04 + 1.4 * Math.pow(lo / f, 2.6) + 0.3 * Math.pow(f / (hi * 2.2), 3));
  const mAt = f => { let j = 0; while (j < rows.length - 2 && rows[j + 1][0] < f) j++; return rows[j][1]; };
  const nm = sheet ? DEMO_DRIVERS[k].name.replace(/^Scan-Speak \w+ /, '') : p.channels[k].name;
  return { name: `Demo ${run}: ${nm} solo`, short: `${nm} solo`, kind: 'DEMO', rows, lf: rows.map(r => Math.log(r[0])), maxDb: Math.max(...rows.map(r => r[1])), phase: true, withFilt: false,
    dist: { f: df, fund: df.map(mAt), thd: df.map((_, i) => Math.hypot(h2[i], h3[i]) * 1.03), noise: null, h: { 2: h2, 3: h3 } },
    meta: { dist: set.dist, aim: aimName, h: set.h, v: set.v }, demoSrc: { run, set: { dist: set.dist, aim: aimName, h: set.h, v: set.v } } };
}
// Made-up measurements without REW: per mic angle a solo measurement of every driver plus the sum.
// With three ways the drivers come from datasheet curves (DEMO_DRIVERS). Never sent anywhere.
function rewDemo(set) {
  const p = rewCur(); if (!p) { toast(_t('Load a config first.'), 1); return false; }
  set = { ...DEMO_SET, ...(set || {}) }; Object.assign(DEMO_SET, set); rewGhostReset();
  const n = p.channels.length, run = REW.demoN = (REW.demoN || 0) + 1, aimName = (p.channels.find(c => c.name === set.aim) || p.channels[n - 1]).name, items = [];
  (set.angs && set.angs.length ? set.angs : [0]).forEach(h => {
    const pos = { ...set, aim: aimName, h }, made = p.channels.map((ch, k) => demoMake(p, k, set.own ? { dist: 1, aim: ch.name, h, v: 0 } : pos, run)); // own: like the datasheet, 1 m on each driver's own axis
    // measured sum at this angle (shared mic only – on each driver's own axis there is no common point)
    const keys = p.channels.map(ch => p.index + '/' + ch.group), saved = keys.map(k => S.meas[k]); keys.forEach((k, i) => S.meas[k] = made[i]);
    let srows = []; if (!set.own) try { const ref = Math.min(...p.channels.map(ch => chLatency(p, ch))), rs = p.channels.map(ch => chResp(p, ch, true, ref)), sc = Math.pow(10, measRef(p) / 20); // FIR responses only exist on the graph's own grid
      srows = FREQS.map((f, i) => { const hh = rs.reduce((a, r, k) => p.channels[k].mute ? a : [a[0] + r[i][0], a[1] + r[i][1]], [0, 0]); return [f, 20 * Math.log10(Math.max(1e-9, Math.hypot(hh[0], hh[1]) * sc)) + 0.8 * Math.sin(f / 37) * Math.exp(-f / 3000), Math.atan2(hh[1], hh[0]) * 180 / Math.PI]; });
    } finally { keys.forEach((k, i) => { if (saved[i]) S.meas[k] = saved[i]; else delete S.meas[k]; }); }
    if (srows.length) { const sph = unwrapDeg(srows.map(r => r[2])); srows.forEach((r, i) => r[2] = sph[i]); }
    const tag = set.own ? `1 m ${_t('own axis')} · ${angLabel(String(h))}` : `${show(set.dist, 2)} m · ${aimName} · ${angLabel(angKey(pos))}`;
    made.forEach((m, k) => items.push({ id: `demo-${run}-${h}-${k}`, key: '', title: `Demo ${run}: ${m.short} · ${tag}`, demo: m, suggest: 'k' + k }));
    if (!set.own) items.push({ id: `demo-${run}-${h}-sum`, key: '', title: `Demo ${run}: ${_t('sum, all ways')} · ${tag}`, suggest: 'sum',
      demo: { name: `Demo ${run}: ${_t('sum, all ways')}`, kind: 'DEMO', rows: srows, lf: srows.map(r => Math.log(r[0])), maxDb: Math.max(...srows.map(r => r[1])), phase: true, meta: { dist: set.dist, aim: aimName, h, v: set.v } } });
  });
  // they show up like measurements fresh from REW: in the list, and one after another to assign
  REW.demoList = [...REW.demoList, ...items].slice(-48); REW.pq.push(...items); REW.demoOn = true;
  rewBarRender(); toast(_t('{n} demo measurements are waiting – made up, not measured.', { n: items.length })); return true;
}
function demoFormHTML() {
  const p = rewCur(); if (!p) return '';
  const aim = DEMO_SET.aim || p.channels[p.channels.length - 1].name;
  return `<div class="db" style="flex-wrap:wrap"><b>${_t('Demo data')}</b>
    <label class="field" title="${_t('DEMO_OWN_TIP')}">${_t('Mic')} <select id="dmOwn"><option value="1" ${DEMO_SET.own ? 'selected' : ''}>${_t('each driver on its own axis (datasheet)')}</option><option value="0" ${DEMO_SET.own ? '' : 'selected'}>${_t('one shared mic')}</option></select></label>
    <label class="field">${_t('Distance')} <input id="dmDist" class="n" value="${show(DEMO_SET.dist, 2)}" style="width:52px"> m</label>
    <label class="field">${_t('aimed at')} <select id="dmAim">${p.channels.map(ch => `<option ${ch.name === aim ? 'selected' : ''}>${esc(ch.name)}</option>`).join('')}</select></label>
    <label class="field" title="${_t('One set of measurements per horizontal angle, separated by commas')}">${_t('hor. angles')} <input id="dmA" value="${esc((DEMO_SET.angs || [0, 30, 60]).join(', '))}" style="width:90px">°</label>
    <label class="field" title="${_t('Vertical angle off the aimed-at axis (+ = above)')}">${_t('vert.')} <input id="dmV" class="n" value="${show(DEMO_SET.v, 0)}" style="width:44px">°</label>
    <span class="sp"></span><button class="sm" id="rwDemo" title="${_t('DEMO_TIP')}">${_t('Create demo')}</button></div>`;
}
// ---------- measurement metadata: mic distance, aimed-at driver, angles ----------
// Kept with the measurement (and so in the project). Filled in by the demo; for REW and
// file measurements it is whatever you enter.
function measMetaHTML(p, m) {
  const M = m.meta || {}, num = (k, v, w) => `<input data-mm="${k}" class="n" value="${v == null ? '' : show(v, k === 'dist' ? 2 : 0)}" style="width:${w}px" placeholder="–">`;
  const opts = [['', '–'], ...p.channels.map(ch => [ch.name, ch.name]), ['between', _t('between ways')]];
  return `<div class="fir mmeta"><small class="muted">${_t('Mic')}</small>
    <label class="field">${_t('Distance')} ${num('dist', M.dist, 52)} m</label>
    <label class="field">${_t('aimed at')} <select data-mm="aim">${opts.map(([v, l]) => `<option value="${esc(v)}" ${(M.aim || '') === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
    <label class="field" title="${_t('Horizontal angle off the aimed-at axis (+ = to the right)')}">${_t('hor.')} ${num('h', M.h, 44)}°</label>
    <label class="field" title="${_t('Vertical angle off the aimed-at axis (+ = above)')}">${_t('vert.')} ${num('v', M.v, 44)}°</label>
    ${(() => { if (!S.view.rp) return ''; const ch = p.channels.find(c => S.meas[p.index + '/' + c.group] === m), R = ch && measReproj(p, ch, m);
      const tl = S.view.rp === 'lp' ? _t('listening position') : String(S.view.rp).startsWith('w:') ? _t('1 m in front of {w}', { w: S.view.rp.split(':')[1] }) : S.view.rp + ' m';
      return R ? `<small class="mono muted" title="${_t('RP_TIP')}">→ ${tl}: ${R.dt >= 0 ? '+' : ''}${show(R.dt * 1000, 3)} ms · ${show(20 * Math.log10(R.g), 1)} dB</small>` : `<small class="warn">${_t('needs distance and aimed-at way to convert')}</small>`; })()}</div>`;
}
function measMetaSet(t, k) {
  const p = rewCur(); if (!p || k == null) return; const m = S.meas[p.index + '/' + p.channels[k].group]; if (!m) return;
  const mk = p.index + '/' + p.channels[k].group, A = angSets(), set = A[mk] = A[mk] || {}, oldA = Object.keys(set).find(a => set[a] === m) || angKey(m.meta);
  const M = { ...(m.meta || {}) }, key = t.dataset.mm;
  if (key === 'aim') M.aim = t.value || null;
  else { const v = parseFloat(String(t.value).replace(',', '.')); M[key] = Number.isFinite(v) ? v : null; }
  let nm = m; // a demo measurement is made again for the new mic position; a real one just gets relabelled
  if (m.kind === 'DEMO' && m.demoSrc) { nm = demoMake(p, k, { ...m.demoSrc.set, dist: M.dist || 1, aim: M.aim || m.demoSrc.set.aim, h: M.h || 0, v: M.v || 0 }, m.demoSrc.run); S.measPrev[mk] = m; }
  nm.meta = M; if (!(nm !== m && angKey(M) !== oldA)) delete set[oldA]; set[angKey(M)] = nm; // demo at a new angle = an extra measurement there S.view.ang = angKey(M); REW.angVer = (REW.angVer || 0) + 1; measShow(p);
  renderAll(); if (typeof autosave === 'function') autosave();
}

// ---------- demo built from datasheet curves ----------
// Magnitude from the datasheet (0°/30°/60° horizontal, interpolated by angle), minimum phase
// derived from it, plus the real flight time from each driver to a mic placed by distance,
// aimed-at driver and angles, using driver positions from "Drivers & directivity".
const DEMO_SET = { dist: 1, aim: null, h: 0, v: 0, angs: [0, 30, 60], own: true };
function demoMag(D, f, ang) { // dB at f for a horizontal angle 0…60°
  const a = Math.min(60, Math.abs(ang)) / 30, i0 = Math.min(1, Math.floor(a)), t = a - i0;
  const at = s => { const x = Math.log2(f / D.f0) * D.ppo, n = s.length - 1;
    if (x <= 0) return s[0] + 12 * Math.log2(f / D.f0); // below the data: 12 dB/octave
    if (x >= n) return s[n] - 12 * Math.log2(f / (D.f0 * Math.pow(2, n / D.ppo))); // above: 12 dB/octave
    const j = Math.floor(x), u = x - j; return s[j] + (s[j + 1] - s[j]) * u; };
  return at(D.spl[i0]) * (1 - t) + at(D.spl[i0 + 1]) * t;
}
function demoRows(D, ang, tau, dbOff) {
  const N = 16384, fs = 48000, df = fs / N, re = new Float64Array(N), im = new Float64Array(N);
  for (let k = 0; k <= N / 2; k++) { re[k] = demoMag(D, Math.max(k, 0.5) * df, ang) / 20 * Math.LN10; if (k && k < N / 2) re[N - k] = re[k]; }
  fft(re, im, true); for (let n = 1; n < N / 2; n++) { re[n] *= 2; im[n] = 0; } for (let n = N / 2 + 1; n < N; n++) { re[n] = 0; im[n] = 0; } im[0] = 0; im[N / 2] = 0;
  fft(re, im, false); // im: minimum phase (rad) on the linear grid
  const ph = new Float64Array(N / 2 + 1); let acc = 0; for (let k = 1; k <= N / 2; k++) { let d = im[k] - im[k - 1]; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); acc += d; ph[k] = acc; }
  const rows = []; for (let i = 0; i < 2000; i++) { const f = 10 * Math.pow(2300, i / 1999), x = f / df, j = Math.min(N / 2 - 1, Math.floor(x)), u = x - j;
    rows.push([f, demoMag(D, f, ang) + dbOff, (ph[j] + (ph[j + 1] - ph[j]) * u) * 180 / Math.PI - 360 * f * tau]); }
  return rows;
}
function demoGeom(p, set) { // flight time (s), level change (dB) and horizontal off-axis angle per way
  const g = geo(), A = p.channels.find(c => c.name === set.aim) || p.channels[p.channels.length - 1];
  const pos = ch => ({ x: bafCh(ch).x, y: geoCh(ch).h, z: -(geoCh(ch).d || 0) / 10 }); // cm
  const a = pos(A), D = set.dist * 100, hr = set.h * Math.PI / 180, vr = set.v * Math.PI / 180;
  const mic = { x: a.x + D * Math.cos(vr) * Math.sin(hr), y: a.y + D * Math.sin(vr), z: D * Math.cos(vr) * Math.cos(hr) };
  return p.channels.map(ch => { const q = pos(ch), d = Math.hypot(mic.x - q.x, mic.y - q.y, mic.z - q.z);
    return { tau: d / 34300, db: -20 * Math.log10(d / 100), ang: Math.atan2(Math.abs(mic.x - q.x), mic.z - q.z) * 180 / Math.PI, cm: d }; });
}

// ---------- measurements per angle ----------
// A way can hold one measurement per mic angle (S.meas.__ang[key][angle], saved with the
// project); S.meas[key] is the one for the angle picked in the graph. 0 dB stays on 0°.
const angKey = M => !M || M.h == null ? '0' : String(Math.round(M.h)) + (M.v ? '/' + Math.round(M.v) : '');
const angSets = () => (S.meas.__ang = S.meas.__ang || {});
const angLabel = a => a.split('/').map(x => x + '°').join(' / ');
function measKeys(p) { return [...p.channels.map(ch => p.index + '/' + ch.group), 'sum/' + p.index]; }
function measShow(p) {
  const A = angSets(), a = S.view.ang || '0';
  measKeys(p).forEach(key => { const set = A[key]; if (!set) return; const m = set[a];
    if (key.startsWith('sum/')) { if (m) S.measSum[p.index] = m; else delete S.measSum[p.index]; }
    else if (m) S.meas[key] = m; else delete S.meas[key]; });
}
function measPut(p, key, m) {
  const A = angSets(), a = angKey(m.meta), set = A[key] = A[key] || {};
  S.measPrev[key] = set[a] || (key.startsWith('sum/') ? S.measSum[p.index] : S.meas[key]); set[a] = m;
  if (!measKeys(p).some(k => A[k] && A[k][S.view.ang || '0'])) S.view.ang = a; // nothing at the current angle yet: follow the new one
  REW.angVer = (REW.angVer || 0) + 1; measShow(p);
}
function rewAngUI(p) { // called at the start of draw()
  rpUI(p); const el = $('#vAng'); if (!el || !p) return; rewGhostReset(); S.view.ang = S.view.ang || '0';
  const A = angSets(), angs = [...new Set(measKeys(p).flatMap(k => Object.keys(A[k] || {})))].sort((x, y) => parseFloat(x) - parseFloat(y) || x.localeCompare(y));
  if (angs.length && !angs.includes(S.view.ang)) S.view.ang = angs.includes('0') ? '0' : angs[0];
  const k = `${p.index}|${S.view.ang}|${REW.angVer}|${angs.join(',')}|${LANG}`; if (k === REW._ak) return; REW._ak = k;
  if (angs.length) measShow(p);
  el.hidden = angs.length < 2;
  el.innerHTML = angs.length < 2 ? '' : angs.map(a => `<button class="sm ${a === S.view.ang ? 'on' : ''}" data-ang="${esc(a)}" title="${_t('Show the measurements taken at this mic angle')}">${esc(angLabel(a))}</button>`).join('');
}
document.addEventListener('DOMContentLoaded', () => { const el = $('#vAng'); if (el) el.addEventListener('click', e => { const b = e.target.closest('[data-ang]'); if (!b || !S.model) return;
  S.view.ang = b.dataset.ang; REW.angVer = (REW.angVer || 0) + 1; renderAll(); }); });

// ---------- converting a measurement to another mic position ----------
// From the mic data (distance, aimed-at way, angles) and the driver positions in "Drivers & directivity":
// each way's path to the real mic and to the wanted one (N m on the same axis and angles, or the
// listening position). Time follows the path difference exactly; level by distance (point source,
// so close up – roughly under 3× the cone size – only approximate). Directivity at the new angle isn't
// changed: magnitude stays what the mic saw.
function drvPos(ch) { return { x: bafCh(ch).x, y: geoCh(ch).h, z: -(geoCh(ch).d || 0) / 10 }; } // cm
function micPos(p, M, distM) {
  const A = p.channels.find(c => c.name === M.aim), pts = A ? [drvPos(A)] : p.channels.map(drvPos);
  const a = { x: pts.reduce((s, q) => s + q.x, 0) / pts.length, y: pts.reduce((s, q) => s + q.y, 0) / pts.length, z: pts.reduce((s, q) => s + q.z, 0) / pts.length };
  const D = distM * 100, hr = (M.h || 0) * Math.PI / 180, vr = (M.v || 0) * Math.PI / 180;
  return { x: a.x + D * Math.cos(vr) * Math.sin(hr), y: a.y + D * Math.sin(vr), z: D * Math.cos(vr) * Math.cos(hr) }; // distance counted from the baffle, as with a tape measure (and in datasheets)
}
function lpPos(h = 0, v = 0) { // listening position; with an angle the ear moves round the box at the same distance
  const g = geo(), B = baf(), hr = h * Math.PI / 180, vr = v * Math.PI / 180;
  return { x: B.w / 2 + g.dist * Math.cos(vr) * Math.sin(hr), y: g.ear + g.dist * Math.sin(vr), z: g.dist * Math.cos(vr) * Math.cos(hr) }; }
const viewAng = () => { const [h, v] = String(S.view.ang || '0').split('/').map(Number); return [h || 0, v || 0]; };
const pathTo = (ch, P) => { const q = drvPos(ch); return Math.hypot(P.x - q.x, P.y - q.y, P.z - q.z); };
function rpTarget(p, M) { const t = S.view.rp;
  if (t === 'lp') return lpPos(M.h || 0, M.v || 0); // the measurement's angle carries over to the ear
  if (typeof t === 'string' && t.startsWith('w:')) { const [, w, d] = t.split(':'); return micPos(p, { aim: w, h: 0, v: 0 }, +d || 1); } // a common point in front of one way
  return micPos(p, M, t); }
function measReproj(p, ch, m) {
  const t = S.view.rp, M = m && m.meta; if (!t || !M || !(M.dist > 0) || !M.aim) return null;
  const d0 = pathTo(ch, micPos(p, M, M.dist)), d1 = pathTo(ch, rpTarget(p, M));
  return { dt: (d1 - d0) / 34300, g: d0 / d1 };
}

function rpUI(p) { // keep "Convert to" offering a point in front of each way
  const sel = $('#vRp'); if (!sel || !p) return; const k = p.channels.map(c => c.name).join('|') + LANG; if (sel.dataset.k === k) return; sel.dataset.k = k;
  sel.innerHTML = `<option value="">${_t('as measured')}</option><option value="1">1 m ${_t('(same axis)')}</option><option value="2">2 m ${_t('(same axis)')}</option><option value="3">3 m ${_t('(same axis)')}</option>`
    + p.channels.map(c => `<option value="w:${esc(c.name)}:1">${esc(_t('1 m in front of {w}', { w: c.name }))}</option>`).join('') + `<option value="lp">${_t('listening position')}</option>`;
  sel.value = S.view.rp == null ? '' : String(S.view.rp); if (sel.value !== String(S.view.rp == null ? '' : S.view.rp)) { S.view.rp = null; sel.value = ''; }
}
