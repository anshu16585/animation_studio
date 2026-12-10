# SPEC-005 — Platform prompt variants (Veo, Kling, Runway)

> **Key:** VARIANTS — rule IDs read `BR-VARIANTS-1`, criteria `AC-1`
> **Status:** Reviewed
> **Created:** 2026-12-07
> **Last updated:** 2026-12-07
> **Sources:** `Docs/SPEC.md` §1 (out of scope), §2 (stage 3 buttons), §4.4 step 4, §6.1, §7.6, §11 AC 7 (design doc, 2026-12-07)

## 1. Problem

The app's preview is 2D vector motion graphics. When the user wants realistic footage, they need the approved prompt rewritten for the AI video tools that make it: Google Veo, Kling and Runway. Each tool responds best to a different prompt style, and rewriting by hand risks drifting from the approved story, timing, style and palette (`Docs/SPEC.md` §1, §7.6).

## 2. Scope

**In scope:**
- the **Make Veo / Kling / Runway prompts** action in stage 3
- the `variants` task
- the panel showing the three prompts
- clearing them when the prompt changes
- the text-file format they're saved in

**Out of scope:**
- calling Veo, Kling or Runway
- tools other than these three
- editing a variant inside the app

**Depends on:** SPEC-003 (task runner, stage 3, the director skill), SPEC-001 (project state, Copy behavior). SPEC-004 writes the file defined in §3.

## 3. Behavior

| Step | What happens |
|---|---|
| Pre-condition | Stage `preview` with an approved prompt |
| 1 | The user presses **Make Veo / Kling / Runway prompts**. The `variants` task runs through SPEC-003's task runner with the prompt and brief. The project is locked while it runs (SPEC-001 §3.4.1), so the prompt can't change underneath it. |
| 2 | On `done`, the three prompts are stored in the project as `variants` and shown in a collapsible section under the stage panel, opened. Each has its tool's name and a **Copy** button (SPEC-001 §3.6). |
| 3 | Pressing the button again regenerates all three, replacing them. |
| Post-condition | `variants` holds three non-empty prompts for the current prompt |

**Clearing.** Any change to the prompt text sets `variants` to null and removes the section. That includes `edit-prompt`, a hand edit, `revise` and `write-prompt` (BR-VARIANTS-2). One of those that returns exactly the same text leaves the variants in place [DIRECTIONAL].

**Saved file format** (`prompts-for-veo-kling-runway.txt`, written by SPEC-004) [DIRECTIONAL]: three sections in the order Veo, Kling, Runway. Each starts with a line holding just the tool name, followed by the prompt and one blank line.

## 4. Rules

| # | Rule | Source |
|---|---|---|
| BR-VARIANTS-1 | Each variant MUST keep the approved prompt's story, timing, style and palette, and be written in that tool's own best-practice prompt style. | `Docs/SPEC.md` §7.6 |
| BR-VARIANTS-2 | Variants MUST describe the current prompt. Any change to the prompt text clears them. | [DIRECTIONAL] `Docs/SPEC.md` is silent; without this, a save could pair a video with prompts for a different version |
| BR-VARIANTS-3 | Generating variants MUST NOT change the prompt, the spec or `version`. | `Docs/SPEC.md` §7.6 (input only) |
| BR-VARIANTS-4 | When generating variants, the director uses `ai-video`, then `veo-3`, `kling` and `runway`, if those skills are installed (SPEC-003 §3.2). Without them the task still completes. | `Docs/SPEC.md` §6.1, §6.2 |

## 5. Contracts

The task runs on SPEC-003's `POST /api/claude` with `task: "variants"`. The endpoint's statuses (400, 403, 409) and `error` messages are those of SPEC-003 §5–§6.

| | |
|---|---|
| **Inputs** | `prompt` (approved), `brief` |
| **What Claude does** | Rewrites the prompt for Google Veo, Kling and Runway, each in that tool's own best-practice style, keeping story, timing, style and palette identical |
| **Answer** | `{"veo": "…", "kling": "…", "runway": "…"}` |
| **Valid when** | All three are non-empty strings; otherwise SPEC-003's format error |
| **Repeat call** | A new Claude run; the result replaces the previous variants |

## 6. Failure and edge behavior

