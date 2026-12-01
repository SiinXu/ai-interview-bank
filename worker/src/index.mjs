// interview-sync: Cloudflare Worker cron + Durable Object. Fetches public sources, dedups, keeps previous rows per source
// on failure or a >50% drop, and publishes questions + status (real run time). Never calls an AI model.
import { DurableObject } from 'cloudflare:workers';
import { EXP_JOBS, expJob, finalizeRows, RUNS, mergeAll } from '../../scripts/core.mjs';
import SOURCES from '../../data/sources.json';
import SEED from '../../data/questions.json';
import META from '../../data/meta.json';

const ENABLED = new Set(SOURCES.filter(s => s.enabled !== false).map(s => s.id));
const STEPS = [...EXP_JOBS.map((j, i) => ({ k: 'exp', i })), { k: 'src', sid: 'exponent' },
  ...['kalyan-llm', 'kalyan-rag', 'dsi', 'km1994'].map(sid => ({ k: 'src', sid })), { k: 'publish' }];
const SLIM = q => ({ id: q.id, stem: q.stem, lang: q.lang, url: q.url, source: q.source, date: q.date, dateKind: q.dateKind, companies: q.companies, roles: q.roles, type: q.type, difficulty: q.difficulty, difficultyFrom: q.difficultyFrom, alsoIn: q.alsoIn });

export class Sync extends DurableObject {
  async rows(sid) { return (await this.ctx.storage.get('q:' + sid)) || SEED.questions.filter(q => q.source === sid); }
  async start(trigger) {
    const job = await this.ctx.storage.get('job');
    if (job?.running && Date.now() - job.t < 30 * 60e3) { console.log('sync busy, started', job.now); return { busy: true, since: job.now }; }
    const now = new Date().toISOString();
    await this.ctx.storage.put({ job: { running: true, t: Date.now(), now, trigger, step: 0, expOk: 0, res: {} }, exp: {} });
    await this.ctx.storage.setAlarm(Date.now() + 50);
    console.log('sync start', trigger, now);
    return { started: now };
  }
  async alarm() {
    const job = await this.ctx.storage.get('job'); if (!job?.running) return;
    const st = STEPS[job.step]; const prevStatus = (await this.ctx.storage.get('status')) || { sources: {} };
    try {
      if (st.k === 'exp') {
        if (ENABLED.has('exponent')) { const seen = (await this.ctx.storage.get('exp')) || {}; job.expOk += await expJob(EXP_JOBS[st.i], seen); await this.ctx.storage.put('exp', seen); }
      } else if (st.k === 'src') {
        const sid = st.sid;
        if (!ENABLED.has(sid)) job.res[sid] = { ok: true, disabled: true, count: 0 };
        else {
          const old = await this.rows(sid);
          try {
            let got;
            if (sid === 'exponent') { if (!job.expOk) throw new Error('exponent: no page fetched'); got = Object.values((await this.ctx.storage.get('exp')) || {}); }
            else got = await RUNS[sid]();
            got = await finalizeRows(sid, got, old, job.now);
            await this.ctx.storage.put('q:' + sid, got);
            job.res[sid] = { ok: true, count: got.length, lastGood: job.now };
          } catch (e) {
            console.warn('KEEP PREVIOUS for', sid, e.message);
            if (!(await this.ctx.storage.get('q:' + sid))) await this.ctx.storage.put('q:' + sid, old);
            job.res[sid] = { ok: false, error: String(e.message).slice(0, 200), count: old.length, lastGood: prevStatus.sources?.[sid]?.lastGood || null };
          }
          console.log('source', sid, JSON.stringify(job.res[sid]));
        }
      } else {
        const by = {}; for (const s of SOURCES) if (ENABLED.has(s.id)) by[s.id] = await this.rows(s.id);
        const out = mergeAll(by).map(SLIM);
        const prev = await this.ctx.storage.get('live');
        const changed = !prev || JSON.stringify(prev.questions) !== JSON.stringify(out);
        // Unchanged vs the bundled seed -> keep the seed's real first-seen time instead of this run's time.
        const sameAsSeed = JSON.stringify(out) === JSON.stringify(SEED.questions.filter(q => ENABLED.has(q.source)).map(SLIM));
        const lastChange = sameAsSeed && META.lastChange ? META.lastChange : changed ? job.now : prev.lastChange;
        const failed = Object.values(job.res).filter(r => !r.ok).length;
        const status = { lastRun: job.now, finishedAt: new Date().toISOString(), runner: 'cloudflare-worker-cron', trigger: job.trigger, lastChange, total: out.length, failed, sources: job.res };
        if (changed || prev.lastChange !== lastChange) await this.ctx.storage.put('live', { lastChange, questions: out });
        await this.ctx.storage.put('status', status);
        const runs = (await this.ctx.storage.get('runs')) || []; runs.unshift({ trigger: job.trigger, lastRun: job.now, finishedAt: status.finishedAt, total: out.length, failed, changed }); await this.ctx.storage.put('runs', runs.slice(0, 48));
        job.running = false; await this.ctx.storage.put('job', job); await this.ctx.storage.delete('exp');
        console.log('sync done', JSON.stringify({ lastRun: job.now, total: out.length, failed, changed }));
        if (failed && failed === ENABLED.size) console.error('SYNC FAILED for every source; previous data kept');
        return;
      }
    } catch (e) { console.error('step error', JSON.stringify(st), e.message); }
    job.step++; await this.ctx.storage.put('job', job);
    await this.ctx.storage.setAlarm(Date.now() + 300);
  }
  async getStatus() { const s = await this.ctx.storage.get('status'); if (!s) return null; return { ...s, recentRuns: ((await this.ctx.storage.get('runs')) || []).slice(0, 6), running: !!(await this.ctx.storage.get('job'))?.running }; }
  async getLive() {
    const l = await this.ctx.storage.get('live');
    if (l) return l;
    return { lastChange: null, questions: SEED.questions.filter(q => ENABLED.has(q.source)).map(SLIM) };
  }
}

