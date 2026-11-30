# AI 求职题库 (interview) — HANDOFF
Updated 2026-11-30 01:55 ET.

- Repo: public SiinXu/ai-interview-bank, default branch `main`. The github.io URL 301-redirects to the custom domain.
- LIVE: https://interview.incidental.site/ (bound 2026-11-30 00:50 ET after Siin's approval). CNAME interview → siinxu.github.io, Cloudflare proxied (SSL Full; zone-level AI-bot blocking already on: curl -A GPTBot/CCBot/ClaudeBot → 403, Googlebot → 200). Repo vars CNAME + SITE_ORIGIN set; Pages https_enforced; github.io URL 301s to the domain.
- Stats: events.js data-site=interview (whitelisted in the deployed incidental-stats; origin regex covers *.incidental.site). Check: https://stats.incidental.site/api/summary?site=interview&internal=all
- Switch a source off: set "enabled": false in data/sources.json and push.
- Style: flashcard / index-card (Siin 22:40 assignment). 22:55 visual upgrade: generated flat-lay photo hero (index cards + lemon highlighter, `web/img/hero-*.webp`, made with GenerateImage), colour-block stats band with count-up, featured bento (big/medium/small) of the 24 hand-written approaches, 7 tinted type tiles with icons, company monogram tiles, then the filterable list; no hairline boxes (shadows + tints), paper noise texture, scroll reveal, card tilt on hover. Cream-white cards on a dotted desk, pencil-grey ink and rules, lemon-yellow highlight line + marker, handwritten headings (Caveat, OFL, self-hosted; CJK falls back to system Kaiti). No blue/purple. Fonts: Caveat, Geist, Geist Mono only (no CJK webfont).


## Data, cron, fallback (primary = Cloudflare Worker cron, since 2026-11-30 01:40 ET)
- `worker/` = Worker `interview-sync` (wrangler.jsonc). Cron `17 * * * *` (hourly, UTC) → Durable Object `Sync` (SQLite) → one job per alarm: 17 Exponent query groups (`EXP_JOBS`), then exponent finalize, kalyan-llm, kalyan-rag, dsi, km1994, then publish. Shared fetch/dedup code: `scripts/core.mjs` (same code the Node runner uses). A full run takes ~1–1.5 min. No AI calls.
- Fallback: per source, if the fetch fails or returns <50% of the previous count, the previous rows of that source are kept (`ok:false`, `lastGood` = last good run). First-ever run seeds from the bundled `data/questions.json`.
- Route `interview.incidental.site/*` (zone route id a9c6a60be46c4222bc682decfcca2785, created via the Cloudflare MCP connector because the env token lacks Zone→Workers Routes; `wrangler deploy` therefore uploads the script and then errors on routes — harmless). Worker serves:
  - `/status.json` (edge cache 60 s): lastRun, finishedAt, runner `cloudflare-worker-cron`, trigger, lastChange, total, failed, per-source ok/count/lastGood/error, recentRuns (last 6). The footer 最近检查/数据更新于 and the hero time read this.
  - `/live/questions.json` (edge cache 300 s): merged questions. Same-site only (Sec-Fetch-Site / Referer), AI/scraper UAs (incl. HeadlessChrome, curl, python-requests) → 403, 60 req/min/IP rate limit → 429. app.js merges it with the static per-locale data.json (UI, curated translations/approaches) and renders the modal client-side.
  - `/{loc}/q/{id}/` or `/{loc}/company/{id}/` that 404 on Pages (added after the last static build) → 302 to `/{loc}/?q_id=` / `?company=`.
  - Everything else passes through to GitHub Pages.
- Verified automatic runs (temporary `*/5` cron, then set back to `17 * * * *` at 01:51 ET): 2026-11-30 01:40:37 ET (finished 01:42:03) and 01:45:37 ET (finished 01:46:27), both 5/5 sources OK, 1425 questions; Worker logs show "cron fired" + "sync done"; live status.json matched.
- Check it: `curl -s https://interview.incidental.site/status.json` → lastRun within ~1 h, runner cloudflare-worker-cron. Logs: Cloudflare dashboard → Workers → interview-sync → Logs (observability on). If every source fails a run, the Worker logs `SYNC FAILED for every source` (console.error) and keeps the previous data.
- Manual run: `POST /__sync` with header `x-sync-key` (only if a `SYNC_KEY` secret is set; none is set now).
- Deploy the Worker: `cd worker && ln -sf ../../ai-style-library/node_modules node_modules && npx wrangler deploy` (env CLOUDFLARE_API_TOKEN); changing crons: also `PUT /accounts/{acct}/workers/scripts/interview-sync/schedules`.

## GitHub Actions (static pages)
- `.github/workflows/sync-deploy.yml`: on push to main (verified working 2026-11-30 01:31 ET) + manual + a daily backup schedule `41 9 * * *` (GitHub scheduled runs never fired here; harmless if skipped). Runs `scripts/sync.mjs` (Node runner of core.mjs), commits data/questions.json + meta.json only when changed, builds static pages (full /q/ pages, sitemap) and deploys Pages.
- Keepalive: `.github/workflows/keepalive.yml` (1st/15th) empty-commits if the last commit is ≥45 days old, so GitHub does not disable the backup schedule. Still relevant only for that backup; the Worker cron does not depend on it.
- Switch a source off: `"enabled": false` in data/sources.json, push, and redeploy the Worker (it bundles sources.json).
- No AI calls at runtime. Our text (24 答案思路, 7 per-type frameworks, UI) lives in `data/*.src.json`; `scripts/translate.py` was run once by hand to produce `data/i18n.json`. Upstream questions stay in their original language.

## Anti-scraping
- robots.txt: AI bots disallowed; data.json, status.json, /live/ disallowed for everyone; Googlebot/Bingbot allowed on pages.
- Cloudflare: proxied, zone AI-bot blocking on (GPTBot/CCBot/ClaudeBot → 403, Googlebot 200). Worker adds UA/same-site/rate-limit checks on /live/. No CAPTCHA, no paid features; zone Bot Fight Mode untouched.

## Stats
- events.js data-site=interview (whitelisted). Check: https://stats.incidental.site/api/summary?site=interview&internal=all&bots=1&days=1
