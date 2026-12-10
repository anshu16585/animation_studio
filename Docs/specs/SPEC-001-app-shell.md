# SPEC-001 — App shell: local server, setup check, project state and layout

> **Key:** SHELL — rule IDs read `BR-SHELL-1`, criteria `AC-1`
> **Status:** Reviewed
> **Created:** 2026-12-07
> **Last updated:** 2026-12-07
> **Sources:** `Docs/SPEC.md` §1, §2, §3, §4.1–4.2, §5.1–5.2, §9, §10, §11 (design doc, 2026-12-07); user decisions 2026-12-07 (Decision Log)

## 1. Problem

There is no app yet. Before any Claude call, animation or video export can work, someone has to be able to start Animation Studio on their own Windows or Mac machine with one command and see a working two-panel screen. If anything is missing (dependencies, API key), they need to be told what to fix instead of hitting a crash. Their work also has to survive a restart. This spec covers that foundation. The other four specs (SPEC-002…005) build on it.

## 2. Scope

**In scope:**
- starting the app locally: one command, a VS Code launch entry, double-click start scripts for Windows and macOS
- reading local configuration
- the setup check and the setup message
- protecting the local server from other websites
- the project-state document and how it's saved and restored
- the page layout: header and stage tracker, chat panel, monitor panel, fonts, themes, the Start over action
- the project lock while work is in progress, and notices
- which Claude credential the app may use
- the shared Copy-button behavior
- README setup instructions

**Out of scope:**
- what Claude does: SPEC-003
- the animation player and the sample preview: SPEC-002
- recording and saving videos: SPEC-004
- hosting, accounts, multiple users, cloud sync (`Docs/SPEC.md` §1)
- more than one project at a time: the app holds exactly one current project

**Depends on:** nothing. SPEC-002…005 depend on this spec.

## 3. Behavior

### 3.1 Starting the app

| Step | Pre-condition | What happens |
|---|---|---|
| 1 | Node 22 or later installed (BR-SHELL-1) | The user runs `npm start`, presses F5 in VS Code ("Run Animation Studio"), or double-clicks the start script for their OS. On first run the start scripts install dependencies first. |
| 2 | — | The app reads its settings: each one from the shell environment if set there, otherwise from `.env` in the app folder, if present (§9) [DIRECTIONAL: shell wins, as is usual for `.env` files]. |
| 3 | The port is free | The server listens on `127.0.0.1` at `PORT`. It prints the app URL and the absolute path of the output folder. If `ANTHROPIC_API_KEY` is missing, it prints a warning. |
| 4 | `OPEN_BROWSER` is not `0` | The default browser opens at the app URL. |

**Post-condition:** the page loads even when dependencies aren't installed or the API key is missing (BR-SHELL-3).

### 3.2 Setup check

When the page loads, it asks the server for its health:
- whether the Claude integration is installed
- whether an API key is configured (`ANTHROPIC_API_KEY` set and not empty, BR-SHELL-12)
- the absolute output folder path

If either of the first two is false, the chat shows the matching setup message as a notice (§3.5). The wording is in SPEC-003 §6, which owns the friendly-error wording. The rest of the UI stays usable: the sample preview plays and the layout works.

### 3.3 Project state

One project-state document holds the whole current project:

| Field | Meaning | Owned by |
|---|---|---|
| `stage` | `brief` \| `prompt` \| `preview` \| `export` | this spec (the field and its persistence); the stage transitions are SPEC-003 and SPEC-004 |
| `messages` | chat log, a list of `{role, text}`; `role` is `user`, `claude` or `system` (a system line) | this spec |
| `brief` | brief object or null | SPEC-003 |
| `prompt` | final prompt text | SPEC-003 |
| `spec` | animation spec or null | SPEC-002 (format), SPEC-003 (lifecycle) |
| `variants` | `{veo, kling, runway}` or null | SPEC-005 |
| `version` | preview version number, 0 before the first preview | SPEC-003 |

