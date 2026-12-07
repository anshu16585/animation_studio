# SPEC-003 — Claude workflow: brief, final prompt, preview and corrections

> **Key:** FLOW — rule IDs read `BR-FLOW-1`, criteria `AC-1`
> **Status:** Draft
> **Created:** 2026-12-07
> **Last updated:** 2026-12-07
> **Sources:** `Docs/SPEC.md` §1, §2, §4.3, §4.5, §5.3, §6, §7.1–7.5, §11 (design doc, 2026-12-07); user decisions 2026-12-07 (Decision Log)

## 1. Problem

The user arrives with a rough idea: "a boat sailing at sunset, something calm". They should leave with an animation they approved, having paid for as few renders as possible.

The workflow does this in three steps:
1. It shapes the idea into a structured brief through a short conversation.
2. Nothing renders until the user approves **one** final prompt.
3. Every correction after that updates the same prompt and animation, so there's always exactly one version of the truth (`Docs/SPEC.md` §1 goal 1).

This spec covers how the app runs Claude with the app's own skills, the five tasks Claude performs, and stages 1–3 of the user flow.

## 2. Scope

**In scope:**
- running a Claude task and streaming its progress to the page
- which skills and capabilities the app's Claude has
- the `animation-director` skill's content
- the tasks `brief`, `write-prompt`, `edit-prompt`, `spec` and `revise`
- the stage 1–3 panels and transitions
- the preview version number
- friendly error messages
- showing Claude's text safely

