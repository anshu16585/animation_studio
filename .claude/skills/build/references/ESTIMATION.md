# Estimation

Used in a spec's Implementation Plan when the project profile says `Estimation: story points`. Skip this file when it says `none`.

- **Story points, not hours or days.** Points measure complexity + effort + uncertainty. Working with AI changes how fast points get done (velocity), never what a story is worth.
- **Scale:** Fibonacci 1, 2, 3, 5, 8, 13.
- **13 means split the story**, not "a large 8". Don't record a 13; split, then estimate the parts.
- **Phase-level points**: each phase heading carries its own (`### Phase 1: Backend — 3 SP`). Sub-phases get no number of their own.
- **One story total, composed, not summed.** Backend 3 + Frontend 3 is roughly a 5-point story, because shared understanding and setup overlap. If the composed total lands on 13, split the story; don't report the phases as separate stories to dodge it.
- **Anchor on reference stories**, not the clock. Keep two or three built specs as anchors ("SPEC-002 was a 3") and compare.

Rough anchors to start from until the project has its own:

| Points | Looks like |
|---|---|
| 1 | Copy or config change, one file, obvious test |
| 2 | One small behavior in one layer, known pattern |
| 3 | One behavior across two layers, or one new table with access rules and tests |
| 5 | A feature slice across database, server and UI with a few edge cases |
| 8 | Several interacting behaviors or a new pattern the codebase hasn't used yet |
| 13 | Split it |
