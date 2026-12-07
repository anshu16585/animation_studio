---
name: build-1-spec
description: Stage 1 of the build pipeline. Use to write a new feature spec or change an existing one — "write a spec for X", "spec out Y", "update the spec", "add this requirement to the spec", "the behavior changed, fix the spec". NOT for reviewing a spec (build-2-review-spec), planning (build-3-plan) or writing code.
---

# Stage 1: Build the spec

Write a spec for: **$ARGUMENTS**

## Read first

- The project profile (`## Build pipeline` in `CLAUDE.md`; see the `build` skill if it's missing) and every project standards doc it lists. The spec has to fit them. A spec that invents a second way to do auth, error handling or tenant scoping is wrong before it's written.
- `../build/references/SPEC-TEMPLATE.md` — the shape.
- `../build/references/SPEC-REVIEW-CHECKLIST.md` — what this spec will be reviewed against. Read it now, not after.
- `../build/references/VERIFICATION-OPERATIONS.md` — the checks you'll run before presenting.
- `../build/references/ESTIMATION.md` — only if the profile uses estimates.

## 1. Related work

List every file in the spec folder (recursively) by ID and title. It's cheap and it's how you find the spec that already covers part of this. Read in full any whose subject overlaps — the bar is "would my spec contradict it if I didn't read it?"

Then map each cross-cutting topic this feature touches (auth and permissions, tenant/team scoping, configuration, scheduling, error handling, data contracts, logging, notifications) to the spec or doc that owns it.

**Reference, don't redefine.** If a concept is owned elsewhere, link to it. If the existing definition isn't enough, flag it and decide with the user: extend the owning spec, or carve a stated exception. Never silently override it.

If an existing spec already covers this feature, extend it and follow *Updating an existing spec* below.

## 2. Say what you read, then ask

Before writing, tell the user: the specs and docs you read, the topic each owns, and your questions — doubts, design choices that could go either way, edge cases the request doesn't settle. Ask them with AskUserQuestion when they're multiple choice.

**Get answers before writing.** A spec written around an unasked question encodes a guess, and the guess is invisible by review time.

## Sizing

Match the spec to the change. A small, well-understood change may need three sections. Delete template sections with nothing real in them rather than padding them. If it needs no spec at all, say so and suggest the quick path from the `build` skill.

## 3. Write

Path: `<spec folder>/<PREFIX>-NNN-<kebab-name>.md`, next free NNN across the whole spec folder (subfolders included), so two specs never share a number. Status: Draft.

The two rules most often broken:

- **WHAT, not HOW.** No function names, file paths, signatures or algorithms-as-code in sections 1–13. If renaming a function would force a spec edit, that line is implementation creep. The Implementation Plan section is the exception and is written in stage 3, not now.
- **Don't invent requirements.** Every non-obvious rule cites where it came from (a person and date, a doc, a ticket, existing behavior), and the cited source must exist — open it. Where you're guessing, write `[OPEN]` with the question and who can answer it. Where you're assuming, mark it `[DIRECTIONAL]`.

Every acceptance criterion names the test tier that will prove it (unit, integration, end-to-end, database).

## 4. Pre-submit verification

Run the operations in `../build/references/VERIFICATION-OPERATIONS.md` that apply and **paste the evidence** — the grep and its hit count, the reference table, the replayed example. "I considered V1" is not evidence; an empty result is (paste the command and `0 hits`).

If you can't produce an output line for an operation, you haven't done it. Don't present the spec yet.

## 5. Present

Show the spec path, the verification evidence and the open questions. Iterate until the user approves — the spec is the permanent artifact, so a wrong one is cheapest to fix now.

Then suggest `build-2-review-spec`. Don't plan or write code in this stage.

---

## Updating an existing spec

The body answers "what is true now"; the Decision Log answers "how it got here."

- **Rewrite the affected prose in place.** Never `**Update 2026-08-14:** now also does X`, never the old sentence left beside the new one.
- **Add one dated Decision Log row**: decision, rationale, impact. A non-decision edit (restructure, renumber) gets a Changelog row instead.
- **Relocate, don't drop.** A removed fact lands somewhere (a row, a cross-reference) unless it was speculation or a duplicate.
- **Resolve an open question by rewriting the line**, not by answering underneath it. A stated *lean* is not a decision.
- **Whole spec replaced** → delete or archive the old one; don't leave it live with a SUPERSEDED banner.
- **Re-run the implementation-creep check.** Creep builds up across revisions.

Show the user the diff of what you rewrote, not just the new file. Run V1 (decision-change propagation) on every edit: a changed decision is exactly what leaves stale references behind.
