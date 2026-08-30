# Instructions for working in this repo

Read `README.md` (setup/day-to-day) and `ARCHITECTURE.md` (requirements,
system design, engineering standards — Section 8 in particular) before
making changes. This file only covers the *process* of making a change; it
doesn't duplicate what those two already say.

## Every change: keep the docs in sync

`README.md` and `ARCHITECTURE.md` describe what's true about this project
right now. A change that isn't reflected there is only half done — the next
session (human or Claude) will read stale docs and make a decision based on
wrong information. So before finishing any change:

1. **Update `README.md`** if the change affects anything it documents:
   - a new/changed/removed `npm` script → "Local Setup"
   - a new dependency, tool, or part of the stack → "Stack"
   - a new/changed CI job, deploy step, or environment → "Build & Deploy
     Pipeline" or "Branch → Environment Mapping"
   - a new secret or environment variable → "Secrets & Environment
     Variables"
   - any other command or step a future reader would need in order to run,
     test, or deploy the project
2. **Update `ARCHITECTURE.md`** only for structural/requirements-level
   changes — new phase, new component in the system diagram, a changed
   decision. It's a versioned, approved document (see its changelog at the
   top): bump the version and add a changelog line when you edit it, don't
   silently rewrite it. Most day-to-day changes (a new component, a new
   test) do **not** need an ARCHITECTURE.md edit.
3. If neither applies (e.g. a pure refactor with no behavior or setup
   change), say so explicitly rather than skipping the check silently —
   confirm you considered it.

The PR template (`.github/PULL_REQUEST_TEMPLATE.md`) has a checklist item
for this — don't check it off without actually looking.

## Engineering standards (see ARCHITECTURE.md Section 8 for the full version)

- **SOLID, applied at this project's actual size** — don't over-engineer a
  small static site, but do keep the basics: components take data as props
  instead of reaching into `profile.json`/`loadProfile()` themselves (this
  is what makes them unit-testable in isolation and reusable); one
  component/module does one job; new profile sections should be addable
  without editing unrelated components.
- **Tests**: every new component or data-access function gets its own
  `*.test.tsx`/`*.test.ts` — unit-level (fixed props/fixtures), not only
  integration tests against the real `profile.json`. `App.test.tsx` stays
  an integration test that checks composition, not per-component detail.
- Conventional Commits (`feat`, `fix`, `chore`, `refactor`, `docs`, `style`,
  `test`, `ci`) — see ARCHITECTURE.md Section 8.2.
- Comments explain *why*, not *what* — see ARCHITECTURE.md Section 8.3.
- Before every push: `npm run build`, `npm run lint`, `npm run format:check`,
  `npm run test` must all pass clean (this is exactly what CI runs).

## Branching

Never push directly to `develop`, `uat`, or `main`. Feature branches →
PR into `develop` → PR into `uat` → PR into `main`. See README.md's
"Branch → Environment Mapping" and ARCHITECTURE.md Section 8.1.