Saving and restoring:
- The page saves the whole document to the server 300 ms after the last change, collapsing rapid changes into one save (`Docs/SPEC.md` §5.2).
- Every successful save gets a new **revision** number from the server. The number goes up by one on each save and is not part of the document. SPEC-004 uses it to check that the files it writes match what the user approved. [DIRECTIONAL]
- The server stores whatever JSON object it's given. Checking happens when the page loads the document.
- On load, the page restores the saved document. A field that is missing or of the wrong type takes its empty-project value (below) [DIRECTIONAL].
- A saved `stage` of `export` is restored as `preview`, because an export can't resume after a reload (`Docs/SPEC.md` §5.2).
- A stage whose prerequisite is missing falls back to the last stage whose prerequisite holds [DIRECTIONAL]:
  - `preview` needs an animation spec
  - `prompt` needs a non-empty prompt
  - an unknown stage counts as `brief`
- With no saved document, the project is empty: stage `brief`, no messages, `brief`/`spec`/`variants` null, `prompt` empty, `version` 0.

### 3.4 Layout

From `Docs/SPEC.md` §5.1:

- **Fonts:** Archivo for titles, Inter for the rest of the UI. Fredoka and Caveat are also loaded for use inside animations (SPEC-002). All four come from Google Fonts (`Docs/SPEC.md` §5).
- **Header:** the title "Animation Studio", a one-line explainer, and a 4-step tracker (Shape idea → Final prompt → Preview & correct → Save). The current step has a red dot, finished steps are teal, and future steps are grey.
- **Body:** two columns, chat and monitor, in a 5:7 width ratio. Below 900 px they stack, with the monitor first.
- **Chat:**
  - a scrolling log: Claude on the left (grey bubbles), the user on the right (teal bubbles), system lines centred, small and muted
  - a text box: Enter sends, Shift+Enter adds a new line
  - **Send** and **Start over** buttons
- **Start over:** the first click changes the button to a confirm state. A second click within 3 s resets the project to empty (§3.3). If there's no second click, it reverts after 3 s. Start over also cancels work in progress (§3.4.1).
- **Monitor:** always dark (`#0d0e11`). It shows the project title, a status tag, the player (SPEC-002) and the panel for the current stage (SPEC-003, SPEC-004, SPEC-005).
- **Theme:** light and dark, following the OS setting. Accent `#e5432d`, support `#12555f`. Controls are at least 44 px tall and show a visible focus ring.

#### 3.4.1 Project lock

While a Claude task (SPEC-003, SPEC-005) or a video save (SPEC-004) is in progress, the project is **locked** (BR-SHELL-13):

| While locked | Controls |
|---|---|
| Disabled | Every control that changes the project: the chat text box and **Send**, the prompt text box (read-only), and every stage button (**Brief looks right — write the final prompt**, **Approve & render preview**, **Back to brief**, **Edit prompt**, **Approve & save video**, **Make Veo / Kling / Runway prompts**) |
| Still enabled | **Copy** buttons, scrolling, the variants section's open/close, and the player controls (SPEC-004 disables the player controls while recording) |
| On the "Saved to" screen | After a video save finishes (SPEC-004 step 9), the project stays locked at stage `export`. Only **Keep editing** and **Open folder** are enabled besides the above. **Keep editing** ends the lock. |
| Enabled as an escape | **Start over**. Confirming it cancels the work in progress and unlocks the project: a running Claude task is stopped (SPEC-003 BR-FLOW-9), and a recording or upload is abandoned (SPEC-004) |

A result that arrives for work cancelled by Start over is discarded, never applied to the new project (BR-SHELL-14).

### 3.5 Notices

Two kinds of system line are **notices**: shown in the chat, but not saved in `messages` (BR-SHELL-15):
- the setup messages (§3.2)
- the save-failure message (§6)

Each notice is shown at most once until its cause clears. Other system lines (task errors, "Saved to …") are saved like any message. [DIRECTIONAL: a saved notice would trigger another save, and a reload would show it again.]

### 3.6 Copy buttons

Every **Copy** button in the app copies its text to the clipboard and briefly confirms ("Copied"). If the browser refuses clipboard access, the button shows "Couldn't copy — select the text and copy it manually" [DIRECTIONAL].

### 3.7 Setup instructions

