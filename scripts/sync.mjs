// Node runner (GitHub Action backup + local). Primary hourly sync runs in the Cloudflare Worker (worker/).
import fs from 'node:fs';
import { RUNS, SOURCE_ORDER, runSource, mergeAll, setGithubToken } from './core.mjs';
const ROOT = new URL('..', import.meta.url).pathname;
const OUT = ROOT + 'data/questions.json', META = ROOT + 'data/meta.json', STATUS = ROOT + 'data/status.json';
setGithubToken(process.env.GITHUB_TOKEN);
const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(r.status); return r.text(); };
const ENABLED = new Set(JSON.parse(fs.readFileSync(ROOT + 'data/sources.json', 'utf8')).filter(s => s.enabled !== false).map(s => s.id)); // "enabled": false switches a source off
const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { questions: [] };
const prevMeta = fs.existsSync(META) ? JSON.parse(fs.readFileSync(META, 'utf8')) : {};
let prevStatus = { sources: {} };
if (process.env.STATUS_URL) { try { prevStatus = JSON.parse(await get(process.env.STATUS_URL + '?t=' + Date.now())); } catch (e) { console.warn('no previous status', e.message); } }
const now = new Date().toISOString();
const status = { lastRun: now, runner: 'github-action', sources: {} }; const rows = {}; let failed = 0;
for (const sid of SOURCE_ORDER) {
  if (!ENABLED.has(sid)) { status.sources[sid] = { ok: true, disabled: true, count: 0 }; continue; }
  const old = prev.questions.filter(q => q.source === sid);
  try { rows[sid] = await runSource(sid, old, now); status.sources[sid] = { ok: true, count: rows[sid].length, lastGood: now }; }
  catch (e) { failed++; console.warn('KEEP PREVIOUS for', sid, e.message); rows[sid] = old; status.sources[sid] = { ok: false, error: String(e.message).slice(0, 200), count: old.length, lastGood: prevStatus.sources?.[sid]?.lastGood || null }; }
}
const out = mergeAll(rows);
prev.questions.sort((a, b) => SOURCE_ORDER.indexOf(a.source) - SOURCE_ORDER.indexOf(b.source) || a.id.localeCompare(b.id));
const changed = JSON.stringify(out) !== JSON.stringify(prev.questions);
const meta = { lastChange: changed ? now : (prevMeta.lastChange || now), total: out.length, counts: Object.fromEntries(Object.entries(status.sources).map(([k, v]) => [k, v.count])) };
if (changed) fs.writeFileSync(OUT, JSON.stringify({ questions: out }));
fs.writeFileSync(META, JSON.stringify(meta, null, 2) + '\n');
Object.assign(status, { lastChange: meta.lastChange, total: out.length, failed });
fs.writeFileSync(STATUS, JSON.stringify(status, null, 2));
console.log('total', out.length, 'changed', changed, JSON.stringify(meta.counts), 'failed', failed);
if (failed && failed === [...ENABLED].filter(s => RUNS[s]).length) process.exitCode = 1;
