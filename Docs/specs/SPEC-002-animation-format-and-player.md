# SPEC-002 — Animation spec format and player

> **Key:** PLAYER — rule IDs read `BR-PLAYER-1`, criteria `AC-1`
> **Status:** Reviewed
> **Created:** 2026-12-07
> **Last updated:** 2026-12-07
> **Sources:** `Docs/SPEC.md` §1 (out of scope), §5.1, §5.4, §8, §10 (design doc, 2026-12-07); user decisions 2026-12-07 (SPEC-001 Decision Log)

## 1. Problem

Claude describes each animation as data: the **animation spec**. Something has to turn that data into moving pictures in the browser, the same way every time, so that:
- what the user approves in the preview is exactly what gets recorded (SPEC-004)
- a small correction changes only what it mentions (SPEC-003)

This spec defines the format, which is the contract between Claude and the app, and the player that draws it.

## 2. Scope

**In scope:**
- the animation spec format: fields, units, defaults, valid ranges
- how invalid values are handled
- how each frame is computed from a spec and a time
- the player controls
- the sample preview
- the craft guidance Claude follows when writing specs

**Out of scope:**
- realistic or photographic video
- images or bitmaps inside animations
- audio
- deciding when a spec is created or revised (SPEC-003)
- recording (SPEC-004)

**Depends on:** SPEC-001 (monitor panel, project state).

## 3. Behavior

### 3.1 Frame size

The `aspect` field sets the frame size (`Docs/SPEC.md` §5.4, §8.1):

| `aspect` | Frame (px) | Short side |
|---|---|---|
| `16:9` | 1280×720 | 720 |
| `9:16` | 720×1280 | 720 |
| `1:1` | 1080×1080 | 1080 |

The frame is scaled down on screen to fit, never more than 62% of the window height (`Docs/SPEC.md` §5.4). All sizes in the format are relative, so a spec looks the same at any display size.

### 3.2 The format

**Top level** (`Docs/SPEC.md` §8.1):

| Field | Type | Rule |
|---|---|---|
| `aspect` | `"16:9"` \| `"9:16"` \| `"1:1"` | Anything else → `16:9` |
| `duration` | number, seconds | Clamped to 2–30. Missing → 6 [DIRECTIONAL] |
| `bg` | `"#hex"` or `{"gradient": ["#hex", …], "angle": deg}` | Linear gradient; `angle` 180 = top → bottom. Missing or invalid → black [DIRECTIONAL] |
| `camera` | `{"keys": [{"t", "x", "y", "scale"}], "ease"}` | Optional. Pans and zooms the whole frame: the point (`x`%, `y`%) is placed at the frame centre and the frame is magnified by `scale`. `ease` defaults to `inOut`. Default `x` 50, `y` 50, `scale` 1, which leaves the frame unchanged [DIRECTIONAL: `Docs/SPEC.md` only says "pans/zooms the whole frame around (x%, y%)"] |
| `layers` | array | Drawn in order; later layers are on top |

**Layer fields** (`Docs/SPEC.md` §8.2):