The README covers:
- installing Node 22+
- `npm install`
- copying `.env.example` to `.env` and setting the API key, with where to get one. The app uses only this key, never a saved Claude login (BR-SHELL-12).
- the three ways to start the app
- where videos are saved
- where the app's skills live and how to add or remove them (SPEC-003 BR-FLOW-12), and the third-party licence notice
- the optional settings in §9
- a cost note: each Claude step uses API credits, and generating or revising the animation costs the most (`Docs/SPEC.md` §9)

## 4. Rules

| # | Rule | Source |
|---|---|---|
| BR-SHELL-1 | The app MUST run on Node 22 or later. On an older Node, `npm start` MUST exit with a message naming the required version. | User, 2026-12-07 (Decision Log) |
| BR-SHELL-2 | The server MUST accept connections only on `127.0.0.1`. | `Docs/SPEC.md` §3, §10 |
| BR-SHELL-3 | The page and the health check MUST work when the Claude integration isn't installed or no API key is set. Only Claude-dependent actions fail, each with its setup message. | `Docs/SPEC.md` §4.1, §11 AC 2 |
| BR-SHELL-4 | Every `/api/` request MUST be refused with 403 unless its `Host` is the app's own address (`127.0.0.1:<PORT>` or `localhost:<PORT>`). A request with an `Origin` header MUST also have that header be the app's own origin. | User, 2026-12-07 (Decision Log) |
| BR-SHELL-5 | Runtime dependencies MUST be limited to the Claude Agent SDK and the bundled video converter. Tests MUST use only what Node ships with. There's no front-end build step. | `Docs/SPEC.md` §3; user, 2026-12-07 |
| BR-SHELL-6 | The front end MUST be static files served as-is. Its logic MAY be split into separate browser modules, so that pure logic (renderer, stream parsing, answer extraction) can be unit-tested. | User, 2026-12-07 (Decision Log); supersedes the single-file rule in `Docs/SPEC.md` §5 |
| BR-SHELL-7 | The app MUST make no network calls except to Claude (SPEC-003) and Google Fonts. No telemetry. This includes the Claude integration's own process: its telemetry, error reporting and other non-essential traffic MUST be switched off. | `Docs/SPEC.md` §10; the integration's switches checked 2026-12-07 (Decision Log) |
| BR-SHELL-8 | `.env`, the `data/` folder, the `output/` folder and installed dependencies MUST be git-ignored. | `Docs/SPEC.md` §10 |
| BR-SHELL-9 | UI transitions MUST respect the OS reduced-motion setting. The animation preview itself is exempt. | `Docs/SPEC.md` §10 |
| BR-SHELL-10 | A saved project-state document MUST be either the previous complete document or the new complete one, never a partial write. | [DIRECTIONAL] a half-written file would lose the whole project; nothing in `Docs/SPEC.md` covers it |
| BR-SHELL-11 | The app MUST work in current Chrome and Edge on Windows, and current Chrome and Safari on macOS. | `Docs/SPEC.md` §11 AC 10 |
| BR-SHELL-12 | The only Claude credential MUST be `ANTHROPIC_API_KEY`, from the shell environment or `.env`. A saved Claude login (subscription or Console sign-in) on the machine MUST never be used. The Claude integration's process MUST receive no other credential, provider or endpoint setting, whatever the user's shell has (for example an auth token, a different base URL, or a cloud-provider switch). With no key, Claude actions are refused (SPEC-003 §5). | User, 2026-12-07 (Decision Log) |
| BR-SHELL-13 | While the project is locked (§3.4.1), no control other than Start over MAY change the project. | Review finding, 2026-12-07 (Decision Log) |
| BR-SHELL-14 | A result from work cancelled by Start over MUST NOT be applied. | Review finding, 2026-12-07 (Decision Log) |
| BR-SHELL-15 | Notices (§3.5) MUST NOT be saved in `messages`. | Review finding, 2026-12-07 (Decision Log) |

Rules with no criterion of their own: BR-SHELL-6 is a MAY, so there's nothing to fail. BR-SHELL-11 is checked by every manual criterion, run in each listed browser.

## 5. Contracts

All `/api/` responses are JSON unless noted. Errors use one shape, `{"error": "<message for the user>"}` [DIRECTIONAL: `Docs/SPEC.md` defines no error shape].

### `GET /`
Returns the app page. Responses are never cached (`Docs/SPEC.md` §4.2). The page's static files are served the same way.