**Out of scope:**
- the `variants` task and its panel (SPEC-005; it uses this spec's task runner)
- stage 4, saving (SPEC-004)
- the animation format and player (SPEC-002)
- shipping the eight third-party skills. They're optional and the user may add them later (Decision Log).
- keeping a history of past prompt or preview versions: only the current one is kept [DIRECTIONAL]

**Depends on:** SPEC-001 (server, config, project state, layout), SPEC-002 (format given to Claude; player).

## 3. Behavior

### 3.1 Running a task

The page asks the server to run a named task with its inputs. The server runs Claude with:
- the app's skills only (BR-FLOW-1)
- read-only capability (BR-FLOW-2)
- at most 16 model turns (`Docs/SPEC.md` §4.3)
- the model from `CLAUDE_MODEL` (SPEC-001 §9)

The server streams events back to the page as they happen:

| Event | When | Page does |
|---|---|---|
| `status` | Claude starts using a skill | Updates the "thinking" bubble to "Using skill: <name>" |
| `done` | Claude finished, and its final answer contains a valid answer for the task (§5) | Applies the result (§3.3) |
| `error` | Anything else (§6) | Removes the thinking bubble, adds the friendly message as a system line |

While a task runs:
- The chat is locked (SPEC-001 §3.4).
- A thinking bubble is shown.
- The server sends a keep-alive every 15 s so the connection isn't dropped (`Docs/SPEC.md` §4.3).

**Extracting the answer.** Claude's final message must be a single JSON object. The app takes the text from the first `{` to the last `}` and parses it. Anything outside is ignored (`Docs/SPEC.md` §4.3).

**Conversation context.** The tasks that take a transcript send the last 20 non-system chat messages, one per line, as `USER: …` or `CLAUDE: …` (`Docs/SPEC.md` §5.3).

### 3.2 The `animation-director` skill

`Docs/SPEC.md` §6.1 defines what the skill contains:

- **Name and purpose.** Runs the Animation Studio workflow. It's used for every task.
- **Role:**
  - Claude is the director inside Animation Studio.
  - Every task ends with only its JSON object: no prose, no code fences.
  - Text the user sees never mentions skills, JSON or app internals.
- **Which skills to use for which task:**

  | Task | Skills, when available |
  |---|---|
  | brief | `idea-generation-and-ideation` when the idea is very thin; `storytelling-and-narrative` for setup → turn → payoff |
  | write-prompt | `scripting-and-storyboarding`; `short-form-video-script` when the format is 9:16 or the video is under 20 s |
  | variants | `ai-video`, then `veo-3`, `kling`, `runway` (SPEC-005) |
  | spec, revise | always read the format reference first |

- **Task contracts.** The task contracts of §5 and SPEC-005 §5.
- **Format reference.** The animation spec format and craft guidance of SPEC-002 §3.2–§3.5 and §3.7 (BR-PLAYER-4).

When a recommended third-party skill isn't installed, the director skips it and the task still completes (`Docs/SPEC.md` §6.2).

**Where the app's skills live.** The app's skills live in a folder of their own inside the app, separate from the developer's project skills. The README names it, so users know where to drop optional skills (SPEC-001 §3.6). [DIRECTIONAL: the folder is chosen in the plan, together with the way BR-FLOW-1 is enforced.]

### 3.3 Stages 1–3

| Stage | User action | Task sent | On `done` |
|---|---|---|---|
| **1 Shape idea** (`brief`) | Sends a chat message | `brief` with the current brief and the transcript | Claude's `reply` is added to the chat. The brief is replaced with the returned full brief. The brief card shows title, logline, format, style, mood, palette swatches and numbered scenes. |
| | Presses **Brief looks right — write the final prompt**. Enabled once a brief exists; highlighted when `ready` is true [DIRECTIONAL]. | `write-prompt` with the brief and transcript | The prompt is replaced; stage → `prompt` |
| **2 Final prompt** (`prompt`) | Sends a chat message | `edit-prompt` with the brief, prompt and the message as `request` | `reply` added to chat; prompt replaced |
| | Edits the prompt text by hand | — | The edited text becomes the prompt and is saved (SPEC-001 §3.3) |
| | Presses **Approve & render preview** | `spec` with the prompt and brief | Spec stored; `version` + 1; stage → `preview`; playback restarts at 0 (SPEC-002 §3.6) |
| | Presses **Back to brief** | — | Stage → `brief`. The prompt is kept until the next `write-prompt` replaces it [DIRECTIONAL]. |
| | Presses **Copy** | — | Copies the prompt (SPEC-001 §3.5) |
| **3 Preview & correct** (`preview`) | Sends a chat message | `revise` with the prompt, spec and the message as `request` | `reply` added to chat; prompt and spec both replaced; `version` + 1; playback restarts at 0 |
| | Presses **Edit prompt** | — | Stage → `prompt`. Approving again generates a new spec and `version` + 1 [DIRECTIONAL] |
| | Presses **Copy prompt** | — | Copies the prompt |
| | Presses **Approve & save video** | — | SPEC-004 |
| | Presses **Make Veo / Kling / Runway prompts** | — | SPEC-005 |

The monitor's status tag reads "Preview v<ver>" in stage 3 (`Docs/SPEC.md` §2).

**User messages.** Each message the user sends is added to the chat as a user bubble before its task starts.

**On `error`:**
- The brief, prompt, spec, `version` and stage stay exactly as they were.
- The user's message stays in the chat, and they can send again.

## 4. Rules

| # | Rule | Source |
|---|---|---|
| BR-FLOW-1 | The app's Claude MUST see only the app's own skills (`animation-director` plus any third-party skills installed for the app). It MUST NOT see the developer's project skills (the build pipeline), the user's personal skills, or any project or user instruction files. | User, 2026-12-07 (Decision Log); narrows `Docs/SPEC.md` §1 goal 3 and §4.3 |
| BR-FLOW-2 | The app's Claude MUST be able only to read and use its skills. It MUST NOT create, edit or delete files, run commands, or reach the network on its own. | `Docs/SPEC.md` §4.3 ("read-only: Claude may not write files") |
| BR-FLOW-3 | Nothing renders until the user approves the final prompt. Every correction after that updates the same prompt and animation spec. | `Docs/SPEC.md` §1 goal 1 |
| BR-FLOW-4 | `revise` MUST change only what the correction mentions. Layer order, timings and every unmentioned element stay as they were. | `Docs/SPEC.md` §7.5, §11 AC 6 |
| BR-FLOW-5 | `brief` MUST ask at most two questions per turn. It MUST always return the full brief, carrying over everything already decided. | `Docs/SPEC.md` §7.1 |
| BR-FLOW-6 | Claude's text MUST be shown as plain text, never interpreted as markup. | `Docs/SPEC.md` §5.3, §10 |
| BR-FLOW-7 | A failed task MUST leave the project unchanged (§3.3 "On `error`"). | [DIRECTIONAL] follows from BR-FLOW-3: a half-applied answer would create a second version of the truth |
| BR-FLOW-8 | The server MUST run at most one Claude task at a time. A second request while one is running is refused. | [DIRECTIONAL] the UI already locks the chat; this covers a second tab |
| BR-FLOW-9 | If the page disconnects (closed tab, reload, Start over) while a task runs, the server MUST stop the task so no more credits are spent. | [DIRECTIONAL] |
| BR-FLOW-10 | Scene timings in a written or edited prompt MUST add up to the brief's duration. | `Docs/SPEC.md` §7.2 |
| BR-FLOW-11 | The app works without any third-party skill installed. | `Docs/SPEC.md` §6.2 |
| BR-FLOW-12 | The app's skills MUST live apart from developer tooling. The app's skills never load into a developer's Claude session in the app folder, and developer skills never load into the app (BR-FLOW-1). | User, 2026-12-07 (Decision Log); supersedes `Docs/SPEC.md` §3 and §6.2's shared `.claude/skills/` folder |

BR-FLOW-5's "at most two questions" and BR-FLOW-10's timing sum are instructions to Claude. The app doesn't reject an answer that breaks them; AC-1 and AC-9 check them by hand.

## 5. Contracts

### `POST /api/claude`

| | |
|---|---|
| **Inputs** | `{"task": "brief" \| "write-prompt" \| "edit-prompt" \| "spec" \| "revise" \| "variants", "data": {…task inputs below}}` |
| **Returns** | An event stream of `{"type": "status", "text"}`, then exactly one `{"type": "done", "data": {…}}` or `{"type": "error", "message"}`, then the stream ends |
| **Repeat call** | Not idempotent. Each call is a new Claude run and costs credits. The UI prevents accidental repeats by locking the chat. |

Rejected before any Claude run, with SPEC-001's error shape:

| Failure | Status | Retryable? |
|---|---|---|
| Foreign `Host` or `Origin` (SPEC-001 BR-SHELL-4) | 403 | No |
| Unknown `task`, or `data` missing a required input | 400 | No |
| Another task is running (BR-FLOW-8) | 409, "Claude is already working on a request." | Yes, once it finishes |

Failures during the run are `error` events (§6).

**Task contracts** (`Docs/SPEC.md` §7). Claude's final message is exactly one JSON object.

| Task | Inputs | What Claude does | Answer | Valid when |
|---|---|---|---|---|
| `brief` | `brief` (or null), `transcript` | Turns the idea into a brief for a short 2D animation. Asks at most two short, specific questions about what's still unclear (story beats, style, mood, length, format, on-screen text) and offers concrete options. When nothing important is open, says the brief is ready and the user can press "Write the final prompt". | `{"reply", "brief": {"title", "logline", "duration_s", "aspect": "16:9"\|"9:16"\|"1:1", "style", "mood", "palette": ["#hex" × 4–6], "text_on_screen", "scenes": [{"description", "seconds"}]}, "ready": bool}` | `reply` is a non-empty string; `brief` is an object |
| `write-prompt` | `brief`, `transcript` | Writes one self-contained production prompt in this order: format and length, visual style, palette (hex), mood, then each scene with timing, motion, camera and on-screen text, then the ending. Plain prose with short scene lines, no headings. | `{"prompt"}` | `prompt` is a non-empty string |
| `edit-prompt` | `brief`, `prompt`, `request` | Applies the request and returns the whole updated prompt | `{"reply", "prompt"}` | both non-empty strings |
| `spec` | `prompt`, `brief` | Reads the format reference and builds a polished animation spec: layered backgrounds, multi-shape characters, eased motion, gentle loops, faded scene changes | `{"spec": {…SPEC-002 format}}` | `spec` is an object with a `layers` array |
| `revise` | `prompt`, `spec`, `request` | Applies the correction to **both** the prompt and the spec (BR-FLOW-4) | `{"reply", "prompt", "spec"}` | all three present; `spec` as above |
| `variants` | | Defined in SPEC-005 §5 | | |

An answer that fails "Valid when" is a format error (§6). "Valid when" checks only that fields are present and of the right type. Length and style guidance (`reply` under 90 words, 1–2 sentences) is part of the instructions to Claude and never fails an answer [DIRECTIONAL: rejecting a usable answer would cost the user a paid retry].

## 6. Failure and edge behavior

The friendly messages, shown as system lines in the chat (`Docs/SPEC.md` §4.5). This spec owns the wording; SPEC-001 §3.2 reuses the first two as setup messages.

| Condition | Message | Recovery |
|---|---|---|
| Claude integration not installed | Run `npm install` in the app folder, then restart. | Install, restart |
| No API key, or the key is rejected | Put your `ANTHROPIC_API_KEY` in the `.env` file, then restart the app. | Fix `.env`, restart |
| Answer isn't valid JSON, or fails "Valid when" (§5) | Claude answered in an unexpected format. Please try again. | Send again |
| 16 turns used up without an answer | Claude ran out of steps on this request. Please try again, or simplify the request. [DIRECTIONAL] | Send again |
| No answer within 300 s | Claude took too long to answer. Please try again. [DIRECTIONAL] | Send again |
| Network to Claude unavailable | Couldn't reach Claude. Check your internet connection and try again. [DIRECTIONAL] | Send again |
| Anything else | The first 300 characters of the error message | Send again |

Other edges:

| Condition | Expected behavior | Recovery |
|---|---|---|
| Page disconnects mid-task | Server stops the task (BR-FLOW-9); nothing is applied | — |
| Second task request (other tab) | 409 (BR-FLOW-8); that tab shows the message as a system line | Wait |
| `brief` returns timings that don't sum to `duration_s` | Accepted. `write-prompt` is responsible for the timing sum (BR-FLOW-10). | — |
| `spec` answer has odd values (bad aspect, out-of-range numbers) | Accepted; the player clamps or ignores them (SPEC-002 BR-PLAYER-3) | Correct in chat |
| Empty chat message | Not sent | — |
| Claude names a skill that isn't installed | The director skips it (BR-FLOW-11) | — |
| Long chat history | Only the last 20 non-system messages are sent (§3.1); the log itself isn't trimmed | — |
| Cross-user access | Not applicable (SPEC-001 §7) | — |

## 7. Access and data handling

Single local user (SPEC-001 §7).

**What leaves the machine.** Each task sends the transcript, brief, prompt and, for `spec` and `revise`, the animation spec to Anthropic through the Claude integration. This is the app's only outbound data (SPEC-001 BR-SHELL-7).

**Personal data fields:** `transcript`, `request`, `brief`, `prompt` (user-authored or derived free text). None of them are logged by the server (§9).

## 8. Non-functional

- Status events reach the page within 1 s of Claude starting a skill [DIRECTIONAL].
- Keep-alive every 15 s (`Docs/SPEC.md` §4.3).
- 300 s wall-clock limit and 16 turns per task (§6, `Docs/SPEC.md` §4.3).
- `spec` and `revise` are the largest and costliest calls, because they carry the full animation spec. The README says so (SPEC-001 §3.6).

## 9. Configuration and observability

**Config used:** `ANTHROPIC_API_KEY`, `CLAUDE_MODEL`. Both are defined in SPEC-001 §9. This spec adds no new config.

**Log events worth keeping** (terminal):

| Event | Level | Fields |
|---|---|---|
| Task finished | info | task, outcome (`done` \| `error`), duration in ms, turns used |
| Task failed | warn | task, error class (§6 row), first 300 chars of the error |
| Task stopped on disconnect | info | task, duration in ms |

No transcript, prompt, brief or spec text is ever logged.

## 10. Acceptance criteria

Tiers as in SPEC-001 §10. Integration tests replace the real Claude run with a scripted stand-in, so they cost no credits and give repeatable answers.

| # | Criterion | Tier |
|---|---|---|
| AC-1 | A typed rough idea gets a Claude reply with at most 2 questions, the brief card fills in, and the status line shows "Using skill: animation-director". | manual |
| AC-2 | The skills offered to the app's Claude are exactly the app's own skills. No `build*` skill, personal skill, or project/user instruction file is loaded. The app's skills aren't in the developer's project-skill folder (BR-FLOW-12). | integration |
| AC-3 | The capabilities offered to the app's Claude allow only reading and using skills. Writing, editing, running commands and network access aren't available. | integration |
| AC-4 | Answer extraction: text around a single JSON object is ignored. Answers with no object, or a missing or wrongly typed field, produce the format-error message. A 120-word `reply` is accepted. | unit |
| AC-5 | A run produces `status` events for each skill used, then exactly one `done` or `error`, and the stream ends. | integration |
| AC-6 | Unknown task or missing input returns 400. A second request while one runs returns 409. A foreign origin returns 403. | integration |
| AC-7 | The integration missing, the key rejected, turns exhausted and the 300 s timeout each produce their §6 message. | integration |
| AC-8 | Closing the page mid-task stops the run on the server. | integration |
| AC-9 | **Write the final prompt** produces one prompt whose scene timings add up to the duration. Chat requests in stage 2 update it. Manual edits in the text box persist after a reload. | manual |
| AC-10 | **Approve & render preview** plays a preview matching the prompt's aspect and duration, tagged "Preview v1". | manual |
| AC-11 | A correction in stage 3 changes both the prompt and the preview and bumps the tag to "Preview v2". Unmentioned elements stay the same. | manual |
| AC-12 | After any failed task, the brief, prompt, spec, `version` and stage are unchanged. | unit |
| AC-13 | The transcript holds the last 20 non-system messages, formatted `USER: …` / `CLAUDE: …`. | unit |
| AC-14 | Claude text containing `<script>` or `<img onerror>` shows as literal text. | manual |
| AC-15 | The server logs never contain the transcript, prompt, brief or spec text. | integration |
| AC-16 | With no third-party skills installed, every task completes, including `variants` (SPEC-005). | manual |
| AC-17 | The director's format reference names every field and every rule of SPEC-002 §3.2–§3.5 and §3.7, with the same ranges and defaults. | unit |

## 11. Open questions

None that block the build.

## 12. References

- `Docs/SPEC.md` §4.3, §4.5, §6, §7: source design
- SPEC-001: server, config table, project state, chat lock, Copy behavior, origin rule
- SPEC-002: animation spec format and craft guidance (the director's format reference); player restart
- SPEC-004: Approve & save video
- SPEC-005: the `variants` task, run through this spec's task runner

## 13. Examples

**Stage 1, first message.**
- The user sends "a boat at sunset, calm, for Instagram".
- The page sends `brief` with `brief: null` and transcript `USER: a boat at sunset, calm, for Instagram`.
- The status shows "Using skill: animation-director".
- Claude answers `{"reply": "Lovely. Should the boat drift left to right, or sail toward us? And any text on screen, like a caption?", "brief": {"title": "Sunset Sail", "aspect": "9:16", "duration_s": 8, …}, "ready": false}`.
- Result: two questions, the brief card fills in, still stage `brief`.

**Stage 3, correction.**
- At `version` 1 the user sends "make the sun more orange".
- `revise` returns the prompt with the sun described as orange and the spec with only the sun layer's `fill` changed.
- Result: `version` 2, playback restarts at 0, tag "Preview v2". Every other layer and timing is identical (BR-FLOW-4).

**Failure.**
- At `version` 2 the user sends "slower start". Claude's final message is prose with no JSON.
- `error` event: "Claude answered in an unexpected format. Please try again."
- Result: `version` stays 2, prompt and spec unchanged, and the "slower start" message stays in the chat.

## 15. Decision Log

| Date | Decision | Rationale | Impact |
|---|---|---|---|
| 2026-12-07 | The app's Claude sees only the app's own skills, with no personal skills and no developer skills or instruction files (was all project + user skills) | The app's skill folder is shared with the build-pipeline dev skills; loading those and personal skills would make answers unpredictable and cost more tokens | BR-FLOW-1, AC-2 |
| 2026-12-07 | The app's skills get their own folder, apart from developer tooling | Follows from the app-only-skills decision; a shared folder would also leak `animation-director` into developer sessions | BR-FLOW-12, SPEC-001 §3.6 |
| 2026-12-07 | Answer validation is structural only (presence and type) | Length limits are guidance; failing a usable answer costs a paid retry | §5, AC-4 |
| 2026-12-07 | The eight third-party skills aren't part of the v1 build; they stay optional | Not available on this machine; `Docs/SPEC.md` §6.2 already makes them optional | §2 out of scope, BR-FLOW-11, AC-16 |
| 2026-12-07 | `variants` moved to its own spec (SPEC-005) | Keeps this spec under the 13-point split line; variants are a self-contained add-on | §2, §5 |
| 2026-12-07 | Failed tasks leave the project unchanged; one task at a time; disconnect stops the run | `Docs/SPEC.md` doesn't cover failure, concurrency or cancellation | BR-FLOW-7, -8, -9 |

## 16. Changelog

| Date | Change |
|---|---|
| 2026-12-07 | Initial version |
