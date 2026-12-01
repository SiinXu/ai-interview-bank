// Static site generator: data/*.json + web/* -> site/ (rebuildable output; deployed to GitHub Pages)
import fs from 'node:fs';
import path from 'node:path';
const ROOT = new URL('..', import.meta.url).pathname;
const OUT = ROOT + 'site';
const BASE = (process.env.BASE_PATH || '').replace(/\/$/, '');          // '' for custom domain, '/ai-interview-bank' for github.io preview
const ORIGIN = (process.env.SITE_ORIGIN || 'https://interview.incidental.site').replace(/\/$/, '');
const J = f => JSON.parse(fs.readFileSync(ROOT + 'data/' + f, 'utf8'));
const { questions } = J('questions.json'); const meta = J('meta.json'); const status = fs.existsSync(ROOT + 'data/status.json') ? J('status.json') : { lastRun: meta.lastChange, sources: {} }; const sources = J('sources.json'); const I18N = J('i18n.json');
const LOCALES = [
  ['zh-cn', '简体中文', 'zh-Hans'], ['zh-tw', '繁體中文', 'zh-Hant'], ['en', 'English', 'en'], ['ja', '日本語', 'ja'], ['ko', '한국어', 'ko'],
  ['ms', 'Bahasa Melayu', 'ms'], ['vi', 'Tiếng Việt', 'vi'], ['fr', 'Français', 'fr'], ['es', 'Español', 'es'], ['de', 'Deutsch', 'de']];
