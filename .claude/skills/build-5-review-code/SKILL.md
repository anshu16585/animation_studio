---
name: build-5-review-code
description: Stage 5 of the build pipeline. Use to review implemented code against its spec and the code-review checklist — "review this", "review the branch", "look over these changes", "review before I open the PR". NOT for reviewing a spec (build-2-review-spec).
---

# Stage 5: Code review

Review: **$ARGUMENTS**

## Confirm scope first

**Ask what to review before reading anything**: the branch diff against main, the last N commits, or named files. A wrong scope wastes the whole pass. Then list the changed files (`git diff --name-only main...HEAD`) so the user sees the surface.

## Fresh eyes

If you implemented this code in this session, run the review in a subagent that hasn't seen the implementation conversation: give it this skill's path, the agreed scope and the spec path, and relay its findings.

## Read

- `../build/references/CODE-REVIEW-CHECKLIST.md` — the checklist.
- The project standards docs from `CLAUDE.md` — code is reviewed against the standard it was written to, and project rules win over the generic checklist where they differ.
- **The spec, and its neighbours.** Find the primary one from the branch name, a spec ID in commits, or by asking. Then load the specs that own the cross-cutting concerns the diff touches. Breakage across a boundary is invisible if you hold only one spec.

Say which specs and docs you're checking against before you list findings.

## Verify, don't pattern-match

A finding is a claim about what the code does. Confirm it before writing it: read the function, follow the call, check the policy. "This pattern is usually a problem" is speculation; label it that way if that's all you have.

At an external boundary the source API's own documentation outranks the spec.

## Weight proportionality

It catches the most real problems and is the check reviewers skip. For every defensive branch, retry, fallback or new abstraction in the diff, name the concrete input that triggers it. If no such input exists among values the system actually accepts, that's a finding: **a branch that can't run against real data is untested code that shipped.** The same goes for your own suggestions — a risk you flag is a hypothesis, not a work order.

## Step back before writing up

Right layer? What happens when a dependency fails? Is the defensive machinery bigger than what it defends? What trade-off was taken, and is it the one this codebase would choose?

## Output

```
REVIEW SUMMARY
  Scope:            <what was reviewed>
  Spec(s):          <IDs, or none>
  Blockers:         N
  Should fix:       N
  Nitpicks:         N
  Over-engineering: N
  Status:           CLEAN | NEEDS FIXES | HAS BLOCKERS
```

Then findings, most severe first, each with `file:line`, the concrete failure it causes, and a suggested fix where you can see one. **Over-engineering** gets its own section: per item, the triggering input or "none exists", and the cheaper equivalent.

A nitpick still proposes a change. "This is correct, no change needed" is not a finding. A section with nothing real says **None**.

Read tests as evidence, but don't gate on their results — the verify command and CI do that.

If the status isn't CLEAN, fixes go back through `build-4-implement`. If it is, offer a PR description and set the spec's status to Built.
