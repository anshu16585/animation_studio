---
name: build-2-review-spec
description: Stage 2 of the build pipeline. Use to review a spec before planning starts — "review this spec", "is this spec ready", "check the spec". Read-only; produces findings, never edits. NOT for reviewing code (build-5-review-code).
---

# Stage 2: Review the spec

Review: **$ARGUMENTS** (a spec ID or path; empty means the most recently modified spec in the spec folder)

## Fresh eyes

If you wrote this spec in this session, run the review in a subagent that hasn't seen the authoring conversation: give it this skill's path and the spec path, and relay its findings. An author reviewing their own spec mostly confirms it.

## Read first

- The spec itself.
- `../build/references/SPEC-REVIEW-CHECKLIST.md` — the checklist you're reviewing against.
- `../build/references/VERIFICATION-OPERATIONS.md` — the operations to run before forming an opinion.
- The project profile and standards docs from `CLAUDE.md`, for the platform-fit checks.
- Every spec whose subject overlaps. Do this inventory yourself; don't trust the author's list. Without it, a finding can propose a design that conflicts with a concept another spec already owns.
- `../build/references/ESTIMATION.md` if the spec already carries estimates.

## This stage is read-only

Produce findings. Don't edit the spec, don't plan, don't write code. Fixes go back through `build-1-spec`.

## Run the operations first

Run the verification operations that apply and **paste the evidence before listing any finding**. Findings without preceding evidence are speculation, not verified issues.

Then say which specs and documents you consulted, so the author can flag anything you missed. If there's no source for a claim, say so: "I checked and there is none" must not read the same as "I didn't look."

Where a requirement's source matters, open it. The source wins over the spec's paraphrase of it.

## Output

Open with a one-or-two-sentence read of the spec overall, then:

- **Blockers** — must change before planning.
- **Should fix** — real problems that won't block a plan.
- **Nitpicks** — optional but actionable; write **None** if there are none.

Each finding names the line or section, the concrete consequence, and a suggested fix where you can see one. Say when you're unsure rather than stating a hedge as a finding. "Consider clarifying" is not a finding.

Close with a verdict: **ready for `build-3-plan`**, or **back to `build-1-spec`**. If ready, set the spec's status to Reviewed (the only edit this stage makes, and only with the user's OK).