const stub = env => env.SYNC.get(env.SYNC.idFromName('main'));
const json = (o, max) => new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': `public, max-age=${max}`, 'x-robots-tag': 'noindex', 'access-control-allow-origin': 'https://interview.incidental.site' } });
const AI_UA = /GPTBot|ChatGPT|OAI-SearchBot|CCBot|ClaudeBot|Claude-Web|anthropic|PerplexityBot|Bytespider|Google-Extended|Applebot-Extended|meta-externalagent|Amazonbot|cohere|Diffbot|ImagesiftBot|Omgili|YouBot|DuckAssistBot|AI2Bot|Scrapy|python-requests|curl\/|wget|Go-http-client|HeadlessChrome/i;

async function cached(req, ctx, max, make) {
  const key = new Request(new URL(req.url).origin + new URL(req.url).pathname, { method: 'GET' });
  const c = caches.default; let r = await c.match(key);
  if (!r) { r = await make(); if (r.ok) ctx.waitUntil(c.put(key, r.clone())); }
  return r;
}

export default {
  async scheduled(ev, env, ctx) { const r = await stub(env).start('cron ' + ev.cron); console.log('cron fired', new Date(ev.scheduledTime).toISOString(), JSON.stringify(r)); },
  async fetch(req, env, ctx) {
    const u = new URL(req.url); const p = u.pathname;
    if (p === '/status.json') return cached(req, ctx, 60, async () => { const s = await stub(env).getStatus(); return s ? json(s, 60) : fetch(req); });
    if (p === '/live/questions.json') {
      // Same-site only (the site's own pages fetch it); per-IP rate limit; known scrapers refused. No CAPTCHA.
      const ua = req.headers.get('user-agent') || '', sfs = req.headers.get('sec-fetch-site'), ref = req.headers.get('referer') || '';
      if (AI_UA.test(ua) || !(sfs === 'same-origin' || ref.startsWith('https://interview.incidental.site/'))) return new Response('Forbidden', { status: 403 });
      const ip = req.headers.get('cf-connecting-ip') || 'x';
      if (env.RL) { const { success } = await env.RL.limit({ key: ip }); if (!success) return new Response('Too many requests', { status: 429, headers: { 'retry-after': '60' } }); }
      return cached(req, ctx, 300, async () => json(await stub(env).getLive(), 300));
    }
    if (p === '/__sync' && req.method === 'POST') {
      if (!env.SYNC_KEY || req.headers.get('x-sync-key') !== env.SYNC_KEY) return new Response('no', { status: 403 });
      return json(await stub(env).start('manual'), 0);
    }
    const r = await fetch(req);
    if (r.status === 404 && (req.method === 'GET' || req.method === 'HEAD')) {
      const prefix = s => {
        const loc = String(s || '').replace(/^\//, '').toLowerCase();
        if (!loc || loc === 'zh-cn') return '';
        return '/' + loc;
      };
      // Questions/companies added by the Worker sync after the last static build: open them client-side.
      let m = p.match(/^((?:\/[a-z]{2}(?:-[a-z]{2})?)?)\/q\/([0-9a-f]{10})\/?$/i);
      if (m) return Response.redirect(`${u.origin}${prefix(m[1])}/?q_id=${m[2]}`, 302);
      m = p.match(/^((?:\/[a-z]{2}(?:-[a-z]{2})?)?)\/company\/([a-z0-9-]+)\/?$/i);
      if (m) return Response.redirect(`${u.origin}${prefix(m[1])}/?company=${m[2]}#all`, 302);
    }
    return r;
  },
};
