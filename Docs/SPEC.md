# Animation Studio — Build Spec

A local app for turning a rough idea into a short animated video. You chat with Claude, which uses its skills, to shape the idea, approve **one final prompt**, watch a preview, correct it in the same chat, and save the approved video as an MP4 on your computer.

> **How to use this file:** This is the source design document. The requirements to build from are the specs in `Docs/specs/` (SPEC-001 to SPEC-005), which cite the sections below. Where they differ from this file, the specs win; each difference is recorded in that spec's Decision Log. Build through the `build` pipeline, not from this file.

---

## 1. Goals

1. **One prompt, few renders.** Nothing renders until you approve a single final prompt. Each correction updates that same prompt, so there is always one version of the truth.
2. **A conversation loop at every stage.** Use chat → approve → preview → correct → approve → save.
3. **Skill-powered.** Claude runs through the **Claude Agent SDK** and loads skills from the project's `.claude/skills/` folder and from your personal `~/.claude/skills/`.
4. **Fully local.** It runs on `http://localhost:5173`, with no hosting. Videos and prompts are saved into `./output/`.
5. **Cross-platform.** It works on Windows and macOS with Node 18 or later.

### Out of scope (v1)
- Realistic or photographic AI video. The preview is 2D vector motion graphics rendered in the browser. For realistic footage the app exports prompts for Veo, Kling and Runway instead (see 7.6).
- Accounts, multiple users or cloud sync.

---

## 2. User flow

```
 ┌──────────────┐   approve    ┌──────────────┐   approve    ┌──────────────────┐   approve   ┌─────────────┐
 │ 1 Shape idea │ ───────────▶ │ 2 Final      │ ───────────▶ │ 3 Preview &      │ ──────────▶ │ 4 Save      │
 │  chat+brief  │              │   prompt     │              │   correct (loop) │             │  MP4 + files│
 └──────────────┘ ◀─────────── └──────────────┘ ◀─────────── └──────────────────┘ ◀────────── └─────────────┘
                     back                         edit prompt                     keep editing
```

| Stage | You do | Claude does | Right-hand panel shows |
|---|---|---|---|
| **1. Shape the idea** (`brief`) | Describe the idea, however rough, and answer questions | Asks at most 2 questions per turn and keeps a structured **brief** up to date | Brief card: title, idea, format, style, mood, palette swatches, numbered scenes. Button: **Brief looks right — write the final prompt** (enabled once a brief exists) |
| **2. Approve prompt** (`prompt`) | Edit the prompt by hand or ask for changes in chat | Writes or rewrites the **single final prompt** | Editable textarea with the prompt. Buttons: **Approve & render preview**, **Copy**, **Back to brief** |
| **3. Preview & correct** (`preview`) | Watch, then type corrections ("slower start", "sun more orange") | Updates **both** the prompt and the animation spec, and bumps the version | Canvas player (play/pause, scrubber, time). Tag "Preview vN". Buttons: **Approve & save video**, **Copy prompt**, **Make Veo / Kling / Runway prompts**, **Edit prompt** |
| **4. Save video** (`export`) | Waits | Nothing; the browser records and the server converts | Progress bar, then "Saved to …" with **Open folder** and **Keep editing** |

Chat is disabled while Claude is working and during recording. While Claude works, a live "thinking" bubble shows status such as *"Using skill: scripting-and-storyboarding"*.

---

## 3. Architecture

```
animation-studio/
├── SPEC.md                        ← this file
├── package.json                   ← "type": "module", script "start": "node server.js"
├── server.js                      ← Node http server (no framework)
├── public/
│   └── index.html                 ← single-page UI: chat, brief, prompt, canvas renderer, recorder
├── .claude/
│   └── skills/
│       ├── animation-director/    ← custom skill (section 6): workflow + JSON contracts
│       │   ├── SKILL.md
│       │   └── references/spec-format.md
│       ├── scripting-and-storyboarding/   ┐
│       ├── storytelling-and-narrative/    │ third-party skills (section 6.2)
│       ├── idea-generation-and-ideation/  │
│       ├── short-form-video-script/       │
│       ├── ai-video/  veo-3/  kling/  runway/ ┘
│       └── THIRD-PARTY-LICENSES.md
├── .env.example                   ← ANTHROPIC_API_KEY=, PORT=5173, CLAUDE_MODEL=, OPEN_BROWSER=1
├── .vscode/launch.json            ← "Run Animation Studio" (F5)
├── start-windows.bat              ← npm install (first run) + npm start
├── start-mac.command              ← same for macOS (chmod +x)
├── data/state.json                ← current project (created at runtime, git-ignored)
└── output/                        ← saved videos (created at runtime, git-ignored)
```

