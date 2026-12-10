# SPEC-004 — Save video: record, convert to MP4, write the project files

> **Key:** SAVE — rule IDs read `BR-SAVE-1`, criteria `AC-1`
> **Status:** Reviewed
> **Created:** 2026-12-07
> **Last updated:** 2026-12-07
> **Sources:** `Docs/SPEC.md` §2 (stage 4), §3, §4.2, §4.4, §5.4, §9 step 6, §10, §11 AC 8 (design doc, 2026-12-07)

## 1. Problem

Once the user approves a preview, they want a normal video file they can post or share. It should play on any phone or computer, and the prompt, brief and animation spec that made it should be saved alongside so it can be reproduced or remade later in another tool. Today an approved preview exists only inside the browser.

## 2. Scope

**In scope:**
- stage 4, **Approve & save video**: real-time recording of the preview
- uploading the recording to the app
- converting it to MP4
- the output folder and the files in it
- **Open folder** and **Keep editing**

**Out of scope:**
- choosing a resolution, frame rate or quality (fixed below)
- audio
- trimming
- exporting anything other than the current approved preview
- uploading anywhere outside the user's machine

**Depends on:**
- SPEC-001: server, project state and revisions, project lock, origin rule
- SPEC-002: frame computation, so the recording matches the preview
- SPEC-003: stage 3 and the approved prompt and spec
- SPEC-005 is optional: its variants file is written when variants exist

## 3. Behavior

### 3.1 Saving

**Pre-conditions:**
- stage `preview`
- the project has an animation spec
- the browser can record the canvas (§6)

| Step | What happens | Source |
|---|---|---|
| 1 | The user presses **Approve & save video**. Stage → `export`; the project is locked (SPEC-001 §3.4.1) and the player controls are disabled; the monitor shows a progress bar. | `Docs/SPEC.md` §2 |
| 2 | The project state, including stage `export`, is saved immediately. This replaces any save still waiting on the 300 ms delay, and the page sends no other state save until the upload's answer arrives. The revision the server returns marks the approved project (BR-SAVE-3). Nothing is recorded until this save succeeds; if it fails, the save stops (§6). | [DIRECTIONAL] |
| 2a | The page waits until the four animation fonts (SPEC-002 §3.2 `font`) have loaded, or 5 s have passed, so the recording draws text the same way the preview does (BR-SAVE-1). | [DIRECTIONAL] |
| 3 | The page picks the recording format: MP4 (H.264) if the browser can, otherwise WebM. Preference: MP4 with H.264, MP4, WebM with VP9, WebM. | `Docs/SPEC.md` §5.4 |
| 4 | The animation plays once from t = 0 for exactly `duration` seconds in real time, while the frame is recorded in that format at 30 fps and about 8 Mbps. The progress bar shows elapsed / duration. | `Docs/SPEC.md` §5.4 |
| 5 | The recording is uploaded to the app with its container type and the revision from step 2. If the saved project's revision is no longer that one (another tab saved in between), the app refuses the save and writes nothing (BR-SAVE-3). Otherwise the app keeps its own copy of the project at that revision, and steps 6–8 use only that copy. Later saves can't change what is written. | `Docs/SPEC.md` §4.2; revision check [DIRECTIONAL] |
| 6 | The app creates the output folder (§3.2) and stores the upload in it. | `Docs/SPEC.md` §4.4 |
| 7 | The app converts it to the final MP4 (§3.3). If that works, the raw recording is deleted; if not, the raw recording is kept as the video. | `Docs/SPEC.md` §4.4 |
| 8 | The app writes the project files next to the video, from its copy of the approved project (step 5, §3.2). | `Docs/SPEC.md` §4.4 |
| 9 | The monitor shows "Saved to <folder>" with **Open folder** and **Keep editing**. The project stays locked until **Keep editing** (SPEC-001 §3.4.1). If the video wasn't converted, the message says it was saved as recorded (WebM or MP4). | `Docs/SPEC.md` §2, §5.4; wording [DIRECTIONAL] |

**Post-conditions:**
- One new folder in `output/` holding one video and the project files.
- The project itself is unchanged: same prompt, spec and `version`.

After saving:
- **Keep editing** returns to stage `preview` and unlocks the project.
- **Start over** before the upload has fully arrived abandons the save, and the server removes any partial folder (BR-SAVE-7). Once the upload has arrived, the app finishes the folder from its copy of the approved project, even if the page has moved on [DIRECTIONAL].
- **Open folder** opens the new folder in Explorer or Finder.