### `GET /api/health`

| | |
|---|---|
| **Inputs** | none |
| **Returns** | `{"sdk": bool, "apiKey": bool, "output": "<absolute path of the output folder>"}` |
| **Repeat call** | Same answer, no side effects |

### `GET /api/state`

| | |
|---|---|
| **Inputs** | none |
| **Returns** | the saved project-state document, or `{}` if none is saved |
| **Repeat call** | Same answer, no side effects |

### `PUT /api/state`

| | |
|---|---|
| **Inputs** | body: a project-state JSON document, at most 25 MB (`Docs/SPEC.md` §4.2) |
| **Returns** | `{"ok": true, "revision": <integer>}`, the revision of the document just saved (§3.3) |
| **Repeat call** | The document is replaced, so the last write wins. The revision goes up by one each time. |

| Failure | Status | Retryable? |
|---|---|---|
| Body isn't valid JSON, or isn't a JSON object | 400 | No |
| Body over 25 MB | 413 | No |
| Disk write fails | 500, `error` says the project couldn't be saved | Yes |

### All `/api/` routes

| Failure | Status | Retryable? |
|---|---|---|
| Foreign `Host` or `Origin` (BR-SHELL-4) | 403 | No |
| Unknown route or method | 404 | No |

## 6. Failure and edge behavior

| Condition | Expected behavior | Recovery |
|---|---|---|
| Dependencies not installed | Page and health load; health reports `sdk: false`; chat shows the install message | Run `npm install`, restart |
| No API key (in neither the shell nor `.env`) | Startup warning in the terminal; health reports `apiKey: false`; the key notice is shown; Claude actions are refused (SPEC-003 §5), even if a Claude login is saved on the machine (BR-SHELL-12) | Add the key to `.env`, restart |
| `PORT` already in use | `npm start` exits with a message naming the port and the `PORT` setting [DIRECTIONAL] | Free the port or set `PORT` |
| `PORT` not a valid port number | Exits with a message naming `PORT` [DIRECTIONAL] | Fix `.env` |
| Node older than 22 | Exits with the required-version message (BR-SHELL-1) | Upgrade Node |
| No `.env` file | Runs with defaults; any setting found in the shell environment is used | Copy `.env.example` |
| Saved state file is unreadable or not valid JSON | `GET /api/state` returns `{}`; the server prints a warning naming the file; the next save overwrites it [DIRECTIONAL] | Automatic |
| Save fails (server stopped, disk full) | Notice (§3.5): "Couldn't save the project — is the app still running?", shown once until a save succeeds. The next change retries the save. [DIRECTIONAL] | Restart the app |
| Saved document has missing, wrong-typed or inconsistent fields | Loaded with the fallbacks of §3.3 | — |
| Start over while a task or save is in progress | The work is cancelled; any late result is discarded (§3.4.1) | — |
| Two tabs open on the same project | Each saves its whole document; the last save wins. Not merged. [DIRECTIONAL] | Use one tab |
| Same `PUT` sent twice | Last write wins; the revision goes up by one each time (§5) | — |
| Another website calls the API | Refused with 403 (BR-SHELL-4) | — |
| Browser can't open automatically | The URL is printed in the terminal; the user opens it by hand | — |
| Volume | One project; a document up to 25 MB; chat log not paginated (SPEC-003 sends only the last 20 messages to Claude) | — |
| Cross-user access | Not applicable: single-user, localhost only | — |

## 7. Access and data handling

Single user on their own machine. No accounts, no permissions. The only boundary is the machine: other machines can't connect (BR-SHELL-2), and other websites in the same browser can't call the API (BR-SHELL-4).

**Personal data fields:**
- `messages[].text`: free text the user types; may contain anything.
- `brief`, `prompt`: derived from it.
- `ANTHROPIC_API_KEY`: a secret. Never sent to the browser (health reports only true or false), never printed, never written outside `.env`.

## 8. Non-functional

- Saved project document: up to 25 MB.
- One project, one user, one or two tabs.

## 9. Configuration and observability

**Config introduced** (`.env` in the app folder; `.env.example` lists every key):

