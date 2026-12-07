---
name: build-4-implement
description: Stage 4 of the build pipeline. Use to build a spec from its Implementation Plan, sub-phase by sub-phase, committing and verifying each — "implement the spec", "build phase 1", "continue implementing", "fix the review findings".
---

# Stage 4: Implement the spec

Implement: **$ARGUMENTS** (a spec ID or path; empty means the only spec with an unfinished plan)

## Prerequisites

Read the spec, including section 14 — phases, sub-phases and the gate for each. That section is the plan. If it's missing or too thin to build from, stop and say so; that's a fix for `build-3-plan`, not something to improvise.

Also read the project standards docs from `CLAUDE.md` — they're what stage 5 reviews against — and `../build/references/CODE-REVIEW-CHECKLIST.md`, so you write to the standard rather than fix to it later.

**Resuming:** work out which sub-phases are done from the plan's checkboxes and the branch's commits, then confirm the pick-up point with the user before writing anything. Resume is exactly when the two can disagree.

For a large plan, agree the scope for this session. One sub-phase per session is a sound default when each ends in a verified commit.

**Fixing review findings:** treat each Blocker and Should-fix from stage 5 as a task; same loop, same gates.

## Branch

Work on a branch off the main branch, never on main. Name it after the spec (`spec-007-umpire-rotation`) unless the project says otherwise. Work already on a branch stays there.

## The loop, per sub-phase

1. Build the sub-phase, tests included.
2. Run the verify command, plus the sub-phase's own gate if it's narrower.
3. **Commit.** One commit per sub-phase; the message describes the behavior change. Never mention a phase number, plan step or `.claude/` path in it.
4. Tick the sub-phase's checkboxes in section 14 and note the commit SHA beside its gate.

Update section 14 as you go, not at the end — a session can die mid-phase, and those checkboxes are what the next one reads.

**Don't batch sub-phases.** The point is that a failure traces to one commit.

## While building, watch for

- **Unsized defensive code.** Before adding a retry, fallback, guard or abstraction, name the concrete input that triggers it. If you can't, don't add it.
- **A second way to do something that already has one.** Auth, data access, error shaping, tenant scoping and logging each have one home in the codebase. Call it; don't reimplement it.
- **The plan being wrong.** Stop and say so rather than silently diverging. A plan edit is cheap.

## Delegating

For work that parallelizes cleanly, a subagent per unit is fine, but give it a contract: which files it owns, which interfaces and types it must use, and how its output connects. Subagents without file ownership collide; without the interface they invent a second one.

## Finishing

- Verify command green on the whole branch.
- Docs changed in the same diff if this changed a convention, a setup step or a test layer.
- Anything deliberately deferred is written down (a `tech-debt/` note or an issue) with what would trigger doing it.

Then suggest `build-5-review-code`.