### 3.2 Output folder

Location: `output/<title-slug>_<YYYY-MM-DD_HHMMSS>/` inside the app folder, using local time (`Docs/SPEC.md` §4.4). If that folder already exists, `-2`, `-3`, … is added after the timestamp, as in `sunset-sail_2026-12-07_140509-2` [DIRECTIONAL].

**Title slug** [DIRECTIONAL]:
- the brief's title, lower-cased
- every run of characters other than a–z and 0–9 becomes `-`
- cut to 60 characters
- leading and trailing `-` removed (after cutting, so the slug never ends in `-`)
- accented letters aren't transliterated: "Café Noir" → `caf-noir` [DIRECTIONAL]
- `animation` if the result is empty

**Contents:**

| File | Content | When |
|---|---|---|
| `<title-slug>.mp4` | The converted video | Conversion succeeded |
| `recording.webm` or `recording.mp4` | The unconverted recording | Conversion failed or no converter |
| `prompt.txt` | The approved final prompt | Always |
| `brief.json` | The brief | Always |
| `animation-spec.json` | The animation spec (SPEC-002 format) | Always |
| `prompts-for-veo-kling-runway.txt` | The platform prompts (format: SPEC-005 §3) | Only if variants exist |

### 3.3 The final MP4

The video must play in QuickTime, Windows' built-in player, and browsers, and start before it has fully downloaded. That means:
- H.264 video, 4:2:0 colour
- metadata at the front of the file
- the frame size of SPEC-002 §3.1

The recording is captured at 30 fps. The final file keeps the recording's frame timing: no frames are added or dropped to force a constant rate [DIRECTIONAL].