**Dependencies (keep it to these two):**
- `@anthropic-ai/claude-agent-sdk` runs Claude with skills.
- `ffmpeg-static` provides a bundled ffmpeg for WebM→MP4 conversion. Fall back to `ffmpeg` on PATH, then to keeping the WebM.

**Server binds to `127.0.0.1` only.**

---

## 4. Server (`server.js`)

### 4.1 Startup
- Read `.env` with a tiny built-in parser (no `dotenv`).
- Listen on `PORT` (default **5173**) at `127.0.0.1`.
- Print the URL and the output folder. Warn if `ANTHROPIC_API_KEY` is missing.
- Open the browser automatically unless `OPEN_BROWSER=0`. Use `start` on Windows, `open` on macOS and `xdg-open` on Linux.
- Import the Agent SDK **lazily**, inside the request handler, so the UI still loads and can show a helpful error if `npm install` hasn't been run.

### 4.2 Endpoints

| Method & path | Body | Response | Notes |
|---|---|---|---|
| `GET /` | — | `public/index.html` | `Cache-Control: no-store` |
| `GET /api/health` | — | `{sdk: bool, apiKey: bool, output: "<abs path>"}` | UI shows a setup message if either is false |
| `GET /api/state` | — | saved project JSON or `{}` | |
| `PUT /api/state` | project JSON (≤ 25 MB) | `{ok:true}` | Writes `data/state.json` |
| `POST /api/claude` | `{task, data}` | **Server-Sent Events** stream | See 4.3 |
| `POST /api/save-video?ext=webm\|mp4` | raw video bytes (stream to disk, no size cap) | `{dir, video, converted}` | See 4.4 |
| `POST /api/open` | `{dir?}` | `{ok:true}` | Opens `dir` (must be inside `output/`) or `output/` in Explorer/Finder |

### 4.3 `POST /api/claude` — running Claude with skills

Each `task` maps to a short prompt built on the server (section 7). The call:

```js
import { query } from '@anthropic-ai/claude-agent-sdk';

const tools = ['Skill', 'Read', 'Glob', 'Grep'];          // read-only: Claude may not write files
for await (const m of query({
  prompt: buildPrompt(task, data),
  options: {
    cwd: PROJECT_ROOT,                                    // so .claude/skills/ is found
    settingSources: ['user', 'project'],                  // project skills + ~/.claude/skills
    skills: 'all',
    tools, allowedTools: tools,
    maxTurns: 16,
    model: process.env.CLAUDE_MODEL || undefined,
    systemPrompt: { type: 'preset', preset: 'claude_code', append: SYSTEM_APPEND },
  },
})) { /* see below */ }
```

`SYSTEM_APPEND`:
> You are running inside Animation Studio, a local app. For every request, first load the "animation-director" skill with the Skill tool and follow the contract for the named task, loading the other skills it recommends when they help. Do not create, edit or delete files. Your final message must be only the JSON object the task asks for.

**Streaming to the browser** (`Content-Type: text/event-stream`; send a `: ping` comment every 15 s):
- On an `assistant` message containing a `tool_use` block named `Skill`, send `{"type":"status","text":"Using skill: <name>"}`. Read the name from `input.skill`, falling back to `input.command` or `input.name`.
- On a `result` message with subtype `success`, take the JSON object out of `m.result` (from the first `{` to the last `}`), parse it and send `{"type":"done","data":<object>}`.
- On any other result subtype or exception, send `{"type":"error","message":<friendly text>}` (4.5).

