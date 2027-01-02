// ================= Dropdowns with icons and two-line entries · tooltips =================
// <select class="dd"> keeps working as the real control (value, change events, handlers);
// a button shows the chosen entry with its icon, the menu shows icon, name and – where given – a description below.
// Per <option>: data-ico="kind:arg" (see ddIcon) and data-desc="…". <optgroup label> gives a heading.
function ddIcon(key) {
  if (!key) return ''; const [t, a, b] = String(key).split(':');
  if (t === 't') return typeIcon({ type: a, gain: 1, align: 'LR24' });
  if (t === 'k') return kneeIcon(a, b === '1');
  if (t === 's') return slopeIcon(+a);
  if (t === 'p') return peqIcon(a);
  if (t === 'w') return winIcon(a);
  return '';
}
const PEQ_ICO = { pk: 'M1 2Q8 2 9 6T17 10', ls: 'M1 2H5Q9 2 10 6T17 6', hs: 'M1 6H7Q11 6 12 9T17 10', ap: 'M1 1Q9 1 9 6T17 11' };
function peqIcon(t) { return icoSvg(`<path d="M1 6H17" stroke-width="1" opacity=".35"/><path d="${PEQ_ICO[t] || PEQ_ICO.pk}" stroke-dasharray="2 1.6"/>`); }
const WIN_ICO = { tukey: 'M1 11L4 2H14L17 11', kaiser: 'M1 11Q6 11 7.5 5T9 1Q10 1 10.5 5T17 11', blackman: 'M1 11Q5 11 7 5T9 1Q11 1 11 5T17 11', opt: 'M1 9Q4 9 6 4T9 1Q12 1 13 6L14 9 17 9' };
function winIcon(m) { return icoSvg(`<path d="M1 11.5H17" stroke-width="1" opacity=".35"/><path d="${WIN_ICO[m] || WIN_ICO.tukey}"/>`); }

const DD = { menu: null, sel: null, btn: null, act: -1 };
function ddBtnHTML(sel) { const o = sel.options[sel.selectedIndex];
  return `${ddIcon(o && o.dataset.ico)}<span class="ddl">${esc(o ? o.textContent : '')}</span><span class="ddc" aria-hidden="true">▾</span>`; }
function ddUp(root) {
  (root || document).querySelectorAll('select.dd').forEach(sel => {
    let b = sel._ddb;
    if (!b || !b.isConnected || b.previousElementSibling !== sel) {
      b = document.createElement('button'); b.type = 'button'; b.className = 'ddb'; b.setAttribute('aria-haspopup', 'listbox'); b.setAttribute('aria-expanded', 'false');
      sel.after(b); sel._ddb = b; b._sel = sel; sel.classList.add('ddh'); sel.tabIndex = -1; sel.setAttribute('aria-hidden', 'true'); }
    const h = ddBtnHTML(sel); if (b._h !== h) { b.innerHTML = h; b._h = h; }
    if (b.disabled !== sel.disabled) b.disabled = sel.disabled;
    const lab = sel.getAttribute('aria-label') || sel.title || ''; const o = sel.options[sel.selectedIndex];
    const al = (lab ? lab + ': ' : '') + (o ? o.textContent : ''); if (b.getAttribute('aria-label') !== al) b.setAttribute('aria-label', al);
    if (sel.title && b.title !== sel.title) b.title = sel.title;
  });
}
function ddOptHTML(o, i) { const d = o.dataset.desc;
  return `<div class="ddo${o.selected ? ' on' : ''}${d ? ' two' : ''}" role="option" id="ddo${i}" data-i="${o.index}" aria-selected="${o.selected}" ${o.disabled ? 'aria-disabled="true"' : ''}>${ddIcon(o.dataset.ico)}<span class="ddt"><span>${esc(o.textContent)}</span>${d ? `<small>${esc(d)}</small>` : ''}</span>${o.selected ? '<span class="ddk" aria-hidden="true">✓</span>' : ''}</div>`; }
function ddOpen(b) {
  ddClose(); const sel = b._sel; if (!sel || sel.disabled) return;
  const m = document.createElement('div'); m.className = 'ddm'; m.setAttribute('role', 'listbox'); m.tabIndex = -1;
  const lab = sel.getAttribute('aria-label') || sel.title; if (lab) m.setAttribute('aria-label', lab);
  let h = '', n = 0;
  [...sel.children].forEach(c => {
    if (c.tagName === 'OPTGROUP') { if (h) h += '<div class="dds" role="separator"></div>'; if (c.label) h += `<div class="ddg">${esc(c.label)}</div>`; [...c.children].forEach(o => { h += ddOptHTML(o, n++); }); }
    else if (c.tagName === 'OPTION') h += ddOptHTML(c, n++); });
  m.innerHTML = h; document.body.appendChild(m);
  const r = b.getBoundingClientRect(); m.style.minWidth = Math.max(r.width, 200) + 'px';
  const mh = m.offsetHeight, below = innerHeight - r.bottom - 8, above = r.top - 8;
  m.style.left = Math.max(6, Math.min(r.left, innerWidth - m.offsetWidth - 6)) + 'px';
  if (mh <= below || below >= above) { m.style.top = (r.bottom + 4) + 'px'; m.style.maxHeight = Math.max(120, below) + 'px'; }
  else { m.style.top = Math.max(6, r.top - 4 - Math.min(mh, above)) + 'px'; m.style.maxHeight = Math.max(120, above) + 'px'; }
  DD.menu = m; DD.sel = sel; DD.btn = b; DD.top = r.top; DD.left = r.left; b.setAttribute('aria-expanded', 'true');
  const items = [...m.querySelectorAll('.ddo')]; DD.act = Math.max(0, items.findIndex(x => x.classList.contains('on'))); ddMark();
  m.addEventListener('mousedown', e => e.preventDefault());
  m.addEventListener('click', e => { const o = e.target.closest('.ddo'); if (o && o.getAttribute('aria-disabled') !== 'true') ddPick(+o.dataset.i); });
  m.addEventListener('mousemove', e => { const o = e.target.closest('.ddo'); if (!o) return; const i = items.indexOf(o); if (i !== DD.act) { DD.act = i; ddMark(false); } });
  m.focus({ preventScroll: true });
}
function ddMark(scroll = true) { if (!DD.menu) return; const items = [...DD.menu.querySelectorAll('.ddo')];
  items.forEach((x, i) => x.classList.toggle('act', i === DD.act)); const a = items[DD.act]; if (a) { DD.menu.setAttribute('aria-activedescendant', a.id); if (scroll) a.scrollIntoView({ block: 'nearest' }); } }
