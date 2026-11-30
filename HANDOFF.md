# AI 求职题库 (interview) — HANDOFF
Updated 2026-11-29 22:58 ET.

- Preview: https://siinxu.github.io/ai-interview-bank/ (GitHub Pages, public repo SiinXu/ai-interview-bank, default branch `main`; `leetcode` was renamed/removed).
- LIVE: https://interview.incidental.site/ (bound 2026-11-30 00:50 ET after Siin's approval). CNAME interview → siinxu.github.io, Cloudflare proxied (SSL Full; zone-level AI-bot blocking already on: curl -A GPTBot/CCBot/ClaudeBot → 403, Googlebot → 200). Repo vars CNAME + SITE_ORIGIN set; Pages https_enforced; github.io URL 301s to the domain.
- Stats: events.js data-site=interview (whitelisted in the deployed incidental-stats; origin regex covers *.incidental.site). Check: https://stats.incidental.site/api/summary?site=interview&internal=all
- Switch a source off: set "enabled": false in data/sources.json and push.
- Style: flashcard / index-card (Siin 22:40 assignment). 22:55 visual upgrade: generated flat-lay photo hero (index cards + lemon highlighter, `web/img/hero-*.webp`, made with GenerateImage), colour-block stats band with count-up, featured bento (big/medium/small) of the 24 hand-written approaches, 7 tinted type tiles with icons, company monogram tiles, then the filterable list; no hairline boxes (shadows + tints), paper noise texture, scroll reveal, card tilt on hover. Cream-white cards on a dotted desk, pencil-grey ink and rules, lemon-yellow highlight line + marker, handwritten headings (Caveat, OFL, self-hosted; CJK falls back to system Kaiti). No blue/purple. Fonts: Caveat, Geist, Geist Mono only (no CJK webfont).

## Data, cron, fallback
- `scripts/sync.mjs` runs in `.github/workflows/sync-deploy.yml` at `17 * * * *` (hourly, UTC) + on push + manual.
- Sources (`data/sources.json`): Exponent question pages (aced.io; no open licence → only question title, company tags, last-asked date + link), KalyanKS LLM hub (Apache-2.0), KalyanKS RAG hub (Apache-2.0), alexeygrigorev/data-science-interviews (CC-BY-4.0), km1994/LLMs_interview_notes (Apache-2.0, Chinese; shown on zh pages only). Only question stems are taken; no upstream answers are copied.
- Dedup by normalized stem across sources; per-source fallback: if a fetch fails or returns <50% of the previous count, the previous questions for that source are kept and the source is marked failed on /sources/. If every source fails, the job still deploys the previous data and then fails (GitHub failure email).
- `data/questions.json` + `data/meta.json` are committed only when the question set changes. Runtime state (`status.json`: lastRun, per-source ok/lastGood) is deployed with the site; footer shows "最近检查 / 数据更新" as relative time from it.
- Keepalive: `.github/workflows/keepalive.yml` (1st and 15th of each month) makes an empty commit if the last commit is ≥45 days old.
- No AI calls at runtime. Our text (24 specific 答案思路, 7 per-type frameworks, UI) lives in `data/*.src.json`; `scripts/translate.py` was run once by hand (xAI) to produce `data/i18n.json`. New upstream questions automatically show the type framework until someone writes a specific approach.
- How to confirm it is still running unattended: Actions tab → sync-and-deploy runs hourly; `curl https://siinxu.github.io/ai-interview-bank/status.json` → lastRun within ~1h.

## Anti-scraping (done / pending)
- Done: robots.txt disallows GPTBot, CCBot, ClaudeBot, Bytespider, PerplexityBot, Google-Extended etc., and disallows data.json / frag.json / status.json for everyone; Googlebot/Bingbot may crawl pages.
- Pending (needs Cloudflare in front, i.e. after binding the subdomain through a proxied CNAME): Bot Fight Mode / Block AI Scrapers; rate limiting. GitHub Pages cannot reject by UA itself, so `curl -A GPTBot` currently still gets 200. data.json is one file per locale (~0.4–0.5 MB); paging it needs a Worker.

## Stats
- incidental-stats events.js NOT added (interview not whitelisted). `track()` in app.js is a local no-op hook (preview_open, filter, copy, theme_switch).

## Bind interview.incidental.site (after 总管 OK)
1. DNS (incidental.site zone on Cloudflare): CNAME `interview` → `siinxu.github.io` (start DNS-only so GitHub can issue the cert; then proxied if wanted for bot rules).
2. Repo variables (setting CNAME switches BASE_PATH to root): `SITE_ORIGIN` = https://interview.incidental.site, `CNAME` = interview.incidental.site. Re-run sync-and-deploy.
3. `gh api -X PUT repos/SiinXu/ai-interview-bank/pages -f cname=interview.incidental.site`, wait for cert, then `-F https_enforced=true`.
4. Verify 200 + hreflang/canonical on the new origin; enable Cloudflare Bot Fight Mode / Block AI Scrapers.