### 4.4 `POST /api/save-video`
1. Create `output/<title-slug>_<YYYY-MM-DD_HHMMSS>/`.
2. Stream the request body to `recording.<ext>`.
3. Convert with ffmpeg:
   - WebM input: `-c:v libx264 -preset veryfast -crf 18 -pix_fmt yuv420p -movflags +faststart <slug>.mp4`
   - MP4 input: `-c copy -movflags +faststart <slug>.mp4`
   - If conversion succeeds, delete `recording.*`. If it fails, keep the original file.
4. Next to the video, write these files, using `data/state.json`:
   - `prompt.txt` — the approved final prompt
   - `brief.json`, `animation-spec.json`
   - `prompts-for-veo-kling-runway.txt`, only if variants exist
5. Return `{dir, video, converted}`.

### 4.5 Friendly errors
| Cause | Message |
|---|---|
| SDK module not found | Run `npm install` in the app folder, then restart. |
| Auth / API key / 401 | Put your `ANTHROPIC_API_KEY` in the `.env` file, then restart the app. |
| JSON parse failure | Claude answered in an unexpected format. Please try again. |
| Anything else | First 300 characters of the error message |

---

## 5. Front end (`public/index.html`)

Single HTML file with inline CSS and JS and no build step. Fonts come from Google Fonts: **Archivo** (titles), **Inter** (UI), and **Fredoka** and **Caveat** (used inside animations).

### 5.1 Layout
- **Header:** the title "Animation Studio", a one-line explainer, and a 4-step tracker. The current step has a red dot, completed steps are teal, and future steps are grey.
- **Body:** two columns, **chat (5fr) | monitor (7fr)**. Below 900 px they stack with the monitor first.
- **Chat:** scrolling log with Claude bubbles on the left (grey), user bubbles on the right (teal) and centred system lines (small, muted). Then a textarea (Enter sends, Shift+Enter adds a new line), **Send**, and **Start over** (click twice within 3 s to confirm).
- **Monitor** (always a dark panel, `#0d0e11`): title, status tag, canvas player, transport, then the stage panel.
- **Theme:** light and dark via `prefers-color-scheme`. Accent `#e5432d` ("record" red) and support `#12555f` (teal). Controls are at least 44 px tall and have visible focus rings.
- Show sample content on first load: a demo spec (boat sailing at sunset) playing in the monitor, labelled "Sample preview".

### 5.2 Project state (saved to `/api/state`, debounced 300 ms)
```json
{
  "stage": "brief | prompt | preview | export",
  "msgs": [{"r": "u|c|sys", "t": "text"}],
  "brief": { ...see 7.1... } | null,
  "prompt": "string",
  "spec": { ...see section 8... } | null,
  "variants": {"veo": "", "kling": "", "runway": ""} | null,
  "ver": 0
}
```
On load, if the saved stage is `export`, reset it to `preview`.

### 5.3 Calling Claude
`ask(task, data)` sends `POST /api/claude`, reads the SSE stream with `fetch` + `ReadableStream`, updates the thinking bubble on `status` events, resolves on `done` and rejects on `error`. Each conversation transcript sent to the server is the last 20 non-system messages, formatted as `USER: …` / `CLAUDE: …`.

