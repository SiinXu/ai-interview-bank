<p align="center">
  <a href="https://interview.incidental.site/en/"><img src="docs/assets/banner.webp" alt="AI Interview Bank — flashcard-style home page with a hero photo of index cards and a lemon highlighter" width="100%"></a>
</p>

<h1 align="center">AI Interview Bank</h1>

<p align="center">
  <a href="https://interview.incidental.site/"><img alt="Live site" src="https://img.shields.io/badge/live-interview.incidental.site-FFE14D?style=flat-square&labelColor=2b2a27"></a>
  <a href="https://interview.incidental.site/status.json"><img alt="Updated hourly" src="https://img.shields.io/badge/updates-hourly%20(Cloudflare%20cron)-f6efe0?style=flat-square&labelColor=2b2a27"></a>
  <a href="#data-sources-and-licences"><img alt="Licence: per source" src="https://img.shields.io/badge/licence-per%20source%20(Apache--2.0%20%7C%20CC--BY--4.0%20%7C%20link--only)-e9e2d0?style=flat-square&labelColor=2b2a27"></a>
</p>

<p align="center"><b>Publicly reported AI PM and AI engineer interview questions, each linked to its real source, with answer approaches written by us.</b></p>

---

## Screenshots

<table>
  <tr>
    <td width="68%" valign="top"><img src="docs/assets/desktop.webp" alt="Desktop: hero, stats band and featured questions"><br><sub>Desktop home (English)</sub></td>
    <td width="32%" valign="top"><img src="docs/assets/mobile.webp" alt="Mobile home at 390 px"><br><sub>Mobile, 390 px</sub></td>
  </tr>
  <tr>
    <td valign="top"><img src="docs/assets/modal.webp" alt="Question detail modal with answer approach, source, date and licence"><br><sub>Question detail: approach, source link, date and licence</sub></td>
    <td valign="top"><img src="docs/assets/mobile-practice.webp" alt="Practice mode on mobile"><br><sub>Practice mode, mobile</sub></td>
  </tr>
</table>

## Features

| | |
|---|---|
| 🗂️ **Real, sourced questions** | 1,400+ questions from public sources. Every card shows the source name, date and licence and links to the original page. Nothing is invented; if a source names no company, the card says *Unattributed*. |
| ✍️ **Our own answer approaches** | Specific approaches for selected questions plus a framework for each question type, all written by Incidental AI. Upstream answers are never copied. |
| 🔎 **Filters and search** | Company, role (AI PM, AI engineer, ML engineer, data scientist), type (product sense, LLM system design, ML fundamentals, coding, behavioural, cases & metrics, prompts & evals) and difficulty. Filters live in the URL, so a filtered view can be shared. |
| 🃏 **Practice mode** | Draw a random card, think it through, then reveal the approach. |
| 🏢 **Company pages** | One page per company with every question attributed to it. |
| 🌐 **10 languages** | Simplified Chinese (default), Traditional Chinese, English, Japanese, Korean, Malay, Vietnamese, French, Spanish and German. Upstream questions stay in their original language. |
| 🪟 **Shareable previews** | Click anywhere on a card to open a centred modal on desktop or a bottom sheet on mobile. The URL (`?q_id=`) can be shared; Esc, Back and the backdrop close it. |
| 🌙 **Light and dark** | Flashcard look: cream cards, pencil grey, lemon highlights, handwritten headings. |

## Data sources and licences

| Source | Licence | What we take |
|---|---|---|
| [Exponent question pages](https://www.aced.io/questions) (candidate reports) | No open licence (all rights reserved) | Question title, company tags and last-asked date only, plus a link. No answers or discussion. |
| [LLM Interview Questions and Answers Hub](https://github.com/KalyanKS-NLP/LLM-Interview-Questions-and-Answers-Hub), Kalyan KS | Apache-2.0 | Question stem + link |
| [RAG Interview Questions and Answers Hub](https://github.com/KalyanKS-NLP/RAG-Interview-Questions-and-Answers-Hub), Kalyan KS | Apache-2.0 | Question stem + link |
| [data-science-interviews](https://github.com/alexeygrigorev/data-science-interviews), Alexey Grigorev & contributors | CC-BY-4.0 | Question stem + link |
| [LLMs_interview_notes](https://github.com/km1994/LLMs_interview_notes), km1994 | Apache-2.0 | Question stem + link (shown on the Chinese pages) |

The full list, with live per-source status, is on the [Sources page](https://interview.incidental.site/en/sources/). Each source can be switched off with `"enabled": false` in [`data/sources.json`](data/sources.json).

## How it stays up to date

```text
Cloudflare Worker cron (hourly, 17 * * * *)
  └─ Durable Object "Sync": one job per alarm
       ├─ fetch each public source (scripts/core.mjs)
       ├─ dedupe by normalised question stem
       ├─ per source: keep the previous rows if a fetch fails or the count drops by more than half
       └─ publish  /status.json  (real run time, per-source status)
                   /live/questions.json
GitHub Actions (on push, plus a daily backup) ─ static build ─▶ GitHub Pages
```

- **Hourly, unattended.** A Cloudflare Worker cron trigger does the sync; it does not depend on GitHub scheduled Actions.
- **Real timestamps.** The "last checked" and "data updated" times on the site come from the Worker-written [`/status.json`](https://interview.incidental.site/status.json).
- **No AI at runtime.** The sync only fetches and parses public pages. Our approach text and UI strings were translated once, by hand, ahead of time.
- **Anti-scraping.** Cloudflare blocks AI crawlers, `robots.txt` disallows AI bots and the data paths, and the live data endpoint accepts same-site requests only, with a rate limit. Search engines can still index the pages.

## Tech stack

- **Site:** dependency-free Node static generator ([`scripts/build.mjs`](scripts/build.mjs)) and vanilla JS/CSS ([`web/`](web/)). Fonts: Caveat, Geist and Geist Mono.
- **Hosting:** GitHub Pages behind Cloudflare at [interview.incidental.site](https://interview.incidental.site/).
- **Sync:** Cloudflare Worker + Durable Object (SQLite) in [`worker/`](worker/), sharing fetch and dedup code with the Node runner [`scripts/sync.mjs`](scripts/sync.mjs).
- **Analytics:** first-party, cookie-free incidental-stats events.

## Develop

```bash
node scripts/sync.mjs     # fetch sources into data/ (optional)
node scripts/build.mjs    # build the static site into site/
cd worker && npx wrangler deploy   # deploy the sync Worker (needs Cloudflare credentials)
```

---

<p align="center"><sub>Made by <a href="https://incidental.site">Incidental AI</a>. Questions belong to their sources; answer approaches © Incidental AI.</sub></p>