const ZH = new Set(['zh-cn', 'zh-tw']);
const HAN = /[\u3400-\u9fff\uf900-\ufaff]/;
const TYPES = ['product_sense', 'llm_sysdesign', 'ml_fundamentals', 'coding', 'behavioral', 'case_metrics', 'prompt_eval'];
const ROLES = ['ai-pm', 'ai-engineer', 'ml-engineer', 'data-science'];
const DIFFS = ['easy', 'medium', 'hard'];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pre = loc => loc === 'zh-cn' ? '' : '/' + loc;
const href = (loc, p = '') => `${BASE}${pre(loc)}/${p}`;
const abs = (loc, p = '') => `${ORIGIN}${pre(loc)}/${p}`;
const SRC = Object.fromEntries(sources.map(s => [s.id, s]));
const OFF = new Set(sources.filter(s => s.enabled === false).map(s => s.id));
for (let i = questions.length - 1; i >= 0; i--) if (OFF.has(questions[i].source)) questions.splice(i, 1);
for (let i = sources.length - 1; i >= 0; i--) if (OFF.has(sources[i].id)) sources.splice(i, 1);
const fmtDate = (d, loc) => d ? new Intl.DateTimeFormat(LOCALES.find(l => l[0] === loc)[2], { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(d)) : '—';
const fmtTime = (d, loc) => new Intl.DateTimeFormat(LOCALES.find(l => l[0] === loc)[2], { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York' }).format(new Date(d)) + ' ET';
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
fs.rmSync(OUT, { recursive: true, force: true });
const write = (p, s) => { fs.mkdirSync(path.dirname(OUT + p), { recursive: true }); fs.writeFileSync(OUT + p, s); };
// assets
for (const f of fs.readdirSync(ROOT + 'web', { recursive: true })) { const src = ROOT + 'web/' + f; if (fs.statSync(src).isFile()) { fs.mkdirSync(path.dirname(OUT + '/assets/' + f), { recursive: true }); fs.copyFileSync(src, OUT + '/assets/' + f); } }
const ver = Date.now().toString(36);
// companies
const coName = {}; const coCount = {};
for (const q of questions) { if (HAN.test(q.stem)) q.lang = 'zh'; for (const c of q.companies) { coName[c.id] = c.name; } }
const ICON = {
  product_sense: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
  llm_sysdesign: '<rect x="3" y="3" width="7" height="6" rx="1.5"/><rect x="14" y="3" width="7" height="6" rx="1.5"/><rect x="8.5" y="15" width="7" height="6" rx="1.5"/><path d="M6.5 9v2.5h11V9M12 11.5V15"/>',
  ml_fundamentals: '<path d="M18 5H7l6 7-6 7h11"/>',
  coding: '<path d="M8 6 3 12l5 6M16 6l5 6-5 6M14 4l-4 16"/>',
  behavioral: '<path d="M4 5h16v10H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
  case_metrics: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
  prompt_eval: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2.2"/><circle cx="10" cy="17" r="2.2"/>'
};
const icon = (t, cls = 'ico') => `<span class="${cls} t-${t}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[t]}</svg></span>`;
const ART = (t, sample) => `<div class="deck" aria-hidden="true"><div class="ic ic3"></div><div class="ic ic2"></div><div class="ic ic1"><span class="mono ic-k">${esc(t['type_llm_sysdesign'])}</span><span class="ic-q hand">${esc(sample)}</span><span class="ic-hl"></span></div></div>`;
function shell(loc, { title, desc, path: p, body, alt = true, noindex = false, ld = null }) {
  const t = I18N[loc].ui; const lc = LOCALES.find(l => l[0] === loc);
  // Question pages are only built for locales that list the question (non-zh
  // locales omit Chinese-language stems so those pages stay free of Han). The
  // language switcher must not point at /{loc}/q/{id}/ pages that were never
  // generated — crawlers followed those links for ~4,200 404s in a day.
  const qId = (p.match(/^q\/([0-9a-f]{10})\/?$/) || [])[1];
  const qRec = qId ? questions.find(x => x.id === qId) : null;
  const locHasQ = l => qRec && (ZH.has(l) || qRec.lang !== 'zh');
  const dest = l => (qId && !locHasQ(l)) ? href(l) : href(l, p);
  const alts = alt ? LOCALES.map(([l, , h]) => `<link rel="alternate" hreflang="${h}" href="${qId && !locHasQ(l) ? abs(l) : abs(l, p)}">`).join('') + `<link rel="alternate" hreflang="x-default" href="${qId && !locHasQ('zh-cn') ? abs('zh-cn') : abs('zh-cn', p)}">` : '';
  const langMenu = LOCALES.map(([l, name, h]) => `<li><a lang="${h}" hreflang="${h}" href="${dest(l)}" data-lang="${l}"${l === loc ? ' aria-current="true"' : ''}>${name}</a></li>`).join('');
  return `<!doctype html><html lang="${lc[2]}" data-loc="${loc}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">${noindex ? '<meta name="robots" content="noindex">' : ''}
<link rel="canonical" href="${abs(loc, p)}">${alts}
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website"><meta property="og:url" content="${abs(loc, p)}">
<meta name="theme-color" content="#F6F4EE" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#1A1917" media="(prefers-color-scheme: dark)">
<link rel="icon" href="${BASE}/assets/favicon.svg" type="image/svg+xml">
<link rel="preload" href="${BASE}/assets/fonts/caveat.woff2" as="font" type="font/woff2" crossorigin>${p === '' ? `<link rel="preload" as="image" href="${BASE}/assets/img/hero-1152.webp" type="image/webp">` : ''}
<link rel="stylesheet" href="${BASE}/assets/app.css?v=${ver}">
<script>(function(){try{var t=localStorage.getItem('ib_theme');if(t)document.documentElement.dataset.theme=t;}catch(e){}})();</script>
${ld ? `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>` : ''}
</head><body>
<a class="skip" href="#main">${esc(t.skip)}</a>
<header class="top"><div class="wrap top-in">
<a class="brand" href="${href(loc)}"><span class="mark" aria-hidden="true">Q</span><span>${esc(t.site)}</span></a>
<nav class="nav" aria-label="${esc(t.home)}"><a href="${href(loc)}">${esc(t.home)}</a><a href="${href(loc, 'practice/')}">${esc(t.practice)}</a><a href="${href(loc, 'company/')}">${esc(t.companies)}</a><a href="${href(loc, 'sources/')}">${esc(t.sources)}</a></nav>
<div class="tools">
<details class="lang"><summary aria-label="${esc(t.lang)}"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/></svg><span>${esc(lc[1])}</span></summary><ul>${langMenu}</ul></details>
<button class="theme" type="button" aria-label="${esc(t.theme)}" data-l="${esc(t.light)}" data-d="${esc(t.dark)}"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg></button>
</div></div></header>
<main id="main" class="wrap">${body}</main>
<footer class="foot"><div class="wrap foot-in">
<p>${esc(t.aboutText)}</p>
<p class="mono" id="upd" data-run="${status.lastRun}" data-change="${meta.lastChange}">${esc(t.checked)} <time datetime="${status.lastRun}">${esc(fmtTime(status.lastRun, loc))}</time> · ${esc(t.updated)} <time datetime="${meta.lastChange}">${esc(fmtTime(meta.lastChange, loc))}</time></p>
<p><a href="${href(loc, 'sources/')}">${esc(t.sources)}</a> · <a href="https://github.com/SiinXu/ai-interview-bank">GitHub</a> · © Incidental AI</p>
</div></footer>
<script>window.IB=${JSON.stringify({ loc, base: BASE, pre: pre(loc), data: `${BASE}${pre(loc)}/data.json?v=${ver}` })};</script>
<script async src="https://stats.incidental.site/events.js" data-site="interview"></script>
<script src="${BASE}/assets/app.js?v=${ver}" defer></script>
</body></html>`;
}
function qFor(loc) {
  const L = I18N[loc]; const zh = ZH.has(loc);
  return questions.filter(q => zh || q.lang !== 'zh').map(q => {
    const cos = q.companies.filter(c => zh || !HAN.test(c.name)).map(c => c.id);
    const tr = L.stem?.[q.id] || null;
    return { id: q.id, s: q.stem, st: tr && tr !== q.stem ? tr : null, l: q.lang, u: q.url, src: q.source, d: q.date, dk: q.dateKind || 'file', c: cos.length ? cos : ['unattributed'], r: q.roles, t: q.type, df: q.difficulty, dff: q.difficultyFrom, a: L.cu?.[q.id] || null, also: q.alsoIn || [] };
  });
}
const card = (loc, q) => {
  const t = I18N[loc].ui; const lc = LOCALES.find(l => l[0] === loc);
  const main = q.st || q.s; const co = q.c.map(c => c === 'unattributed' ? t.unattributed : coName[c]).slice(0, 3).join(' · ');
  return `<article class="card t-${q.t}" data-id="${q.id}"><div class="meta mono"><span class="tl">${icon(q.t)}${esc(t['type_' + q.t])}</span><span class="dot d-${q.df}">${esc(t['diff_' + q.df])}</span></div>
<h3><a class="stretch" href="${href(loc, 'q/' + q.id + '/')}" data-q="${q.id}"${!q.st && q.l !== lc[2].slice(0, 2) ? ` lang="${q.l}"` : ''}>${esc(main)}</a></h3>
${q.st ? `<p class="orig" lang="${q.l}">${esc(q.s)}</p>` : ''}
<div class="foot-c mono"><span>${esc(co)}</span><span>${esc(SRC[q.src].name)}${q.a ? ' · <b class="ours">✎</b>' : ''}</span></div></article>`;
};
function detail(loc, q, L) {
  const t = L.ui; const s = SRC[q.src]; const zh = ZH.has(loc);
  const ap = q.a ? `<h2>${esc(t.approach)}</h2><ol class="ap">${q.a.map(x => `<li>${esc(x)}</li>`).join('')}</ol><p class="note">${esc(t.approachOurs)}</p>`
    : `<h2>${esc(t.framework)}</h2><ol class="ap">${L.fw[q.t].map(x => `<li>${esc(x)}</li>`).join('')}</ol><p class="note">${esc(t.frameworkNote)} ${esc(t.approachOurs)}</p>`;
  const co = q.c.map(c => c === 'unattributed' ? `<a class="chip" href="${href(loc, 'company/unattributed/')}">${esc(t.unattributed)}</a>` : `<a class="chip" href="${href(loc, 'company/' + c + '/')}">${esc(coName[c])}</a>`).join('');
  return `<div class="q-meta mono"><span>${esc(t['type_' + q.t])}</span><span class="dot d-${q.df}">${esc(t['diff_' + q.df])}</span><span class="dim">${esc(q.dff === 'source' ? t.srcDiff : t.estDiff)}</span></div>
<h1 class="q-title hand"${q.st ? '' : ` lang="${q.l}"`}>${esc(q.st || q.s)}</h1>
${q.st ? `<p class="orig"><span class="mono dim">${esc(t.originalWording)}</span> <span lang="${q.l}">${esc(q.s)}</span></p>` : ''}
<div class="chips">${co}${q.r.map(r => `<span class="chip ghost">${esc(t['role_' + r])}</span>`).join('')}</div>
${ap}
<dl class="src"><div><dt>${esc(t.source)}</dt><dd><a href="${esc(q.u)}" rel="noopener" target="_blank" class="ext">${esc(s.name)} ↗</a> <span class="dim">· ${esc(s.author_en && !zh ? s.author_en : s.author)}</span></dd></div>
<div><dt>${esc(q.dk === 'last_asked' ? t.lastAsked : t.sourceDate)}</dt><dd>${esc(fmtDate(q.d, loc))}</dd></div>
<div><dt>${esc(t.license)}</dt><dd>${esc(zh ? s.license : s.license_en)}</dd></div>
${q.also.length ? `<div><dt>${esc(t.alsoIn)}</dt><dd>${q.also.map(u => `<a href="${esc(u)}" rel="noopener" target="_blank">${esc(new URL(u).hostname + new URL(u).pathname.split('/').slice(0, 3).join('/'))}</a>`).join('<br>')}</dd></div>` : ''}</dl>`;
}
const filtersHtml = (loc, data, fixedCo) => {
  const t = I18N[loc].ui;
  const cos = {}; for (const q of data) for (const c of q.c) cos[c] = (cos[c] || 0) + 1;
  const coOpts = Object.entries(cos).sort((a, b) => b[1] - a[1]).map(([c, n]) => `<option value="${c}">${esc(c === 'unattributed' ? t.unattributed : coName[c])} (${n})</option>`).join('');
  const chips = (k, arr) => `<fieldset class="fs"><legend>${esc(t[k])}</legend><div class="chips">${arr.map(v => `<label class="chip-in"><input type="checkbox" name="${k}" value="${v}"><span>${esc(t[(k === 'type' ? 'type_' : k === 'role' ? 'role_' : 'diff_') + v])}</span></label>`).join('')}</div></fieldset>`;
  return `<form class="filters" role="search" onsubmit="return false">
<label class="searchbox"><span class="sr">${esc(t.search)}</span><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" name="q" placeholder="${esc(t.searchPh)}" autocomplete="off"></label>
${fixedCo ? `<input type="hidden" name="company" value="${fixedCo}">` : `<label class="sel"><span>${esc(t.company)}</span><select name="company"><option value="">${esc(t.all)}</option>${coOpts}</select></label>`}
${chips('role', ROLES)}${chips('type', TYPES)}${chips('difficulty', DIFFS)}
<label class="chip-in solo"><input type="checkbox" name="ours" value="1"><span>✎ ${esc(t.withApproachOnly)}</span></label>
<button type="reset" class="linkbtn">${esc(t.clear)}</button></form>`;
};
const modalHtml = loc => { const t = I18N[loc].ui; return `<div class="modal" id="modal" hidden><div class="backdrop" data-close></div><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="m-title" tabindex="-1"><div class="sheet-bar"><a class="mono fullpage" href="#">${esc(t.fullPage)} →</a><span class="grow"></span><button type="button" class="copy mono" data-ok="${esc(t.copied)}">${esc(t.copyLink)}</button><button type="button" class="x" data-close aria-label="${esc(t.close)}">✕</button></div><div class="sheet-body" id="m-body"></div></div></div>`; };
const sitemap = [];
let pages = 0;
for (const [loc] of LOCALES) {
  const L = I18N[loc]; const t = L.ui; const data = qFor(loc);
  const byCo = {}; for (const q of data) for (const c of q.c) (byCo[c] ||= []).push(q);
  // data.json for client
  write(`${pre(loc)}/data.json`, JSON.stringify({ q: data, co: Object.fromEntries(Object.keys(byCo).map(c => [c, c === 'unattributed' ? t.unattributed : coName[c]])), src: Object.fromEntries(sources.map(s => [s.id, { n: s.name, a: ZH.has(loc) ? s.author : (s.author_en || s.author), l: ZH.has(loc) ? s.license : s.license_en }])), fw: L.fw, ui: t, ic: Object.fromEntries(TYPES.map(ty => [ty, icon(ty)])) }));
  const hiddenZh = ZH.has(loc) ? 0 : questions.filter(q => q.lang === 'zh').length;
  const nAp = data.filter(q => q.a).length; const nCo = Object.keys(byCo).length - 1;
  const hero = `<section class="hero"><picture class="hero-bg" aria-hidden="true"><source type="image/webp" srcset="${BASE}/assets/img/hero-900.webp 900w, ${BASE}/assets/img/hero-1152.webp 1152w" sizes="(max-width: 860px) 100vw, 1180px"><img src="${BASE}/assets/img/hero-1152.webp" alt="" width="1152" height="864" fetchpriority="high"></picture>
<div class="hero-tx"><p class="kicker mono">Incidental AI · ${esc(t.updated)} <time class="rel" datetime="${meta.lastChange}">${esc(fmtTime(meta.lastChange, loc))}</time></p>
<h1 class="display hand"><mark>${esc(t.site)}</mark></h1><p class="lede">${esc(t.tagline)}</p>
<p class="cta"><a class="btn" href="${href(loc, 'practice/')}">${esc(t.startPractice)} →</a><a class="btn soft" href="#all">${esc(t.browse)}</a></p></div>
<div class="hero-card" aria-hidden="true"><span class="mono ic-k">${icon('llm_sysdesign')} ${esc(t['type_llm_sysdesign'])}</span><span class="ic-q hand">${esc(L.stem?.['c85bc2d695'] || 'Design an LLM inference batching system')}</span><span class="mono dim">Anthropic · Nebius</span></div></section>
<section class="stats" aria-label="${esc(t.sources)}">
<div class="stat s1"><b class="num" data-n="${data.length}">${data.length}</b><span>${esc(t.st_q)}</span></div>
<div class="stat s2"><b class="num" data-n="${nCo}">${nCo}</b><span>${esc(t.st_co)}</span></div>
<div class="stat s3"><b class="num" data-n="${nAp}">${nAp}</b><span>${esc(t.st_ap)}</span></div>
<div class="stat s4"><b class="num" data-n="${sources.length}">${sources.length}</b><span>${esc(t.st_src)}</span></div></section>`;
  const feat = data.filter(q => q.a).sort((a, b) => (b.c[0] !== 'unattributed') - (a.c[0] !== 'unattributed') || String(b.d).localeCompare(String(a.d)));
  const bento = `<section class="sec reveal"><div class="sec-h"><h2 class="hand">${esc(t.featured)}</h2><a class="more-link" href="?ours=1#all">${esc(t.seeAll)} →</a></div><p class="sec-sub">${esc(t.featuredSub)}</p>
<div class="bento">${feat.slice(0, 7).map((q, i) => { const co = q.c.map(c => c === 'unattributed' ? t.unattributed : coName[c]).slice(0, 3).join(' · ');
    return `<article class="card bcard b${i} t-${q.t}" data-id="${q.id}"><div class="meta mono"><span class="tl">${icon(q.t)}${esc(t['type_' + q.t])}</span><span class="dot d-${q.df}">${esc(t['diff_' + q.df])}</span></div>
<h3 class="${i === 0 ? 'hand big' : ''}"><a class="stretch" href="${href(loc, 'q/' + q.id + '/')}" data-q="${q.id}"${q.st ? '' : ` lang="${q.l}"`}>${esc(q.st || q.s)}</a></h3>
${i < 3 ? `<ol class="peek">${q.a.slice(0, i === 0 ? 3 : 1).map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
<div class="foot-c mono"><span>${esc(co)}</span><span>${esc(SRC[q.src].name)} · <b class="ours">✎</b></span></div></article>`; }).join('')}</div></section>`;
  const tc = {}; for (const q of data) tc[q.t] = (tc[q.t] || 0) + 1;
  const types = `<section class="sec reveal"><div class="sec-h"><h2 class="hand">${esc(t.byType)}</h2></div><div class="types">${TYPES.map(ty => `<a class="tile t-${ty}" href="?type=${ty}#all">${icon(ty, 'ico lg')}<span class="tile-n">${esc(t['type_' + ty])}</span><span class="mono tile-c">${tc[ty] || 0}</span></a>`).join('')}</div></section>`;
  const topCo = Object.entries(byCo).filter(([c]) => c !== 'unattributed').sort((a, b) => b[1].length - a[1].length).slice(0, 12);
  const cos = `<section class="sec reveal"><div class="sec-h"><h2 class="hand">${esc(t.topCos)}</h2><a class="more-link" href="${href(loc, 'company/')}">${esc(t.seeAll)} →</a></div><div class="cos">${topCo.map(([c, arr], i) => `<a class="cotile c${i % 6}" href="${href(loc, 'company/' + c + '/')}"><span class="mono-g hand" aria-hidden="true">${esc(coName[c].slice(0, 1))}</span><span class="co-n">${esc(coName[c])}</span><span class="mono co-c">${arr.length}</span></a>`).join('')}</div></section>`;
  const list = (arr, fixedCo) => `${filtersHtml(loc, data, fixedCo)}<p class="count mono" aria-live="polite" data-tpl="${esc(t.results)}">${esc(fill(t.results, { n: arr.length }))}</p>
<div class="grid" id="grid">${arr.slice(0, 24).map(q => card(loc, q)).join('')}</div><p class="empty" hidden>${esc(t.noResults)}</p><p class="more-w"><button class="btn ghost more" type="button" ${arr.length <= 24 ? 'hidden' : ''}>${esc(t.loadMore)}</button></p>
${hiddenZh ? `<p class="note">${esc(fill(t.hiddenZh, { n: hiddenZh }))}</p>` : ''}${modalHtml(loc)}`;
  const ld = { '@context': 'https://schema.org', '@type': 'WebSite', name: t.site, url: abs(loc), inLanguage: LOCALES.find(l => l[0] === loc)[2], publisher: { '@type': 'Organization', name: 'Incidental AI' } };
  write(`${pre(loc)}/index.html`, shell(loc, { title: `${t.site} · Incidental AI`, desc: t.tagline, path: '', body: hero + bento + types + cos + `<section class="list sec" id="all" data-view="list"><div class="sec-h"><h2 class="hand">${esc(t.allQ)}</h2></div>${list(data)}</section>`, ld })); sitemap.push(abs(loc)); pages++;
  // practice
  write(`${pre(loc)}/practice/index.html`, shell(loc, { title: `${t.practice} · ${t.site}`, desc: t.practiceIntro, path: 'practice/', body: `<section class="page-head"><h1 class="display sm hand">${esc(t.practice)}</h1><p class="lede">${esc(t.practiceIntro)}</p></section><section class="practice" data-view="practice">${filtersHtml(loc, data)}<p class="count mono" aria-live="polite" data-tpl="${esc(t.results)}"></p><div class="pcard" id="pcard"><noscript>${esc(t.noResults)}</noscript></div><div class="pbtns"><button type="button" class="btn ghost reveal">${esc(t.reveal)}</button><button type="button" class="btn next">${esc(t.next)} →</button></div></section>` })); sitemap.push(abs(loc, 'practice/')); pages++;
  // companies
  const coList = Object.entries(byCo).sort((a, b) => (a[0] === 'unattributed') - (b[0] === 'unattributed') || b[1].length - a[1].length);
  write(`${pre(loc)}/company/index.html`, shell(loc, { title: `${t.companies} · ${t.site}`, desc: t.companiesIntro, path: 'company/', body: `<section class="page-head"><h1 class="display sm hand">${esc(t.companies)}</h1><p class="lede">${esc(t.companiesIntro)}</p></section><ul class="co-grid">${coList.map(([c, arr]) => `<li class="co"><a class="stretch" href="${href(loc, 'company/' + c + '/')}"><span class="co-n">${esc(c === 'unattributed' ? t.unattributed : coName[c])}</span><span class="mono co-c">${arr.length}</span></a></li>`).join('')}</ul>` })); sitemap.push(abs(loc, 'company/')); pages++;
  for (const [c, arr] of coList) {
    const name = c === 'unattributed' ? t.unattributed : coName[c];
    write(`${pre(loc)}/company/${c}/index.html`, shell(loc, { title: `${fill(t.questionsAt, { c: name })} · ${t.site}`, desc: `${fill(t.questionsAt, { c: name })} — ${fill(t.results, { n: arr.length })}`, path: `company/${c}/`, body: `<section class="page-head"><p class="kicker mono"><a href="${href(loc, 'company/')}">← ${esc(t.companies)}</a></p><h1 class="display sm hand">${esc(fill(t.questionsAt, { c: name }))}</h1></section><section class="list" data-view="list" data-company="${c}">${list(arr, c)}</section>` }));
    sitemap.push(abs(loc, `company/${c}/`)); pages++;
  }
  // question pages
  for (const q of data) {
    const desc = (q.a || L.fw[q.t]).join(' ').slice(0, 155);
    write(`${pre(loc)}/q/${q.id}/index.html`, shell(loc, { title: `${q.st || q.s} · ${t.site}`, desc, path: `q/${q.id}/`, body: `<article class="qpage"><p class="kicker mono"><a href="${href(loc)}">← ${esc(t.back)}</a></p>${detail(loc, q, L)}</article>`, alt: false, ld: { '@context': 'https://schema.org', '@type': 'Question', name: q.s, inLanguage: q.l, url: abs(loc, `q/${q.id}/`) } }));
    pages++; if (q.a || loc === 'zh-cn') sitemap.push(abs(loc, `q/${q.id}/`));
  }
  // sources
  const rows = sources.map(s => { const m = status.sources[s.id] || { ok: true, count: meta.counts?.[s.id] }; const shown = ZH.has(loc) || s.lang !== 'zh'; return `<tr><td><a href="${esc(s.url)}" rel="noopener" target="_blank">${esc(s.name)} ↗</a><br><span class="dim">${esc(ZH.has(loc) ? s.author : (s.author_en || s.author))}</span></td><td>${esc(ZH.has(loc) ? s.license : s.license_en)}</td><td class="mono">${shown ? m.count ?? 0 : '—'}</td><td>${m.ok ? esc(t.ok) : `<b class="warn">${esc(t.stale)}</b>`}<br><span class="dim mono">${m.lastGood ? esc(fmtTime(m.lastGood, loc)) : ''}</span></td></tr>`; }).join('');
  write(`${pre(loc)}/sources/index.html`, shell(loc, { title: `${t.sources} · ${t.site}`, desc: t.sourcesIntro, path: 'sources/', body: `<section class="page-head"><h1 class="display sm hand">${esc(t.sources)}</h1><p class="lede">${esc(t.sourcesIntro)}</p></section><div class="table-w"><table class="srct"><thead><tr><th>${esc(t.source)}</th><th>${esc(t.license)}</th><th>${esc(t.count)}</th><th>${esc(t.status)}</th></tr></thead><tbody>${rows}</tbody></table></div><p class="note">${esc(t.aboutText)}</p>` })); sitemap.push(abs(loc, 'sources/')); pages++;
}
// 404, robots, sitemap, llms
write('/404.html', shell('zh-cn', { title: I18N['zh-cn'].ui.notFound, desc: I18N['zh-cn'].ui.notFoundText, path: '', alt: false, noindex: true, body: `<section class="page-head"><h1 class="display sm hand">404</h1><p class="lede">${esc(I18N['zh-cn'].ui.notFoundText)}</p><p><a class="btn" href="${href('zh-cn')}">${esc(I18N['zh-cn'].ui.home)}</a></p></section>` }));
const AIBOTS = ['GPTBot', 'ChatGPT-User', 'OAI-SearchBot', 'CCBot', 'ClaudeBot', 'Claude-Web', 'anthropic-ai', 'Bytespider', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended', 'Meta-ExternalAgent', 'FacebookBot', 'Amazonbot', 'cohere-ai', 'Diffbot', 'ImagesiftBot', 'Omgilibot', 'Timpibot', 'YouBot'];
const dataPaths = LOCALES.flatMap(([l]) => [`${BASE}${pre(l)}/data.json`]);
write('/robots.txt', AIBOTS.map(b => `User-agent: ${b}\nDisallow: /\n`).join('\n') + `\nUser-agent: *\nAllow: /\n${dataPaths.map(p => 'Disallow: ' + p).join('\n')}\nDisallow: ${BASE}/status.json\nDisallow: ${BASE}/live/\n\nSitemap: ${ORIGIN}/sitemap.xml\n`);
write('/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${sitemap.map(u => `<url><loc>${u}</loc></url>`).join('')}</urlset>`);
write('/llms.txt', `# AI Interview Bank (Incidental AI)\n\n> Publicly reported AI PM and AI engineer interview questions. Each question links to its public source (name, date, licence). Answer approaches are original, written by Incidental AI. Data syncs daily.\n\n- Sources and licences: ${ORIGIN}/en/sources/\n- Companies: ${ORIGIN}/en/company/\n- Practice: ${ORIGIN}/en/practice/\n`);
write('/.nojekyll', '');
write('/status.json', JSON.stringify(status));
if (process.env.CNAME) write('/CNAME', process.env.CNAME + '\n');
console.log('pages', pages, 'questions', questions.length, 'base', BASE || '/');
