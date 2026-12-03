# Autodidact

Autodidact is a small framework for self-paced, MOOC-style courses that you write yourself. A course is a folder of YAML, Markdown and Python. The framework validates it, compiles it, and serves it as a static study app.

The teaching material is mostly links to other people's work: MIT OCW, Berkeley and Stanford course pages, 3Blue1Brown, papers, docs. The app supplies the practice around it:

- many small knowledge checks (multiple choice, numeric, tensor-shape prediction, click-the-buggy-line, put-in-order), each answered as "I'm sure" or "not sure"
- spaced review, plus a trouble list that puts confident misses (wrong answers marked "sure") first
- Python exercises that run in the browser (Pyodide) against hidden tests
- longer debugging and implementation labs (PyTorch is fine), downloadable as notebooks
- interview-style flashcards, timed "explain it out loud" prompts and optional external projects
- placement and exit diagnostics, unit checks, XP, streaks and switchable themes
- per-lesson Markdown notes, plus a notes page with export

It is a Vite + React single-page app with no backend. Progress and notes live in the browser behind a small storage interface that you can swap out (see [Progress, notes and storage](#progress-notes-and-storage)).

## Quick start

You need Node 20+ (see `.nvmrc`). Python 3 is optional and only used for `npm run check`.

```bash
npm install
npm start          # compiles the content, then serves http://localhost:5173
```

The repo ships one small example course, `courses/example`, which uses every activity type.

| Command | What it does |
| --- | --- |
| `npm run content` | Compile and validate every course. Lists every problem at once. |
| `npm run dev` / `npm start` | `content`, then the Vite dev server. |
| `npm run check` | `content`, then run every exercise and lab: each starter must fail its tests and each solution must pass. Labs that import torch need PyTorch; add `--skip-labs` to the Python script to check exercises only. |
| `npm run build` | `content`, typecheck, then a static build into `dist/`. |
| `npm run preview` | Serve `dist/` locally. |

## Using your own content

Keep your courses outside this repo, in a folder or a private repo of their own, and point the compiler at them. Content directories are resolved in this order:

1. `AUTODIDACT_CONTENT`: one or more paths separated by `:`, e.g. `AUTODIDACT_CONTENT=../my-courses npm start`
2. `autodidact.config.json` in the repo root (gitignored; copy `autodidact.config.example.json`):
   ```json
   { "content": ["courses", "../my-courses"] }
   ```
3. `courses/` (the example course)

Each path is either a folder of course folders or a single course folder. Relative paths are resolved from the repo root, and a missing path is an error, not a silent skip. Course ids must be unique across all paths.

## Content format

```
<course>/
  course.yaml              id, title, description, theme, domains, units, diagnostics, pages
  sources.yaml             SOURCE_ID: {title, author, url, type}
  sessions/<id>.md         one lesson: YAML frontmatter (its steps) + optional Markdown body
  exercises/<id>/          exercise.yaml, starter.py, solution.py, tests.py (test_* functions, plain asserts)
  labs/<id>/               lab.yaml, starter.py, solution.py, tests.py (unittest.TestCase classes)
  diagnostics/<id>.yaml    timed, auto-graded question sets
  pages/<id>.md            free Markdown pages linked from the course home
```

A lesson:

```markdown
---
id: gd01-loss-and-gradient
title: Losses and their gradients
domain: math
objective: Compute a mean squared error and its gradient by hand and in code.
activities:
- {type: video, title: "Gradient descent", url: "https://www.youtube.com/watch?v=IHZwWFHWa-w", source: THREEB1B_GD, minutes: 12, start: "0:00", end: "12:00"}
- {type: reading, source: D2L_GD, focus: "12.3.1 only, stop before the learning-rate section", minutes: 15}
- {type: note, body: "Short Markdown notes from the course author."}
- type: check
  questions:
  - id: gd01-shape
    type: shape                 # mcq | multi | numeric | shape | buggy-line | order
    prompt: "`X` is (32, 10) and `w` is (10,). Shape of `X @ w`?"
    answer: [32]
    explanation: Matrix times vector contracts the shared dimension.
- {type: exercise, id: mse}
- {type: lab, id: gd-loop}
- {type: interview, questions: [{id: gd01-iq, type: flashcard, prompt: "...", answer: "..."}]}
- {type: oral, prompt: "Explain one gradient step.", seconds: 90, criteria: ["...", "..."]}
- {type: project, title: "Build micrograd", url: "https://github.com/karpathy/micrograd", minutes: 240, parts: ["..."]}
- {type: diagnostic, id: entry}
---
Optional notes in Markdown.
```

The full schema is in [`framework/schema.ts`](framework/schema.ts). The compiler rejects unknown sources, exercises, labs and domains, duplicate question ids, and sessions that aren't in exactly one unit.

**Ids are progress keys.** Saved progress is keyed `<course id>/<kind>/<id>`. Renaming a course, lesson, question, exercise or lab id orphans the progress saved under it. Add new ids instead of renaming old ones, and add new units at the end, because diagnostic questions refer to units by position (`covers: 3`).

## Adding a course

1. Copy `courses/example` into your content folder and rename it.
2. Set a new `id` in `course.yaml`. It must be unique and you should never change it afterwards.
3. Add sources, lessons, exercises and labs, listing each lesson in a unit.
4. Run `npm run content` until it passes, then run `npm run check`.
5. Run `npm start`. The course appears in the library.

### Writing content with Claude

[`.claude/skills/course-authoring/SKILL.md`](.claude/skills/course-authoring/SKILL.md) is a Claude Code skill that covers the format, the question-writing conventions (single-idea questions, misconception distractors, no context-dependent prompts, how the sure/not-sure signal is used), how to link external sources, and the validation commands. Claude Code picks it up automatically in this repo. To use it from a separate content repo, copy or symlink the `course-authoring` folder into that repo's `.claude/skills/`.

## How learners use it

- **Lessons** is the course home: units in order, a Continue card, today's plan, and a Warm-up when spaced-review questions are due. Every lesson stays open; the order is only a suggestion.
- **A lesson is a step player.** Steps run one at a time (Back / Next, arrow keys), starting with a few warm-up questions from earlier lessons. A lesson completes when every step is done, and earns 0–3 stars.
- **Checks** take "I'm sure" (Enter) or "not sure" (Shift+Enter). Answers feed an SM-2-style scheduler: wrong answers come back in minutes, right-but-unsure ones the next day. Confident misses top the trouble list on the Progress page.
- **Unit checks** are generated: up to 8 mixed questions sampled from the unit's lessons.
- **Placement:** the `entry` diagnostic can mark a unit as known when all of its questions are answered right. That is reversible and earns no XP. An `exit` diagnostic compares against it.
- **Notes:** every lesson has a Markdown notes panel. Selected lesson text can be quoted into it, and the Notes page lists, searches and exports all of them.
- **Progress** shows stats, a heatmap, trouble spots, badges, the theme switcher and backup/restore.

## Progress, notes and storage

Everything the learner produces (answers, code drafts, lab state, notes, settings) is one flat map of records:

```ts
type RecordMap = Record<string, {value: unknown; modifiedAt: number}>;   // key: `<course>/<kind>/<id>`
```

All reads and writes go through one adapter, `Persistence` in [`framework/app/progress.tsx`](framework/app/progress.tsx):

```ts
interface Persistence {
  load(): {records: RecordMap; error: string | null; writable: boolean};
  save(records: RecordMap): void;     // throw on failure; the app shows it
}
```

The default adapter is `localPersistence` (browser localStorage). A failed load parks the unreadable data under a backup key and is never overwritten. Because every record has `modifiedAt`, two copies merge record by record with last-writer-wins, which is all a sync backend needs. Export and import (JSON) are on the Progress page, and notes also export as Markdown.

## Themes and gamification

Themes are CSS-variable sets in `framework/app/themes/` (`8bit` by default, plus `plain`), registered in `framework/app/themes.ts`. A course chooses its default theme and the learner can switch. XP, levels per domain, streaks and badges are computed from saved progress in `framework/app/engine.ts` and are never stored separately. XP rewards first-try correct answers, passing tests and cleared labs, not time spent.

## Layout

```
courses/example/           the example course
framework/schema.ts        the content schema (zod), shared by the compiler and the app
framework/compiler/        YAML/Markdown -> framework/generated/*.json + lab notebooks
framework/check/           runs exercise and lab tests against starters and solutions
framework/app/             the React app (pages, activity components, engine, notes, themes)
framework/public/py/       Pyodide worker + runner.py (the same runner the check script uses)
.claude/skills/            the course-authoring skill
```

## Hosting

`npm run build` produces a static site in `dist/`, so any static host works (Cloudflare Pages, Vercel, Netlify, GitHub Pages). Things to know:

- **Client-side routing.** The app uses browser history routes (`/c/<course>/s/<lesson>`), so the host must serve `index.html` for unknown paths. On Netlify that is `/* /index.html 200` in `_redirects`, on Vercel a rewrite of `/(.*)` to `/index.html`. Cloudflare Pages does it by default for an SPA with no `404.html`.
- **Content is compiled in at build time.** The build machine needs your content. If it lives in a private repo, give the build a read-only deploy key or token and clone it next to the framework before `npm run build`, or set `AUTODIDACT_CONTENT`.
- **The build output is public unless the host restricts it.** Compiled courses, including exercise and lab solutions, are plain JSON in `dist/`. App-level login does not hide them. For private content, put the site behind host-level access control (Cloudflare Access, Vercel or Netlify password protection).
- **Pyodide loads from jsDelivr** at runtime, so in-browser exercises need network access to `cdn.jsdelivr.net`.
- **Progress is per browser** until you plug in a synced `Persistence` adapter.

## License

Apache-2.0. See [LICENSE](LICENSE). Course content you write is yours and lives in your own content folder.