| Name | Required? | Missing value | Used by |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | For Claude features | App runs; Claude actions are refused with the key setup message (BR-SHELL-3, BR-SHELL-12) | SPEC-003 |
| `PORT` | No | `5173` | this spec |
| `CLAUDE_MODEL` | No | The Claude integration's own default model (`Docs/SPEC.md` §9) | SPEC-003 |
| `OPEN_BROWSER` | No | Browser opens; `0` turns it off | this spec |

Every setting can come from the shell environment or `.env`; the shell wins (§3.1).

**Test-only overrides.** These are not in `.env.example` and are documented with the tests. They let the integration tier run without touching the user's data, credits or real timeouts [DIRECTIONAL]:

| Name | Effect when set | Used by |
|---|---|---|
| `STUDIO_DATA_DIR` | Project state is kept in this folder instead of `data/` | this spec |
| `STUDIO_OUTPUT_DIR` | Videos are saved in this folder instead of `output/` | SPEC-004 |
| `STUDIO_TASK_TIMEOUT_S` | Replaces the 300 s Claude task limit | SPEC-003 |
| `STUDIO_FAKE_CLAUDE` | Path to a scripted stand-in that answers Claude tasks instead of the real integration | SPEC-003 |
| `STUDIO_CONVERTER` | Path to the video converter to use, or `none` to act as if none is installed | SPEC-004 |

**Log events worth keeping** (terminal output; no log files):

| Event | Level | Fields |
|---|---|---|
| Server started | info | url, output folder |
| API key missing | warn | — |
| API key found | info | source (`shell` or `.env`); never the value |
| State file unreadable | warn | file path |
| Request refused (BR-SHELL-4) | warn | method, path, host, origin |
| Unhandled request error | error | method, path, message |

No message or prompt text is ever logged.

## 10. Acceptance criteria

Tiers:
- **unit** and **integration** run under `node:test`. Integration starts a real server, with the test-only overrides of §9, and calls it over HTTP.
- **manual** is a scripted browser walkthrough, because there are no browser-automation dependencies (BR-SHELL-5).
- A suite whose precondition is missing (for example the video converter not installed) MUST fail, never skip silently.

| # | Criterion | Tier |
|---|---|---|
| AC-1 | A fresh clone, then `npm install`, a key in `.env` and `npm start`, opens the browser at the app URL with the layout shown and the sample preview playing. | manual |
| AC-2 | With the Claude integration absent or no API key, `GET /api/health` reports the matching false value and `GET /` still serves the page. | integration |
| AC-3 | With the API key missing, the page loads and the chat shows the key setup message. | manual |
| AC-4 | `PUT /api/state` then `GET /api/state` returns the same document. With no saved file, `GET` returns `{}`. | integration |
| AC-5 | `PUT /api/state` with invalid JSON returns 400, with a body over 25 MB returns 413, and the saved document is unchanged in both cases. | integration |
| AC-6 | An `/api/` request with a foreign `Host`, or a foreign `Origin`, returns 403. The same request with the app's own `Host` and `Origin` succeeds. | integration |
| AC-7 | On a machine with at least one non-loopback address, the server isn't reachable on it; only `127.0.0.1` answers. | integration |
| AC-8 | Restarting the app restores the conversation, stage, prompt and preview. A project saved at stage `export` reopens at `preview`. | manual (restore); unit (the export → preview rule) |
| AC-9 | Start over resets only on a second click within 3 s; after 3 s the button reverts. | manual |
| AC-10 | An unreadable state file makes `GET /api/state` return `{}` and logs a warning. | integration |
| AC-11 | Below 900 px wide, the monitor stacks above the chat. Light and dark themes follow the OS. Every control is at least 44 px tall and shows a focus ring. With reduced motion on, UI transitions are off and the preview still animates. | manual |
| AC-12 | Under Node older than 22, `npm start` exits with the required-version message. | manual |
| AC-13 | The package manifest declares exactly the two runtime dependencies of BR-SHELL-5 and no development dependencies. | unit |
| AC-14 | If writing a new project document fails partway (simulated write error), `GET /api/state` still returns the previous complete document. | integration |
| AC-15 | The ignore list covers `.env`, `data/`, `output/` and installed dependencies. | unit |
| AC-16 | During a full flow (brief → save), the browser's network panel shows no external requests except Google Fonts, and neither the server nor the Claude integration's process opens outbound connections except to the Claude API. | manual |
| AC-17 | The Claude integration is started with telemetry, error reporting and non-essential traffic switched off. | integration |
| AC-18 | A key in the shell environment is used when `.env` has none, and wins over a different key in `.env`. With neither, health reports `apiKey: false`. | integration |
| AC-19 | While a task runs, every control listed as disabled in §3.4.1 is disabled; Copy and the player still work; Start over cancels the task and unlocks the project. | manual |
| AC-20 | A result that arrives after Start over leaves the new, empty project unchanged. | unit |
| AC-21 | Setup and save-failure notices never appear in the saved `messages`. A failing save shows its notice once, not repeatedly. | unit |
| AC-22 | Loading a document with a missing field, a wrong-typed field, stage `preview` with no spec, or stage `nonsense` gives the §3.3 fallbacks. | unit |
| AC-23 | Each successful `PUT /api/state` returns a revision one higher than the last. | integration |
| AC-24 | With an auth token, a different base URL and a cloud-provider switch set in the server's environment, the environment handed to the Claude integration (seen by the stand-in) contains none of them, only the app's key. | integration |
| AC-25 | After a video save finishes, only **Keep editing**, **Open folder**, Copy, scrolling and the player are usable; **Keep editing** returns to `preview` and unlocks. | manual |

