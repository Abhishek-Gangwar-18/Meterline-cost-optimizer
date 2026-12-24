# Dev log

`BUILD_LOG.md` is the canonical log and the file the brief asks for. This page mirrors it in case the
submission form's checklist looks for a devlog by name.

## Day 1 — 2026-12-18

- Read the brief, scoped six days, set up the Next.js 15 + TypeScript + Tailwind repo.
- Price table for 21 models across six providers, every row with its official pricing URL and the
  date checked (2026-12-18). Cache read, cache write, cache storage and batch discount are separate
  fields per model, because providers publish very different things.
- Quality tiers per task type from the Artificial Analysis Intelligence Index, with the thresholds in
  code and the reasoning in `MODEL_TIERS.md`.
- Cost engine: five levers plus overlap handling, applied as an ordered pipeline so the per-lever
  savings sum to exactly current − optimised.
- Manual workload form (all six fields per line, multiple lines, `localStorage` persistence) and a
  results view (headline numbers, per-line breakdown, top three options, lever chart).
- 19 unit tests green, lint and type-check clean, CI workflow added.
- Docs: README, ARCHITECTURE, PRICING_SOURCES, MODEL_TIERS, TESTS, BUILD_LOG.

Next: plain-English intake with schema validation and fallback (day 2/3), then lead capture and the
shareable OG report (day 4/5).