| Condition | Expected behavior | Recovery |
|---|---|---|
| Task fails | SPEC-003 §6 message; existing variants kept, unchanged (SPEC-003 BR-FLOW-7) | Press again |
| Prompt changed after generating | Variants cleared (BR-VARIANTS-2) | Press again |
| Copy refused by browser | SPEC-001 §3.6 message | Select and copy by hand |
| Third-party skills missing | Task still completes (BR-VARIANTS-4) | — |
| Volume, concurrency, cross-user | Three strings per project; one task at a time (SPEC-003 BR-FLOW-8); single user | — |

## 7. Access and data handling

Same as SPEC-003 §7. The prompt and brief are sent to Claude. The variants are derived free text stored in project state and in the saved folder.

## 10. Acceptance criteria

Tiers as in SPEC-001 §10.

| # | Criterion | Tier |
|---|---|---|
| AC-1 | **Make Veo / Kling / Runway prompts** shows three labelled prompts, each with a working **Copy** button. | manual |
| AC-2 | A `variants` answer missing one of the three, or with an empty one, produces the format error and leaves existing variants unchanged. | unit |
| AC-3 | Applying `revise`, `edit-prompt`, `write-prompt` or a hand edit that changes the prompt text clears `variants`; one that returns identical text keeps them. | unit |
| AC-4 | Generating variants leaves the prompt, spec and `version` unchanged. | unit |
| AC-5 | The saved variants file has the three sections in order Veo, Kling, Runway, each headed by the tool name. | unit |
| AC-6 | Each variant keeps the approved story, scene timings and palette hex values. Checked on one sample project. | manual |
| AC-7 | With no third-party skills installed, `variants` still completes (BR-VARIANTS-4; same run as SPEC-003 AC-16). | manual |
| AC-8 | While `variants` runs in stage 3, chat **Send** and **Edit prompt** are disabled, so the stored variants always match the prompt they were made from. | manual |

## 12. References

- `Docs/SPEC.md` §7.6: source contract
- SPEC-001: project state (`variants` field), Copy behavior
- SPEC-003: task runner, stage 3, director skill, failure messages
- SPEC-004: writes the variants file into the saved folder

## 13. Examples

**Generating, then a correction.**
- At `version` 2 the user presses **Make Veo / Kling / Runway prompts**.
- The `variants` task returns three prompts; the section opens with Veo, Kling and Runway, each with a Copy button.
- The user then sends "make the sun more orange". `revise` succeeds, `version` → 3, and `variants` is cleared, so the section disappears.
- A save now writes no variants file (SPEC-004 §3.2).

**Saved file:**

```
Veo
<veo prompt>

Kling
<kling prompt>

Runway
<runway prompt>
```

## 14. Implementation Plan

Small add-on to SPEC-003. Needs SPEC-003 complete.

### Phase 1: Backend — 1 SP

**Sub-phase 1a — Variants contract and saved file format**
- [x] `variants` task entry in `server/tasks.js` (inputs, "Valid when")
- [x] `public/js/lib/variants.js`: file formatter (§3), clearing rule on prompt text change (BR-VARIANTS-2)
- [x] Unit tests AC-2, AC-5
- **Gate:** AC-2, AC-5 green · commit: 2e3e534

### Phase 2: Frontend — 2 SP

**Sub-phase 2a — Button, panel, clearing**
- [x] Stage-3 button, collapsible section with three Copy buttons, regenerate; clearing wired into `apply.js` (BR-VARIANTS-2, -3)
- [x] Unit tests AC-3, AC-4; manual AC-1, AC-6, AC-7, AC-8; SPEC-003 AC-16
- **Gate:** AC-3, AC-4 green; manual criteria walked · commit: 11ede2d
  - **Walk record (2026-12-08):** AC-1 and AC-8 walked with the scripted stand-in (whether Copy landed on the clipboard not confirmed). **Need a real key:** AC-6, AC-7 and SPEC-003 AC-16.

### Phase 3: Data migration — none

### Story total: 3 SP

1a → 2a.

## 15. Decision Log

| Date | Decision | Rationale | Impact |
|---|---|---|---|
| 2026-12-07 | Variants are their own spec, split out of the Claude workflow | User choice to keep SPEC-003 under the split line | SPEC-003 §2, §5 |
| 2026-12-07 | Changing the prompt clears the variants | Stops a saved folder pairing a video with prompts for a different version | BR-VARIANTS-2, AC-3 |

## 16. Changelog

| Date | Change |
|---|---|
| 2026-12-07 | Implementation Plan added (section 14) |
| 2026-12-07 | Initial version |
| 2026-12-07 | Revised after spec review: relies on the project lock; clearing happens only on a real text change |