## 11. Open questions

None that block the build.

## 12. References

- `Docs/SPEC.md`: source design doc (§1–5, §9–11)
- SPEC-002: player and sample preview
- SPEC-003: Claude workflow, friendly-error wording, stage transitions
- SPEC-004: save video, export stage
- SPEC-005: platform prompt variants

## 13. Examples

**Restoring a project after a restart.** The saved document has `stage: "export"`, `version: 2` and 14 messages. On load: stage `preview`, `version` 2, 14 messages shown, the version 2 spec playing in the monitor.

**A request from another website.** A page on `https://example.com` sends `PUT http://localhost:5173/api/state`. The browser includes `Origin: https://example.com`. The server returns 403 and the saved document is unchanged.

**DNS rebinding.** A request arrives with `Host: evil.test:5173`, after `evil.test` was pointed at 127.0.0.1. The server returns 403.

## 14. Implementation Plan

Backend is a framework-free Node HTTP server under `server/`. Frontend is static files under `public/`; pure logic lives in `public/js/lib/` so `node:test` can import it. Build order across specs: 001 → 002 → 003 → 005 → 004. A spec is marked Built only when every criterion is green, including those that go green in another spec's sub-phase (named below).

### Phase 1: Backend — 3 SP

**Sub-phase 1a — Scaffold and verify gate**
- [x] `package.json`: `"type": "module"`, `engines.node >=22`, exact-pinned `@anthropic-ai/claude-agent-sdk` 0.3.337 and `ffmpeg-static` 5.3.0, no devDependencies; scripts `start`, `verify` (BR-SHELL-5)
- [x] `scripts/check-syntax.mjs` runs `node --check` on every `.js`/`.mjs`; `verify` = syntax check + `node --test tests/` (SPEC-001 §10 tiers)
- [x] `.gitignore` adds nothing new beyond BR-SHELL-8; `.env.example` lists the four §9 keys
- [x] `tests/unit/project.test.js`: manifest deps (AC-13), ignore list (AC-15), bundled converter present and lists libx264 (precondition for SPEC-004; fails, never skips)
- **Gate:** `npm run verify` green; AC-13, AC-15 green; the converter test seen red with the binary path broken · commit: e510595

