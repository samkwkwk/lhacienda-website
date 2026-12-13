// Builds the static site into dist/ from content/*.json. No dependencies: `node src/build.mjs`.
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync } from 'node:fs';
import { icon } from './icons.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const site = read('content/site.json');
const langs = { fr: read('content/fr.json'), ar: read('content/ar.json') };
const OUT = new URL('dist/', root);
const BASE = site.basePath.replace(/\/$/, '');
const SITE = site.siteUrl.replace(/\/$/, '');

const PAGES = ['home', 'horses', 'activities', 'events', 'gallery', 'contact', 'privacy', 'horse3d'];
const NAV = ['home', 'horses', 'activities', 'events', 'gallery', 'contact'];
const SLUG = { home: '', horses: 'chevaux', activities: 'activites', events: 'evenements', gallery: 'galerie', contact: 'contact', privacy: 'confidentialite', horse3d: 'cheval-3d' };
const DAY_ORDER = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'];

const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const path = (lang, page) => `${BASE}/${lang}/${SLUG[page] ? SLUG[page] + '/' : ''}`;
const abs = (lang, page) => SITE + path(lang, page).slice(BASE.length);
const ltr = (s) => `<span dir="ltr" class="nowrap">${esc(s)}</span>`;
const shown = (b) => b && b.show !== false;
const waLink = (text) => `https://wa.me/${site.whatsapp}${text ? '?text=' + encodeURIComponent(text) : ''}`;
const telLink = `tel:${site.phoneDial}`;
const dirLink = `https://www.google.com/maps/dir/?api=1&destination=${site.lat},${site.lng}`;
const mapEmbed = `https://www.google.com/maps?q=${site.lat},${site.lng}&z=15&output=embed`;
const priceOf = (id) => site.prices.find((p) => p.id === id);
const money = (lang, amount) => `${amount} ${site.currency[lang]}`;
const cash = (lang, amount) => lang === 'ar' ? `<bdi class="nowrap">${esc(money(lang, amount))}</bdi>` : ltr(money(lang, amount));
const fmtRanges = (L, ranges) => ranges.length
  ? ranges.map(([o, c]) => ltr(`${o} – ${c === '24:00' ? '00:00' : c}`)).join(` ${esc(L.ui.and)} `)
  : esc(L.ui.closedAllDay);