| Field | Meaning |
|---|---|
| `type` | `rect` `circle` `ellipse` `star` `polygon` `path` `line` `text` `particles` |
| `start`, `end` | Seconds the layer is visible. Default 0 and `duration` |
| `x`, `y` | Centre position, % of frame width and height. Default 50, 50 [DIRECTIONAL] |
| `w`, `h` | rect and ellipse size, % of frame width and height. Default 10 each [DIRECTIONAL] |
| `r` | circle and star radius, % of the short side. Default 5 [DIRECTIONAL] |
| `size` | % of the short side. Meaning by type: text height, path box, polygon unit, line length. Default 10 [DIRECTIONAL] |
| `radius` | rect corner radius, px at a 720 px short side |
| `points` | Star point count, default 5; the inner radius is 45% of `r` |
| `pts` | Polygon vertices `[[x, y], …]` in units of `size`, centred on 0, 0. Missing or fewer than 3 points → layer ignored |
| `d` | SVG path data in a 100×100 box centred on (50, 50), scaled so the box is `size`. Missing or unparseable → layer ignored |
| `fill`, `stroke` | `#hex`. `"fill": "none"` draws an outline only. With neither set, fill is white. A `line` is drawn with `stroke`, falling back to `fill`, then white [DIRECTIONAL] |
| `lineWidth` | px at a 720 px short side. Default 2 for a `line` or when `stroke` is set [DIRECTIONAL] |
| `glow` | Blur in px at a 720 px short side, coloured like the fill [DIRECTIONAL: `Docs/SPEC.md` §8.2 says only "px"; scaling keeps 9:16 and 1:1 looking the same as 16:9] |
| `opacity`, `rotate` (deg), `scale` | Base values. Default 1, 0, 1 |
| `text` | The text. `\n` starts a new line; line height is 1.15 × the text height. Missing or empty on a `text` layer → layer ignored |
| `font` | `display` → Fredoka, `body` → Inter, `hand` → Caveat, `bold` → Archivo. Default `body` |
| `weight`, `align` | Font weight; `left` \| `center` \| `right`, default `center` |
| `typeOn` | Seconds to type the text out, starting at `start` |
| `fadeIn`, `fadeOut` | Seconds; multiplied into opacity at the start and end of the layer's visible time |
| `keys` | `[{"t", "x", "y", "scale", "rotate", "opacity", "fill", "w", "h", "r", "size"}]`; each key may set any subset of these |
| `ease` | `linear` `in` `out` `inOut` (default) `back` `bounce` |
| `loop` | Added on top of the keys: `{"bob": %, "sway": deg, "spin": deg/s, "pulse": 0–1, "drift": %, "speed": Hz}`. `speed` defaults to 1 [DIRECTIONAL] |
| `particles` | For `type: "particles"`: `{"count" ≤ 400, "motion": "snow" \| "rise" \| "drift" \| "twinkle" \| "burst", "color", "size": 0.2–2, "speed": 0.5–3}`. Defaults: `count` 50, `motion` `drift`, `color` white, `size` 1, `speed` 1 [DIRECTIONAL] |

Every size, width and blur given "in px at a 720 px short side" scales with the actual short side. In a 1:1 frame they are 1.5× larger.

### 3.3 Computing a frame

The state of every layer at time `t` comes only from the spec and `t`. The same spec at the same `t` always gives the same frame (BR-PLAYER-2). Per layer:

1. **Visibility.** Skip the layer when `t` is outside [`start`, `end`].
2. **Keys.** For each animated property, use only the keys that set it, sorted by `t`:
   - **Between two keys:** interpolate with the layer's easing (§3.4). Numbers interpolate directly; colours interpolate per red, green and blue channel.
   - **Before the first key:** a *base value* is one set explicitly on the layer; defaults from §3.2 don't count [DIRECTIONAL]. If the layer has a base value for the property and the first key's `t` is after `start`, ease from the base value at `start` to the first key. If the first key's `t` is at or before `start`, or there's no base value, hold the first key's value. [DIRECTIONAL: `Docs/SPEC.md` §8.3 doesn't say which wins when the first key is at `start`; this makes the key win, which is what the sample in §13 relies on.]
   - **After the last key:** hold the last key's value.
3. **Loop.** With `tt = t × speed × 2π`, where `t` is the video time:
   - `y += sin(tt) × bob`
   - `rotate += sin(tt) × sway + spin × t`
   - `scale × = 1 + sin(tt) × pulse × 0.15`
   - `x += sin(tt / 2) × drift`
4. **Fades.**
   - Opacity × `min(1, (t − start) / fadeIn)` while fading in.
   - Opacity × `min(1, (end − t) / fadeOut)` while fading out.
5. **Type-on.** Show the first `floor(length × (t − start) / typeOn)` characters of the text, up to all of them.
6. **Draw** the layer if its opacity is above 0.