Never insert Claude's text as HTML. Use `textContent`, or escape `& < > " '`.

### 5.4 Recording
- The canvas internal size comes from the aspect ratio: 16:9 → 1280×720, 9:16 → 720×1280, 1:1 → 1080×1080. CSS scales it to fit (max 62vh).
- Record with `canvas.captureStream(30)` + `MediaRecorder` at 8 Mbps. Prefer `video/mp4;codecs=avc1`, then `video/mp4`, then `video/webm;codecs=vp9`, then `video/webm`.
- Play from t=0 for exactly `duration` seconds in real time and show progress. Then `POST` the Blob to `/api/save-video?ext=…`. Show "Saved to <dir>" with **Open folder** and **Keep editing**.

---

## 6. Skills

### 6.1 `animation-director` (custom — create it)

`.claude/skills/animation-director/SKILL.md` frontmatter:
```yaml
---
name: animation-director
description: Runs the Animation Studio workflow — turns a rough idea into a brief, one approved final prompt, and a renderable 2D animation spec, then revises prompt and spec from the user's corrections. Use for every Animation Studio task (brief, write-prompt, edit-prompt, spec, revise, variants).
---
```
The body must contain:
- **Role:** director inside Animation Studio. Every task ends with **only** its JSON object, with no prose or code fences. Never mention skills, JSON or app internals in text the user sees.
- **Which skills to use, by task:**

  | Task | Skills |
  |---|---|
  | brief | `idea-generation-and-ideation` when the idea is very thin; `storytelling-and-narrative` for setup → turn → payoff |
  | write-prompt | `scripting-and-storyboarding`; `short-form-video-script` when 9:16 or under 20 s |
  | variants | `ai-video`, then `veo-3`, `kling`, `runway` |
  | spec / revise | always read `references/spec-format.md` first |

- **The six task contracts** in section 7, copied verbatim.

`references/spec-format.md` holds the **animation spec format** from section 8, copied verbatim, including the craft rules.

### 6.2 Third-party skills (optional but recommended)
These come from the **"Social Media Skills"** plugin by Frank Heijdenrijk, which is MIT-licensed:
`scripting-and-storyboarding`, `storytelling-and-narrative`, `idea-generation-and-ideation`, `short-form-video-script`, `ai-video`, `veo-3`, `kling`, `runway`.

Copy each skill folder (the `SKILL.md` + `references/`, without `evals/`) into `.claude/skills/`. Add `THIRD-PARTY-LICENSES.md` with the plugin's MIT license text. If they're missing, the app still works; `animation-director` simply skips them.

Any skills you put in `~/.claude/skills/` on your machine are also loaded.

---

## 7. Task contracts (Claude ⇄ app)

Every task's final message is a single JSON object.

### 7.1 `brief`
**Input:** `brief` (current or null), `transcript`.
**Behaviour:** turn a rough idea into a brief for a short 2D animated video. Ask **at most two** short, specific questions per turn, only about what is still unclear (story beats, style, mood, length, format, on-screen text), and offer concrete options. When nothing important is open, say the brief is ready and you can press "Write the final prompt". Always return the **full** brief, carrying over everything already decided.
```json
{"reply":"plain text, under 90 words",
 "brief":{"title":"","logline":"","duration_s":4,"aspect":"16:9|9:16|1:1","style":"","mood":"",
          "palette":["#hex","…4–6"],"text_on_screen":"","scenes":[{"description":"","seconds":2}]},
 "ready":false}
