// UI toolkit: icons, keyed DOM patching (no flicker), motion, sheet and toast
'use strict';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ic = (name, size = 18) => `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.bookmark}</svg>`;
const reduced = () => state.settings.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;

// Patch existing nodes instead of replacing innerHTML, so CSS transitions keep running
function morph(root, html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const before = new Map($$('[data-flip]', root).map(el => [el.dataset.flip, el.getBoundingClientRect().top]));
  patchChildren(root, tpl.content);
  if (reduced()) return;
  for (const el of $$('[data-flip]', root)) {
    const old = before.get(el.dataset.flip);
    if (old === undefined) continue;
    const dy = old - el.getBoundingClientRect().top;
    if (Math.abs(dy) > 1) el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.22,1,.36,1)' });
  }
}
const keyOf = n => (n.nodeType === 1 ? n.getAttribute('data-key') : null);
function patchChildren(a, b) {
  const keyed = new Map([...a.children].filter(keyOf).map(c => [keyOf(c), c]));
  let cur = a.firstChild;
  for (const nb of [...b.childNodes]) {
    const k = keyOf(nb);
    const match = k ? keyed.get(k) : (cur && !keyOf(cur) && cur.nodeName === nb.nodeName ? cur : null);
    if (match && match.nodeName === nb.nodeName) {
      if (match === cur) cur = cur.nextSibling; else a.insertBefore(match, cur);
      patchNode(match, nb);
    } else {
      a.insertBefore(nb, cur);
      if (k) nb.classList.add('is-new');
    }
  }
  while (cur) { const next = cur.nextSibling; a.removeChild(cur); cur = next; }
}
function patchNode(a, b) {
  if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  const focused = a === document.activeElement;
  if (a.nodeName === 'TEXTAREA') { if (!focused && a.value !== b.value) a.value = b.value; return; }
  patchChildren(a, b);
  if (a.nodeName === 'INPUT') {
    if (a.type === 'checkbox') a.checked = b.hasAttribute('checked');
    else if (!focused && a.type !== 'file') a.value = b.getAttribute('value') || '';
  }
  if (a.nodeName === 'SELECT' && !focused) { const o = a.querySelector('option[selected]'); if (o) a.value = o.value; }
}

/* ---------- bottom sheet ---------- */
const Sheet = {
  onClose: null,
  open(title, html, onClose = null) {
    const w = $('#sheet');
    this.onClose = onClose;
    $('#sheetTitle').textContent = title;
    $('#sheetBody').innerHTML = html;
    $('#sheetBody').scrollTop = 0;
    w.classList.add('open');
    w.setAttribute('aria-hidden', 'false');
  },
  close() {
    const w = $('#sheet');
    if (!w.classList.contains('open')) return;
    w.classList.remove('open');
    w.setAttribute('aria-hidden', 'true');
    if (document.activeElement) document.activeElement.blur();
    const fn = this.onClose; this.onClose = null; if (fn) fn();
  },
  get isOpen() { return $('#sheet').classList.contains('open'); }
};

function toast(msg, undo = null) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button">تراجع</button>' : ''}`;
  if (undo) $('button', el).onclick = () => { el.classList.remove('show'); undo(); };
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), undo ? 5500 : 2600);
}
window.toast = toast;

const buzz = p => { if (state.settings.vibrate && navigator.vibrate) { try { navigator.vibrate(p); } catch (e) {} } };

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