// ---------- search index: every section registers its text ----------
let searchIndex = [];
const strip = (html) => html.replace(/<(script|svg)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ').trim();
function sec(ctx, id, title, inner, cls = '') {
  searchIndex.push({ url: path(ctx.lang, ctx.page) + '#' + id, page: ctx.L.nav[ctx.page] || ctx.P.h1, title, text: strip(inner).slice(0, 600) });
  return `<section id="${id}" class="section ${cls}" data-reveal>${inner}</section>`;
}

// ---------- shared pieces ----------
function photo(lang, key, { cls = '', eager = false, sizes = '100vw' } = {}) {
  const p = site.photos[key];
  if (!p) return '';
  const alt = p[lang];
  if (p.src) {
    return `<img class="photo ${cls}" src="${BASE}/photos/${esc(p.src)}" width="${p.width}" height="${p.height}" alt="${esc(alt)}" sizes="${sizes}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
  }
  const L = langs[lang];
  const shot = lang === 'ar' ? p.shotAr : p.shotFr;
  return `<div class="photo ph ${cls}" role="img" aria-label="${esc(alt)}" style="aspect-ratio:${p.width}/${p.height}"><span class="ph-label">${icon('camera')}<span>${esc(L.ui.photoSoon)} · ${esc(shot)}</span></span></div>`;
}

const stitch = '<div class="stitch" aria-hidden="true"></div>';
const wave = (cls = '') => `<svg class="wave ${cls}" viewBox="0 0 1440 48" preserveAspectRatio="none" aria-hidden="true"><path d="M0 48V24C180 4 360 0 540 12s360 36 540 32 300-28 360-32v36Z"/></svg>`;

function btn(href, label, { kind = 'primary', ic = '', ext = false, attrs = '' } = {}) {
  return `<a class="btn btn-${kind}" href="${esc(href)}"${ext ? ' target="_blank" rel="noopener"' : ''} ${attrs}>${ic ? icon(ic) : ''}<span>${esc(label)}</span></a>`;
}

function badge(L, big = false) {
  return `<p class="badge${big ? ' badge-big' : ''}" data-open-badge aria-live="polite"><span class="dot" aria-hidden="true"></span><span class="badge-text">${esc(L.ui.footerHours)}</span></p>`;
}
const hoursNote = (L) => site.hoursConfirmed ? '' : `<p class="note">${esc(L.ui.hoursNote)}</p>`;

function hoursTable(L) {
  return `<table class="hours"><caption class="sr-only">${esc(L.ui.footerHours)}</caption><tbody>${DAY_ORDER.map((d) =>
    `<tr data-day="${d}"><th scope="row">${esc(L.ui.days[d])}<span class="today-tag">${esc(L.ui.today)}</span></th><td>${fmtRanges(L, site.hours[d])}</td></tr>`).join('')}</tbody></table>`;
}

function priceTable(lang) {
  const L = langs[lang];
  return `<table class="prices"><caption>${esc(L.price.title)}</caption><thead><tr><th scope="col">${esc(L.price.item)}</th><th scope="col">${esc(L.price.amount)}</th></tr></thead><tbody>${site.prices.map((p) =>
    `<tr${p.id === 'entry' ? ' class="is-entry"' : ''}><th scope="row">${esc(p[lang])}</th><td>${cash(lang, p.amount)}</td></tr>`).join('')}</tbody></table><p class="note">${esc(L.ui.priceNote)}</p>`;
}

function faq(items) {
  return `<div class="faq">${items.filter(shown).map((f) =>
    `<details><summary><span>${esc(f.q)}</span>${icon('plus', 'faq-icon')}</summary><div class="faq-a"><p>${esc(f.a)}</p></div></details>`).join('')}</div>`;
}

function contactButtons(L, ctx) {
  return `<div class="btn-row">${btn(waLink(ctx.L.pages.home.whatsappHello), L.ui.whatsapp, { ic: 'message', ext: true })}${btn(telLink, `${L.ui.call}`, { kind: 'secondary', ic: 'phone' })}${btn(dirLink, L.ui.directions, { kind: 'secondary', ic: 'navigation', ext: true })}</div>`;
}

function mapBlock(L) {
  return `<div class="map" data-map="${esc(mapEmbed)}" data-title="${esc(L.ui.mapTitle)}">
    <div class="map-inner">${icon('map-pin', 'map-pin')}<button type="button" class="btn btn-secondary map-load">${icon('map')}<span>${esc(L.ui.mapButton)}</span></button><p class="note">${esc(L.ui.mapNote)}</p></div>
    <div class="loader" hidden>${icon('horseshoe', 'spin')}<span class="sr-only">${esc(L.ui.loading)}</span></div>
  </div>`;
}

function pageHead(ctx, photoKey) {
  const { P, lang } = ctx;
  return `<header class="page-head"><div class="wrap page-head-grid">
    <div class="page-head-copy"><h1>${esc(P.h1)}</h1><p class="lead">${esc(P.intro)}</p></div>
    ${photoKey ? `<div class="arch">${photo(lang, photoKey, { eager: true, sizes: '(min-width: 900px) 40vw, 100vw' })}</div>` : ''}
  </div>${wave('wave-bottom')}</header>`;
}

function ctaBand(ctx, title, text) {
  const { L } = ctx;
  return sec(ctx, 'cta', title, `${wave('wave-top')}<div class="wrap cta-inner"><h2>${esc(title)}</h2><p>${esc(text)}</p>${contactButtons(L, ctx)}</div>`, 'band band-cta');
}

// ---------- pages ----------
const render = {
  home(ctx) {
    const { L, P, lang } = ctx;
    const entry = priceOf('entry');
    const acts = [
      { id: 'horse', title: L.nav.horses, photo: 'ride', page: 'horses' },
      { id: 'bike', title: L.pages.activities.items.find((i) => i.id === 'bike').title, photo: 'bikes', page: 'activities' },
      { id: 'barbecue', title: L.pages.activities.items.find((i) => i.id === 'barbecue').title, photo: 'barbecue', page: 'activities' },
    ];
    const galleryKeys = ['horseClose', 'families', 'grounds', 'ride', 'evening', 'rest'];
    return `
<section class="hero" id="top-hero">
  <div class="hero-media">${photo(lang, 'hero', { eager: true, cls: 'hero-photo' })}</div>
  <div class="hero-shade" aria-hidden="true"></div>
  <div class="wrap hero-copy" data-enter>
    <p class="eyebrow">${icon('map-pin')}<span>${esc(L.place)}</span></p>
    <h1>${esc(P.heroTitle)}</h1>
    <p class="hero-sub">${esc(P.heroSub)}</p>
    <div class="btn-row">${btn(waLink(P.whatsappHello), P.heroPrimary, { kind: 'gold', ic: 'message', ext: true })}${btn(path(lang, 'activities'), P.heroSecondary, { kind: 'ghost', ic: 'arrow', attrs: '' })}</div>
  </div>
  ${wave('wave-bottom')}
</section>

<section class="facts" aria-label="${esc(L.ui.contactQuick)}"><div class="wrap facts-grid">
  <div class="fact">${badge(L)}${hoursNote(L)}</div>
  <div class="fact">${icon('map-pin')}<span>${esc(L.place)}</span></div>
  <div class="fact">${icon('phone')}<a href="${telLink}">${ltr(site.phoneDisplay)}</a><button type="button" class="icon-btn" data-copy="${esc(site.phoneDisplay)}" aria-label="${esc(L.ui.copyPhone)}">${icon('copy')}</button></div>
  <div class="fact">${icon('navigation')}<a href="${dirLink}" target="_blank" rel="noopener">${esc(L.ui.directions)}</a></div>
</div></section>

${sec(ctx, 'bienvenue', P.welcomeTitle, `<div class="wrap split">
  <div class="split-copy"><h2>${esc(P.welcomeTitle)}</h2>${P.welcome.map((p) => `<p>${esc(p)}</p>`).join('')}
  <ul class="shoe-list">${P.welcomeList.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>
  <div class="arch">${photo(lang, 'entrance', { sizes: '(min-width: 900px) 40vw, 100vw' })}</div>
</div>`)}

${stitch}

${sec(ctx, 'tarifs', P.pricesTitle, `<div class="wrap">
  <h2>${esc(P.pricesTitle)}</h2><p class="lead">${esc(P.pricesIntro)}</p>
  <div class="price-grid">
    <div class="entry-card"><p class="entry-label">${esc(P.entryLabel)}</p><p class="entry-amount">${cash(lang, entry.amount)}</p><p class="entry-note">${esc(L.ui.entryNote)}</p>${icon('horseshoe', 'entry-mark')}</div>
    ${acts.map((a) => `<a class="act-card" href="${path(lang, a.page)}"><div class="act-media">${photo(lang, a.photo, { sizes: '(min-width: 900px) 25vw, 100vw' })}</div><div class="act-body"><h3>${esc(a.title)}</h3><p class="act-price">${cash(lang, priceOf(a.id).amount)}</p></div></a>`).join('')}
  </div>
  <p class="note">${esc(L.ui.priceNote)}</p>
</div>`)}

${sec(ctx, 'journee', P.dayTitle, `<div class="wrap"><h2>${esc(P.dayTitle)}</h2>
  <ol class="path">${P.day.map((s, i) => `<li><span class="path-node" aria-hidden="true">${i + 1}</span><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></li>`).join('')}</ol>
</div>`, 'tint')}

${sec(ctx, 'galerie-apercu', P.galleryTitle, `<div class="wrap"><div class="head-row"><h2>${esc(P.galleryTitle)}</h2><a class="link-arrow" href="${path(lang, 'gallery')}">${esc(L.ui.seeAll)}${icon('arrow')}</a></div>
  <div class="mosaic">${galleryKeys.map((k) => `<a class="mosaic-item" href="${path(lang, 'gallery')}">${photo(lang, k, { cls: 'cover', sizes: '(min-width: 900px) 33vw, 50vw' })}</a>`).join('')}</div>
</div>`)}

${sec(ctx, 'evenements', P.eventsTitle, `${wave('wave-top')}<div class="wrap band-inner"><div><h2>${esc(P.eventsTitle)}</h2><p>${esc(P.eventsText)}</p></div>${btn(path(lang, 'events') + '#demande', P.eventsButton, { kind: 'gold', ic: 'calendar' })}</div>${wave('wave-bottom')}`, 'band')}

${sec(ctx, 'reseaux', P.socialTitle, `<div class="wrap"><h2>${esc(P.socialTitle)}</h2><p class="lead">${esc(P.socialText)}</p>
  ${shown(P.socialStats) ? `<p>${esc(P.socialStats.text)}</p>` : ''}
  <div class="social-grid">
    <a class="social-card" href="${site.instagram}" target="_blank" rel="noopener">${icon('instagram')}<span><strong>Instagram</strong><span dir="ltr">@ferme_lhacienda_blida</span></span>${icon('external', 'social-ext')}</a>
    <a class="social-card" href="${site.facebook}" target="_blank" rel="noopener">${icon('facebook')}<span><strong>Facebook</strong><span dir="ltr">Ferme.Hacienda.Blida</span></span>${icon('external', 'social-ext')}</a>
  </div></div>`)}

${stitch}

${sec(ctx, 'venir', P.visitTitle, `<div class="wrap visit-grid">
  <div><h2>${esc(P.visitTitle)}</h2>${badge(L, true)}${hoursTable(L)}${hoursNote(L)}</div>
  <div>${mapBlock(L)}<p class="addr">${icon('map-pin')}<span>${esc(L.placeFull)}</span></p></div>
</div>`)}

${ctaBand(ctx, P.finalTitle, P.finalText)}`;
  },

  horses(ctx) {
    const { L, P, lang } = ctx;
    const hp = priceOf('horse');
    return `${pageHead(ctx, 'horseClose')}
${sec(ctx, 'activites-cheval', P.activityTitle, `<div class="wrap split">
  <div class="arch arch-wide">${photo(lang, 'ride', { sizes: '(min-width: 900px) 50vw, 100vw' })}</div>
  <div class="split-copy"><h2>${esc(P.activityTitle)}</h2><p>${esc(P.activityText)}</p>
    <dl class="price-pair"><div><dt>${esc(L.pages.activities.priceLabel)}</dt><dd>${cash(lang, hp.amount)}</dd></div><div><dt>${esc(priceOf('entry')[lang])}</dt><dd>${cash(lang, priceOf('entry').amount)}</dd></div></dl>
    <p class="note">${esc(L.ui.priceNote)}</p>
    <div class="btn-row">${btn(waLink(L.pages.home.whatsappHello), L.pages.home.heroPrimary, { ic: 'message', ext: true })}</div></div>
</div>`)}
${shown(P.horsesList) ? sec(ctx, 'nos-chevaux', P.meetTitle, `<div class="wrap"><h2>${esc(P.meetTitle)}</h2><div class="horse-grid">${P.horsesList.items.map((h) => `<article class="horse"><div class="arch">${photo(lang, h.photo)}</div><h3>${esc(h.name)}</h3><p>${esc(h.breed)}</p><p>${esc(h.temperament)}</p></article>`).join('')}</div></div>`) : ''}
${shown(P.offers) ? sec(ctx, 'cours', P.activityTitle, `<div class="wrap"><div class="offer-grid">${P.offers.items.map((o) => `<article class="offer"><h3>${esc(o.title)}</h3><p>${esc(o.age)} · ${esc(o.duration)} · ${esc(o.level)}</p><p class="act-price">${esc(o.price)}</p></article>`).join('')}</div></div>`) : ''}
${shown(P.safety) ? sec(ctx, 'securite', P.safety.title, `<div class="wrap"><h2>${esc(P.safety.title)}</h2><ul class="shoe-list">${P.safety.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>`) : ''}
${stitch}
${sec(ctx, 'faq', P.faqTitle, `<div class="wrap narrow"><h2>${esc(P.faqTitle)}</h2>${faq(P.faq)}</div>`)}
${ctaBand(ctx, L.pages.home.finalTitle, L.pages.home.finalText)}`;
  },

  activities(ctx) {
    const { L, P, lang } = ctx;
    const used = new Set(P.items.flatMap((i) => i.tags));
    const chips = Object.entries(P.filters).filter(([k]) => used.has(k));
    return `${pageHead(ctx, 'families')}
${sec(ctx, 'liste', P.h1, `<div class="wrap">
  <div class="chips" role="group" aria-label="${esc(P.filtersLabel)}" data-filter-for="acts"><button type="button" class="chip" aria-pressed="true" data-filter="all">${esc(P.filterAll)}</button>${chips.map(([k, v]) => `<button type="button" class="chip" aria-pressed="false" data-filter="${k}">${esc(v)}</button>`).join('')}</div>
  <div class="acts" id="acts">${P.items.map((a, i) => {
    const pr = a.priceId ? priceOf(a.priceId) : null;
    const d = a.details;
    return `<article class="act-row${i % 2 ? ' flip' : ''}" data-tags="${a.tags.join(' ')}" id="${a.id}">
      <div class="act-row-media">${photo(lang, a.photo, { cls: 'cover', sizes: '(min-width: 900px) 50vw, 100vw' })}</div>
      <div class="act-row-body"><h2>${esc(a.title)}</h2><p>${esc(a.text)}</p>
        <dl class="price-pair"><div><dt>${esc(P.priceLabel)}</dt><dd>${pr ? cash(lang, pr.amount) : esc(P.included)}</dd></div>
        ${shown(d) ? `${d.ages ? `<div><dt>${esc(P.detailAges)}</dt><dd>${esc(d.ages)}</dd></div>` : ''}${d.duration ? `<div><dt>${esc(P.detailDuration)}</dt><dd>${esc(d.duration)}</dd></div>` : ''}${d.hours ? `<div><dt>${esc(P.detailHours)}</dt><dd>${esc(d.hours)}</dd></div>` : ''}` : ''}</dl>
      </div></article>`;
  }).join('')}</div>
</div>`)}
${stitch}
${sec(ctx, 'tarifs', P.pricesTitle, `<div class="wrap narrow">${priceTable(lang)}</div>`)}
${ctaBand(ctx, L.pages.home.finalTitle, L.pages.home.finalText)}`;
  },

  events(ctx) {
    const { L, P, lang } = ctx;
    const F = P.fields;
    const field = (id, label, input, req = true, hint = '') => `<div class="field" data-field="${id}">
      <label for="f-${id}">${esc(label)}${req ? ` <span class="req">(${esc(F.required)})</span>` : ''}</label>
      ${hint ? `<p class="hint" id="h-${id}">${esc(hint)}</p>` : ''}${input}
      <p class="error" id="e-${id}" hidden>${icon('alert')}<span></span></p></div>`;
    return `${pageHead(ctx, 'event')}
${shown(P.types) ? sec(ctx, 'types', P.h1, `<div class="wrap"><div class="offer-grid">${P.types.items.map((t) => `<article class="offer"><h3>${esc(t.title)}</h3><p>${esc(t.text)}</p></article>`).join('')}</div></div>`) : ''}
${sec(ctx, 'demande', P.formTitle, `<div class="wrap form-grid">
  <div class="form-aside"><h2>${esc(P.formTitle)}</h2><p>${esc(P.formIntro)}</p>
    <p class="callout">${icon('info')}<span>${esc(P.pending)}</span></p>
    <p>${esc(P.orCall)} <a href="${telLink}">${ltr(site.phoneDisplay)}</a>.</p></div>
  <form class="form" id="event-form" novalidate data-wa="${site.whatsapp}">
    <div class="form-summary" role="alert" hidden>${icon('alert')}<span>${esc(P.errors.summary)}</span></div>
    ${field('name', F.name, `<input id="f-name" name="name" type="text" autocomplete="name" required maxlength="80" aria-describedby="e-name">`)}
    ${field('phone', F.phone, `<input id="f-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" dir="ltr" required maxlength="20" aria-describedby="h-phone e-phone">`, true, F.phoneHint)}
    ${field('type', F.type, `<select id="f-type" name="type">${F.typeOptions.map((o) => `<option>${esc(o)}</option>`).join('')}</select>`, false)}
    ${field('date', F.date, `<input id="f-date" name="date" type="date" required aria-describedby="e-date">`)}
    <div class="field-pair">
    ${field('adults', F.adults, `<input id="f-adults" name="adults" type="number" inputmode="numeric" min="1" max="500" value="2" required aria-describedby="e-adults">`)}
    ${field('children', F.children, `<input id="f-children" name="children" type="number" inputmode="numeric" min="0" max="500" value="0" aria-describedby="e-children">`, false)}
    </div>
    ${field('message', F.message, `<textarea id="f-message" name="message" rows="4" maxlength="800"></textarea>`, false)}
    <div class="btn-row"><button class="btn btn-primary" type="submit">${icon('message')}<span>${esc(P.submit)}</span></button><button class="btn btn-quiet" type="button" data-reset>${esc(P.reset)}</button></div>
    <div class="form-success" role="status" hidden>${icon('check')}<span>${esc(P.success)}</span></div>
  </form>
</div>`)}
<dialog class="modal" id="confirm-send" aria-labelledby="cs-title">
  <form method="dialog" class="modal-box"><h2 id="cs-title">${esc(P.confirmTitle)}</h2><p>${esc(P.confirmText)}</p><pre class="msg-preview" dir="auto"></pre>
  <div class="btn-row"><button class="btn btn-primary" value="ok">${icon('message')}<span>${esc(P.confirmYes)}</span></button><button class="btn btn-quiet" value="cancel">${esc(P.confirmEdit)}</button></div></form>
</dialog>
<dialog class="modal" id="confirm-reset" aria-labelledby="cr-title">
  <form method="dialog" class="modal-box"><h2 id="cr-title">${esc(P.resetConfirmTitle)}</h2><p>${esc(P.resetConfirmText)}</p>
  <div class="btn-row"><button class="btn btn-danger" value="ok">${esc(P.resetConfirmYes)}</button><button class="btn btn-quiet" value="cancel">${esc(P.cancel)}</button></div></form>
</dialog>
<script type="application/json" id="form-text">${JSON.stringify({ errors: P.errors, msg: { intro: P.msgIntro, name: P.msgName, phone: P.msgPhone, type: P.msgType, date: P.msgDate, adults: P.msgAdults, children: P.msgChildren, message: P.msgMessage, end: P.msgEnd } }).replace(/</g, '\\u003c')}</script>`;
  },

  gallery(ctx) {
    const { P, lang } = ctx;
    const keys = Object.keys(site.photos);
    const used = new Set(keys.map((k) => site.photos[k].category));
    return `${pageHead(ctx, null)}
${sec(ctx, 'photos', P.h1, `<div class="wrap">
  <div class="chips" role="group" aria-label="${esc(P.filtersLabel)}" data-filter-for="gal"><button type="button" class="chip" aria-pressed="true" data-filter="all">${esc(P.filterAll)}</button>${Object.entries(P.filters).filter(([k]) => used.has(k)).map(([k, v]) => `<button type="button" class="chip" aria-pressed="false" data-filter="${k}">${esc(v)}</button>`).join('')}</div>
  <ul class="gallery" id="gal">${keys.map((k) => `<li data-tags="${site.photos[k].category}"><button type="button" class="gal-item" data-key="${k}" aria-label="${esc(P.open)} : ${esc(site.photos[k][lang])}">${photo(lang, k, { cls: 'cover', sizes: '(min-width: 900px) 33vw, 50vw' })}</button></li>`).join('')}</ul>
</div>`)}
<dialog class="lightbox" id="lightbox" aria-label="${esc(P.h1)}">
  <div class="lb-stage"></div>
  <p class="lb-caption"><span class="lb-text"></span> <span class="lb-count" data-format="${esc(P.counter)}"></span></p>
  <button type="button" class="lb-btn lb-prev" aria-label="${esc(P.prev)}">${icon('chevron-left', 'flip')}</button>
  <button type="button" class="lb-btn lb-next" aria-label="${esc(P.next)}">${icon('chevron-right', 'flip')}</button>
  <button type="button" class="lb-btn lb-close" aria-label="${esc(ctx.L.ui.close)}">${icon('x')}</button>
</dialog>
<template id="gal-data">${JSON.stringify(keys.map((k) => ({ key: k, cap: site.photos[k][lang] })))}</template>`;
  },

  contact(ctx) {
    const { L, P, lang } = ctx;
    const coords = `${site.lat}, ${site.lng}`;
    return `${pageHead(ctx, null)}
${sec(ctx, 'joindre', P.contactTitle, `<div class="wrap"><h2>${esc(P.contactTitle)}</h2>
  <div class="contact-grid">
    <div class="contact-card"><h3>${icon('phone')}<span>${esc(L.ui.call)}</span></h3><p class="big"><a href="${telLink}">${ltr(site.phoneDisplay)}</a></p><button type="button" class="btn btn-quiet btn-sm" data-copy="${esc(site.phoneDisplay)}">${icon('copy')}<span>${esc(L.ui.copyPhone)}</span></button></div>
    <div class="contact-card"><h3>${icon('message')}<span>${esc(L.ui.whatsapp)}</span></h3><p class="big">${ltr(site.phoneDisplay)}</p>${btn(waLink(L.pages.home.whatsappHello), L.pages.home.heroPrimary, { ic: 'message', ext: true, kind: 'primary btn-sm' })}</div>
    <div class="contact-card"><h3>${icon('instagram')}<span>Instagram · Facebook</span></h3><p><a href="${site.instagram}" target="_blank" rel="noopener" dir="ltr">@ferme_lhacienda_blida</a></p><p><a href="${site.facebook}" target="_blank" rel="noopener" dir="ltr">Ferme.Hacienda.Blida</a></p></div>
  </div></div>`)}
${sec(ctx, 'horaires', P.hoursTitle, `<div class="wrap visit-grid">
  <div><h2>${esc(P.hoursTitle)}</h2>${badge(L, true)}${hoursTable(L)}${hoursNote(L)}</div>
  <div><h2 class="h-sub">${esc(P.findTitle)}</h2>${mapBlock(L)}
    <p class="addr">${icon('map-pin')}<span>${esc(P.address)}</span></p>
    <p class="addr">${icon('navigation')}<span>${esc(P.gps)} ${ltr(coords)}</span><button type="button" class="icon-btn" data-copy="${esc(coords)}" aria-label="${esc(L.ui.copyCoords)}">${icon('copy')}</button></p>
    <div class="btn-row">${btn(dirLink, L.ui.directions, { ic: 'navigation', ext: true })}</div>
    ${shown(P.access) ? `<h3>${esc(P.access.title)}</h3><ul class="shoe-list">${P.access.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}
  </div></div>`)}
${stitch}
${sec(ctx, 'tarifs', L.price.title, `<div class="wrap narrow">${priceTable(lang)}</div>`)}
${sec(ctx, 'faq', P.faqTitle, `<div class="wrap narrow"><h2>${esc(P.faqTitle)}</h2>${faq(P.faq)}</div>`, 'tint')}`;
  },

  horse3d(ctx) {
    const { L, P, lang } = ctx;
    // the home page's sections follow the hero; keep them out of the search index twice
    const n = searchIndex.length;
    const rest = render.home({ ...ctx, P: L.pages.home }).replace(/<section class="hero"[\s\S]*?<\/section>/, '');
    searchIndex.length = n;
    return `<section class="h3d" aria-labelledby="h3d-title">
  <div class="h3d-bg" aria-hidden="true"></div>
  <div class="h3d-photo" role="img" aria-label="${esc(P.alt)}"></div>
  <div class="h3d-shade" aria-hidden="true"></div>
  <canvas id="stage" data-model="${BASE}/assets/models/horse.glb" aria-label="${esc(P.hint)}"></canvas>
  <div class="h3d-top wrap"><h1 id="h3d-title">${esc(P.h1)}</h1><p class="hint">${esc(P.hint)}</p></div>
  <div class="h3d-loading" aria-live="polite">${icon('horseshoe', 'spin')}<span>${esc(P.loading)}</span></div>
  <div class="h3d-actions"><button type="button" class="btn btn-gold" id="tap-horse">${icon('horseshoe')}<span>${esc(P.tap)}</span></button><a class="h3d-scroll" href="#bienvenue">${esc(P.scroll)}${icon('chevron-down')}</a></div>
  <div class="h3d-reveal" id="reveal" hidden>
    <div class="h3d-card" role="group" aria-labelledby="h3d-card-title">
      <p class="h3d-nogl">${esc(P.noGl)}</p>
      <h2 id="h3d-card-title" tabindex="-1">${esc(P.revealTitle)}</h2>
      <p>${esc(P.revealText)}</p>
      <p class="addr">${icon('map-pin')}<span>${esc(L.placeFull)}</span></p>
      ${badge(L)}
      <div class="btn-row">${btn(dirLink, L.ui.directions, { kind: 'gold', ic: 'navigation', ext: true })}${btn(waLink(L.pages.home.whatsappHello), L.ui.whatsapp, { kind: 'ghost', ic: 'message', ext: true })}</div>
      <div class="btn-row h3d-row2"><button type="button" class="btn btn-quiet-dark" id="back">${icon('arrow', 'flip-back')}<span>${esc(P.back)}</span></button><a class="btn btn-quiet-dark" href="#bienvenue">${esc(P.scroll)}</a></div>
    </div>
  </div>
</section>
${rest}`;
  },

  privacy(ctx) {
    const { P } = ctx;
    return `<header class="page-head"><div class="wrap"><h1>${esc(P.h1)}</h1></div>${wave('wave-bottom')}</header>
${sec(ctx, 'texte', P.h1, `<div class="wrap narrow prose">${P.body.map((p) => `<p>${esc(p)}</p>`).join('')}</div>`)}`;
  },
};

// ---------- layout ----------
function fontsHref(lang) {
  return lang === 'ar'
    ? 'https://fonts.googleapis.com/css2?family=El+Messiri:wght@600;700&family=Tajawal:wght@400;500;700&display=swap'
    : 'https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600&family=Source+Sans+3:wght@400;600&display=swap';
}

function jsonLd(lang) {
  const L = langs[lang];
  const spec = DAY_ORDER.flatMap((d) => site.hours[d].map(([o, c]) => ({
    '@type': 'OpeningHoursSpecification',
    dayOfWeek: 'https://schema.org/' + { sat: 'Saturday', sun: 'Sunday', mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday' }[d],
    opens: o, closes: c === '24:00' ? '23:59' : c,
  })));
  return JSON.stringify({
    '@context': 'https://schema.org', '@type': 'LocalBusiness', name: L.name, alternateName: lang === 'ar' ? langs.fr.name : langs.ar.name,
    description: L.about, url: abs(lang, 'home'), telephone: site.phoneDial, image: SITE + '/og.jpg',
    address: { '@type': 'PostalAddress', addressLocality: 'Beni Tamou', addressRegion: 'Blida', addressCountry: 'DZ' },
    geo: { '@type': 'GeoCoordinates', latitude: site.lat, longitude: site.lng },
    hasMap: dirLink, sameAs: [site.facebook, site.instagram], openingHoursSpecification: spec,
    priceRange: `${Math.min(...site.prices.map((p) => p.amount))}–${Math.max(...site.prices.map((p) => p.amount))} DZD`,
  }).replace(/</g, '\\u003c');
}

const brand = (lang) => lang === 'ar'
  ? `<span class="brand-name">لاسيندا</span><span class="brand-sub">مزرعة الخيول · بني تامو</span>`
  : `<span class="brand-name">L’Hacienda</span><span class="brand-sub">Ferme équestre · Beni Tamou</span>`;

function layout(lang, page, body, { title, description, noindex = false } = {}) {
  const L = langs[lang];
  const other = lang === 'fr' ? 'ar' : 'fr';
  const navLinks = (cls) => NAV.map((k) => `<li><a class="${cls}" href="${path(lang, k)}"${k === page ? ' aria-current="page"' : ''}>${esc(L.nav[k])}</a></li>`).join('');
  const langSwitch = `<div class="lang-switch" role="group" aria-label="${esc(L.ui.langSwitch)}"><a href="${path('fr', page)}" hreflang="fr" lang="fr" data-set-lang="fr"${lang === 'fr' ? ' aria-current="true"' : ''}>FR</a><span aria-hidden="true">|</span><a href="${path('ar', page)}" hreflang="ar" lang="ar" data-set-lang="ar"${lang === 'ar' ? ' aria-current="true"' : ''}>العربية</a></div>`;
  const cfg = { hours: site.hours, specialDays: site.specialDays, ramadan: site.ramadan, ui: { menu: L.ui.menu, close: L.ui.close, open: L.ui.open, closed: L.ui.closed, closedDay: L.ui.closedDay, closedLong: L.ui.closedLong, tomorrow: L.ui.tomorrow, dayWord: L.ui.dayWord, copied: L.ui.copied, searchEmpty: L.ui.searchEmpty, themeDark: L.ui.themeDark, themeLight: L.ui.themeLight }, searchUrl: `${BASE}/${lang}/search.json`, lang };
  return `<!DOCTYPE html>
<html lang="${lang}" dir="${L.dir}" data-page="${page}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex">' : ''}
<link rel="canonical" href="${abs(lang, page)}">
<link rel="alternate" hreflang="fr" href="${abs('fr', page)}">
<link rel="alternate" hreflang="ar" href="${abs('ar', page)}">
<link rel="alternate" hreflang="x-default" href="${abs('fr', page)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(L.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${abs(lang, page)}">
<meta property="og:image" content="${SITE}/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="${lang === 'ar' ? 'ar_DZ' : 'fr_DZ'}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0E1F40">
<link rel="icon" href="${BASE}/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${BASE}/apple-touch-icon.png">
<script>(function(){var t=localStorage.getItem('theme');if(!t)t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t;document.documentElement.classList.add('js');try{localStorage.setItem('lang','${lang}')}catch(e){}})();</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${fontsHref(lang)}">
<link rel="stylesheet" href="${BASE}/assets/style.css?v=${BUILD}">
<link rel="stylesheet" href="${BASE}/assets/print.css?v=${BUILD}" media="print">
${page === 'home' || page === 'contact' ? `<script type="application/ld+json">${jsonLd(lang)}</script>` : ''}
<script type="module" src="${BASE}/assets/app.js?v=${BUILD}"></script>
${page === 'horse3d' ? `<link rel="stylesheet" href="${BASE}/assets/horse3d.css?v=${BUILD}"><link rel="modulepreload" href="${BASE}/assets/horse3d.js?v=${BUILD}"><link rel="preload" href="${BASE}/assets/models/horse.glb" as="fetch" crossorigin><script type="module" src="${BASE}/assets/horse3d.js?v=${BUILD}"></script>` : ''}
</head>
<body>
<a class="skip" href="#main">${esc(L.ui.skip)}</a>
<div class="progress" aria-hidden="true"><span></span></div>
<header class="site-header">
  <div class="wrap header-row">
    <a class="brand" href="${path(lang, 'home')}" aria-label="${esc(L.name)}">${icon('horseshoe', 'brand-mark')}<span class="brand-text">${brand(lang)}</span></a>
    <nav class="nav-desktop" aria-label="${esc(L.ui.menu)}"><ul>${navLinks('nav-link')}</ul></nav>
    <div class="header-tools">
      ${langSwitch}
      <button type="button" class="icon-btn" data-search-open aria-label="${esc(L.ui.search)}">${icon('search')}</button>
      <button type="button" class="icon-btn theme-btn" data-theme-toggle aria-label="${esc(L.ui.themeDark)}">${icon('moon', 'i-moon')}${icon('sun', 'i-sun')}</button>
      <a class="btn btn-primary btn-sm header-book" href="${waLink(L.pages.home.whatsappHello)}" target="_blank" rel="noopener">${icon('message')}<span>${esc(L.ui.book)}</span></a>
      <button type="button" class="icon-btn menu-btn" aria-expanded="false" aria-controls="mobile-menu" aria-label="${esc(L.ui.menu)}">${icon('menu', 'i-menu')}${icon('x', 'i-x')}</button>
    </div>
  </div>
</header>
<div class="mobile-menu" id="mobile-menu" hidden>
  <nav aria-label="${esc(L.ui.menu)}"><ul>${navLinks('mm-link')}</ul></nav>
  <div class="mm-foot">${langSwitch}${btn(waLink(L.pages.home.whatsappHello), L.ui.book, { ic: 'message', ext: true })}</div>
</div>
<main id="main" tabindex="-1">
${body}
</main>
<footer class="site-footer">
  <div class="wrap footer-grid">
    <div class="footer-brand"><a class="brand" href="${path(lang, 'home')}">${icon('horseshoe', 'brand-mark')}<span class="brand-text">${brand(lang)}</span></a>
      <p>${esc(L.about)}</p><p lang="${other}" dir="${langs[other].dir}">${esc(langs[other].about)}</p>
      <div class="social-row"><a class="icon-btn" href="${site.facebook}" target="_blank" rel="noopener" aria-label="Facebook">${icon('facebook')}</a><a class="icon-btn" href="${site.instagram}" target="_blank" rel="noopener" aria-label="Instagram">${icon('instagram')}</a></div></div>
    <div><h2 class="footer-h">${esc(L.ui.footerHours)}</h2>${hoursTable(L)}${hoursNote(L)}</div>
    <div><h2 class="footer-h">${esc(L.ui.footerContact)}</h2>
      <p><a href="${telLink}">${icon('phone')}${ltr(site.phoneDisplay)}</a></p>
      <p><a href="${waLink(L.pages.home.whatsappHello)}" target="_blank" rel="noopener">${icon('message')}<span>${esc(L.ui.whatsapp)}</span></a></p>
      <p><a href="${dirLink}" target="_blank" rel="noopener">${icon('navigation')}<span>${esc(L.placeFull)}</span></a></p></div>
    <div><h2 class="footer-h">${esc(L.ui.footerPages)}</h2><ul class="footer-links">${navLinks('')}<li><a href="${path(lang, 'privacy')}">${esc(L.ui.privacy)}</a></li></ul></div>
  </div>
  <div class="wrap footer-base"><p>© <span data-year>${new Date().getFullYear()}</span> ${esc(L.rights)}</p></div>
</footer>

<nav class="action-bar" aria-label="${esc(L.ui.contactQuick)}">
  <a href="${telLink}">${icon('phone')}<span>${esc(L.ui.call)}</span></a>
  <a href="${waLink(L.pages.home.whatsappHello)}" target="_blank" rel="noopener">${icon('message')}<span>${esc(L.ui.whatsapp)}</span></a>
  <a href="${dirLink}" target="_blank" rel="noopener">${icon('navigation')}<span>${esc(L.ui.directions)}</span></a>
</nav>
<div class="float-contact" aria-label="${esc(L.ui.contactQuick)}" role="group">
  <a class="fab fab-alt" href="${telLink}" aria-label="${esc(L.ui.call)} ${esc(site.phoneDisplay)}">${icon('phone')}</a>
  <a class="fab" href="${waLink(L.pages.home.whatsappHello)}" target="_blank" rel="noopener" aria-label="${esc(L.ui.whatsapp)}">${icon('message')}</a>
</div>
<button type="button" class="to-top" aria-label="${esc(L.ui.top)}" hidden>${icon('arrow-up')}</button>

<dialog class="search" id="search" aria-label="${esc(L.ui.searchLabel)}">
  <div class="search-box"><label class="search-field">${icon('search')}<span class="sr-only">${esc(L.ui.searchLabel)}</span><input type="search" placeholder="${esc(L.ui.searchPlaceholder)}" autocomplete="off" enterkeyhint="search"></label>
  <button type="button" class="icon-btn" data-search-close aria-label="${esc(L.ui.close)}">${icon('x')}</button></div>
  <ul class="search-results" aria-live="polite"></ul>
</dialog>
<div class="toast" role="status" aria-live="polite" hidden></div>
<div class="cookie" hidden><p>${esc(L.ui.cookie)} <a href="${path(lang, 'privacy')}">${esc(L.ui.cookieMore)}</a></p><button type="button" class="btn btn-gold btn-sm" data-cookie-ok>${esc(L.ui.cookieOk)}</button></div>
<script type="application/json" id="site-data">${JSON.stringify(cfg).replace(/</g, '\\u003c')}</script>
</body>
</html>
`;
}

// ---------- write ----------
const BUILD = Date.now().toString(36);
rmSync(OUT, { recursive: true, force: true });
cpSync(new URL('static/', root), OUT, { recursive: true });
const write = (rel, s) => { const u = new URL(rel, OUT); mkdirSync(new URL('./', u), { recursive: true }); writeFileSync(u, s); };

const urls = [];
for (const lang of Object.keys(langs)) {
  const L = langs[lang];
  searchIndex = [];
  for (const page of PAGES) {
    const P = L.pages[page];
    const ctx = { lang, page, L, P };
    const html = layout(lang, page, render[page](ctx), { title: P.title, description: P.description });
    write(`${lang}/${SLUG[page] ? SLUG[page] + '/' : ''}index.html`, html);
    if (lang === 'fr') urls.push(page);
  }
  // facts that live outside sections: prices and hours
  searchIndex.push({ url: path(lang, 'contact') + '#horaires', page: L.nav.contact, title: L.ui.footerHours, text: DAY_ORDER.map((d) => `${L.ui.days[d]} ${strip(fmtRanges(L, site.hours[d]))}`).join(' · ') });
  write(`${lang}/search.json`, JSON.stringify(searchIndex));
}

// root: send visitors to their saved or browser language
write('index.html', `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(langs.fr.pages.home.title)}</title><meta name="description" content="${esc(langs.fr.pages.home.description)}">
<link rel="canonical" href="${abs('fr', 'home')}"><link rel="alternate" hreflang="fr" href="${abs('fr', 'home')}"><link rel="alternate" hreflang="ar" href="${abs('ar', 'home')}"><link rel="alternate" hreflang="x-default" href="${SITE}/">
<meta property="og:title" content="${esc(langs.fr.pages.home.title)}"><meta property="og:description" content="${esc(langs.fr.pages.home.description)}"><meta property="og:image" content="${SITE}/og.jpg"><meta property="og:url" content="${SITE}/">
<link rel="icon" href="${BASE}/favicon.svg" type="image/svg+xml">
<script>var l=null;try{l=localStorage.getItem('lang')}catch(e){}if(l!=='fr'&&l!=='ar')l=/^ar/i.test(navigator.language||'')?'ar':'fr';location.replace('${BASE}/'+l+'/');</script>
<style>body{font:18px/1.6 system-ui,sans-serif;background:#0E1F40;color:#fff;display:grid;place-content:center;min-height:100vh;margin:0;text-align:center}a{color:#E3C784;display:inline-block;padding:12px 20px}</style></head>
<body><p><a href="${BASE}/fr/">Français</a> · <a href="${BASE}/ar/" lang="ar">العربية</a></p></body></html>`);

// 404 in both languages
{
  const fr = langs.fr.pages.notFound, ar = langs.ar.pages.notFound;
  const body = `<section class="nf"><div class="wrap narrow">${icon('horseshoe', 'nf-mark')}
  <h1>${esc(fr.h1)}</h1><p>${esc(fr.text)}</p><div class="btn-row">${btn(path('fr', 'home'), fr.back, { ic: 'arrow' })}</div>
  <div lang="ar" dir="rtl" class="nf-ar"><h2>${esc(ar.h1)}</h2><p>${esc(ar.text)}</p><div class="btn-row">${btn(path('ar', 'home'), ar.back, { ic: 'arrow' })}</div></div>
  </div></section>`;
  write('404.html', layout('fr', 'home', body, { title: fr.title, description: fr.text, noindex: true }).replace(/try\{localStorage\.setItem\('lang','fr'\)\}catch\(e\)\{\}/, '').replace('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces', '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=El+Messiri:wght@600&family=Tajawal:wght@400&display=swap"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces'));
}

write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.flatMap((p) => ['fr', 'ar'].map((l) => `<url><loc>${abs(l, p)}</loc><xhtml:link rel="alternate" hreflang="fr" href="${abs('fr', p)}"/><xhtml:link rel="alternate" hreflang="ar" href="${abs('ar', p)}"/></url>`)).join('\n')}
</urlset>
`);
write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
write('.nojekyll', '');
console.log(`Built ${urls.length * 2} pages into dist/`);
