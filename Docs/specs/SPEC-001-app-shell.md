# SPEC-001 — App shell: local server, setup check, project state and layout

> **Key:** SHELL — rule IDs read `BR-SHELL-1`, criteria `AC-1`
> **Status:** Draft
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
- the page layout: header and stage tracker, chat panel, monitor panel, themes, the Start over action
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
| 2 | — | The app reads `.env` from the app folder, if present (§9). |
| 3 | The port is free | The server listens on `127.0.0.1` at `PORT`. It prints the app URL and the absolute path of the output folder. If `ANTHROPIC_API_KEY` is missing, it prints a warning. |
| 4 | `OPEN_BROWSER` is not `0` | The default browser opens at the app URL. |

**Post-condition:** the page loads even when dependencies aren't installed or the API key is missing (BR-SHELL-3).

### 3.2 Setup check

When the page loads, it asks the server for its health:
- whether the Claude integration is installed
- whether an API key is configured
- the absolute output folder path

If either of the first two is false, the chat shows the matching setup message as a system line. The wording is in SPEC-003 §6, which owns the friendly-error wording. The rest of the UI stays usable: the sample preview plays and the layout works.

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
- On load, the page restores the saved document.
- A saved `stage` of `export` is restored as `preview`, because an export can't resume after a reload (`Docs/SPEC.md` §5.2).
- With no saved document, the project is empty: stage `brief`, no messages, everything else null, empty or 0.

### 3.4 Layout

From `Docs/SPEC.md` §5.1:

- **Header:** the title "Animation Studio", a one-line explainer, and a 4-step tracker (Shape idea → Final prompt → Preview & correct → Save). The current step has a red dot, finished steps are teal, and future steps are grey.
- **Body:** two columns, chat and monitor, in a 5:7 width ratio. Below 900 px they stack, with the monitor first.
- **Chat:**
  - a scrolling log: Claude on the left (grey bubbles), the user on the right (teal bubbles), system lines centred, small and muted
  - a text box: Enter sends, Shift+Enter adds a new line
  - **Send** and **Start over** buttons
  - Other specs can lock the chat while work is in progress (SPEC-003, SPEC-004). Locked means the text box and Send are disabled.
- **Start over:** the first click changes the button to a confirm state. A second click within 3 s resets the project to empty (§3.3). If there's no second click, it reverts after 3 s.
- **Monitor:** always dark (`#0d0e11`). It shows the project title, a status tag, the player (SPEC-002) and the panel for the current stage (SPEC-003, SPEC-004, SPEC-005).
- **Theme:** light and dark, following the OS setting. Accent `#e5432d`, support `#12555f`. Controls are at least 44 px tall and show a visible focus ring.

### 3.5 Copy buttons

Every **Copy** button in the app copies its text to the clipboard and briefly confirms ("Copied"). If the browser refuses clipboard access, the button shows "Couldn't copy — select the text and copy it manually" [DIRECTIONAL].

### 3.6 Setup instructions

The README covers:
- installing Node 22+
- `npm install`
- copying `.env.example` to `.env` and setting the API key, with where to get one
- the three ways to start the app
- where videos are saved
- where to put optional extra skills for the app (SPEC-003 BR-FLOW-12)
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
| BR-SHELL-7 | The app MUST make no network calls except to Claude (SPEC-003) and Google Fonts. No telemetry. | `Docs/SPEC.md` §10 |
| BR-SHELL-8 | `.env`, the `data/` folder, the `output/` folder and installed dependencies MUST be git-ignored. | `Docs/SPEC.md` §10 |
| BR-SHELL-9 | UI transitions MUST respect the OS reduced-motion setting. The animation preview itself is exempt. | `Docs/SPEC.md` §10 |
| BR-SHELL-10 | A saved project-state document MUST be either the previous complete document or the new complete one, never a partial write. | [DIRECTIONAL] a half-written file would lose the whole project; nothing in `Docs/SPEC.md` covers it |
| BR-SHELL-11 | The app MUST work in current Chrome and Edge on Windows, and current Chrome and Safari on macOS. | `Docs/SPEC.md` §11 AC 10 |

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
| **Returns** | `{"ok": true}` |
| **Repeat call** | Idempotent. The document is replaced, so the last write wins. |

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
| No API key | Startup warning in the terminal; health reports `apiKey: false`; chat shows the key message | Add the key to `.env`, restart |
| `PORT` already in use | `npm start` exits with a message naming the port and the `PORT` setting [DIRECTIONAL] | Free the port or set `PORT` |
| `PORT` not a valid port number | Exits with a message naming `PORT` [DIRECTIONAL] | Fix `.env` |
| Node older than 22 | Exits with the required-version message (BR-SHELL-1) | Upgrade Node |
| No `.env` file | Runs with defaults; same as no API key | Copy `.env.example` |
| Saved state file is unreadable or not valid JSON | `GET /api/state` returns `{}`; the server prints a warning naming the file; the next save overwrites it [DIRECTIONAL] | Automatic |
| Save fails (server stopped, disk full) | System line in chat: "Couldn't save the project — is the app still running?"; the next change retries the save [DIRECTIONAL] | Restart the app |
| Two tabs open on the same project | Each saves its whole document; the last save wins. Not merged. [DIRECTIONAL] | Use one tab |
| Same `PUT` sent twice | Idempotent (§5) | — |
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
- Page ready (layout shown, sample preview playing) within 2 s of the browser opening on a local machine [DIRECTIONAL].
- One project, one user, one or two tabs.

