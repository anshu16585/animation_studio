---
name: build
description: Use whenever the user gives a requirement, feature request or change to build — "add X", "build the Y flow", "I need Z", "continue where we left off", "what's next on this feature". Runs the spec-driven pipeline (spec → review spec → plan → implement → code review) and routes to the right stage based on what already exists. A one-line fix or config tweak takes the quick path described here instead.
---

# Build pipeline

Every requirement goes through five stages, each its own skill:

```
build-1-spec ──▶ build-2-review-spec ──▶ build-3-plan ──▶ build-4-implement ──▶ build-5-review-code
     ▲                    │                                       ▲                       │
     └──── findings ──────┘                                       └──────── fixes ────────┘
```

| Stage | Skill | In | Out | Gate before moving on |
|---|---|---|---|---|
| 1 | `build-1-spec` | a requirement | a spec file in the project's spec folder | user approves the spec |
| 2 | `build-2-review-spec` | a spec | findings only (read-only) | no Blockers left |
| 3 | `build-3-plan` | a reviewed spec | the spec's Implementation Plan section | user approves the plan |
| 4 | `build-4-implement` | a spec with a plan | one commit per sub-phase, each passing the verify command | full verify green |
| 5 | `build-5-review-code` | a diff | findings against the code-review checklist | Status CLEAN, or fixes go back to stage 4 |

Shared reference files live in this skill's `references/` folder; the stage skills point at them.

## 0. Load the project profile

Read the project's `CLAUDE.md` for a `## Build pipeline` block (template below). It tells every stage where specs live, the spec ID prefix, the verify command and which project docs are the standard.

If the block is missing: find the likely values yourself (an existing `docs/specs/` folder, `package.json` scripts, a `Makefile`), show the user what you found, and offer to add the block to `CLAUDE.md`. Don't guess silently — the verify command especially.

```markdown
## Build pipeline
- Spec folder: docs/specs/
- Spec ID prefix: SPEC            # specs are SPEC-001-kebab-name.md
- Verify command: pnpm verify     # lint + typecheck + tests; must pass before every commit
- Project standards (read by every stage, if present):
  - docs/ARCHITECTURE.md          # the seams: auth, data access, errors, logging
  - docs/DATA-MODEL.md            # existing schema
  - docs/CONVENTIONS.md           # project rules the code review checks against
- Estimation: story points        # or "none"
- Plan phases: backend, frontend, data migration
```

## 1. Decide: pipeline or quick path

Use the **quick path** (no spec) only when all of these hold:

- You can state the acceptance criterion in one sentence.
- It needs no design decision between two defensible options.
- It changes nothing another system or user depends on (an API shape, a column, an enum value, a public function).
- It isn't the third small fix in the same area recently. Repeated small fixes are a missing spec.

Quick path: say in one or two sentences which files change and the approach, get a yes, make the change, run the verify command, commit. The quick path skips the ceremony, never the gates: verify green, one commit per logical change, docs updated in the same diff if behavior or setup changed.

Otherwise, run the pipeline. If you're unsure, say which way you lean and why, and ask.

## 2. Find where the feature stands, then run that stage

| What exists | Run |
|---|---|
| No spec | `build-1-spec` |
| Spec, never reviewed (status Draft) | `build-2-review-spec` |
| Spec reviewed, no Implementation Plan | `build-3-plan` |
| Plan with unticked sub-phases | `build-4-implement`, from the first unticked sub-phase |
| All sub-phases ticked, branch not reviewed | `build-5-review-code` |
| Review clean | Done. Offer a PR description and mark the spec Built |

Say which state you found and why before running anything. If the evidence disagrees (a plan that doesn't match the branch's commits, commits with no spec), ask rather than pick.

## 3. Between stages

Stop at each gate in the table above and get the user's go-ahead. Don't run two stages in one turn unless the user asked you to ("run it end to end"); even then, still stop at Blockers and at the plan approval.

When a stage sends work back (review Blockers → stage 1, code-review fixes → stage 4), say so plainly and run that stage again.

## Rules that hold in every stage

- **The spec is the permanent record.** It carries its own plan; there is no separate plan file. Code, migrations and commit messages never reference a plan step, phase number or `.claude/` path — they describe behavior.
- **Don't restate rules across files.** Stage skills point to the checklists in `references/` and to the project's own docs. A rule copied into a second place becomes a second copy to keep in sync.
- **Evidence over opinion.** A claim about the code or a spec is backed by something you opened, ran or grepped, and you show it.
- **Proportionality.** No defensive branch, retry, fallback, abstraction or config option without a concrete input that triggers it.