```

### 7.2 `write-prompt`
**Input:** `brief`, `transcript`.
**Behaviour:** write ONE self-contained production prompt in this order: format and length, visual style, palette (hex), mood, then each scene in order with timing, what moves and how, camera, on-screen text, and the ending. Use plain prose with short scene lines and no markdown headings. Scene timings must add up to the duration.
```json
{"prompt":"..."}
```

### 7.3 `edit-prompt`
**Input:** `brief`, `prompt`, `request`. **Behaviour:** apply the request and return the whole updated prompt.
```json
{"reply":"1–2 sentences on what changed","prompt":"..."}
```

### 7.4 `spec`
**Input:** approved `prompt`, `brief`. **Behaviour:** read `spec-format.md` and build a polished spec (layered backgrounds, multi-shape characters, eased motion, gentle loops, faded scene changes).
```json
{"spec":{ ... }}
```

### 7.5 `revise`
**Input:** `prompt`, `spec`, `request`. **Behaviour:** apply the correction to **both** the prompt and the spec. Keep everything not mentioned, including layer order and timings.
```json
{"reply":"1–2 sentences","prompt":"full prompt","spec":{ ...full spec... }}
```
The app increments `ver` and restarts playback.

### 7.6 `variants`
**Input:** approved `prompt`, `brief`. **Behaviour:** rewrite the prompt for Google Veo, Kling and Runway in each tool's own best-practice style, keeping story, timing, style and palette identical.
```json
{"veo":"...","kling":"...","runway":"..."}
```
The UI shows the three in a collapsible section, each with a **Copy** button. They are also saved with the video.

---

## 8. Animation spec format (the renderer's contract)

The renderer draws this JSON on an HTML canvas in real time. It supports 2D vector drawing only: shapes, SVG paths, text and particles. No bitmaps.

### 8.1 Top level
| Field | Type | Notes |
|---|---|---|
| `aspect` | `"16:9"` \| `"9:16"` \| `"1:1"` | 1280×720, 720×1280 or 1080×1080; invalid → 16:9 |
| `duration` | number | seconds, clamped to 2–30 |
| `bg` | `"#hex"` or `{"gradient":["#hex",…],"angle":deg}` | linear gradient; 180 = top→bottom |
| `camera` | `{"keys":[{"t","x","y","scale"}],"ease"}` | optional; pans/zooms the whole frame around (x%, y%) |
| `layers` | array | drawn in order; later layers are on top |

### 8.2 Layer fields
| Field | Meaning |
|---|---|
| `type` | `rect` `circle` `ellipse` `star` `polygon` `path` `line` `text` `particles` |
| `start`, `end` | seconds visible (default: whole video) |
| `x`, `y` | centre position, % of frame width / height |
| `w`, `h` | rect/ellipse size, % of width / height |
| `r` | circle/star radius, % of the short side |
| `size` | % of the short side: text height, path box, polygon unit, line length |
| `radius` | rect corner radius, px at a 720 px short side |
| `points` | star point count (default 5; inner radius 45%) |
| `pts` | polygon `[[x,y],…]` in units of `size`, centred on 0,0 |
| `d` | SVG path data in a 100×100 box centred on (50,50), scaled to `size` (draw with `Path2D`) |
| `fill`, `stroke` | `#hex`; `"fill":"none"` = outline only |
| `lineWidth` | px at a 720 px short side |
| `glow` | shadow blur in px, coloured like the fill |
| `opacity`, `rotate` (deg), `scale` | base values |
| `text`, `font`, `weight`, `align` | fonts: `display`→Fredoka, `body`→Inter, `hand`→Caveat, `bold`→Archivo; `\n` gives multiple lines (line height 1.15) |
| `typeOn` | seconds to type the text out from `start` |
| `fadeIn`, `fadeOut` | seconds, multiplied into opacity |
| `keys` | `[{"t", "x","y","scale","rotate","opacity","fill","w","h","r","size"}]`; any subset per key |
| `ease` | `linear` `in` `out` `inOut` (default) `back` `bounce` |
| `loop` | added on top of keys: `{"bob":%,"sway":deg,"spin":deg/s,"pulse":0–1,"drift":%,"speed":Hz}` |
| `particles` | for `type:"particles"`: `{"count"≤400,"motion":"snow|rise|drift|twinkle|burst","color","size":0.2–2,"speed":0.5–3}` |

### 8.3 Interpolation rules
- For each property, use only the keys that set it, sorted by `t`.
- Between two keys, use eased linear interpolation. Colours are interpolated per RGB channel.
- Before the first key: if the layer has a base value, ease from the base (at `start`) to the first key. Otherwise hold the first key.
- After the last key, hold the last key.
- Then apply `loop` (with `tt = t·speed·2π`): `y += sin(tt)·bob`, `rotate += sin(tt)·sway + spin·t`, `scale *= 1 + sin(tt)·pulse·0.15`, `x += sin(tt/2)·drift`.
- Then apply the fades. Skip a layer when `t` is outside [start, end] or its opacity is ≤ 0.
- Particles use a seeded random generator so frames are deterministic.

### 8.4 Craft rules (for Claude)
- Build characters and objects from several layers that share the same `keys`. Add small `loop` offsets for life; blinking = `opacity` keys.
- 15–60 layers; backgrounds first (sky → far → mid → ground).
- Scenes use `start`/`end` with 0.3–0.8 s fades.
- Keep text within 10–90 % of the frame, with `size` ≥ 5.
- All times must lie within `duration`. Use the brief's palette with one accent. Output valid JSON only (no comments, no trailing commas).

