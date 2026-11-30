# AI 求职题库 · AI Interview Bank

Publicly reported AI PM / AI engineer interview questions. Every question links to its public source (name, date, licence). Answer approaches are original, written by Incidental AI; upstream answers are never copied.

- Preview: https://siinxu.github.io/ai-interview-bank/ · Final domain (not bound yet): interview.incidental.site
- Stack: static site generator (`scripts/build.mjs`, no deps) → GitHub Pages via Actions.
- Data: `scripts/sync.mjs` (hourly GitHub Actions cron) → `data/questions.json`. Sources & licences: `data/sources.json`.
- Our text: `data/curated.src.json` (specific approaches), `data/frameworks.src.json` (per question type), `data/ui.src.json`; translated once by hand-run `scripts/translate.py` into `data/i18n.json`. The cron never calls an AI API.
- See HANDOFF.md.