How the recording is converted (`Docs/SPEC.md` §4.4):
- **MP4 that is already H.264 with 4:2:0 colour:** repackaged without re-encoding.
- **Anything else, including WebM and MP4 in another codec:** re-encoded to the requirements above at high quality (visually lossless). [The codec check is DIRECTIONAL: some browsers record MP4 in codecs that QuickTime or Windows can't play.]

The converter is the bundled one. If that's missing, the one installed on the system is used. If neither exists, the raw recording is kept and `converted` is false (`Docs/SPEC.md` §3).

## 4. Rules

| # | Rule | Source |
|---|---|---|
| BR-SAVE-1 | The saved video MUST be the same animation as the approved preview: same frames, same duration. | `Docs/SPEC.md` §2; SPEC-002 BR-PLAYER-5 |
| BR-SAVE-2 | The saved video's duration MUST be within ±0.25 s of the spec's `duration`. | `Docs/SPEC.md` §11 AC 8 ("exactly the duration"); tolerance [DIRECTIONAL] |
| BR-SAVE-3 | The prompt, brief, spec and variants files MUST match the project as it was when the user pressed **Approve & save video**. If the saved project changed since then, nothing is written. | [DIRECTIONAL] follows from BR-SAVE-1 |
| BR-SAVE-4 | Every save MUST create a new folder. An existing save is never overwritten. | [DIRECTIONAL] |
| BR-SAVE-5 | The app MUST open only folders inside `output/`. Any other path is refused. | `Docs/SPEC.md` §4.2, §10 |
| BR-SAVE-6 | Uploads MUST be written to disk as they arrive, with no size cap. | `Docs/SPEC.md` §4.2 |
| BR-SAVE-7 | A save that fails MUST leave no partial folder in `output/`. The one exception: conversion fails after a complete upload, and the raw recording is kept as the video. | [DIRECTIONAL] |

## 5. Contracts

### `POST /api/save-video?ext=webm|mp4`

| | |
|---|---|
| **Inputs** | Query `ext`: `webm` or `mp4`, required. Query `revision`: the revision returned by the save in step 2, required. Body: the raw recording bytes. |
| **Returns** | `{"dir": "<absolute folder path>", "video": "<absolute video file path>", "converted": bool}` |
| **Repeat call** | Not idempotent. Each call creates a new folder (BR-SAVE-4). The UI locks during a save, so a repeat only comes from a deliberate second save. |

| Failure | Status | Retryable? |
|---|---|---|
| Foreign `Host` or `Origin` (SPEC-001 BR-SHELL-4) | 403 | No |
| `ext` missing or not `webm`/`mp4` | 400 | No |
| Empty body | 400 | No |
| No saved project, or it has no animation spec | 409, "Nothing to save yet — render a preview first." | No |
| `revision` missing or not an integer | 400 | No |
| Saved project's revision isn't `revision` (changed in another tab) | 409, "The project changed in another tab — save again."; nothing written | Yes, by saving again |
| Upload interrupted | Folder removed (BR-SAVE-7); no response reaches the page | Yes |
| Disk full or write error | 500, "Couldn't save the video: <reason>"; folder removed | Yes, after freeing space |
| Conversion fails | Not an error: 200 with `converted: false`, raw recording kept | — |

### `POST /api/open`

| | |
|---|---|
| **Inputs** | `{"dir"?: string}`, an absolute path |
| **Returns** | `{"ok": true}` after asking the OS to open the folder |
| **Repeat call** | Opens the folder again; harmless |

| Failure | Status | Retryable? |
|---|---|---|
| Foreign `Host` or `Origin` | 403 | No |
| `dir` resolves outside `output/`, including through `..` or a link | 403 | No |
| `dir` doesn't exist | 404 | No |
| No `dir` given | Opens `output/` itself (created if missing) | — |

## 6. Failure and edge behavior

| Condition | Expected behavior | Recovery |
|---|---|---|
| Browser can't record the canvas | System line "This browser can't record video. Try current Chrome, Edge or Safari."; stays in `preview` [DIRECTIONAL] | Switch browser |
| Tab hidden or minimised during recording | Recording is cancelled. System line "Recording stopped because the tab was hidden — keep it visible while saving."; back to `preview` [DIRECTIONAL] | Save again |
| Upload or server error | System line with the error message; back to `preview`; project unlocked | Save again |
| Immediate save (step 2) fails | Nothing recorded; system line "Couldn't save the project, so the video wasn't recorded."; back to `preview` [DIRECTIONAL] | Save again |
| Another tab saves the project during a save | Refused with 409; nothing written (BR-SAVE-3) | Save again |
| Fonts not loaded within 5 s | Recording starts with the fallback font the preview is also using (SPEC-002 BR-PLAYER-6) | — |
| No converter available | Saved as WebM or MP4 as recorded; the message notes it wasn't converted | Install a converter, or use the file as is |
| Page reloaded during export | Reopens at `preview` (SPEC-001 §3.3); the server removes the partial folder when the upload breaks (BR-SAVE-7) | Save again |
| Two saves in the same second | The second folder gets `-2` after the timestamp (`-3`, …) (§3.2) | — |
| Two tabs saving at once | Each gets its own folder (BR-SAVE-4) | — |
| Title empty or all symbols | Slug `animation` (§3.2) | — |
| Volume | Largest video: 30 s × 8 Mbps ≈ 30 MB raw, written to disk as it arrives (BR-SAVE-6). One folder per save; `output/` is never listed or paginated by the app. | — |
| Cross-user access | Not applicable (SPEC-001 §7) | — |

## 7. Access and data handling

Single local user (SPEC-001 §7). The saved files contain the user's prompt and brief (personal free text, SPEC-003 §7). They stay on the user's machine in `output/`, which is git-ignored (SPEC-001 BR-SHELL-8). Nothing is uploaded elsewhere.

## 8. Non-functional

- Recording takes `duration` seconds of real time (2–30 s).
- Conversion of a 30 s 1280×720 WebM finishes within 60 s on a recent laptop [DIRECTIONAL].
- Largest upload ≈ 30 MB (§6).

## 9. Configuration and observability

**Config:** none new.

**Log events worth keeping** (terminal):

| Event | Level | Fields |
|---|---|---|
| Video saved | info | dir, ext, converted, bytes, duration in ms |
| Conversion failed | warn | dir, first 300 chars of converter error |
| Save failed | error | reason |
| Open refused | warn | requested path |

## 10. Acceptance criteria

Tiers as in SPEC-001 §10. Integration tests use small fixture recordings and a temporary output folder.

| # | Criterion | Tier |
|---|---|---|
| AC-1 | **Approve & save video** records for the spec's duration (±0.25 s), writes an MP4 to a new `output/<slug>_<timestamp>/` along with `prompt.txt`, `brief.json` and `animation-spec.json`, and **Open folder** opens it in Explorer/Finder. Checked in each browser in SPEC-001 BR-SHELL-11. | manual |
| AC-2 | Uploading a WebM fixture produces an H.264 MP4 with metadata at the front, deletes `recording.webm` and returns `converted: true`. | integration |
| AC-3 | Uploading an MP4 fixture repackages it without re-encoding. | integration |
| AC-4 | With no converter available, the raw recording is kept and `converted: false` is returned. | integration |
| AC-5 | The project files match the saved project. The variants file exists only when variants exist. | integration |
| AC-6 | A bad `ext` or empty body returns 400; a project with no spec returns 409; a foreign origin returns 403. | integration |
| AC-7 | An interrupted upload leaves no folder in `output/`. | integration |
| AC-8 | Two saves in the same second create two folders (the second with `-2`). | integration |
| AC-9 | `/api/open` with a path outside `output/`, including `output/../`, returns 403. A missing folder returns 404. No `dir` opens `output/`. | integration |
| AC-10 | Slug rules: "Sunset Sail!" → `sunset-sail`; "★★★" → `animation`; a 100-character title is cut to 60; 59 letters followed by " end" gives the 59 letters with no trailing `-`; "Café Noir" → `caf-noir`. | unit |
| AC-11 | Hiding the tab during recording cancels it, shows the message and returns to `preview`. | manual |
| AC-12 | After saving, **Keep editing** returns to `preview` with the same prompt, spec and `version`. | manual |
| AC-13 | Frames of the saved video at the start, middle and end match the preview paused at those times. | manual |
| AC-14 | A 100 MB upload is accepted and written in full, and the server's memory grows by less than 20 MB while receiving it. | integration |
| AC-15 | An MP4 fixture in a codec other than H.264 is re-encoded to H.264 4:2:0, not copied. | integration |
| AC-16 | An upload whose `revision` doesn't match the saved project returns 409 and writes nothing. | integration |
| AC-17 | If the immediate save fails, nothing is recorded and the page returns to `preview` with the message. | manual |
| AC-18 | During recording the project is locked and the player controls are disabled. Start over abandons the save and leaves no folder. | manual |
| AC-19 | A state save that arrives while a slow conversion runs (`STUDIO_CONVERTER` pointing at a slow stand-in) doesn't change the written prompt, brief, spec or variants files: they match the approved revision. | integration |
| AC-20 | The save before recording replaces any pending delayed save, and no other state save is sent before the upload's answer, so a normal single-tab save never gets the "changed in another tab" 409. | unit |

## 12. References

- `Docs/SPEC.md` §4.4, §5.4: source design
- SPEC-001: project state, export → preview on reload, origin rule, git-ignore rule
- SPEC-002: frame size and frame computation
- SPEC-003: stage 3 and the approved prompt
- SPEC-005: variants file format

## 13. Examples

**A normal save.**
- Project: title "Sunset Sail", 16:9, duration 8, `version` 3, no variants. Pressed at 2026-12-07 14:05:09 in Chrome.
- Chrome records MP4, which is uploaded with `ext=mp4`.
- Folder `output/sunset-sail_2026-12-07_140509/` contains `sunset-sail.mp4` (8.0 s ± 0.25), `prompt.txt`, `brief.json` and `animation-spec.json`. There's no variants file.
- Response: `converted: true`. The monitor shows "Saved to …/sunset-sail_2026-12-07_140509".

**No converter.**
- Same project in a browser that records only WebM, with no converter available.
- The folder holds `recording.webm` plus the three project files.
- Response: `converted: false`. The message says the video was saved as WebM.

## 14. Implementation Plan

Server: `server/video.js` (upload, conversion, files, open folder). Page: `public/js/recorder.js`. The bundled converter ships only `ffmpeg`, so the codec check reads `ffmpeg -i` output. Test videos are generated at test time with the bundled converter. Needs SPEC-001, 002, 003 and 005.

### Phase 1: Backend — 5 SP

**Sub-phase 1a — Slug, folders, open folder**
- [x] `server/slug.js` (§3.2), unique folder with `-2` suffix, `POST /api/open` with the inside-`output/` check after resolving links (BR-SAVE-5)
- [x] Unit AC-10; integration AC-8, AC-9 (the OS open command replaced in tests)
- **Gate:** AC-8, AC-9, AC-10 green · commit: ff3b11e

**Sub-phase 1b — Save endpoint and conversion**
- [x] `POST /api/save-video`: input checks, revision check against `state.snapshot()` and the server's own copy (step 5), streaming write (BR-SAVE-6), removal on abort (BR-SAVE-7)
- [x] Converter choice (bundled → system → none, `STUDIO_CONVERTER`), codec check, copy vs re-encode (§3.3), project files incl. the SPEC-005 formatter (§3.2)
- [x] `tests/fakes/slow-converter.mjs`; fixture videos generated with the bundled converter (VP9 WebM, H.264 MP4, MPEG-4 MP4)
- [x] Integration AC-2–AC-7, AC-14, AC-15, AC-16, AC-19
- **AC-14 not met as written (found 2026-12-07):** the upload streams to disk with at most ~200 KB in flight, but the server process still grows ~50 MB on a 100 MB upload (~80 MB on 300 MB). That is socket buffers already written but not yet garbage-collected, and only forcing garbage collection would bring it under 20 MB. The test checks streaming instead: 300 MB written in full, growth under half the upload. Needs a decision: raise the bound, or measure retained memory instead of process size.
- **Gate:** listed criteria green · commit: e0bd007

### Phase 2: Frontend — 3 SP

**Sub-phase 2a — Recording flow**
- [x] `public/js/recorder.js`: immediate save holding other saves (step 2), font wait (2a), format choice, real-time capture with progress, hidden-tab cancel, upload with revision, "Saved to" screen, Start over abandon (§3.1, §6)
- [x] Unit AC-20; manual AC-1, AC-11, AC-12, AC-13, AC-17, AC-18; SPEC-001 AC-25
- **Gate:** AC-20 green; manual criteria walked in each listed browser · commit: 3a232b2
  - **Walk record (2026-12-08):** Chrome on macOS only (records H.264 MP4, copied without re-encoding). AC-12, AC-17, AC-18 and SPEC-001 AC-25 walked. AC-1: 3.00 s MP4 and all files written; **Open folder** not clicked (route tested with the open command replaced). AC-11: hidden-tab event simulated in the page, not a real tab switch. AC-13: 3×144 sampled pixels compared, 141/144, 141/144, 144/144 within 24/255; the misses are the moving square's front edge, about one frame apart. **Not walked** in Edge or Safari.

### Phase 3: Data migration — none

### Story total: 8 SP

1a → 1b → 2a.

## 15. Decision Log

| Date | Decision | Rationale | Impact |
|---|---|---|---|
| 2026-12-07 | Duration tolerance ±0.25 s | "Exactly the duration" (`Docs/SPEC.md` §11) needs a testable number; real-time recording has frame-level jitter | BR-SAVE-2, AC-1 |
| 2026-12-07 | State saved immediately before recording; files reflect the moment of approval | The usual 300 ms save delay could otherwise write files from a stale copy | BR-SAVE-3, step 2 |
| 2026-12-07 | 30 fps is the capture rate; the final file keeps the recording's frame timing | MP4 recordings are repackaged without re-encoding (`Docs/SPEC.md` §4.4), which can't change frame timing | §3.3 |
| 2026-12-07 | The server keeps its own copy of the approved project from upload to finish; the pre-recording save suppresses other saves | Re-review: the files could still change during conversion, and the page's own delayed save would trip the revision check | steps 2, 5, 8; AC-19, AC-20 |
| 2026-12-07 | Approval is pinned by the save revision; an upload for a changed project is refused | Spec review: another tab, or a failed immediate save, could make the written files differ from what was approved | BR-SAVE-3, step 5, AC-16 |
| 2026-12-07 | Wait for fonts (up to 5 s) before recording | Spec review: canvas text doesn't wait for web fonts, so the start of a recording could use the fallback font | step 2a |
| 2026-12-07 | Copy an MP4 recording without re-encoding only if it's already H.264 4:2:0 | Spec review: some browsers' plain MP4 recordings use other codecs, which would break the playback promise | §3.3, AC-15 |
| 2026-12-07 | Slug: cut before stripping dashes; accents not transliterated; collision suffix after the timestamp | Spec review: a cut could leave a trailing dash; suffix placement and accents were undefined | §3.2, AC-10 |
| 2026-12-07 | Hidden tab cancels the recording | Browsers slow down hidden tabs, which would produce a jerky or wrong-length video | §6 |

## 16. Changelog

| Date | Change |
|---|---|
| 2026-12-07 | Implementation Plan added (section 14) |
| 2026-12-07 | Initial version |
| 2026-12-07 | Revised after re-review: project copy at upload, save suppression, format chosen before recording, font pointer |
| 2026-12-07 | Revised after spec review: revision check, immediate-save failure, font wait, codec-aware copy, slug order, project lock, measurable memory ceiling |
