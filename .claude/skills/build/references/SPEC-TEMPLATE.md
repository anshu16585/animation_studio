# {PREFIX}-{NNN} — {Feature name}

> **Key:** SHORTNAME — rule IDs read `BR-SHORTNAME-1`, criteria `AC-1`
> **Status:** Draft | Reviewed | Built
> **Created:** YYYY-MM-DD
> **Last updated:** YYYY-MM-DD
> **Sources:** who or what this came from — a person and date, a doc, a ticket

Delete any section with nothing real in it. A short spec that is all signal beats a complete one that is half boilerplate.

**Editing later:** rewrite the affected prose so it reads as what's true now, and add a Decision Log row. Don't narrate the change in the body.

## 1. Problem

What's wrong or missing today, and who feels it. Two or three sentences. Where the problem is a number, give the number ("captains post the XI 12 hours before the match" beats "team selection is slow").

## 2. Scope

**In scope:** …

**Out of scope:** … — things a reader would reasonably assume are included.

**Depends on:** other specs this needs, and anything that has to land first.

## 3. Behavior

What the system does. The bulk of the spec. If a paragraph could be a table, use the table. Cover the normal path, the states things can be in, and each transition. Name the entities the feature needs; don't design their schema here unless the spec's subject is the schema (then use a column table, never DDL).

For each sequence, state **pre-conditions** (what must already be true) and **post-conditions** (what's true after). They become boundary validation and the idempotency guard.

## 4. Rules

Constraints that hold on every path. One line each, each traceable to a source. MUST / SHOULD / MAY.

| # | Rule | Source |
|---|---|---|
| BR-SHORTNAME-1 | | |

Mark unconfirmed items `[OPEN]` and working assumptions `[DIRECTIONAL]`.

## 5. Contracts

Per operation the feature exposes (API route, server action, RPC, job):

| | |
|---|---|
| **Inputs** | name, type, required? |
| **Returns** | shape on success |
| **Repeat call** | what a second identical call does (idempotency) |

| Failure | Error code / status | Retryable? |
|---|---|---|

## 6. Failure and edge behavior

| Condition | Expected behavior | Recovery |
|---|---|---|

Cover, or say why each doesn't apply: errors · boundaries (empty, null, missing optional) · concurrency (two at once, or the same one twice) · volume and pagination · timeouts · missing or invalid configuration · cross-tenant/cross-team access attempts.

## 7. Access and data handling

Who can do what, as permissions rather than role names where the project supports it. If data is scoped to a tenant/team/user, say so explicitly.

**Personal data fields:** which fields carry personal data, so logging and exposure rules have something concrete to check.

## 8. Non-functional

Only what has a number: latency, expected and maximum row counts, concurrency, retention. "How many rows" almost always has an answer, and it's the one that prevents an unpaginated read.

## 9. Configuration and observability

**Config introduced:** name, required or optional, what a missing value does (no silent fallback values).

**Log events worth keeping:** event, level, fields — reusing field names already in use.

## 10. Acceptance criteria

Testable statements, each naming the tier that proves it.

| # | Criterion | Tier |
|---|---|---|
| AC-1 | | unit / integration / e2e / database |

## 11. Open questions

A drafting device, not a parking lot. Anything that changes what gets built is resolved before building: decide it, log it in section 15, rewrite the affected lines. What stays here is externally blocked only.

| # | Question | Who can answer | What unblocks it | Blocks build? |
|---|---|---|---|---|

## 12. References

Related specs, external docs, prior implementations. Link, don't copy, and confirm each exists before citing it.

## 13. Examples

Worked examples: input → output under the rules above. Verification operation V4 replays these whenever the design changes. Diagrams go here too (Mermaid, not ASCII).

## 14. Implementation Plan

Written in stage 3 (`build-3-plan`), not stage 1.

One line on the backend/frontend split, then per phase: a checkbox task list and a **Gate** naming the criteria that prove it (`AC-4, AC-7 green`, not "looks right").

### Phase 1: Backend — N SP

**Sub-phase 1a — {name}**
- [ ] {task} (BR-…/AC-…)
- **Gate:** {concrete check} · commit: {sha}

### Phase 2: Frontend — N SP

### Phase 3: Data migration — none

### Story total: N SP

Dependency order between phases, and which can run in parallel.

Rules: phases are the default shape from the project profile, three at most; sub-phases are the commit unit, each passing the verify command alone; one line per task; behavior stays in sections 3–4. Estimation rules are in `ESTIMATION.md`.

## 15. Decision Log

Current state of every decision. Rewritten in place when one flips. Rationale lives here and nowhere else.

| Date | Decision | Rationale | Impact |
|---|---|---|---|

## 16. Changelog

| Date | Change |
|---|---|
| YYYY-MM-DD | Initial version |
