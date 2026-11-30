// Shared by scripts/sync.mjs (Node, GitHub Action backup) and worker/src/index.mjs (Cloudflare Worker cron, primary).
// Fetch upstream interview-question sources. Never invent questions; only stems + links are taken.
const UA = 'Mozilla/5.0 (compatible; IncidentalInterviewBank/1.0; +https://github.com/SiinXu/ai-interview-bank)';
let GH = {}; export const setGithubToken = t => { GH = t ? { Authorization: 'Bearer ' + t } : {}; };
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
export const norm2 = norm;
export async function idOf(src, stem) { const b = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(src + '|' + norm(stem))); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 10); }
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
export const EXP_JOBS = [['role=ai-engineer', 8], ['role=ml-engineer', 20]];
for (const c of ['openai', 'anthropic', 'scale-ai', 'google', 'meta-facebook', 'microsoft', 'amazon', 'nvidia', 'databricks']) EXP_JOBS.push([`role=pm&company=${c}`, 5]);
// One Exponent query group (<= 20 pages, < 50 subrequests). `seen` is a plain object keyed by Exponent id (serializable between Worker alarms).
export async function expJob([qs, max], seen) {
  let ok = 0;
  {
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
        const prev = seen[key];
        if (prev) { for (const x of roles) if (!prev.roles.includes(x)) prev.roles.push(x); continue; }
        seen[key] = ({ source: 'exponent', stem, lang: 'en', url: `https://www.aced.io/questions/${r.id}/${r.slug}`, date: (r.last_asked_on || r.published_at || '').slice(0, 10) || null, dateKind: r.last_asked_on ? 'last_asked' : 'published', companies: cos, roles: [...roles], type, difficulty: (r.difficulty || '').toLowerCase() || diffFor(type, stem), difficultyFrom: r.difficulty ? 'source' : 'estimate', cats });
      }
      if (!iq.pagination?.hasMore) break;
      await sleep(700);
    }
  }
  return ok;
}
async function exponent() {
  const seen = {}; let ok = 0;
  for (const j of EXP_JOBS) ok += await expJob(j, seen);
  if (!ok) throw new Error('exponent: no page fetched');
  return Object.values(seen);
}
// Finalize rows that were fetched outside RUNS (Worker splits exponent into EXP_JOBS).
export async function finalizeRows(sid, got, old, nowIso) {
  if (!got.length || (old.length && got.length < old.length * 0.5)) throw new Error(`suspicious count ${got.length} (prev ${old.length})`);
  const prevById = new Map(old.map(q => [q.id, q]));
  for (const q of got) { q.id = await idOf(sid, q.stem); const p = prevById.get(q.id); q.firstSeen = p?.firstSeen || nowIso.slice(0, 10); if (!q.date && p?.date) q.date = p.date; }
  return got;
}

export const RUNS = { exponent, 'kalyan-llm': () => kalyan('kalyan-llm', 'KalyanKS-NLP/LLM-Interview-Questions-and-Answers-Hub'), 'kalyan-rag': () => kalyan('kalyan-rag', 'KalyanKS-NLP/RAG-Interview-Questions-and-Answers-Hub'), dsi, km1994: km };
export const SOURCE_ORDER = Object.keys(RUNS);

// Run one source and finalize its rows against the previous rows of that source.
// Throws if the fetch fails or the count drops below 50% of the previous count (caller keeps previous rows).
export async function runSource(sid, old, nowIso) {
  return finalizeRows(sid, await RUNS[sid](), old, nowIso);
}
// Dedup across sources by normalized stem (first source wins, roles merged), stable order.
export function mergeAll(rowsBySource) {
  const byStem = new Map(); const out = [];
  for (const sid of SOURCE_ORDER) for (const q of rowsBySource[sid] || []) {
    const k = norm(q.stem); const ex = byStem.get(k);
    if (ex) { ex.alsoIn = [...new Set([...(ex.alsoIn || []), q.url])]; for (const r of q.roles) if (!ex.roles.includes(r)) ex.roles.push(r); continue; }
    const c = { ...q, roles: [...new Set(q.roles)] }; if (!c.roles.length) c.roles = ['ai-engineer'];
    byStem.set(k, c); out.push(c);
  }
  out.sort((a, b) => SOURCE_ORDER.indexOf(a.source) - SOURCE_ORDER.indexOf(b.source) || a.id.localeCompare(b.id));
  return out;
}
