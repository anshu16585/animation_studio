---
name: build-3-plan
description: Stage 3 of the build pipeline. Use to write the Implementation Plan section of a reviewed spec — "plan this spec", "break this into phases", "how should we build this". Writes the plan into the spec itself; no code.
---

# Stage 3: Plan the spec

Plan the implementation of: **$ARGUMENTS** (a spec ID or path)

## 1. Research

- The spec.
- The project profile and standards docs from `CLAUDE.md` — especially what goes in which layer.
- `../build/references/SPEC-TEMPLATE.md`, section 14 — the plan's shape.
- `../build/references/ESTIMATION.md` — if the profile uses estimates.
- **The existing code this will touch.** Open it. A plan written against an imagined codebase gets rewritten in phase one.
- **One or two of the closest existing implementations** in this repo. Matching what's there beats inventing.

If the spec isn't marked Reviewed, say so and suggest `build-2-review-spec` first.

## The split

Section 14 is the spec's operational half: files, order, gates, sizing. Sections 1–13 are behavior. Don't re-specify behavior in the plan; if a phase needs a rule the spec doesn't state, fix the section that owns it (back to `build-1-spec`).

The plan must be self-contained: a fresh session can pick it up cold without this conversation.

## Phases

Use the phase shape from the project profile; the default is **Phase 1 backend/data, Phase 2 frontend, Phase 3 data migration** (write "none" under Phase 3 rather than dropping it). Three at most — a plan wanting a fourth phase has found sub-phases.

Split a large phase into **sub-phases**. Each sub-phase is **one commit that passes the verify command on its own**. A sub-phase that can't be verified alone is drawn wrong: merge it with its neighbour or split the gate.

Gates are concrete: "AC-3 and AC-5 tests green", "RLS tests for `fixtures` pass". Not "looks right".

Typical order: schema/migration + its tests → server logic + its tests → API/route + tests → UI. Lower layers land first because that's where the logic and the cheapest tests live.

## 2. Validate before presenting

- **Against the standards** — layer boundaries, and proportionality: is any phase adding defensive code, an abstraction or a config option nothing needs yet?
- **Against the spec** — only what's specified. The plan is where scope creep enters looking like thoroughness.
- **Against the scale** (if estimating) — phase-level points, one composed story total, nothing at 13.
- **Against length** — one line per checkbox, naming its rule ID or AC. The argument for a choice goes in the Decision Log, not the task.

## 3. Approval gate

**Present a summary and get the user's agreement before writing the plan into the spec.** The summary covers: phases and gates, files touched (path + what changes), interfaces or types later phases depend on, integration points, and any open decision.

## 4. Then

Write section 14 into the spec and add a Changelog row. There is no separate plan file.

Suggest `build-4-implement`.