## 9. Configuration and observability

**Config introduced** (`.env` in the app folder; `.env.example` lists every key):

| Name | Required? | Missing value | Used by |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | For Claude features | App runs; Claude actions show the key setup message (BR-SHELL-3) | SPEC-003 |
| `PORT` | No | `5173` | this spec |
| `CLAUDE_MODEL` | No | The Claude integration's own default model (`Docs/SPEC.md` §9) | SPEC-003 |
| `OPEN_BROWSER` | No | Browser opens; `0` turns it off | this spec |

**Log events worth keeping** (terminal output; no log files):

| Event | Level | Fields |
|---|---|---|
| Server started | info | url, output folder |
| API key missing | warn | — |
| State file unreadable | warn | file path |
| Request refused (BR-SHELL-4) | warn | method, path, host, origin |
| Unhandled request error | error | method, path, message |

No message or prompt text is ever logged.

## 10. Acceptance criteria

Tiers: **unit** and **integration** run under `node:test` (integration starts a real server and calls it over HTTP). **manual** is a scripted browser walkthrough, because there are no browser-automation dependencies (BR-SHELL-5).

| # | Criterion | Tier |
|---|---|---|
| AC-1 | A fresh clone, then `npm install`, a key in `.env` and `npm start`, opens the browser at the app URL with the layout shown and the sample preview playing. | manual |
| AC-2 | With the Claude integration absent or no API key, `GET /api/health` reports the matching false value and `GET /` still serves the page. | integration |
| AC-3 | With the API key missing, the page loads and the chat shows the key setup message. | manual |
| AC-4 | `PUT /api/state` then `GET /api/state` returns the same document. With no saved file, `GET` returns `{}`. | integration |
| AC-5 | `PUT /api/state` with invalid JSON returns 400, with a body over 25 MB returns 413, and the saved document is unchanged in both cases. | integration |
| AC-6 | An `/api/` request with a foreign `Host`, or a foreign `Origin`, returns 403. The same request with the app's own `Host` and `Origin` succeeds. | integration |
| AC-7 | The server isn't reachable on any address except `127.0.0.1`. | integration |
| AC-8 | Restarting the app restores the conversation, stage, prompt and preview. A project saved at stage `export` reopens at `preview`. | manual (restore); unit (the export → preview rule) |
| AC-9 | Start over resets only on a second click within 3 s; after 3 s the button reverts. | manual |
| AC-10 | An unreadable state file makes `GET /api/state` return `{}` and logs a warning. | integration |
| AC-11 | Below 900 px wide, the monitor stacks above the chat. Light and dark themes follow the OS. Every control is at least 44 px tall and shows a focus ring. With reduced motion on, UI transitions are off and the preview still animates. | manual |
| AC-12 | Under Node older than 22, `npm start` exits with the required-version message. | manual |
| AC-13 | The package manifest declares exactly the two runtime dependencies of BR-SHELL-5 and no development dependencies. | unit |
| AC-14 | If writing a new project document fails partway (simulated write error), `GET /api/state` still returns the previous complete document. | integration |
| AC-15 | The ignore list covers `.env`, `data/`, `output/` and installed dependencies. | unit |
| AC-16 | During a full flow (brief → save), the browser's network panel shows no external requests except Google Fonts, and the server opens no outbound connections except Claude's. | manual |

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

## 15. Decision Log

| Date | Decision | Rationale | Impact |
|---|---|---|---|
| 2026-12-07 | Split `Docs/SPEC.md` into SPEC-001 (shell), SPEC-002 (player), SPEC-003 (Claude workflow), SPEC-004 (save video) and SPEC-005 (variants) | One spec per feature; the single doc would exceed the 13-point split line | `Docs/SPEC.md` stays as the source design doc; the specs win where they differ |
| 2026-12-07 | Minimum Node is 22 (was 18) | Node 18 and 20 are end-of-life; 22 is the oldest supported LTS. The Agent SDK itself needs ≥18.14. | BR-SHELL-1, README |
| 2026-12-07 | No test dependencies; tests use `node:test`; browser-only criteria are manual | User chose zero extra dependencies over adding a browser-automation library | BR-SHELL-5; "manual" tier in all specs |
| 2026-12-07 | Front-end logic may be split into separate static browser modules (was a single HTML file) | Lets `node:test` unit-test the renderer and parsing logic without a build step | BR-SHELL-6 |
| 2026-12-07 | State fields named `messages` (`{role, text}`) and `version` (were `msgs` (`{r, t}`) and `ver` in `Docs/SPEC.md` §5.2) | They become persisted names in the saved file, and no code exists yet, so renaming is free now; the short forms were opaque | §3.3, SPEC-003…005 |
| 2026-12-07 | Refuse `/api/` requests from foreign `Host` or `Origin` | Binding to 127.0.0.1 doesn't stop other sites in the same browser (or DNS rebinding) from spending credits, overwriting the project or opening folders | BR-SHELL-4, AC-6 |

## 16. Changelog

| Date | Change |
|---|---|
| 2026-12-07 | Initial version |
