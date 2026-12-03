---
name: course-authoring
description: Write or edit Autodidact course content (course.yaml, sources.yaml, session Markdown with activities, quiz questions, Python exercises, PyTorch labs, diagnostics) and validate it. Use when asked to add a course, unit, lesson, quiz, exercise, lab or diagnostic, to link external material (MIT OCW, Berkeley, 3Blue1Brown, papers, docs) into a lesson, or to fix a failing `npm run content` / `npm run check`.
---

# Authoring Autodidact courses

A course is a folder of YAML, Markdown and Python. The framework compiles it to JSON and the app renders it.
The schema is `framework/schema.ts` in the framework checkout (zod). Read it when in doubt; it is the source of
truth, and this file only summarises it. `courses/example/` in the framework repo uses every activity type; copy
from it.

## Where content lives

Content is usually in its own folder or repo, not in the framework repo. The compiler reads course folders from:

1. `AUTODIDACT_CONTENT` (one or more paths, `:`-separated), else
2. `autodidact.config.json` in the framework root: `{"content": ["courses", "../my-content"]}`, else
3. `courses/` in the framework repo.

Each path is either a folder of course folders or a single course folder (one that has a `course.yaml`).
Paths are relative to the framework root.

## Validate after every change

From the framework checkout:

```bash
npm run content          # compile + schema/cross-reference validation; lists every problem at once
npm run check            # also runs code: every starter must FAIL its tests, every solution must PASS
python3 framework/check/check_courses.py --skip-labs   # exercises only (no PyTorch needed)
```

Working from a content repo? Point the framework at it:
`AUTODIDACT_CONTENT=$PWD npm --prefix ../autodidact run content` (adjust the path to the framework checkout).

Don't report work as done until `npm run content` passes, and `npm run check` too if you touched code.

## Layout of one course

```
<course>/
  course.yaml              id, title, description, theme, domains, units, diagnostics, pages
  sources.yaml             SOURCE_ID: {title, author, url, type}
  sessions/<id>.md         one lesson: YAML frontmatter (activities) + optional Markdown body
  exercises/<id>/          exercise.yaml, starter.py, solution.py, tests.py
  labs/<id>/               lab.yaml, starter.py, solution.py, tests.py
  diagnostics/<id>.yaml    placement / exit tests
  pages/<id>.md            free Markdown pages linked from the course home
```

`course.yaml`:

```yaml
id: example                  # progress-key prefix: NEVER rename once anyone has progress
title: Gradient descent in an afternoon
description: One sentence.
theme: 8bit                  # 8bit | plain
domains:                     # skill areas used for XP levels and diagnostic scoring
- {id: math, name: Math, color: '#a855f7'}
diagnostics: [entry]         # files in diagnostics/
pages: [{id: about, title: About this course}]
units:                       # the course order; each session must be in exactly one unit
- title: Losses and gradients
  sessions: [gd01-loss-and-gradient]
```

## Ids are progress keys

Saved progress is keyed `<course id>/<kind>/<id>`. Renaming a course, session, question, exercise or lab id
orphans the learner's progress for it. Never rename or reuse ids in a course that is in use; add new ones.
Question ids must be unique across the whole course (prefix them with the session id: `gd01-mse-value`).
Ids use letters, digits, `.`, `_` and `-`.

If a diagnostic uses `covers: <unit number>`, unit numbers are 1-based positions in `units`. Add new units at
the end, or you shift what existing diagnostic questions point at.

## A session

```markdown
---
id: gd01-loss-and-gradient
title: Losses and their gradients
domain: math                 # one of the course's domains
objective: One sentence, starting with a verb, that a learner can check themselves against.
boss: false                  # true = checkpoint / timed mock, drawn as a boss node
activities:
- {type: reading, source: D2L_GD, focus: "12.3.1 only, stop before the learning-rate section", minutes: 15}
- {type: video, title: "...", url: "https://www.youtube.com/watch?v=...", source: THREEB1B_GD, minutes: 12, start: "4:10", end: "16:00"}
- {type: note, body: "Short Markdown written by the course author."}
- type: check
  questions: [...]           # see below
- {type: exercise, id: mse}
- {type: lab, id: gd-loop}
- type: interview            # open questions as flashcards, self-graded
  questions: [{id: ..., type: flashcard, prompt: ..., answer: ..., source: https://...}]
- {type: oral, prompt: "Explain X out loud.", seconds: 90, criteria: ["...", "..."]}
- {type: project, title: "...", url: "https://...", source: MICROGRAD, minutes: 240, parts: ["...", "..."], note: "..."}
- {type: diagnostic, id: entry}
---
Optional Markdown notes, shown below the steps.
```

