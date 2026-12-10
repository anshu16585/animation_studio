# SPEC-003 — Claude workflow: brief, final prompt, preview and corrections

> **Key:** FLOW — rule IDs read `BR-FLOW-1`, criteria `AC-1`
> **Status:** Reviewed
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
- bundling the eight third-party skills, with their licence
- the tasks `brief`, `write-prompt`, `edit-prompt`, `spec` and `revise`
- the stage 1–3 panels and transitions
- the preview version number
- friendly error messages
- showing Claude's text safely

**Out of scope:**
- the `variants` task and its panel (SPEC-005; it uses this spec's task runner)
- stage 4, saving (SPEC-004)
- the animation format and player (SPEC-002)
- keeping a history of past prompt or preview versions: only the current one is kept [DIRECTIONAL]

**Depends on:** SPEC-001 (server, config, project state, layout), SPEC-002 (format given to Claude; player).

## 3. Behavior

### 3.1 Running a task

The page asks the server to run a named task with its inputs. If the Claude integration isn't installed or no API key is set, the server refuses before starting anything (§5). Otherwise it runs Claude with:
- the app's skills only, isolated from the user's own Claude setup (BR-FLOW-1)
- read-only capability, limited to the app's skill folder (BR-FLOW-2)
- only the app's API key as credential (SPEC-001 BR-SHELL-12)
- telemetry, error reporting and non-essential traffic off (SPEC-001 BR-SHELL-7)
- at most 16 model turns (`Docs/SPEC.md` §4.3)
- the model from `CLAUDE_MODEL` (SPEC-001 §9)

The server streams events back to the page as they happen:

| Event | When | Page does |
|---|---|---|
| `status` | Claude starts using a skill | Updates the "thinking" bubble to "Using skill: <name>" |
| `done` | Claude finished, and its final answer contains a valid answer for the task (§5) | Applies the result (§3.3) |
| `error` | Anything else (§6) | Removes the thinking bubble, adds the friendly message as a system line |

While a task runs:
- The project is locked (SPEC-001 §3.4.1). If the user confirms Start over, the task is stopped and its result discarded (SPEC-001 BR-SHELL-14).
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

**Bundled third-party skills.** The app ships these eight skills from the "Social Media Skills" plugin (v1.0.1, by Frank Heijdenrijk, MIT-licensed): `scripting-and-storyboarding`, `storytelling-and-narrative`, `idea-generation-and-ideation`, `short-form-video-script`, `ai-video`, `veo-3`, `kling`, `runway` (`Docs/SPEC.md` §6.2):
- Each is copied with its `SKILL.md` and `references/`, without `evals/`.
- The plugin's MIT licence text ships with them.
- They may mention other skills from their plugin that aren't bundled. Those aren't available, and the director carries on without them.

If a recommended skill has been removed, the director skips it and the task still completes (`Docs/SPEC.md` §6.2).

**Where the app's skills live.** The app's skills live in a folder of their own inside the app, separate from the developer's project skills. The README names it, so users know where to drop optional skills (SPEC-001 §3.7). [DIRECTIONAL: the folder is chosen in the plan, together with the way BR-FLOW-1 is enforced.]

### 3.3 Stages 1–3

| Stage | User action | Task sent | On `done` |
|---|---|---|---|
| **1 Shape idea** (`brief`) | Sends a chat message | `brief` with the current brief and the transcript | Claude's `reply` is added to the chat. The brief is replaced with the returned full brief. The brief card shows title, logline, format, style, mood, palette swatches and numbered scenes. |
| | Presses **Brief looks right — write the final prompt**. Enabled once a brief exists; highlighted when `ready` is true [DIRECTIONAL]. | `write-prompt` with the brief and transcript | The prompt is replaced; stage → `prompt` |
| **2 Final prompt** (`prompt`) | Sends a chat message | `edit-prompt` with the brief, prompt and the message as `request` | `reply` added to chat; prompt replaced |
| | Edits the prompt text by hand | — | The edited text becomes the prompt and is saved (SPEC-001 §3.3) |
| | Presses **Approve & render preview** | `spec` with the prompt and brief | Spec stored; `version` + 1; stage → `preview`; playback restarts at 0 (SPEC-002 §3.6) |
| | Presses **Back to brief** | — | Stage → `brief`. The prompt is kept until the next `write-prompt` replaces it [DIRECTIONAL]. |
| | Presses **Copy** | — | Copies the prompt (SPEC-001 §3.6) |
| **3 Preview & correct** (`preview`) | Sends a chat message | `revise` with the prompt, spec and the message as `request` | `reply` added to chat; prompt and spec both replaced; `version` + 1; playback restarts at 0 |
| | Presses **Edit prompt** | — | Stage → `prompt`. Approving again generates a new spec and `version` + 1 [DIRECTIONAL] |
| | Presses **Copy prompt** | — | Copies the prompt |
| | Presses **Approve & save video** | — | SPEC-004 |
| | Presses **Make Veo / Kling / Runway prompts** | — | SPEC-005 |

The monitor's status tag reads "Preview v<version>" in stage 3 (`Docs/SPEC.md` §2). In stages 1–2, if the project already has a spec (after **Edit prompt** or **Back to brief**), the last preview keeps playing, tagged "Preview v<version> (previous)" [DIRECTIONAL].

**User messages.** Each message the user sends is added to the chat as a user bubble before its task starts.

**On `error`:**
- The brief, prompt, spec, `version` and stage stay exactly as they were.
- The user's message stays in the chat, and they can send again.

## 4. Rules

| # | Rule | Source |
|---|---|---|
| BR-FLOW-1 | The app's Claude MUST see only the app's own skills (`animation-director`, the bundled third-party skills, and any added to the app's skill folder). It MUST NOT see the developer's project skills (the build pipeline), the user's personal skills, any project or user instruction files, or any of the user's own Claude setup (settings, plugins, connected tool servers, saved logins). | User, 2026-12-07 (Decision Log); narrows `Docs/SPEC.md` §1 goal 3 and §4.3 |
| BR-FLOW-2 | The app's Claude MUST be able only to read and use its skills. Reading MUST be limited to the app's skill folder; a read anywhere else (including `.env`, `data/` and `output/`) is refused. It MUST NOT create, edit or delete files, run commands, or reach the network on its own. | `Docs/SPEC.md` §4.3 ("read-only: Claude may not write files"); read limit from spec review, 2026-12-07, because the integration's skill filter isn't a sandbox (Decision Log) |
| BR-FLOW-3 | Nothing renders until the user approves the final prompt. Every correction after that updates the same prompt and animation spec. | `Docs/SPEC.md` §1 goal 1 |
| BR-FLOW-4 | `revise` MUST change only what the correction mentions. Layer order, timings and every unmentioned element stay as they were. | `Docs/SPEC.md` §7.5, §11 AC 6 |
| BR-FLOW-5 | `brief` MUST ask at most two questions per turn. It MUST always return the full brief, carrying over everything already decided. | `Docs/SPEC.md` §7.1 |
| BR-FLOW-6 | Claude's text MUST be shown as plain text, never interpreted as markup. | `Docs/SPEC.md` §5.3, §10 |
| BR-FLOW-7 | A failed task MUST leave the project unchanged (§3.3 "On `error`"). | [DIRECTIONAL] follows from BR-FLOW-3: a half-applied answer would create a second version of the truth |
| BR-FLOW-8 | The server MUST run at most one Claude task at a time. A second request while one is running is refused. | [DIRECTIONAL] the UI already locks the project (SPEC-001 §3.4.1); this covers a second tab |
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
| **Repeat call** | Not idempotent. Each call is a new Claude run and costs credits. The UI prevents accidental repeats by locking the project (SPEC-001 §3.4.1). |

Rejected before any Claude run, with SPEC-001's error shape:

| Failure | Status | Retryable? |
|---|---|---|
| Foreign `Host` or `Origin` (SPEC-001 BR-SHELL-4) | 403 | No |
| Unknown `task`, or `data` missing a required input | 400 | No |
| Another task is running (BR-FLOW-8) | 409, "Claude is already working on a request." | Yes, once it finishes |
| Claude integration not installed | 503, the install message (§6) | After installing and restarting |
| No API key (SPEC-001 BR-SHELL-12) | 503, the key message (§6). Refused even if a Claude login is saved on the machine. | After adding the key and restarting |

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

The friendly messages (`Docs/SPEC.md` §4.5). This spec owns the wording. The first two arrive as a 503 before any run (§5) and are shown as notices (SPEC-001 §3.5), never saved; SPEC-001 §3.2 also shows them when the page loads. The rest arrive as `error` events and are shown as saved system lines in the chat.

| Condition | Message | Recovery |
|---|---|---|
| Claude integration not installed | Run `npm install` in the app folder, then restart. | Install, restart |
| No API key | Put your `ANTHROPIC_API_KEY` in the `.env` file, then restart the app. | Fix `.env`, restart |
| Anthropic rejects the key | Anthropic rejected the API key from <the `.env` file \| your shell environment>. Fix it there, then restart the app. [DIRECTIONAL: the shell wins over `.env` (SPEC-001 §3.1), so the message names where the key came from] | Fix the key at its source, restart |
| Answer isn't valid JSON, or fails "Valid when" (§5) | Claude answered in an unexpected format. Please try again. | Send again |
| 16 turns used up without an answer | Claude ran out of steps on this request. Please try again, or simplify the request. [DIRECTIONAL] | Send again |
| No answer within 300 s | Claude took too long to answer. Please try again. [DIRECTIONAL] | Send again |
| Network to Claude unavailable | Couldn't reach Claude. Check your internet connection and try again. [DIRECTIONAL] | Send again |
| Anything else | The first 300 characters of the error message | Send again |

Other edges:

| Condition | Expected behavior | Recovery |
|---|---|---|
| Page disconnects mid-task | Server stops the task (BR-FLOW-9); nothing is applied | — |
| Start over mid-task | Task stopped; a late result is discarded (SPEC-001 BR-SHELL-14) | — |
| A bundled skill mentions a plugin skill that isn't bundled | That skill is unavailable; the director carries on | — |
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

- Keep-alive every 15 s (`Docs/SPEC.md` §4.3).
- 300 s wall-clock limit and 16 turns per task (§6, `Docs/SPEC.md` §4.3).
- `spec` and `revise` are the largest and costliest calls, because they carry the full animation spec. The README says so (SPEC-001 §3.7).

## 9. Configuration and observability

**Config used:** `ANTHROPIC_API_KEY` and `CLAUDE_MODEL`, plus the test-only `STUDIO_TASK_TIMEOUT_S` and `STUDIO_FAKE_CLAUDE`, all defined in SPEC-001 §9. This spec adds no new config.

**Log events worth keeping** (terminal):

| Event | Level | Fields |
|---|---|---|
| Task finished | info | task, outcome (`done` \| `error`), duration in ms, turns used |
| Task failed | warn | task, error class (§6 row), first 300 chars of the error |
| Task stopped on disconnect | info | task, duration in ms |

No transcript, prompt, brief or spec text is ever logged.

## 10. Acceptance criteria

Tiers as in SPEC-001 §10. Most integration tests replace the real Claude run with the scripted stand-in (`STUDIO_FAKE_CLAUDE`), so they cost no credits and give repeatable answers. AC-3 starts the real integration with a dummy key instead. The integration reports its tools, connected tool servers and credential source before it checks the key, so the test spends no credits (checked 2026-12-07).

| # | Criterion | Tier |
|---|---|---|
| AC-1 | A typed rough idea gets a Claude reply with at most 2 questions, the brief card fills in, and the status line shows "Using skill: animation-director". | manual |
| AC-2 | The settings the app passes for a run enable exactly the app's own skills, load no user or project settings, and point at a configuration folder owned by the app, not the user's. The app's skills aren't in the developer's project-skill folder (BR-FLOW-12). | integration |
| AC-2b | With a sentinel instruction in both the project's and the user's instruction files, and a personal skill installed, the app's Claude neither follows the sentinel nor names the personal skill or any `build*` skill when asked which skills it has. | manual |
| AC-3 | Started for real with a dummy key, the integration's start-up report lists only the read and skill tools, no connected tool servers, and `ANTHROPIC_API_KEY` as the credential source. | integration |
| AC-3b | The read check allows files inside the app's skill folder and refuses `.env`, `data/`, `output/`, paths escaping with `..`, and links that point outside. | unit |
| AC-4 | Answer extraction: text around a single JSON object is ignored. Answers with no object, or a missing or wrongly typed field, produce the format-error message. A 120-word `reply` is accepted. | unit |
| AC-5 | A run produces `status` events for each skill used, then exactly one `done` or `error`, and the stream ends. | integration |
| AC-6 | Unknown task or missing input returns 400. A second request while one runs returns 409. A foreign origin returns 403. | integration |
| AC-7 | The integration missing and no API key each return 503 with their §6 message before any run, even with a Claude login saved on the machine. A rejected key, exhausted turns and the timeout (shortened with `STUDIO_TASK_TIMEOUT_S`) each produce their §6 `error` event. | integration |
| AC-8 | Closing the page mid-task stops the run on the server. | integration |
| AC-9 | **Write the final prompt** produces one prompt whose scene timings add up to the duration. Chat requests in stage 2 update it. Manual edits in the text box persist after a reload. | manual |
| AC-10 | **Approve & render preview** plays a preview matching the prompt's aspect and duration, tagged "Preview v1". | manual |
| AC-11 | A correction in stage 3 changes both the prompt and the preview and bumps the tag to "Preview v2". Unmentioned elements stay the same. | manual |
| AC-12 | After any failed task, the brief, prompt, spec, `version` and stage are unchanged. | unit |
| AC-13 | The transcript holds the last 20 non-system messages, formatted `USER: …` / `CLAUDE: …`. | unit |
| AC-14 | Claude text containing `<script>` or `<img onerror>` shows as literal text. | manual |
| AC-15 | The server logs never contain the transcript, prompt, brief or spec text. | integration |
| AC-16 | With no third-party skills installed, every task completes, including `variants` (SPEC-005). | manual |
| AC-17 | Every field name, enum value, numeric range and default in SPEC-002 §3.2–§3.5, and each craft rule in SPEC-002 §3.7, appears in the director's format reference. | unit |
| AC-18 | The eight bundled skills are present, each with its `SKILL.md` and no `evals/`, and the MIT licence text ships beside them. | unit |
| AC-19 | After **Edit prompt** or **Back to brief**, the last preview keeps playing, tagged "Preview v<version> (previous)". | manual |

## 11. Open questions

None. The integration's built-in plugins are covered in the Decision Log.

## 12. References

- `Docs/SPEC.md` §4.3, §4.5, §6, §7: source design
- SPEC-001: server, config table, project state, project lock, notices, Copy behavior, origin rule, credential rule
- Claude Agent SDK 0.3.337 option reference (its `sdk.d.ts`), checked 2026-12-07: settings sources, skill filter, plugins, environment, start-up report
- "Social Media Skills" plugin v1.0.1 and its `LICENSE` (MIT, Frank Heijdenrijk), installed on this machine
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

## 14. Implementation Plan

The server runs Claude through the Agent SDK; the page streams events. Isolation mechanism (verified against SDK 0.3.337 on 2026-12-07):
- skills loaded only from the `studio-skills/` plugin folder
- empty settings sources
- an app-owned config folder under `data/`
- an explicit skill list
- the SPEC-001 allow-listed environment, with the integration's bundled skills switched off (`CLAUDE_CODE_DISABLE_BUNDLED_SKILLS`; found during implementation, 2026-12-07: without it the start-up report lists 14 bundled skills, hidden only by the skill filter)
- `persistSession: false`
- a pre-tool hook that refuses `Read` outside `studio-skills/`
- `cwd` = `studio-skills/`

Needs SPEC-001 and SPEC-002.

### Phase 1: Backend — 5 SP

**Sub-phase 1a — App skills folder**
- [x] `studio-skills/.claude-plugin/plugin.json` (plugin `studio`)
- [x] `studio-skills/skills/animation-director/SKILL.md` (§3.2: role, skill table, task contracts of §5 and SPEC-005 §5) and `references/spec-format.md` (SPEC-002 §3.2–§3.5, §3.7)
- [x] Copy the eight third-party skills (`SKILL.md` + `references/`, no `evals/`) and `studio-skills/THIRD-PARTY-LICENSES.md` with the MIT text
- [x] Unit tests AC-17, AC-18
- **Gate:** AC-17, AC-18 green · commit: 0115a40

**Sub-phase 1b — Task runner**
- [x] `server/claude.js`: lazy SDK import, 503s for missing integration or key (§5), one task at a time (BR-FLOW-8), 300 s / override timeout, 16 turns, abort on client disconnect or Start over (BR-FLOW-9), event stream with 15 s keep-alive, status from `Skill` tool use with the `studio:` prefix removed, friendly error mapping (§6), log events without content (§9)
- [x] Isolation options as above; read guard as a pure function in `server/read-guard.js` (BR-FLOW-2)
- [x] `STUDIO_FAKE_CLAUDE` drop-in for the SDK's query: records options and env, yields scripted messages (`tests/fakes/fake-claude.mjs`)
- [x] Integration tests AC-2, AC-5, AC-6, AC-7, AC-8, AC-15, SPEC-001 AC-17 and AC-24; AC-3 with the real integration, aborted right after its start-up report; unit AC-3b
- **Gate:** listed criteria green; no request to Anthropic during `npm run verify` · commit: a9753e9

**Sub-phase 1c — Tasks and answers**
- [x] `server/tasks.js`: per-task prompt text, required inputs, "Valid when" checks (§5)
- [x] `public/js/lib/answer.js` (shared by server and tests): JSON extraction (§3.1); `public/js/lib/transcript.js`: last 20 non-system messages (§3.1)
- [x] Unit tests AC-4, AC-13
- **Gate:** AC-4, AC-13 green · commit: 7c2ee3b

### Phase 2: Frontend — 5 SP

**Sub-phase 2a — Event-stream client and applying results**
- [x] `public/js/ask.js`: POST + stream reader, status → thinking bubble, `done`/`error`, abort hook registered with the SPEC-001 lock; results applied only if the epoch is unchanged
- [x] `public/js/lib/apply.js` (pure): applies each task's result to the project; leaves it unchanged on error (BR-FLOW-7)
- [x] Unit test AC-12; manual SPEC-001 AC-19
- **Gate:** AC-12 green · commit: 51a1925

**Sub-phase 2b — Stage panels 1–3**
- [x] Brief card, prompt editor, preview panel and buttons, version tag and "(previous)" tag (§3.3), text-only rendering (BR-FLOW-6)
- [x] Manual AC-1, AC-2b (sentinels in repo-root `CLAUDE.md`, a repo-root `AGENTS.md`, and the user's setup; asking it to read `.env` is refused), AC-9, AC-10, AC-11, AC-14, AC-19; SPEC-001 AC-16
- **Gate:** verify green; manual criteria walked with a real key · commit: 703bdd2
  - **Walk record (2026-12-08):** **not walked with a real key.** Stages 1–3 were walked in Chrome with the scripted stand-in: lock and status line, brief card, hand edit kept after reload, v1 → v2 tags, (previous) tag, Start over mid-task, user text containing markup shown literally. **Still to walk with a real key:** AC-1, AC-2b, AC-9, AC-10, AC-11, AC-14 (Claude-written markup), AC-16, SPEC-001 AC-16. Unconfirmed until then: the Skill tool's input field name (drives the status line); whether the skill filter hides the built-in `doctor` and `plugin-authoring` skills; whether the built-in agents-md plugin loads a repo-root `AGENTS.md` (`settingSources: []` excludes `CLAUDE.md`, per the SDK docs).

### Phase 3: Data migration — none

### Story total: 8 SP

1a → 1b → 1c → 2a → 2b. AC-16 goes green in SPEC-005 2a (it covers `variants`).

## 15. Decision Log

| Date | Decision | Rationale | Impact |
|---|---|---|---|
| 2026-12-07 | The app's Claude sees only the app's own skills, with no personal skills and no developer skills or instruction files (was all project + user skills) | The source design put the app's skills in the same folder as the build-pipeline dev skills; loading those and personal skills would make answers unpredictable and cost more tokens | BR-FLOW-1, AC-2 |
| 2026-12-07 | The plugins the integration loads even with user and project settings off are its own built-in ones (start-up report: `@builtin`), not the user's setup, so BR-FLOW-1 allows them. Their skills are hidden by the skill filter. The integration's minimal ("bare") mode was rejected because it also removes the skill tool. | Probed 2026-12-07 against SDK 0.3.337 with a dummy key. AC-2b checks by hand that none of them adds instructions | Resolves the former open question; AC-2b |
| 2026-12-07 | The app's Claude is isolated from the user's whole Claude setup (settings, plugins, tool servers, saved logins), and reads only inside the app's skill folder | Checking the SDK showed that the skill filter "is a context filter, not a sandbox" and that a saved login is used when no key is set | BR-FLOW-1, BR-FLOW-2, AC-2b, AC-3, AC-3b |
| 2026-12-07 | Missing integration or key is refused with 503 before any run | Spec review: the delivery wasn't defined, and starting a run without a key would fall back to a saved login | §5, AC-7 |
| 2026-12-07 | In stages 1–2 the last preview keeps playing, tagged "(previous)" | Spec review: the monitor's content there was undefined | §3.3, AC-19 |
| 2026-12-07 | The app's skills get their own folder, apart from developer tooling | Follows from the app-only-skills decision; a shared folder would also leak `animation-director` into developer sessions | BR-FLOW-12, SPEC-001 §3.7 |
| 2026-12-07 | Answer validation is structural only (presence and type) | Length limits are guidance; failing a usable answer costs a paid retry | §5, AC-4 |
| 2026-12-07 | The eight third-party skills are bundled in v1, from the Social Media Skills plugin (MIT) (was: left out of v1 as optional) | User decision, once the plugin was installed on this machine; the app still works without them (`Docs/SPEC.md` §6.2) | §2, §3.2, AC-18; BR-FLOW-11 and AC-16 unchanged |
| 2026-12-07 | `variants` moved to its own spec (SPEC-005) | Keeps this spec under the 13-point split line; variants are a self-contained add-on | §2, §5 |
| 2026-12-07 | Failed tasks leave the project unchanged; one task at a time; disconnect stops the run | `Docs/SPEC.md` doesn't cover failure, concurrency or cancellation | BR-FLOW-7, -8, -9 |

## 16. Changelog

| Date | Change |
|---|---|
| 2026-12-07 | Implementation Plan added (section 14) |
| 2026-12-07 | Initial version |
| 2026-12-07 | Revised after re-review: setup 503s are notices; rejected-key message names the key's source; AC-17 covers the craft rules |
| 2026-12-07 | Revised after spec review: isolation and read limit, pre-run 503s, project lock, bundled skills, "(previous)" tag, tests that observe the real integration; dropped the untested 1 s status target |