**Sub-phase 1b — Config, server, origin guard, health, static files**
- [x] `server/config.js`: settings from shell then `.env` (§3.1), `PORT` validation, test-only overrides (§9), key source (`shell`/`.env`)
- [x] `server/config.js` `claudeEnv()`: allow-list environment for the integration: the key, `PATH`, `HOME`/`USERPROFILE`, temp dirs, the app's own config dir, telemetry/error-reporting/non-essential traffic off; nothing else (BR-SHELL-7, BR-SHELL-12)
- [x] `server/http.js`: router, `{error}` shape, Host/Origin guard on `/api/` (BR-SHELL-4), static serving with `no-store`, 404s
- [x] `server/main.js` + `server.js` entry: Node ≥22 check before any import (BR-SHELL-1), bind `127.0.0.1` (BR-SHELL-2), startup log lines (§9), optional browser open, port-in-use/invalid exits
- [x] `GET /api/health` (§5), with the integration probed lazily so a missing install never stops the page (BR-SHELL-3)
- [x] `tests/helpers/server.js` starts the real server on a free port with temp `STUDIO_DATA_DIR`/`STUDIO_OUTPUT_DIR`
- [x] Integration tests: AC-2, AC-6, AC-7, AC-18; unit test for `claudeEnv()` contents
- **Gate:** AC-2, AC-6, AC-7, AC-18 green · commit: 01a40d1

**Sub-phase 1c — Project state store**
- [x] `server/state.js`: read (`{}` when missing or unreadable, warn), atomic write via temp file + rename (BR-SHELL-10), revision counter, `snapshot()` of the current document and revision for SPEC-004
- [x] `GET/PUT /api/state` with 25 MB cap, 400/413/500 (§5)
- [x] Integration tests: AC-4, AC-5, AC-10, AC-14 (write failure injected through a read-only temp dir), AC-23
- **Gate:** AC-4, AC-5, AC-10, AC-14, AC-23 green · commit: cd09dee

### Phase 2: Frontend — 3 SP

**Sub-phase 2a — Layout, theme, fonts, Start over**
- [x] `public/index.html`, `public/css/app.css`: header + tracker, chat/monitor 5:7, stacking below 900 px, light/dark, 44 px controls, focus rings, reduced motion (§3.4, BR-SHELL-9)
- [x] Google Fonts link for Archivo, Inter, Fredoka, Caveat (§3.4)
- [x] `public/js/app.js` shell: chat log rendering as text only, Enter/Shift+Enter, Start over two-click confirm (§3.4)
- **Gate:** verify green; AC-9 and AC-11 walked through manually · commit: 7c5a879
  - **Walk record (2026-12-08):** Chrome on macOS only. AC-9 walked. AC-11: 44 px controls, monitor above chat at 800 px, focus-ring and reduced-motion rules checked; switching the OS to dark theme or reduced motion not done.

**Sub-phase 2b — Project store in the page**
- [x] `public/js/lib/project.js` (pure): empty project, load fallbacks and stage prerequisites (§3.3), export → preview, notice filtering (BR-SHELL-15)
- [x] `public/js/store.js`: load from `/api/state`, 300 ms debounced save, `saveNow()` returning the revision and holding other saves until released (SPEC-004 step 2), save-failure notice shown once (§3.5), setup notices from `/api/health` (§3.2)
- [x] Unit tests: AC-8 (export → preview), AC-21, AC-22
- **Gate:** AC-8 (unit), AC-21, AC-22 green · commit: 0f19566

**Sub-phase 2c — Project lock, discard counter, Copy, Saved-to screen states**
- [x] `public/js/lib/lock.js` (pure): lock state, which controls are enabled per state including the "Saved to" screen (§3.4.1), epoch counter so a result from a cancelled run is dropped (BR-SHELL-14)
- [x] Wire the lock to every listed control; Start over cancels via the epoch and an abort hook other specs register
- [x] Copy buttons with "Copied" / manual-copy fallback (§3.6)
- [x] Unit test AC-20; manual AC-19 and AC-25 are walked once SPEC-003 2a and SPEC-004 2a exist
- **Gate:** AC-20 green · commit: 4602c6f

**Sub-phase 2d — Launchers and README**
- [x] `start-windows.bat`, `start-mac.command` (install on first run, then start), `.vscode/launch.json` "Run Animation Studio"
- [x] `README.md` per §3.7, including where the app's skills live (`studio-skills/`) and the cost note
- [x] Manual: AC-3, AC-12
- **Gate:** verify green; AC-3, AC-12 walked through · commit: a8665d3
  - **Walk record (2026-12-08):** AC-3 walked in Chrome. AC-12 run under Node 20. The double-click launchers and F5 entry were not run.

### Phase 3: Data migration — none

### Story total: 5 SP

