# Verification operations

Mechanical checks run on a spec before presenting it (author, `build-1-spec`) or before forming an opinion on it (reviewer, `build-2-review-spec`). They turn review from "think about quality" into "run operations and show evidence."

## How to use

For each operation that applies, run it and **paste the evidence in your reply**.

- "I considered V1" is **not** evidence.
- "`grep -rn "availability_status" docs/ src/ supabase/` → 3 hits: SPEC-004 lines 12 and 40, `src/lib/types.ts:88`; all updated" **is** evidence.
- An empty result is evidence too — paste the command and `0 hits`.

**If you can't produce an output line for an operation, you haven't done it.** Reviewers paste evidence before findings; findings without it are speculation.

## V1. Decision-change propagation

List every decision this spec changes from what exists: field removed or renamed, enum reordered, scope widened, default flipped, step reordered, branch added. (Reviewer: take the list from `git diff` against the merge base.)

For each, grep the **whole repo** for the old form — specs, docs, migrations, schema files, tests, generated types, source, `CLAUDE.md`. Each surviving reference is a finding unless marked kept-intentionally with a reason.

**Evidence:** per change — command, hit count, disposition per hit (updated / deleted / kept because X).

## V2. Reference closure

For every "see §Y", "owned by SPEC-NNN", file path and external citation, open the target and confirm it exists **in the form claimed**.

**Evidence:** table of claim → target → exists? → status (defined / missing / different from claimed).

## V3. Step-order dependency check

For every numbered sequence, list each step's inputs and where each comes from (an earlier step, an input, config, an external call). **A step that reads a value only produced by a later step is a finding.**

**Evidence:** one line per step with its inputs and their sources.

## V4. Worked-example replay

Re-run every worked example in the spec (and in docs it touches) against the spec's *current* rules, and compare with the stated output. Examples go stale when a branch or step is added.

**Evidence:** per example — input → traced output → stated output → match? (yes / fixed / new example needed).

## V5. Invariant audit

Re-read the invariants of every spec this one references. For each new outcome this spec introduces (skip, no-op, defer, partial, fail-open), check the invariant still holds. A real invariant should be enforced: a constraint, a unique index, or a test. If it isn't, say so.

**Evidence:** per invariant — citation (file:line) → preserved / broken and fixed by X.

## V6. Variant-gate scan

Find variant flags (feature flags, per-tenant settings, plan tiers). For each behavior that depends on a flag, confirm its preconditions and failure modes are gated on the **same** flag. Common miss: an unconditional readiness check that fails for variants where the feature doesn't apply.

**Evidence:** per flag — behaviors gated → their checks → any mismatch.

## V7. Naming hygiene

Grep the spec for:

- Project-phase tokens in production identifiers: `PHASE_`, `V2_`, `_NEW`, `_LEGACY`, `_OLD`.
- Names whose suffix lies about the type: `*_date` on an enum, `*_id` on a non-identifier, `*_count` on a boolean.
- Opaque abbreviations carried over from a draft without a reason.

These become columns, enum values and API fields; renaming them later is expensive.

**Evidence:** per hit — identifier, location, disposition.

## V8. Gate-shape check (when the plan or CI changes)

For each test suite, name what it needs beyond the source (a build, a running database, a file written by an earlier step) and which CI job provides it. **A suite whose precondition comes from a different job is a finding** — it passes locally and fails in CI. Never make a suite skip silently when its precondition is missing; fail loudly.

**Evidence:** per suite — precondition and the job that supplies it, or `hermetic`.

## V9. Structure and fact count (after a scripted or large edit)

Count structure before and after (`grep -c '^## '`, `grep -c '^### '`, table rows) and diff the set of facts (numbers, IDs, paths, error codes):

    grep -oE '`[^`]+`|[A-Z]+-[0-9]+|[0-9][0-9,.]*' <file> | sort -u

Anything only in the before-set is restored or explained.

**Evidence:** counts before and after; the fact diff, triaged.

## What a green gate licenses

"Verify command green locally" is a complete, honest claim. "CI will pass" is a different claim and needs CI. Say what was run and where.
