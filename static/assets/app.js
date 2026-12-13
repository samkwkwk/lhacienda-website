import { status } from './hours.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const cfg = JSON.parse($('#site-data').textContent);
const ui = cfg.ui;
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };

/* ---------- toast ---------- */
const toastEl = $('.toast');
let toastT;
function toast(msg) {
  toastEl.textContent = msg; toastEl.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { toastEl.hidden = true; }, 2200);
}

/* ---------- theme ---------- */
const themeBtn = $('[data-theme-toggle]');
const syncThemeLabel = () => themeBtn.setAttribute('aria-label', document.documentElement.dataset.theme === 'dark' ? ui.themeLight : ui.themeDark);
syncThemeLabel();
themeBtn.addEventListener('click', () => {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t; store.set('theme', t); syncThemeLabel();
});

/* ---------- language memory ---------- */
$$('[data-set-lang]').forEach((a) => a.addEventListener('click', () => store.set('lang', a.dataset.setLang)));

/* ---------- header, progress, back to top ---------- */
const header = $('.site-header');
const bar = $('.progress span');
const top = $('.to-top');
let ticking = false;
function onScroll() {
  const y = scrollY;
  header.classList.toggle('solid', y > 24 || document.body.classList.contains('menu-open'));
  const max = document.documentElement.scrollHeight - innerHeight;
  bar.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max) : 0})`;
  top.hidden = y < innerHeight * 0.8;
  ticking = false;
}
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
onScroll();
top.addEventListener('click', () => {
  scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  $('.brand').focus({ preventScroll: true });
});

/* ---------- mobile menu ---------- */
const menuBtn = $('.menu-btn');
const menu = $('#mobile-menu');
function setMenu(open) {
  menuBtn.setAttribute('aria-expanded', String(open));
  menuBtn.setAttribute('aria-label', open ? ui.close : ui.menu);
  menu.hidden = !open;
  document.body.classList.toggle('menu-open', open);
  onScroll();
  if (open) $('a', menu).focus();
}
menuBtn.addEventListener('click', () => setMenu(menu.hidden));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { setMenu(false); menuBtn.focus(); } });
matchMedia('(min-width: 1360px)').addEventListener('change', (m) => { if (m.matches) setMenu(false); });

/* ---------- open-now badge + today's row ---------- */
function renderStatus() {
  const s = status(cfg);
  let text, cls;
  if (s.open) { text = ui.open.replace('{t}', s.until); cls = 'is-open'; }
  else if (s.next == null) { text = ui.closedLong; cls = 'is-closed'; }
  else if (s.dayOffset === 0) { text = ui.closed.replace('{t}', s.next); cls = 'is-closed'; }
  else { text = ui.closedDay.replace('{d}', s.dayOffset === 1 ? ui.tomorrow : ui.dayWord[s.day]).replace('{t}', s.next); cls = 'is-closed'; }
  for (const b of $$('[data-open-badge]')) {
    b.classList.remove('is-open', 'is-closed'); b.classList.add(cls);
    $('.badge-text', b).textContent = text;
  }
  const today = new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Algiers', weekday: 'short' }).format(new Date()).toLowerCase().slice(0, 3);
  $$('.hours tr').forEach((tr) => tr.classList.toggle('is-today', tr.dataset.day === today));
}
renderStatus();
setInterval(renderStatus, 60_000);

/* ---------- copy buttons ---------- */
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-copy]');
  if (!b) return;
  try { await navigator.clipboard.writeText(b.dataset.copy); }
  catch {
    const t = Object.assign(document.createElement('textarea'), { value: b.dataset.copy });
    document.body.append(t); t.select(); document.execCommand('copy'); t.remove();
  }
  toast(`${ui.copied} : ${b.dataset.copy}`);
});

/* ---------- reveal once ---------- */
if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { rootMargin: '0px 0px -8% 0px' });
  $$('[data-reveal]').forEach((el) => io.observe(el));
} else $$('[data-reveal]').forEach((el) => el.classList.add('in'));

/* ---------- cookie bar ---------- */
const cookie = $('.cookie');
if (!store.get('cookieOk')) cookie.hidden = false;
$('[data-cookie-ok]').addEventListener('click', () => { store.set('cookieOk', '1'); cookie.hidden = true; });

/* ---------- map on demand ---------- */
$$('.map').forEach((m) => $('.map-load', m).addEventListener('click', () => {
  const loader = $('.loader', m); loader.hidden = false;
  const f = Object.assign(document.createElement('iframe'), { src: m.dataset.map, title: m.dataset.title, loading: 'lazy', referrerPolicy: 'no-referrer-when-downgrade' });
  f.addEventListener('load', () => { loader.hidden = true; $('.map-inner', m).remove(); });
  m.append(f); f.focus();
}));

/* ---------- search ---------- */
const search = $('#search');
const sInput = $('input', search);
const sList = $('.search-results', search);
let index;
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ًͯ-ٰٟ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const escHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
async function openSearch() {
  search.showModal(); sInput.focus();
  if (!index) { try { index = await (await fetch(cfg.searchUrl)).json(); } catch { index = []; } runSearch(); }
}
function snippet(text, q) {
  const i = norm(text).indexOf(q);
  if (i < 0) return escHtml(text.slice(0, 120)) + '…';
  const a = Math.max(0, i - 50);
  return (a ? '…' : '') + escHtml(text.slice(a, i)) + '<mark>' + escHtml(text.slice(i, i + q.length)) + '</mark>' + escHtml(text.slice(i + q.length, i + q.length + 70)) + '…';
}
function runSearch() {
  const q = norm(sInput.value.trim());
  if (!q || !index) { sList.innerHTML = ''; return; }
  const terms = q.split(/\s+/);
  const hits = index.filter((e) => { const h = norm(e.title + ' ' + e.text); return terms.every((t) => h.includes(t)); }).slice(0, 8);
  sList.innerHTML = hits.length
    ? hits.map((h) => `<li><a href="${h.url}"><strong>${escHtml(h.title)}</strong><small>${escHtml(h.page)}</small><span>${snippet(h.text, terms[0])}</span></a></li>`).join('')
    : `<li class="empty">${escHtml(ui.searchEmpty)}</li>`;
}
sInput.addEventListener('input', runSearch);
sInput.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); search.close(); } });
$('[data-search-open]').addEventListener('click', openSearch);
$('[data-search-close]').addEventListener('click', () => search.close());
search.addEventListener('click', (e) => { if (e.target === search || e.target.closest('.search-results a')) search.close(); });
addEventListener('keydown', (e) => {
  if ((e.key === '/' && !e.target.closest('input, textarea, select')) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); openSearch(); }
});

/* ---------- filter chips ---------- */
$$('.chips[data-filter-for]').forEach((group) => {
  const target = document.getElementById(group.dataset.filterFor);
  group.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-filter]');
    if (!chip) return;
    $$('[data-filter]', group).forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
    const f = chip.dataset.filter;
    $$('[data-tags]', target).forEach((el) => { el.hidden = f !== 'all' && !el.dataset.tags.split(' ').includes(f); });
  });
});

/* ---------- gallery lightbox ---------- */
const lb = $('#lightbox');
if (lb) {
  const items = () => $$('#gal li:not([hidden]) .gal-item');
  const stage = $('.lb-stage', lb);
  const count = $('.lb-count', lb);
  let cur = 0, opener;
  const show = (i) => {
    const list = items(); cur = (i + list.length) % list.length;
    const btn = list[cur];
    const media = $('.photo', btn).cloneNode(true);
    media.removeAttribute('loading'); media.classList.remove('cover');
    stage.replaceChildren(media);
    $('.lb-text', lb).textContent = $('.photo', btn).getAttribute('alt') || $('.photo', btn).getAttribute('aria-label');
    count.textContent = count.dataset.format.replace('{i}', cur + 1).replace('{n}', list.length);
  };
  $('#gal').addEventListener('click', (e) => {
    const b = e.target.closest('.gal-item'); if (!b) return;
    opener = b; lb.showModal(); show(items().indexOf(b));
  });
  const rtl = document.dir === 'rtl';
  $('.lb-prev', lb).addEventListener('click', () => show(cur - 1));
  $('.lb-next', lb).addEventListener('click', () => show(cur + 1));
  $('.lb-close', lb).addEventListener('click', () => lb.close());
  lb.addEventListener('close', () => opener?.focus());
  lb.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') show(cur + (rtl ? -1 : 1));
    if (e.key === 'ArrowLeft') show(cur + (rtl ? 1 : -1));
  });
  let x0 = null;
  stage.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
  stage.addEventListener('pointerup', (e) => {
    if (x0 == null) return;
    const dx = e.clientX - x0; x0 = null;
    if (Math.abs(dx) > 40) show(cur + ((dx < 0) !== rtl ? 1 : -1));
  });
}

/* ---------- event request form ---------- */
const form = $('#event-form');
if (form) {
  const T = JSON.parse($('#form-text').textContent);
  const sendDlg = $('#confirm-send');
  const resetDlg = $('#confirm-reset');
  const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Algiers' }).format(new Date());
  form.date.min = todayStr;
  const rules = {
    name: (v) => v.trim().length >= 2,
    phone: (v) => v.replace(/\D/g, '').length >= 9 && /^[+\d\s().-]+$/.test(v.trim()),
    date: (v) => !!v && v >= todayStr,
    adults: (v) => /^\d+$/.test(v) && +v >= 1 && +v <= 500,
    children: (v) => v === '' || (/^\d+$/.test(v) && +v >= 0 && +v <= 500),
  };
  const setErr = (name, bad) => {
    const input = form.elements[name];
    const err = $(`#e-${name}`);
    input.setAttribute('aria-invalid', String(bad));
    err.hidden = !bad;
    $('span', err).textContent = bad ? T.errors[name] : '';
    return !bad;
  };
  const validate = () => Object.keys(rules).map((n) => setErr(n, !rules[n](form.elements[n].value))).every(Boolean);
  Object.keys(rules).forEach((n) => form.elements[n].addEventListener('blur', () => { if (form.elements[n].value !== '' || form.elements[n].getAttribute('aria-invalid')) setErr(n, !rules[n](form.elements[n].value)); }));
  const message = () => {
    const v = (n) => form.elements[n].value.trim();
    const M = T.msg;
    const date = v('date') ? new Intl.DateTimeFormat(cfg.lang === 'ar' ? 'ar-DZ-u-nu-latn' : 'fr-DZ', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(v('date') + 'T00:00:00Z')) : '';
    return [M.intro, '', `${M.name} : ${v('name')}`, `${M.phone} : ${v('phone')}`, `${M.type} : ${v('type')}`, `${M.date} : ${date}`, `${M.adults} : ${v('adults')}`, `${M.children} : ${v('children') || 0}`, v('message') ? `${M.message} : ${v('message')}` : '', '', M.end].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    $('.form-success', form).hidden = true;
    const ok = validate();
    $('.form-summary', form).hidden = ok;
    if (!ok) { form.querySelector('[aria-invalid="true"]').focus(); return; }
    $('.msg-preview', sendDlg).textContent = message();
    sendDlg.returnValue = '';
    sendDlg.showModal();
  });
  sendDlg.addEventListener('close', () => {
    if (sendDlg.returnValue !== 'ok') { form.elements.name.focus(); return; }
    window.open(`https://wa.me/${form.dataset.wa}?text=${encodeURIComponent(message())}`, '_blank', 'noopener');
    const s = $('.form-success', form); s.hidden = false; s.setAttribute('tabindex', '-1'); s.focus();
  });
  $('[data-reset]', form).addEventListener('click', () => { resetDlg.returnValue = ''; resetDlg.showModal(); });
  resetDlg.addEventListener('close', () => {
    if (resetDlg.returnValue !== 'ok') return;
    form.reset();
    Object.keys(rules).forEach((n) => { form.elements[n].removeAttribute('aria-invalid'); $(`#e-${n}`).hidden = true; });
    $('.form-summary', form).hidden = true; $('.form-success', form).hidden = true;
    form.elements.name.focus();
  });
}

$$('[data-year]').forEach((y) => { y.textContent = new Date().getFullYear(); });
