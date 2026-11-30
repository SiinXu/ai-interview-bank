(() => {
  const IB = window.IB, d = document, H = d.documentElement;
  const track = (name, props) => { (window.__ibEvents ||= []).push([name, props, Date.now()]); try { window.ievt && window.ievt(name, props || {}); } catch (e) {} }; // incidental-stats (site=interview)
  // theme
  const tb = d.querySelector('.theme');
  tb && tb.addEventListener('click', () => {
    const cur = H.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    const nx = cur === 'dark' ? 'light' : 'dark'; H.dataset.theme = nx; try { localStorage.setItem('ib_theme', nx); } catch (e) {}
    track('theme_switch', { to: nx });
  });
  // language memory
  d.querySelectorAll('.lang a[data-lang]').forEach(a => a.addEventListener('click', () => { try { localStorage.setItem('ib_lang', a.dataset.lang); } catch (e) {} }));
  try { const saved = localStorage.getItem('ib_lang'); if (IB.loc === 'zh-cn' && saved && saved !== 'zh-cn' && location.pathname.replace(/\/$/, '') === IB.base && !location.search) location.replace(`${IB.base}/${saved}/`); } catch (e) {}
  d.addEventListener('click', e => { const det = d.querySelector('.lang[open]'); if (det && !det.contains(e.target)) det.removeAttribute('open'); });
  // relative update time (real fetch time)
  const upd = d.getElementById('upd');
  const rel = iso => { const s = (new Date(iso) - Date.now()) / 1000; const rtf = new Intl.RelativeTimeFormat(H.lang, { numeric: 'auto' }); const a = Math.abs(s);
    return a < 3600 ? rtf.format(Math.round(s / 60), 'minute') : a < 86400 ? rtf.format(Math.round(s / 3600), 'hour') : rtf.format(Math.round(s / 86400), 'day'); };
  // status.json is written by the Cloudflare Worker cron (real run time); the static build value is only a fallback.
  const abs = iso => new Intl.DateTimeFormat(H.lang, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York' }).format(new Date(iso)) + ' ET';
  const paintUpd = st => { const t = upd ? [...upd.querySelectorAll('time')] : [];
    if (st && st.lastRun) { if (t[0]) t[0].dateTime = st.lastRun; if (t[1] && st.lastChange) t[1].dateTime = st.lastChange; if (st.lastChange) d.querySelectorAll('time.rel').forEach(x => x.dateTime = st.lastChange); }
    [...t, ...d.querySelectorAll('time.rel')].forEach(x => { if (isNaN(new Date(x.dateTime))) return; x.title = abs(x.dateTime); x.textContent = rel(x.dateTime); }); };
  fetch(`${IB.base}/status.json?t=${Date.now()}`).then(r => r.ok ? r.json() : null).then(paintUpd).catch(() => paintUpd());
  const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const io = 'IntersectionObserver' in window && !rm ? new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target);
    en.target.querySelectorAll('.num[data-n]').forEach(n => { const N = +n.dataset.n, t0 = performance.now(); const step = t => { const k = Math.min(1, (t - t0) / 900); n.textContent = Math.round(N * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }); } }), { rootMargin: '0px 0px -8% 0px' }) : null;
  d.querySelectorAll('.reveal, .stats').forEach(el => io ? io.observe(el) : el.classList.add('in'));
  const view = d.querySelector('[data-view]'); if (!view) return;
  let DATA = null;
  const ZH = /^zh/.test(IB.loc), HAN = /[\u3400-\u9fff\uf900-\ufaff]/;
  // Static per-locale data (UI strings, curated translations/approaches) + live questions written hourly by the Cloudflare Worker cron.
  const live = fetch(`${IB.base}/live/questions.json`, { credentials: 'same-origin' }).then(r => r.ok ? r.json() : null).catch(() => null);
  const merge = (j, lv) => {
    if (!lv || !Array.isArray(lv.questions) || !lv.questions.length) return j;
    const byId = new Map(j.q.map(x => [x.id, x]));
    j.q = lv.questions.filter(q => j.src[q.source] && (ZH || q.lang !== 'zh')).map(q => {
      const o = byId.get(q.id); const cs = (q.companies || []).filter(c => ZH || !HAN.test(c.name));
      for (const c of cs) if (!j.co[c.id]) j.co[c.id] = c.name;
      return { id: q.id, s: q.stem, st: o?.st || null, l: q.lang, u: q.url, src: q.source, d: q.date, dk: q.dateKind || 'file', c: cs.length ? cs.map(c => c.id) : ['unattributed'], r: q.roles, t: q.type, df: q.difficulty, dff: q.difficultyFrom, a: o?.a || null, also: q.alsoIn || [] };
    });
    return j;
  };
  const load = () => DATA ? Promise.resolve(DATA) : Promise.all([fetch(IB.data).then(r => r.json()), live]).then(([j, lv]) => (DATA = merge(j, lv)));
  const fmtD = s => s ? new Intl.DateTimeFormat(H.lang, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(s)) : '—';
  const coHref = c => `${IB.base}${IB.pre}/company/${c}/`;
  const detail = x => { const t = DATA.ui, s = DATA.src[x.src];
    const ap = x.a ? `<h2>${esc(t.approach)}</h2><ol class="ap">${x.a.map(v => `<li>${esc(v)}</li>`).join('')}</ol><p class="note">${esc(t.approachOurs)}</p>`
      : `<h2>${esc(t.framework)}</h2><ol class="ap">${DATA.fw[x.t].map(v => `<li>${esc(v)}</li>`).join('')}</ol><p class="note">${esc(t.frameworkNote)} ${esc(t.approachOurs)}</p>`;
    const co = x.c.map(c => `<a class="chip" href="${coHref(c)}">${esc(DATA.co[c])}</a>`).join('');
    const host = v => { try { const k = new URL(v); return k.hostname + k.pathname.split('/').slice(0, 3).join('/'); } catch (e) { return v; } };
    return `<div class="q-meta mono"><span>${esc(t['type_' + x.t])}</span><span class="dot d-${x.df}">${esc(t['diff_' + x.df])}</span><span class="dim">${esc(x.dff === 'source' ? t.srcDiff : t.estDiff)}</span></div>
<h1 class="q-title hand"${x.st ? '' : ` lang="${x.l}"`}>${esc(x.st || x.s)}</h1>${x.st ? `<p class="orig"><span class="mono dim">${esc(t.originalWording)}</span> <span lang="${x.l}">${esc(x.s)}</span></p>` : ''}
<div class="chips">${co}${x.r.map(r => `<span class="chip ghost">${esc(t['role_' + r])}</span>`).join('')}</div>${ap}
<dl class="src"><div><dt>${esc(t.source)}</dt><dd><a href="${esc(x.u)}" rel="noopener" target="_blank" class="ext">${esc(s.n)} ↗</a> <span class="dim">· ${esc(s.a)}</span></dd></div>
<div><dt>${esc(x.dk === 'last_asked' ? t.lastAsked : t.sourceDate)}</dt><dd>${esc(fmtD(x.d))}</dd></div><div><dt>${esc(t.license)}</dt><dd>${esc(s.l)}</dd></div>
${x.also.length ? `<div><dt>${esc(t.alsoIn)}</dt><dd>${x.also.map(v => `<a href="${esc(v)}" rel="noopener" target="_blank">${esc(host(v))}</a>`).join('<br>')}</dd></div>` : ''}</dl>`; };
  const loadFrag = () => load().then(() => new Proxy({}, { get: (_, id) => { const x = DATA.q.find(y => y.id === id); return x ? detail(x) : undefined; } }));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const qhref = id => `${IB.base}${IB.pre}/q/${id}/`;
  // ---------- filters ----------
  const form = view.querySelector('.filters');
  const params = new URLSearchParams(location.search);
  const getF = () => { const f = new FormData(form); return { q: (f.get('q') || '').trim().toLowerCase(), company: f.get('company') || '', role: f.getAll('role'), type: f.getAll('type'), difficulty: f.getAll('difficulty'), ours: !!f.get('ours') }; };
  for (const [k, v] of params) { const els = form.querySelectorAll(`[name="${k}"]`); els.forEach(el => { if (el.type === 'checkbox') { if (v.split(',').includes(el.value)) el.checked = true; } else if (el.type !== 'hidden') el.value = v; }); }
  const match = (x, f) => {
    if (f.company && !x.c.includes(f.company)) return false;
    if (f.role.length && !x.r.some(r => f.role.includes(r))) return false;
    if (f.type.length && !f.type.includes(x.t)) return false;
    if (f.difficulty.length && !f.difficulty.includes(x.df)) return false;
    if (f.ours && !x.a) return false;
    if (f.q) { const hay = (x.s + ' ' + (x.st || '') + ' ' + x.c.map(c => DATA.co[c]).join(' ') + ' ' + DATA.ui['type_' + x.t] + ' ' + DATA.src[x.src].n).toLowerCase(); if (!f.q.split(/\s+/).every(w => hay.includes(w))) return false; }
    return true;
  };
  const syncUrl = f => { const p = new URLSearchParams(location.search); ['q', 'company', 'role', 'type', 'difficulty', 'ours'].forEach(k => p.delete(k));
    if (f.q) p.set('q', f.q); if (f.company && !form.querySelector('input[type=hidden][name=company]')) p.set('company', f.company);
    ['role', 'type', 'difficulty'].forEach(k => f[k].length && p.set(k, f[k].join(','))); if (f.ours) p.set('ours', '1');
    history.replaceState(history.state, '', location.pathname + (p.toString() ? '?' + p : '')); };
  const countEl = view.querySelector('.count');
  const ui = k => DATA.ui[k];
  const card = x => { const co = x.c.slice(0, 3).map(c => DATA.co[c]).join(' · '); const main = x.st || x.s;
    return `<article class="card t-${x.t}" data-id="${x.id}"><div class="meta mono"><span class="tl">${DATA.ic[x.t]}${esc(ui('type_' + x.t))}</span><span class="dot d-${x.df}">${esc(ui('diff_' + x.df))}</span></div><h3><a class="stretch" href="${qhref(x.id)}" data-q="${x.id}"${x.st ? '' : ` lang="${x.l}"`}>${esc(main)}</a></h3>${x.st ? `<p class="orig" lang="${x.l}">${esc(x.s)}</p>` : ''}<div class="foot-c mono"><span>${esc(co)}</span><span>${esc(DATA.src[x.src].n)}${x.a ? ' · <b class="ours">✎</b>' : ''}</span></div></article>`; };
  let list = [], shown = 0; const PAGE = 24;
  const grid = view.querySelector('#grid'), more = view.querySelector('.more'), empty = view.querySelector('.empty');
  const order = arr => arr.slice().sort((a, b) => (!!b.a - !!a.a) || ((b.c[0] !== 'unattributed') - (a.c[0] !== 'unattributed')) || String(b.d || '').localeCompare(String(a.d || '')));
  function apply(first) {
    const f = getF(); if (!first) { syncUrl(f); track('filter', {}); }
    const base = view.dataset.company ? DATA.q.filter(x => x.c.includes(view.dataset.company)) : DATA.q;
    list = order(base.filter(x => match(x, f)));
    countEl.textContent = countEl.dataset.tpl.replace('{n}', list.length);
    if (view.dataset.view === 'list') { shown = 0; grid.innerHTML = ''; renderMore(); empty.hidden = !!list.length; }
    else practiceNext(first && params.get('p'));
  }
  function renderMore() { grid.insertAdjacentHTML('beforeend', list.slice(shown, shown + PAGE).map(card).join('')); shown = Math.min(list.length, shown + PAGE); more.hidden = shown >= list.length; }
  more && more.addEventListener('click', renderMore);
  let tmr; form.addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(() => apply(false), 120); });
  form.addEventListener('reset', () => setTimeout(() => apply(false), 0));
  // ---------- modal ----------
  const modal = d.getElementById('modal'); let lastFocus = null, pushed = false;
  const focusables = () => [...modal.querySelectorAll('a[href],button,input,select,[tabindex]:not([tabindex="-1"])')].filter(el => !el.hidden && el.offsetParent !== null);
  async function openQ(id, fromUser) {
    const fr = await loadFrag(); if (!fr[id]) return;
    modal.querySelector('#m-body').innerHTML = fr[id];
    modal.querySelector('.q-title')?.setAttribute('id', 'm-title');
    modal.querySelector('.fullpage').href = qhref(id);
    modal.hidden = false; H.classList.add('lock');
    modal.querySelector('.sheet').focus(); modal.querySelector('.sheet-body').scrollTop = 0;
    if (fromUser) { const u = new URL(location.href); u.searchParams.set('q_id', id); history.pushState({ m: id }, '', u); pushed = true; }
    track('preview_open', { id });
  }
  function closeQ(fromPop) {
    if (modal.hidden) return; modal.hidden = true; H.classList.remove('lock');
    if (!fromPop) { if (pushed) { pushed = false; history.back(); } else { const u = new URL(location.href); u.searchParams.delete('q_id'); history.replaceState(null, '', u); } }
    if (lastFocus && d.contains(lastFocus)) lastFocus.focus();
  }
  if (modal) {
    modal.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeQ(false); });
    modal.querySelector('.copy').addEventListener('click', e => { const b = e.currentTarget; navigator.clipboard?.writeText(location.origin + modal.querySelector('.fullpage').getAttribute('href')).then(() => { const o = b.textContent; b.textContent = b.dataset.ok; setTimeout(() => b.textContent = o, 1400); }); track('copy', {}); });
    d.addEventListener('keydown', e => {
      if (modal.hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); closeQ(false); }
      if (e.key === 'Tab') { const f = focusables(); if (!f.length) return; const a = f[0], z = f[f.length - 1];
        if (e.shiftKey && (d.activeElement === a || d.activeElement === modal.querySelector('.sheet'))) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && d.activeElement === z) { e.preventDefault(); a.focus(); } }
    });
    addEventListener('popstate', () => { const id = new URL(location.href).searchParams.get('q_id'); if (id) { pushed = false; openQ(id, false); } else { pushed = false; closeQ(true); } });
    d.addEventListener('click', e => {
      const c = e.target.closest('main .card'); if (!c) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
      e.preventDefault(); lastFocus = c.querySelector('.stretch'); openQ(c.dataset.id, true);
    });
    d.addEventListener('keydown', e => { if (e.key === ' ' && e.target.matches('.card .stretch')) { e.preventDefault(); e.target.click(); } });
  }
  // ---------- practice ----------
  const pcard = d.getElementById('pcard'); let cur = null;
  async function practiceNext(wantId) {
    if (!pcard) return; const fr = await loadFrag();
    if (!list.length) { pcard.innerHTML = `<p class="empty">${esc(ui('noResults'))}</p>`; return; }
    let x = wantId && list.find(y => y.id === wantId);
    if (!x) { do { x = list[Math.floor(Math.random() * list.length)]; } while (list.length > 1 && cur && x.id === cur.id); }
    cur = x; pcard.innerHTML = fr[x.id] + `<p class="kicker mono"><a href="${qhref(x.id)}">${esc(ui('fullPage'))} →</a></p>`;
    pcard.querySelectorAll('.ap, .ap + .note, .ap ~ .note').forEach(el => el.classList.add('hidden-ap'));
    pcard.querySelectorAll('h2').forEach(el => el.classList.add('hidden-ap'));
    pcard.classList.remove('flip'); void pcard.offsetWidth; pcard.classList.add('flip');
    const u = new URL(location.href); u.searchParams.set('p', x.id); history.replaceState(null, '', u);
    const rb = view.querySelector('.reveal'); rb.hidden = false;
  }
  view.querySelector('.reveal')?.addEventListener('click', () => { pcard.querySelectorAll('.hidden-ap').forEach(el => el.classList.remove('hidden-ap')); view.querySelector('.reveal').hidden = true; track('preview_open', { id: cur?.id, practice: 1 }); });
  view.querySelector('.next')?.addEventListener('click', () => { practiceNext(); track('start_practice', {}); });
  load().then(() => { apply(true); const id = params.get('q_id'); if (id && modal) openQ(id, false); });
})();