function ddPick(i) { const sel = DD.sel, b = DD.btn; ddClose(); if (!sel) return;
  if (sel.selectedIndex !== i) { sel.selectedIndex = i; ddUp(sel.parentNode); sel.dispatchEvent(new Event('change', { bubbles: true })); }
  if (b && b.isConnected) b.focus(); else if (sel._ddb && sel._ddb.isConnected) sel._ddb.focus(); }
function ddClose() { if (DD.menu) DD.menu.remove(); if (DD.btn) DD.btn.setAttribute('aria-expanded', 'false'); DD.menu = null; DD.sel = null; DD.btn = null; }
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.ddb'); if (!b) return; e.preventDefault(); if (DD.btn === b) ddClose(); else ddOpen(b); });
document.addEventListener('mousedown', e => { if (DD.menu && !DD.menu.contains(e.target) && !(e.target.closest && e.target.closest('.ddb') === DD.btn)) ddClose(); }, true);
document.addEventListener('keydown', e => {
  if (DD.menu) { const items = [...DD.menu.querySelectorAll('.ddo')];
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); let i = DD.act; do { i = (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; } while (items[i].getAttribute('aria-disabled') === 'true' && i !== DD.act); DD.act = i; ddMark(); return; }
    if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); DD.act = e.key === 'Home' ? 0 : items.length - 1; ddMark(); return; }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const o = items[DD.act]; if (o) ddPick(+o.dataset.i); return; }
    if (e.key === 'Escape') { e.preventDefault(); const b = DD.btn; ddClose(); if (b) b.focus(); return; }
    if (e.key === 'Tab') { ddClose(); return; } return; }
  const b = e.target.closest && e.target.closest('.ddb');
  if (b && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ddOpen(b); }
}, true);
window.addEventListener('resize', ddClose);
document.addEventListener('scroll', e => { if (!DD.menu || DD.menu.contains(e.target) || !DD.btn) return; const r = DD.btn.getBoundingClientRect(); if (Math.abs(r.top - DD.top) > 2 || Math.abs(r.left - DD.left) > 2) ddClose(); }, true); // close only when the page really moved under it
document.addEventListener('change', e => { if (e.target.tagName === 'SELECT' && e.target.classList.contains('dd')) ddUp(e.target.parentNode); }, true);
{ let q = false; const mo = new MutationObserver(() => { if (q) return; q = true; queueMicrotask(() => { q = false; ddUp(); }); });
  document.addEventListener('DOMContentLoaded', () => { mo.observe(document.body, { childList: true, subtree: true }); ddUp(); }); }

// ---------- tooltips: data-tip (text) + data-tipt (bold title) on any element ----------
const TIP = { el: null, box: null };
function tipShow(el) {
  tipHide(); const t = el.dataset.tip || ''; if (!t && !el.dataset.tipt) return; const box = document.createElement('div'); box.className = 'tipbox' + (el.dataset.tipc ? ' ' + el.dataset.tipc : ''); box.setAttribute('role', 'tooltip');
  box.innerHTML = (el.dataset.tipt ? `<b>${esc(el.dataset.tipt)}</b>` : '') + (t ? `<span>${esc(t)}</span>` : ''); document.body.appendChild(box);
  const r = el.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight; let x = r.left + r.width / 2 - 20, up = r.bottom + 8 + h > innerHeight - 6;
  x = Math.max(6, Math.min(x, innerWidth - w - 6)); box.style.left = x + 'px'; box.style.top = (up ? r.top - 8 - h : r.bottom + 8) + 'px';
  box.style.setProperty('--ax', Math.max(10, Math.min(w - 14, r.left + r.width / 2 - x - 4)) + 'px'); box.classList.add(up ? 'up' : 'down');
  TIP.el = el; TIP.box = box; if (!el.id) el.id = 'tip' + Math.random().toString(36).slice(2, 8); box.id = el.id + '_t'; el.setAttribute('aria-describedby', box.id);
}
function tipHide() { if (TIP.box) TIP.box.remove(); if (TIP.el) TIP.el.removeAttribute('aria-describedby'); TIP.el = null; TIP.box = null; }
document.addEventListener('mouseover', e => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el === TIP.el) return; if (el) tipShow(el); else tipHide(); });
document.addEventListener('focusin', e => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el) tipShow(el); });
document.addEventListener('focusout', e => { if (TIP.el && TIP.el.contains(e.target)) tipHide(); });
document.addEventListener('scroll', tipHide, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape') tipHide(); });
// the small round warning marker: details in the tooltip, so rows keep their height
const wbadge = (lvl, title, tip) => lvl ? `<span class="wb ${lvl === 'r' ? 'wr' : 'wy'}" tabindex="0" role="img" aria-label="${esc(title)}" data-tipt="${esc(title)}" data-tip="${esc(tip || '')}">!</span>` : '';
