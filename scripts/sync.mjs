// Fetch upstream interview-question sources -> data/questions.json
// Rules: never invent questions; keep previous data for a source if its fetch fails; dedup by normalized stem.
import fs from 'node:fs';
import crypto from 'node:crypto';
const ROOT = new URL('..', import.meta.url).pathname;
const OUT = ROOT + 'data/questions.json';
const META = ROOT + 'data/meta.json';
const UA = 'Mozilla/5.0 (compatible; IncidentalInterviewBank/1.0; +https://github.com/SiinXu/ai-interview-bank)';
const GH = process.env.GITHUB_TOKEN ? { Authorization: 'Bearer ' + process.env.GITHUB_TOKEN } : {};
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url, headers = {}) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, ...headers }, redirect: 'follow' });
      if (r.ok) return await r.text();
      if (r.status === 404) throw new Error('404 ' + url);
    } catch (e) { if (i === 2) throw e; }
    await sleep(1500 * (i + 1));
  }
  throw new Error('fetch failed ' + url);
}
const norm = s => s.toLowerCase().replace(/[`*_~\[\]()"'“”‘’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const idOf = (src, stem) => crypto.createHash('sha1').update(src + '|' + norm(stem)).digest('hex').slice(0, 10);
const clean = s => s.replace(/\s+/g, ' ').replace(/\*\*/g, '').trim();
const ghSlug = h => h.trim().toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').replace(/\s/g, '-');
async function fileDate(repo, path) {
  try {
    const j = JSON.parse(await get(`https://api.github.com/repos/${repo}/commits?path=${encodeURIComponent(path)}&per_page=1`, GH));
    return j[0]?.commit?.committer?.date?.slice(0, 10) || null;
  } catch { return null; }
}
// ---------- classifiers ----------
const has = (s, re) => re.test(s);
function typeFor(text, hint) {
  const t = text.toLowerCase();
  if (has(t, /\bprompt|\bevals?\b|evaluat\w* (how well |an? |the )?(your )?(llm|model|ai|rag|agent)|benchmark|hallucinat|red[- ]team|llm[- ]as[- ]a[- ]judge|评测|评估|提示词|幻觉/)) return 'prompt_eval';
  if (hint !== 'coding' && has(t, /^(design|build|architect)\b|system design/)) return 'llm_sysdesign';
  if (hint) return hint;
  if (has(t, /tell me about a time|describe a time|conflict|weakness|why do you want|tell me about yourself|behavio/)) return 'behavioral';
  if (has(t, /\bdesign (a|an|the)\b|system design|architecture|scal(e|ing)|deploy|serving|latency|pipeline|部署|推理加速|架构/)) return 'llm_sysdesign';
  if (has(t, /metric|measure|kpi|success|estimate|how many|a\/b|experiment|drop in|decline|指标/)) return 'case_metrics';
  if (has(t, /implement|write (a|code|function)|code|algorithm|leetcode|sql|代码|实现/)) return 'coding';
  if (has(t, /product|improve|feature|user|launch|strategy|roadmap|favorite/)) return 'product_sense';
  return 'ml_fundamentals';
}
function diffFor(type, text) {
  const t = text.toLowerCase();
  if (type === 'llm_sysdesign') return 'hard';
  if (has(t, /^(what is|what are|explain [a-z]+ in|define)\b|是什么|什么是/)) return 'easy';
  return 'medium';
}
// ---------- sources ----------
async function kalyan(id, repo) {
  const md = await get(`https://raw.githubusercontent.com/${repo}/main/README.md`);
  const date = await fileDate(repo, 'README.md');
  const out = [];
  for (const m of md.matchAll(/^\|\s*Q?(\d+)\s*\|\s*(.+?)\s*\|\s*\[(?:Answer|link)\]\((https:\/\/github\.com\/[^)\s]+)\)/gim)) {
    const stem = clean(m[2]);
    const rag = id === 'kalyan-rag';
    let type = typeFor(stem, null);
    if (type === 'behavioral' || type === 'product_sense' || type === 'coding' || type === 'case_metrics') type = rag ? 'llm_sysdesign' : 'ml_fundamentals';
    if (rag && type === 'ml_fundamentals') type = 'llm_sysdesign';
    out.push({ source: id, stem, lang: 'en', url: m[3] + '#' + ('q' + m[1]), sourceUrl: m[3], date, companies: [], roles: ['ai-engineer', 'ml-engineer'], type, difficulty: diffFor(type, stem), difficultyFrom: 'estimate', ref: 'Q' + m[1] });
  }
  for (const q of out) q.url = q.sourceUrl; // anchors in those files are emoji headings; link the file itself
  return out;
}
async function dsi() {
  const repo = 'alexeygrigorev/data-science-interviews';
  const md = await get(`https://raw.githubusercontent.com/${repo}/master/theory.md`);
  const date = await fileDate(repo, 'theory.md');
  const out = []; let sec = '';
  for (const line of md.split('\n')) {
    const h = line.match(/^##\s+(.+)/); if (h) { sec = h[1].trim(); continue; }
    const m = line.match(/^\*\*(.+?)\*\*\s*$/); if (!m || !sec || sec === 'Table of contents') continue;
    let q = m[1]; let d = 'medium';
    if (q.includes('👶')) d = 'easy'; else if (q.includes('🚀')) d = 'hard';
    q = clean(q.replace(/[👶⭐️🚀\u200d\ufe0f]/gu, ''));
    if (!/\?$/.test(q) || q.length < 8) continue;
    out.push({ source: 'dsi', stem: q, lang: 'en', url: `https://github.com/${repo}/blob/master/theory.md#${ghSlug(sec)}`, date, companies: [], roles: ['data-science', 'ml-engineer'], type: 'ml_fundamentals', difficulty: d, difficultyFrom: 'source', topic: sec });
  }
  return out;
}
async function km() {
  const repo = 'km1994/LLMs_interview_notes';
  const md = await get(`https://raw.githubusercontent.com/${repo}/main/README.md`);
  const date = await fileDate(repo, 'README.md');
  const out = []; let sec = '', h2 = '';
  for (const line of md.split('\n')) {
    const h = line.match(/^(#{2,4})\s+(.+)/);
    if (h) { const txt = h[2].replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim(); if (h[1] === '##') h2 = txt; sec = txt; continue; }
    if (!/^[一二三四五六七八九十]+、/.test(h2)) continue;
    const m = line.match(/^\s*[-*]\s+(?:\d+\s+)?(.+)/); if (!m) continue;
    let q = clean(m[1].replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')).replace(/^([一二三四五六七八九十]+、|\d+(\.\d+)*[.、]?\s*)/, '');
    if (!/[？?]$/.test(q) || q.length < 6 || /点击查看/.test(q)) continue;
    let hint = 'ml_fundamentals';
    if (/RAG|langchain|Agent|agent|部署|推理|加速|分布式|显存|检索/.test(sec + q)) hint = 'llm_sysdesign';
    const type = typeFor(q, hint);
    out.push({ source: 'km1994', stem: q, lang: 'zh', url: `https://github.com/${repo}#${ghSlug(sec.replace(/[（）【】]/g, m => m))}`, date, companies: [], roles: ['ai-engineer', 'ml-engineer'], type, difficulty: diffFor(type, q), difficultyFrom: 'estimate', topic: sec });
  }
  for (const q of out) q.url = `https://github.com/${repo}/blob/main/README.md`;
  return out;
}
const EXP_ROLE = { pm: 'ai-pm', 'ai-engineer': 'ai-engineer', 'ml-engineer': 'ml-engineer', 'data-science': 'data-science' };
const EXP_CAT = { behavioral: 'behavioral', 'product-design': 'product_sense', 'product-sense': 'product_sense', 'product-strategy': 'product_sense', 'system-design': 'llm_sysdesign', 'ml-system-design': 'llm_sysdesign', 'machine-learning': 'ml_fundamentals', 'artificial-intelligence': null, coding: 'coding', 'data-structures-algorithms': 'coding', sql: 'coding', analytical: 'case_metrics', estimation: 'case_metrics', execution: 'case_metrics', metrics: 'case_metrics', 'product-metrics': 'case_metrics', statistics: 'ml_fundamentals', concepts: 'ml_fundamentals' };
const AI_RE = /\b(ai|ml|llm|llms|genai|gen ai|gpt|chatgpt|claude|gemini|copilot|agent|agents|model|models|machine learning|recommendation|recommender|ranking|chatbot|rag|prompt|eval|embedding|transformer|fine-tun)/i;
const AI_COS = new Set(['openai', 'anthropic', 'scale-ai', 'perplexity', 'deepmind', 'google-deepmind', 'mistral', 'cohere', 'xai', 'hugging-face', 'databricks', 'nvidia']);
async function expPage(qs) {
  const h = await get('https://www.aced.io/questions?' + qs);
  const m = h.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) throw new Error('no data ' + qs);
  return JSON.parse(m[1]).props.pageProps.initialQuestions;
}
async function exponent() {
  const jobs = [['role=ai-engineer', 8], ['role=ml-engineer', 20]];
  for (const c of ['openai', 'anthropic', 'scale-ai', 'google', 'meta-facebook', 'microsoft', 'amazon', 'nvidia', 'databricks']) jobs.push([`role=pm&company=${c}`, 5]);
  const seen = new Map(); let ok = 0;
  for (const [qs, max] of jobs) {
    for (let p = 1; p <= max; p++) {
      let iq; try { iq = await expPage(qs + (p > 1 ? '&page=' + p : '')); ok++; } catch (e) { console.warn('exponent', qs, p, e.message); break; }
      for (const r of iq.results || []) {
        if (r.removed_at || r.merged_into) continue;
        const stem = clean(r.data?.title || ''); if (stem.length < 6) continue;
        const roles = new Set();
        const rr = (r.roles || []).map(x => x.role);
        if (qs.includes('ai-engineer') || rr.includes('ai-engineer')) roles.add('ai-engineer');
        if (qs.includes('ml-engineer') || rr.includes('ml-engineer')) roles.add('ml-engineer');
        if (rr.includes('data-science')) roles.add('data-science');
        const cos = (r.companies || []).map(c => ({ id: c.id, name: c.name }));
        const cats = r.category || [];
        if (qs.startsWith('role=pm')) {
          const aiish = AI_RE.test(stem) || cats.includes('artificial-intelligence') || cos.some(c => AI_COS.has(c.id)) && qs.match(/company=(openai|anthropic|scale-ai)/);
          if (!aiish) continue;
          roles.add('ai-pm');
        } else if (rr.includes('pm') && (AI_RE.test(stem) || cats.includes('artificial-intelligence'))) roles.add('ai-pm');
        let hint = null; for (const c of cats) if (EXP_CAT[c]) { hint = EXP_CAT[c]; break; }
        const type = typeFor(stem, hint);
        const key = r.id;
        const prev = seen.get(key);
        if (prev) { for (const x of roles) if (!prev.roles.includes(x)) prev.roles.push(x); continue; }
        seen.set(key, { source: 'exponent', stem, lang: 'en', url: `https://www.aced.io/questions/${r.id}/${r.slug}`, date: (r.last_asked_on || r.published_at || '').slice(0, 10) || null, dateKind: r.last_asked_on ? 'last_asked' : 'published', companies: cos, roles: [...roles], type, difficulty: (r.difficulty || '').toLowerCase() || diffFor(type, stem), difficultyFrom: r.difficulty ? 'source' : 'estimate', cats });
      }
      if (!iq.pagination?.hasMore) break;
      await sleep(700);
    }
  }
  if (!ok) throw new Error('exponent: no page fetched');
  return [...seen.values()];
}
// ---------- main ----------
// questions.json + meta.json (lastChange, counts) are committed only when the question set changes.
// status.json (lastRun, per-source ok / lastGood) is runtime state: not committed, deployed with the site.
// Previous status is read from the live site (STATUS_URL) so "last good" survives between runs.
const STATUS = ROOT + 'data/status.json';
const ENABLED = new Set(JSON.parse(fs.readFileSync(ROOT + 'data/sources.json', 'utf8')).filter(s => s.enabled !== false).map(s => s.id)); // set "enabled": false in data/sources.json to switch a source off (its questions are removed on the next run)
const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { questions: [] };
const prevMeta = fs.existsSync(META) ? JSON.parse(fs.readFileSync(META, 'utf8')) : {};
let prevStatus = { sources: {} };
if (process.env.STATUS_URL) { try { prevStatus = JSON.parse(await get(process.env.STATUS_URL + '?t=' + Date.now())); } catch (e) { console.warn('no previous status', e.message); } }
const runs = { exponent, 'kalyan-llm': () => kalyan('kalyan-llm', 'KalyanKS-NLP/LLM-Interview-Questions-and-Answers-Hub'), 'kalyan-rag': () => kalyan('kalyan-rag', 'KalyanKS-NLP/RAG-Interview-Questions-and-Answers-Hub'), dsi, km1994: km };
const now = new Date().toISOString();
const status = { lastRun: now, sources: {} };
let all = []; let failed = 0;
for (const [sid, fn] of Object.entries(runs)) {
  if (!ENABLED.has(sid)) { status.sources[sid] = { ok: true, disabled: true, count: 0 }; continue; }
  const old = prev.questions.filter(q => q.source === sid);
  try {
    const got = await fn();
    if (!got.length || (old.length && got.length < old.length * 0.5)) throw new Error(`suspicious count ${got.length} (prev ${old.length})`);
    const firstSeen = new Map(old.map(q => [q.id, q.firstSeen]));
    for (const q of got) { q.id = idOf(sid, q.stem); q.firstSeen = firstSeen.get(q.id) || now.slice(0, 10); }
    all.push(...got);
    status.sources[sid] = { ok: true, count: got.length, lastGood: now };
  } catch (e) {
    failed++;
    console.warn('KEEP PREVIOUS for', sid, e.message);
    all.push(...old);
    status.sources[sid] = { ok: false, error: String(e.message).slice(0, 200), count: old.length, lastGood: prevStatus.sources?.[sid]?.lastGood || null };
  }
}
const byStem = new Map(); const out = [];
for (const q of all) {
  const k = norm(q.stem);
  const ex = byStem.get(k);
  if (ex) { ex.alsoIn = [...new Set([...(ex.alsoIn || []), q.url])]; for (const r of q.roles) if (!ex.roles.includes(r)) ex.roles.push(r); continue; }
  const uniq = new Set(); q.roles = q.roles.filter(r => !uniq.has(r) && uniq.add(r));
  byStem.set(k, q); out.push(q);
}
for (const q of out) if (!q.roles.length) q.roles = ['ai-engineer'];
const SO = Object.keys(runs); out.sort((a, b) => SO.indexOf(a.source) - SO.indexOf(b.source) || a.id.localeCompare(b.id)); prev.questions.sort((a, b) => SO.indexOf(a.source) - SO.indexOf(b.source) || a.id.localeCompare(b.id));
const changed = JSON.stringify(out) !== JSON.stringify(prev.questions);
const meta = { lastChange: changed ? now : (prevMeta.lastChange || now), total: out.length, counts: Object.fromEntries(Object.entries(status.sources).map(([k, v]) => [k, v.count])) };
if (changed) fs.writeFileSync(OUT, JSON.stringify({ questions: out }));
fs.writeFileSync(META, JSON.stringify(meta, null, 2) + '\n');
status.lastChange = meta.lastChange; status.total = out.length; status.failed = failed;
fs.writeFileSync(STATUS, JSON.stringify(status, null, 2));
console.log('total', out.length, 'changed', changed, JSON.stringify(meta.counts), 'failed', failed);
if (failed && failed === [...ENABLED].filter(s => runs[s]).length) process.exitCode = 1; // all sources down: fail the job (GitHub emails), data stays as before