### 8.5 Example (sample preview)
```json
{"aspect":"16:9","duration":6,"bg":{"gradient":["#ff9a5a","#3a2a6b"],"angle":180},"layers":[
 {"type":"circle","x":50,"y":62,"r":16,"fill":"#ffd36b","glow":40,"keys":[{"t":0,"y":70},{"t":6,"y":58}],"ease":"inOut"},
 {"type":"rect","x":50,"y":84,"w":100,"h":32,"fill":"#24305e"},
 {"type":"particles","particles":{"count":40,"motion":"twinkle","color":"#ffffff","size":0.4}},
 {"type":"path","d":"M10 55 L90 55 L75 75 L25 75 Z M48 55 L48 15 L78 50 Z","x":20,"y":70,"size":16,"fill":"#ffffff",
  "keys":[{"t":0,"x":12},{"t":6,"x":80}],"loop":{"bob":1.2,"sway":4,"speed":0.6}},
 {"type":"text","text":"Sample preview","x":50,"y":20,"size":7,"font":"display","fill":"#ffffff","fadeIn":1}]}
```

---

## 9. Setup (README content to generate)

1. Install **Node.js 18+** from nodejs.org (LTS).
2. Open the folder in VS Code and open the terminal (`` Ctrl+` ``).
3. Run `npm install`.
4. Copy `.env.example` to `.env` and set `ANTHROPIC_API_KEY=sk-ant-…`. Get a key from the Claude Console at console.anthropic.com → API Keys.
5. Run `npm start`, or press **F5** in VS Code, or double-click `start-windows.bat` / `start-mac.command`. The browser opens at `http://localhost:5173`.
6. Videos are saved to `output/<title>_<timestamp>/` along with the prompt, brief and spec.

**Optional `.env` settings:** `PORT`, `CLAUDE_MODEL` (e.g. `claude-sonnet-5-5` for faster, cheaper runs; leave empty for the default), `OPEN_BROWSER=0`.

**Cost note:** each Claude step uses API credits. Spec generation and revisions are the largest calls, because they send the full spec.

---

## 10. Non-functional requirements
- Server listens on localhost only. `/api/open` accepts only paths inside `output/`.
- Escape all model output before rendering it in the DOM.
- The renderer never throws out of the animation loop; wrap each frame in try/catch.
- Respect `prefers-reduced-motion` for UI transitions (not the video itself).
- No telemetry and no external calls except to Claude (through the SDK) and Google Fonts.
- `.gitignore`: `node_modules/`, `.env`, `data/`, `output/`.

---

## 11. Acceptance criteria
1. A fresh clone plus `npm install` plus a key in `.env` plus `npm start` opens the app, with the sample animation playing.
2. With the SDK or key missing, the app loads and shows a clear setup message in the chat instead of failing.
3. Typing a rough idea gives a Claude reply with at most 2 questions, and the brief card fills in. The status line shows "Using skill: animation-director".
4. **Write the final prompt** produces one prompt. Edits typed in chat update it, and manual edits in the textarea persist after a reload.
5. **Approve & render preview** plays a preview matching the prompt's aspect ratio and duration, tagged v1.
6. A correction in chat changes both the prompt and the preview and bumps the version to v2. Unmentioned elements stay the same.
7. **Make Veo / Kling / Runway prompts** shows three copyable prompts.
8. **Approve & save video** records for exactly the duration, writes an MP4 to `output/…/` along with `prompt.txt`, `brief.json` and `animation-spec.json`, and **Open folder** opens it in Explorer/Finder.
9. Closing and restarting the app restores the conversation, stage, prompt and preview.
10. Works in current Chrome and Edge on Windows, and in Chrome and Safari on macOS.

---

## 12. Build order
1. `package.json`, `.gitignore`, `.env.example`, `server.js` with static serving, `/api/health` and `/api/state`.
2. `public/index.html`: layout, chat, stage tracker and state persistence (no Claude yet).
3. Canvas renderer + player for section 8. Test with the sample spec.
4. `.claude/skills/animation-director/` (SKILL.md + references/spec-format.md). Copy in the third-party skills if available.
5. `/api/claude` with the Agent SDK + SSE, and the front-end `ask()`. Wire up stages 1–3 and variants.
6. Recording + `/api/save-video` + ffmpeg conversion + `/api/open`.
7. README, `.vscode/launch.json`, start scripts. Walk through the acceptance criteria.