Phase 1 before Phase 2. Criteria that go green elsewhere: AC-1 and AC-8 (restore) in SPEC-002 2a; AC-16, AC-17, AC-24 in SPEC-003 1b/2b; AC-19 in SPEC-003 2a; AC-25 in SPEC-004 2a.

## 15. Decision Log

| Date | Decision | Rationale | Impact |
|---|---|---|---|
| 2026-12-07 | Split `Docs/SPEC.md` into SPEC-001 (shell), SPEC-002 (player), SPEC-003 (Claude workflow), SPEC-004 (save video) and SPEC-005 (variants) | One spec per feature; the single doc would exceed the 13-point split line | `Docs/SPEC.md` stays as the source design doc; the specs win where they differ |
| 2026-12-07 | Minimum Node is 22 (was 18) | Node 18 and 20 are end-of-life; 22 is the oldest supported LTS. The Agent SDK itself needs ≥18.14. | BR-SHELL-1, README |
| 2026-12-07 | No test dependencies; tests use `node:test`; browser-only criteria are manual | User chose zero extra dependencies over adding a browser-automation library | BR-SHELL-5; "manual" tier in all specs |
| 2026-12-07 | Front-end logic may be split into separate static browser modules (was a single HTML file) | Lets `node:test` unit-test the renderer and parsing logic without a build step | BR-SHELL-6 |
| 2026-12-07 | State fields named `messages` (`{role, text}`) and `version` (were `msgs` (`{r, t}`) and `ver` in `Docs/SPEC.md` §5.2) | They become persisted names in the saved file, and no code exists yet, so renaming is free now; the short forms were opaque | §3.3, SPEC-003…005 |
| 2026-12-07 | API key only: the app never uses a saved Claude login; with no key, Claude actions are refused | User decision. A check of the Agent SDK showed that with no key it falls back to any saved Claude login, which would bill a different account without the user noticing | BR-SHELL-12, SPEC-003 §5 |
| 2026-12-07 | Shell settings win over `.env`; the integration's process gets only the app's key and no other credential, provider or endpoint setting; the key's source is logged | Usual `.env` behavior. Re-review found that inherited shell variables could bill another account or send data elsewhere | §3.1, BR-SHELL-12, AC-18, AC-24 |
| 2026-12-07 | The "Saved to" screen stays locked except Keep editing and Open folder | Re-review: the lock rules and SPEC-004's Keep editing contradicted each other | §3.4.1, AC-25 |
| 2026-12-07 | Project lock covers every control that changes the project; Start over is the escape and discards late results | Spec review found that locking only the chat let edits race running tasks (stale variants, overwritten edits, a wrong export) | §3.4.1, BR-SHELL-13/14 |
| 2026-12-07 | Setup and save-failure lines are notices, not saved messages | Spec review: a saved failure line triggers another save in a loop, and setup lines would pile up on reload | §3.5, BR-SHELL-15 |
| 2026-12-07 | Each save gets a revision number | Lets a video save prove its files match what the user approved (SPEC-004) | §3.3, §5 |
| 2026-12-07 | The Claude integration's telemetry, error reporting and non-essential traffic are switched off | Its bundled process has these switches (checked in SDK 0.3.337); without them the "no telemetry" rule isn't met | BR-SHELL-7, AC-17 |
| 2026-12-07 | Test-only overrides for the data and output folders, task timeout, a Claude stand-in and the converter | Spec review: integration tests would otherwise overwrite the user's data, wait 300 s, or need real credits | §9 |
| 2026-12-07 | Refuse `/api/` requests from foreign `Host` or `Origin` | Binding to 127.0.0.1 doesn't stop other sites in the same browser (or DNS rebinding) from spending credits, overwriting the project or opening folders | BR-SHELL-4, AC-6 |

## 16. Changelog

| Date | Change |
|---|---|
| 2026-12-07 | Implementation Plan added (section 14) |
| 2026-12-07 | Initial version |
| 2026-12-07 | Revised after re-review: "Saved to" screen lock, environment stripping, key source logged, stale idempotency row fixed |
| 2026-12-07 | Revised after spec review: project lock, notices, load fallbacks, revisions, key precedence, UI fonts, test overrides; dropped the untestable 2 s page-ready target |