Activities run one at a time as steps. `project` is optional and never blocks completion. YouTube URLs are
embedded and clipped to `start`/`end` (seconds or `m:ss`); other video URLs render as links.

## Linking external material

The course teaches through other people's material; the app adds practice. So:

- Put every source in `sources.yaml` once, with a stable UPPER_SNAKE id, and cite it from `reading`, `video` or
  `project` steps. Use the canonical URL (MIT OCW, Berkeley, Stanford course pages, 3Blue1Brown, arXiv abs
  pages, official docs, the author's GitHub).
- `focus` says exactly what to read or watch and when to stop (section numbers, timestamps). "Read chapter 3"
  is not a focus. Give honest `minutes`.
- Check that each URL resolves before adding it (`curl -sIL <url>`). Don't invent URLs, section numbers or
  timestamps; if you can't verify one, leave it out and say so.
- Don't copy the source's text into notes or questions. Paraphrase, and quote at most a short phrase.

## Questions (check, interview, diagnostic)

Types: `mcq` (answer = option index), `multi` (answer = list of indexes), `numeric` (`answer`, `tolerance`,
optional `unit`), `shape` (answer = list of ints, or `error` if the op raises), `buggy-line` (`code`, answer =
1-based line numbers), `order` (`items` written in the correct order; the app shuffles), `flashcard` (open
question; `answer` is the model answer). Every non-flashcard question needs an `explanation`. Prompts,
options and explanations are Markdown. There is no LaTeX rendering: write math in plain text or Unicode
(`f′(w) = 2(w − 3)`, `∂L/∂ŷ`), and put code in backticks.

The learner answers with **"Check — I'm sure"** or **"Check — not sure"**. A wrong answer given as "sure" is a
*confident miss*. Wrong answers come back within minutes and right-but-unsure ones the next day, and confident
misses top the learner's trouble list. Write questions that make that signal informative:

- Each question tests one idea, and can be answered without scrolling back to the reading.
- Distractors are real misconceptions (the wrong sign, a summed rather than averaged gradient, an off-by-one
  shape), not obviously silly options. A learner who half-knows the idea should be tempted.
- Prefer `numeric`, `shape`, `buggy-line` and `order` over `mcq` where they fit: they are harder to guess.
- Avoid "all of the above", negations stacked on negations, and options that differ only in wording.
- The explanation says why the answer is right *and* why the tempting wrong option is wrong.
- 3–6 check questions per lesson is typical. Interview flashcards go in `interview`, not `check`.

Questions from every lesson also feed warm-ups, unit checks and spaced review, so they must stand alone:
no "as above", "in the video", "this lesson".

## Exercises (run in the browser, Pyodide)

`exercise.yaml`: `title`, `prompt` (the spec), `minutes`, `hint`, optional `domain`.
`starter.py` defines the function signatures and raises `NotImplementedError`. `solution.py` is a reference
solution. `tests.py` defines `test_*` functions with plain `assert`s (a docstring becomes the test's label);
it runs in the same namespace as the learner's code, so it can use what the code imports. Only the standard
library and NumPy are available in the browser. Tests should check edge cases and properties (shapes,
invariances, finite differences), not just one example.

## Labs (run locally or in Colab)

`lab.yaml`: `title`, `scenario`, `minutes`, `criteria`, `hints`, optional `rubric` (timed plan).
`starter.py` is buggy or incomplete code; `solution.py` is fixed; `tests.py` defines `unittest.TestCase`
classes. Labs may import torch; the app ships them as downloadable notebooks. Debugging labs are good: plant
realistic bugs (wrong sign, missing `zero_grad`, wrong mask, leaked eval mode) that the tests catch.

## Diagnostics

```yaml
id: entry                    # must match the file name and be listed in course.yaml `diagnostics`
title: Placement check
minutes: 10
questions:
- {id: entry-u01-a, covers: 1, domain: math, type: numeric, prompt: ..., answer: 4, tolerance: 0, explanation: ...}
```

Every diagnostic question needs a `domain`. `covers` (1-based unit number) lets placement mark a unit as known;
use at least two questions per unit you want placement to skip. Diagnostic questions should not duplicate
lesson questions, and an exit diagnostic should not share items with the entry one.

## Before you finish

1. `npm run content` passes.
2. `npm run check` passes (or `--skip-labs` if PyTorch is unavailable, and say so).
3. No existing ids were renamed; new units were added at the end.
4. Every new URL was checked.
