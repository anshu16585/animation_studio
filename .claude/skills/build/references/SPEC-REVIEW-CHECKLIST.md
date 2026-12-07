# Spec review checklist

What to check in a spec before anyone plans or builds against it. Used by `build-1-spec` (author, before presenting) and `build-2-review-spec` (reviewer). Project rules in the docs listed in `CLAUDE.md` add to this list and win where they differ.

## Before forming an opinion

**Run the operations in `VERIFICATION-OPERATIONS.md` and paste their evidence** before listing any finding. Say which specs and docs you consulted and the topic each owns.

## Scope and shape

- [ ] Says **what** the system does, not **how** it's built (see Implementation creep).
- [ ] About one thing. Three loosely related features are three specs.
- [ ] Every requirement is testable — someone could write the test from the sentence alone.
- [ ] Targets that are numbers are stated as numbers. "Improve performance" is not a requirement.
- [ ] Out of scope is stated, not implied.
- [ ] **Nothing required is missing.** Every other check catches a violation; this one catches an omission.

## Invented requirements

The most common and most expensive defect: a rule nobody asked for is painful to remove once code depends on it.

- [ ] Every non-obvious rule traces to a stated source (a person and date, a doc, existing behavior, a ticket). An unsourced rule is a proposal and is marked as one.
- [ ] **The cited source exists.** Open it.
- [ ] No general best practice dressed as a business rule ("data should be validated").
- [ ] Guesses are marked `[OPEN]` with who can answer; assumptions are marked `[DIRECTIONAL]`.

## Implementation creep

These belong in the Implementation Plan (section 14) or in code, not in sections 1–13:

- function or component names and signatures
- file paths, module layout, package boundaries
- step-by-step handler logic, or an algorithm written as code
- table and column names *as a design* (naming an entity is fine; DDL is not)
- "follows the X pattern" / "uses the Y library"
- counts of structural things ("three helpers", "two migrations")

Test: if renaming a function without changing behavior would force a spec edit, that line is creep.

Exception: a spec whose subject *is* the schema describes it as a column table (name · type · nullable · default · constraint · notes), never as DDL. The migration stays the one executable copy.

Creep builds up across edits, so check on every revision, not only the first draft.

## Coverage of the hard parts

- [ ] **Errors** — what fails, and what the caller sees.
- [ ] **Boundaries** — empty lists, nulls, missing optional fields, zero rows.
- [ ] **Concurrency** — two at once, or the same one twice.
- [ ] **Volume and pagination** — how many rows, and what happens past one page.
- [ ] **Timeouts** — what a slow dependency does.
- [ ] **Missing or invalid configuration.**
- [ ] **Isolation** — what a cross-tenant/cross-team/cross-user access attempt does.

## Contracts

- [ ] Each operation states inputs and types, validation failures, an error code per failure class, and whether each failure is retryable.
- [ ] Pre- and post-conditions are explicit.
- [ ] Every acceptance criterion names the test tier that proves it.
- [ ] Personal-data fields are identified.
- [ ] New configuration is listed: name, required or not, and what a missing value does.
- [ ] Log events worth keeping are named, with field names consistent with existing ones.

## Fit with the project

- [ ] Logic lands in the layer the project's standards say it belongs in.
- [ ] Access rules are expressed the way the project expresses them (permissions over role names where supported).
- [ ] Scoped data states the isolation requirement.
- [ ] Retryable operations are idempotent, and the spec says what a repeat call returns.
- [ ] Where this differs from how the codebase already solves a similar problem, the difference is deliberate and stated.

## Consistency

- [ ] Every existing spec was listed by ID and title, and overlapping ones were read.
- [ ] **The spec doesn't contradict itself** — terms, references and sections agree.
- [ ] **The plan (section 14) agrees with the behavior (section 3).** An unchecked plan box is an instruction to a future person, so it must name a deliverable, not restate a decision that section 3 could later reverse. An unchecked box in a Built spec is a defect.
- [ ] Doesn't contradict an existing spec, or says it supersedes one, with pointers both ways.
- [ ] **Concepts owned elsewhere are referenced, not redefined.**
- [ ] Terms match those already used in the schema and sibling specs.
- [ ] Referenced sections and files exist (V2).
- [ ] **A number that appears twice agrees with itself** (estimates in a heading and a note, counts in summary and body).

## Current-state discipline (on edits)

- [ ] Changed behavior rewritten in place — no `**Update:**` notes, no old sentence left standing.
- [ ] One dated Decision Log row per decision changed.
- [ ] Removed facts relocated, not dropped (walk `git log -p` on the file).
- [ ] Resolved questions rewritten as statements, not answered underneath.
- [ ] Reads as a description of the system, not a history of the feature.
- [ ] Before building: every open question that changes what gets built is resolved. A stated lean is not a decision.

## Sizing

- [ ] Proportionate. A small change gets a short spec or none.
- [ ] One developer could build it without three other specs clarified first.
- [ ] Dependencies on other specs stated, with build order.
- [ ] Not over-split either.
- [ ] Nothing specified for a hypothetical future caller.

## Writing the review

**Blockers** / **Should fix** / **Nitpicks**, opening with a one-or-two-sentence read and closing with a verdict: ready for `build-3-plan`, or back to `build-1-spec`.

- Findings point at specific lines and suggest the fix where you can see one.
- A nitpick still proposes a change. Empty bucket → **None**.
- Say when you're unsure. "Consider clarifying the requirements" is not a finding.