The camera is computed the same way as a layer's keys and applies to the whole frame. Source for steps 1–6: `Docs/SPEC.md` §8.3, except where marked.

### 3.4 Easing curves

`p` is progress between two keys, from 0 to 1 [DIRECTIONAL: `Docs/SPEC.md` names the curves but doesn't define them; these are the standard cubic and Penner curves]:

| `ease` | Curve |
|---|---|
| `linear` | `p` |
| `in` | `p³` |
| `out` | `1 − (1 − p)³` |
| `inOut` | `4p³` for `p < 0.5`, otherwise `1 − (−2p + 2)³ / 2` |
| `back` | Ease-out with overshoot: `1 + 2.70158(p − 1)³ + 1.70158(p − 1)²` |
| `bounce` | Penner ease-out bounce with `n = 7.5625`, `d = 2.75`: `n·p²` for `p < 1/d`; `n·(p − 1.5/d)² + 0.75` for `p < 2/d`; `n·(p − 2.25/d)² + 0.9375` for `p < 2.5/d`; otherwise `n·(p − 2.625/d)² + 0.984375` |

### 3.5 Particles

A particle layer scatters `count` particles over the whole frame:
- Each particle's starting position and phase come from a seeded random sequence, so every frame is reproducible (`Docs/SPEC.md` §8.3).
- `size` scales the particle dot.
- `speed` scales how fast it moves.

Motions [DIRECTIONAL: `Docs/SPEC.md` names them only]:

| Motion | Movement |
|---|---|
| `snow` | Falls downward, swaying sideways, and wraps from the bottom to the top |
| `rise` | Floats upward and wraps |
| `drift` | Moves horizontally and wraps |
| `twinkle` | Stays in place while its opacity flickers |
| `burst` | Radiates outward from the layer's `x`, `y` from `start`, fading as it goes |

### 3.6 Player

The player sits in the monitor panel (SPEC-001 §3.4). It has:
- play / pause
- a scrubber across the whole duration
- the current time and the duration

Behavior:
- Preview playback runs in real time and loops at the end [DIRECTIONAL].
- When a new or revised spec arrives (SPEC-003), playback restarts from 0.
- When the project has no animation spec (a new project, or after Start over), the player loops the sample spec in §13 with the status tag "Sample preview" (`Docs/SPEC.md` §5.1).
- When the project has a spec, the player plays it in every stage. SPEC-003 §3.3 sets the status tag.

### 3.7 Craft guidance for Claude

Claude reads these with the format when it writes or revises a spec (SPEC-003). The player doesn't enforce them (`Docs/SPEC.md` §8.4):
- Build characters and objects from several layers that share the same `keys`. Give them small `loop` offsets so they feel alive. To blink, use `opacity` keys.
- Use 15–60 layers. Backgrounds come first: sky → far → mid → ground.
- Scenes use `start`/`end` with 0.3–0.8 s fades.
- Keep text within 10–90% of the frame, with `size` ≥ 5.
- Keep all times within `duration`.
- Use the brief's palette plus one accent.
- Output valid JSON only: no comments, no trailing commas.

## 4. Rules

| # | Rule | Source |
|---|---|---|
| BR-PLAYER-1 | The player MUST draw only vector shapes, SVG paths, text and particles. No bitmaps. | `Docs/SPEC.md` §8 |
| BR-PLAYER-2 | The computed state of every layer at time `t` MUST depend only on the spec and `t`. Particles use a seeded random sequence. | `Docs/SPEC.md` §8.3 |
| BR-PLAYER-3 | A bad value MUST never stop playback. Out-of-range numbers are clamped to their stated range, unknown layer types and invalid colours are ignored, and a layer that fails to draw is skipped for that frame. | `Docs/SPEC.md` §8.1, §10 ("the renderer never throws out of the animation loop"); clamp/ignore split [DIRECTIONAL] |
| BR-PLAYER-4 | The format in §3.2–§3.5 MUST be the only definition of the animation spec. The format reference Claude reads (SPEC-003) states the same thing. | `Docs/SPEC.md` §6.1 ("copied verbatim") |
| BR-PLAYER-5 | Recording (SPEC-004) MUST compute frames exactly as the preview does. | Inferred from `Docs/SPEC.md` §2: the flow approves a preview and then saves it |
| BR-PLAYER-6 | If a font hasn't loaded (offline, blocked), text MUST still be drawn in a fallback system font. | [DIRECTIONAL] Google Fonts is the only font source (SPEC-001 BR-SHELL-7) |

Rules proved elsewhere:
- **BR-PLAYER-1:** no field in §3.2 accepts an image, and unknown types are ignored (AC-6).
- **BR-PLAYER-4:** proved by SPEC-003 AC-17.
- **BR-PLAYER-5:** proved by SPEC-004 AC-13.

## 5. Contracts

The format in §3.2 is the contract. It's produced by Claude (SPEC-003) and consumed by the player and the recorder (SPEC-004). It has no API route of its own; it travels inside the project state (SPEC-001 §3.3) and inside SPEC-003's `spec` and `revise` answers.

## 6. Failure and edge behavior

| Condition | Expected behavior | Recovery |
|---|---|---|
| `aspect` invalid or missing | 16:9 | — |
| `duration` < 2 or > 30 | Clamped to 2 or 30 | — |
| `layers` missing or empty | Background only | Correct the animation in chat |
| Unknown `type` | Layer ignored | — |
| Invalid colour string | Treated as not set | — |
| `particles.count` > 400; `size` or `speed` out of range | Clamped to 400 / 0.2–2 / 0.5–3 | — |
| A key's `t` outside 0–`duration` | Used as given; the property holds outside the keyed range | — |
| Two keys with the same `t` | The later one in the list wins from that time on [DIRECTIONAL] | — |
| `end` ≤ `start` | Layer never visible | — |
| A layer throws while drawing | That layer is skipped for that frame; the error goes to the browser console once per layer [DIRECTIONAL] | — |
| Fonts not loaded | Fallback font (BR-PLAYER-6) | — |
| Window resized | Frame rescales; animation unchanged | — |
| Volume | Up to 60 layers by craft rule. The player must handle 200 layers including 5 particle layers of 400, without stopping (BR-PLAYER-3) | — |

Concurrency, timeouts and cross-user access don't apply: drawing is local and synchronous per frame.

## 8. Non-functional

- The player sustains 30 frames per second for a 16:9 spec with 60 layers and 400 particles, on a recent laptop in the browsers listed in SPEC-001 BR-SHELL-11 [DIRECTIONAL]. Recording at 30 fps (SPEC-004) needs this.

## 10. Acceptance criteria

Tiers as in SPEC-001 §10.

| # | Criterion | Tier |
|---|---|---|
| AC-1 | The sample spec (§13) gives the layer values in §13's table at t = 0, 1.5, 3 and 6. | unit |
| AC-2 | Within 1e-9, each easing curve returns 0 at p = 0 and 1 at p = 1. `inOut` returns 0.5 at p = 0.5; `back` exceeds 1 somewhere in (0, 1); `bounce` returns 0.75 at p = 1.5/2.75. | unit |
| AC-3 | When the first key is at `start`, the key's value holds there. When it's later, the value eases from the explicit base value. With no explicit base (only a default), the first key's value holds from `start`: `opacity` keys at t = 1 (0) and t = 2 (1) on a layer with no `opacity` give opacity 0 at t = 0. | unit |
| AC-4 | Colours interpolate per channel: `#000000` → `#ffffff` at progress 0.5 with `linear` gives `#808080` (rounded). | unit |
| AC-5 | Two computations of the same spec at the same `t`, particles included, give identical results. | unit |
| AC-6 | Invalid `aspect`, `duration` 99, `count` 5000, an unknown type and an invalid colour are clamped or ignored as §6 says, without errors. | unit |
| AC-7 | `fadeIn: 1` gives opacity 0.5 at `start + 0.5`. `typeOn: 2` shows half the characters (rounded down) at `start + 1`. | unit |
| AC-8 | In the browser, the sample plays and loops labelled "Sample preview". Play/pause, the scrubber and the time display work. | manual |
| AC-9 | A spec with a layer that throws while drawing keeps playing, with the other layers visible. | manual |
| AC-10 | 16:9, 9:16 and 1:1 specs display at the right proportions, within 62% of the window height. | manual |
| AC-11 | A 16:9 spec with 60 layers and 400 particles plays at 29 fps or more, read from the browser's frame-rate meter over 10 s, in each browser in SPEC-001 BR-SHELL-11. | manual |
| AC-12 | With Google Fonts blocked, text layers still draw in a fallback font. | manual |
| AC-13 | Defaults: a rect with no `w`/`h`, a circle with no `r`, a text layer with no `size`, a particle layer with no `particles` settings, and a line with no `stroke` all draw with the §3.2 defaults. A polygon with 2 points, a path with no `d` and a text layer with no `text` are ignored. | unit |

## 12. References

- `Docs/SPEC.md` §8: source of the format
- SPEC-001: monitor panel, project state, browser list, network rule
- SPEC-003: creates and revises specs; gives Claude this format as its reference
- SPEC-004: records using the same frame computation

## 13. Examples

**The sample spec** (`Docs/SPEC.md` §8.5), played when the project has no animation spec:

```json
{"aspect":"16:9","duration":6,"bg":{"gradient":["#ff9a5a","#3a2a6b"],"angle":180},"layers":[
 {"type":"circle","x":50,"y":62,"r":16,"fill":"#ffd36b","glow":40,"keys":[{"t":0,"y":70},{"t":6,"y":58}],"ease":"inOut"},
 {"type":"rect","x":50,"y":84,"w":100,"h":32,"fill":"#24305e"},
 {"type":"particles","particles":{"count":40,"motion":"twinkle","color":"#ffffff","size":0.4}},
 {"type":"path","d":"M10 55 L90 55 L75 75 L25 75 Z M48 55 L48 15 L78 50 Z","x":20,"y":70,"size":16,"fill":"#ffffff",
  "keys":[{"t":0,"x":12},{"t":6,"x":80}],"loop":{"bob":1.2,"sway":4,"speed":0.6}},
 {"type":"text","text":"Sample preview","x":50,"y":20,"size":7,"font":"display","fill":"#ffffff","fadeIn":1}]}
```

**Replay under §3.3 and §3.4.** In the table, sun = circle, boat = path, label = text.

How the values come out:
- **Sun.** Its base `y` 62 is overridden from t = 0 because the first key is at `start` (§3.3 step 2).
- **Boat `x`.** Uses the default `inOut`.
- **Boat `y` and rotation.** Come from `loop` with `tt = t × 0.6 × 2π`.
- **Label.** Fades in over 1 s.

| t | sun `y` | boat `x` | boat `y` | boat rotate | label opacity |
|---|---|---|---|---|---|
| 0 | 70 | 12 | 70 | 0° | 0 |
| 1.5 | 69.25 | 16.25 | 69.295 | −2.351° | 1 |
| 3 | 64 | 46 | 68.859 | −3.804° | 1 |
| 6 | 58 | 80 | 69.295 | −2.351° | 1 |

Values are rounded to 3 decimals.

## 14. Implementation Plan

All format logic is pure ES modules in `public/js/lib/anim/`, imported by the browser and by `node:test`. Drawing and the player are browser-only and proved manually. Needs SPEC-001 complete.

### Phase 1: Backend (pure format logic) — 3 SP

**Sub-phase 1a — Normalisation and defaults**
- [x] `public/js/lib/anim/normalize.js`: aspect/frame size (§3.1), duration clamp, `bg`, camera defaults, per-layer defaults, clamps and ignore rules (§3.2, §6, BR-PLAYER-3)
- [x] Unit tests AC-6, AC-13
- **Gate:** AC-6, AC-13 green · commit: 514b644

**Sub-phase 1b — Easing, frame computation, particles**
- [x] `public/js/lib/anim/easing.js` (§3.4); `public/js/lib/anim/frame.js`: keys with explicit-base rule, colour interpolation, loop, fades, type-on, camera (§3.3); seeded particles (§3.5, BR-PLAYER-2)
- [x] `public/js/lib/anim/sample.js`: the §13 sample spec
- [x] Unit tests AC-1 (the §13 table), AC-2, AC-3, AC-4, AC-5, AC-7
- **Gate:** AC-1–AC-5, AC-7 green · commit: 2b8d130

### Phase 2: Frontend — 3 SP

**Sub-phase 2a — Drawing, player, sample preview**
- [x] `public/js/anim/draw.js`: draws computed states on a canvas, per-layer try/catch (BR-PLAYER-3), font fallback (BR-PLAYER-6), unit scaling to the short side
- [x] `public/js/player.js`: play/pause, scrubber, time, loop, restart on new spec, sample with "Sample preview" tag, 62 vh fit (§3.6)
- [x] Manual AC-8, AC-9, AC-10, AC-12; SPEC-001 AC-1 and AC-8 restore
- **Gate:** verify green; manual criteria walked · commit: f226cf2
  - **Walk record (2026-12-08):** Chrome on macOS. AC-8, AC-9 (a draw call made to throw), AC-10 walked. AC-12 checked by proxy (text drawn with a font that isn't loaded); Google Fonts not actually blocked.

**Sub-phase 2b — Frame-rate check**
- [x] A 60-layer, 400-particle stress spec under `tests/fixtures/` for the manual AC-11 run
- **Gate:** AC-11 measured in each listed browser · commit: 200eb51
  - **Walk record (2026-12-08):** about 109 fps in Chrome on macOS. **Not measured** in Edge on Windows, Chrome on Windows or Safari.

### Phase 3: Data migration — none

### Story total: 5 SP

1a → 1b → 2a → 2b. BR-PLAYER-5 is proved by SPEC-004 AC-13; BR-PLAYER-4 by SPEC-003 AC-17.

## 15. Decision Log

| Date | Decision | Rationale | Impact |
|---|---|---|---|
| 2026-12-07 | When the first key is at `start`, it overrides the base value | `Docs/SPEC.md` §8.3 leaves this case undefined, and the sample (§8.5) sets both base and t = 0 keys on the sun and the boat; the key winning matches the sample's evident intent | §3.3 step 2, AC-3, §13 |
| 2026-12-07 | Only an explicit layer value counts as a base value; defaults don't | Re-review: once defaults existed, every layer would otherwise ease from its default, so a fade-in keyed from 0 would flash at full opacity first | §3.3 step 2, AC-3 |
| 2026-12-07 | Easing curves defined as cubic and Penner curves | Named but undefined in `Docs/SPEC.md`; tests need exact values | §3.4, AC-2 |
| 2026-12-07 | Defaults for every optional size and particle field; layers missing their essential field (`pts`, `d`, `text`) are ignored; `glow` scales with the short side; `bounce` given as a formula | Spec review found these undefined; tests need exact values | §3.2, §3.4, AC-2, AC-13 |
| 2026-12-07 | Frame computation is a pure, separately testable unit | User decision recorded in SPEC-001 (BR-SHELL-6) | AC-1–AC-7 are unit tests |

## 16. Changelog

| Date | Change |
|---|---|
| 2026-12-07 | Implementation Plan added (section 14) |
| 2026-12-07 | Initial version |
| 2026-12-07 | Revised after re-review: base value defined as explicit only; easing tolerance |
| 2026-12-07 | Revised after spec review: field defaults, `bounce` formula, `glow` marked as a choice, measurable frame-rate criterion; dropped the untested 2 ms target |
