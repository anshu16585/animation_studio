# Animation spec format

The animation spec is the only thing the app draws. It is JSON: no comments, no trailing commas. Everything is vector: shapes, SVG paths, text and particles. There are no images, bitmaps or audio.

## Frame size

`aspect` sets the frame:

| `aspect` | Frame (px) | Short side |
|---|---|---|
| `16:9` | 1280×720 | 720 |
| `9:16` | 720×1280 | 720 |
| `1:1` | 1080×1080 | 1080 |

All sizes are relative, so a spec looks the same at any display size.

## Top level

| Field | Type | Rule |
|---|---|---|
| `aspect` | `"16:9"` \| `"9:16"` \| `"1:1"` | Anything else → `16:9` |
| `duration` | number, seconds | Clamped to 2–30. Missing → 6 |
| `bg` | `"#hex"` or `{"gradient": ["#hex", …], "angle": deg}` | Linear gradient; `angle` 180 = top → bottom. Missing or invalid → black |
| `camera` | `{"keys": [{"t", "x", "y", "scale"}], "ease"}` | Optional. Pans and zooms the whole frame: the point (`x`%, `y`%) is placed at the frame centre and the frame is magnified by `scale`. `ease` defaults to `inOut`. Default `x` 50, `y` 50, `scale` 1, which leaves the frame unchanged |
| `layers` | array | Drawn in order; later layers are on top |

## Layer fields

| Field | Meaning |
|---|---|
| `type` | `rect` `circle` `ellipse` `star` `polygon` `path` `line` `text` `particles`. Any other type is ignored |
| `start`, `end` | Seconds the layer is visible. Default 0 and `duration`. `end` ≤ `start` → never visible |
| `x`, `y` | Centre position, % of frame width and height. Default 50, 50 |
| `w`, `h` | rect and ellipse size, % of frame width and height. Default 10 each |
| `r` | circle and star radius, % of the short side. Default 5 |
| `size` | % of the short side. Meaning by type: text height, path box, polygon unit, line length. Default 10 |
| `radius` | rect corner radius, px at a 720 px short side |
| `points` | Star point count, default 5; the inner radius is 45% of `r` |
| `pts` | Polygon vertices `[[x, y], …]` in units of `size`, centred on 0, 0. Missing or fewer than 3 points → layer ignored |
| `d` | SVG path data in a 100×100 box centred on (50, 50), scaled so the box is `size`. Missing or unparseable → layer ignored |
| `fill`, `stroke` | `#hex`. `"fill": "none"` draws an outline only. With neither set, fill is white. A `line` is drawn with `stroke`, falling back to `fill`, then white. An invalid colour counts as not set |
| `lineWidth` | px at a 720 px short side. Default 2 for a `line` or when `stroke` is set |
| `glow` | Blur in px at a 720 px short side, coloured like the fill |
| `opacity`, `rotate` (deg), `scale` | Base values. Default 1, 0, 1 |
| `text` | The text. `\n` starts a new line; line height is 1.15 × the text height. Missing or empty on a `text` layer → layer ignored |
| `font` | `display` → Fredoka, `body` → Inter, `hand` → Caveat, `bold` → Archivo. Default `body` |
| `weight`, `align` | Font weight; `left` \| `center` \| `right`, default `center` |
| `typeOn` | Seconds to type the text out, starting at `start` |
| `fadeIn`, `fadeOut` | Seconds; multiplied into opacity at the start and end of the layer's visible time |
| `keys` | `[{"t", "x", "y", "scale", "rotate", "opacity", "fill", "w", "h", "r", "size"}]`; each key may set any subset of these |
| `ease` | `linear` `in` `out` `inOut` (default) `back` `bounce` |
| `loop` | Added on top of the keys: `{"bob": %, "sway": deg, "spin": deg/s, "pulse": 0–1, "drift": %, "speed": Hz}`. `speed` defaults to 1 |
| `particles` | For `type: "particles"`: `{"count" ≤ 400, "motion": "snow" \| "rise" \| "drift" \| "twinkle" \| "burst", "color", "size": 0.2–2, "speed": 0.5–3}`. Defaults: `count` 50, `motion` `drift`, `color` white, `size` 1, `speed` 1. Out-of-range values are clamped |

Every size, width and blur given "in px at a 720 px short side" scales with the actual short side. In a 1:1 frame they are 1.5× larger.

## How a frame is computed

The state of every layer at time `t` comes only from the spec and `t`. Per layer:

1. **Visibility.** The layer is skipped when `t` is outside [`start`, `end`].
2. **Keys.** For each animated property, only the keys that set it count, sorted by `t`:
   - **Between two keys:** interpolated with the layer's easing. Numbers interpolate directly; colours interpolate per red, green and blue channel.
   - **Before the first key:** a *base value* is one set explicitly on the layer; defaults don't count. If the layer has a base value for the property and the first key's `t` is after `start`, the value eases from the base value at `start` to the first key. If the first key's `t` is at or before `start`, or there's no base value, the first key's value holds.
   - **After the last key:** the last key's value holds.
   - Two keys with the same `t`: the later one in the list wins from that time on. A key's `t` outside 0–`duration` is used as given.
3. **Loop.** With `tt = t × speed × 2π`, where `t` is the video time:
   - `y += sin(tt) × bob`
   - `rotate += sin(tt) × sway + spin × t`
   - `scale × = 1 + sin(tt) × pulse × 0.15`
   - `x += sin(tt / 2) × drift`
4. **Fades.** Opacity × `min(1, (t − start) / fadeIn)` while fading in; opacity × `min(1, (end − t) / fadeOut)` while fading out.
5. **Type-on.** The first `floor(length × (t − start) / typeOn)` characters of the text show, up to all of them.
6. **Draw** the layer if its opacity is above 0.

The camera is computed the same way as a layer's keys and applies to the whole frame.

## Easing curves

`p` is progress between two keys, from 0 to 1:

| `ease` | Curve |
|---|---|
| `linear` | `p` |
| `in` | `p³` |
| `out` | `1 − (1 − p)³` |
| `inOut` | `4p³` for `p < 0.5`, otherwise `1 − (−2p + 2)³ / 2` |
| `back` | Ease-out with overshoot: `1 + 2.70158(p − 1)³ + 1.70158(p − 1)²` |
| `bounce` | Penner ease-out bounce with `n = 7.5625`, `d = 2.75`: `n·p²` for `p < 1/d`; `n·(p − 1.5/d)² + 0.75` for `p < 2/d`; `n·(p − 2.25/d)² + 0.9375` for `p < 2.5/d`; otherwise `n·(p − 2.625/d)² + 0.984375` |

## Particles

A particle layer scatters `count` particles over the whole frame. Each particle's starting position and phase come from a seeded random sequence, so every frame is reproducible. `size` scales the particle dot; `speed` scales how fast it moves.

| Motion | Movement |
|---|---|
| `snow` | Falls downward, swaying sideways, and wraps from the bottom to the top |
| `rise` | Floats upward and wraps |
| `drift` | Moves horizontally and wraps |
| `twinkle` | Stays in place while its opacity flickers |
| `burst` | Radiates outward from the layer's `x`, `y` from `start`, fading as it goes |

## Craft rules

- Build characters and objects from several layers that share the same `keys`. Give them small `loop` offsets so they feel alive. To blink, use `opacity` keys.
- Use 15–60 layers. Backgrounds come first: sky → far → mid → ground.
- Scenes use `start`/`end` with 0.3–0.8 s fades.
- Keep text within 10–90% of the frame, with `size` ≥ 5.
- Keep all times within `duration`.
- Use the brief's palette plus one accent.
- Output valid JSON only: no comments, no trailing commas.

## Example

```json
{"aspect":"16:9","duration":6,"bg":{"gradient":["#ff9a5a","#3a2a6b"],"angle":180},"layers":[
 {"type":"circle","x":50,"y":62,"r":16,"fill":"#ffd36b","glow":40,"keys":[{"t":0,"y":70},{"t":6,"y":58}],"ease":"inOut"},
 {"type":"rect","x":50,"y":84,"w":100,"h":32,"fill":"#24305e"},
 {"type":"particles","particles":{"count":40,"motion":"twinkle","color":"#ffffff","size":0.4}},
 {"type":"path","d":"M10 55 L90 55 L75 75 L25 75 Z M48 55 L48 15 L78 50 Z","x":20,"y":70,"size":16,"fill":"#ffffff",
  "keys":[{"t":0,"x":12},{"t":6,"x":80}],"loop":{"bob":1.2,"sway":4,"speed":0.6}},
 {"type":"text","text":"Sample preview","x":50,"y":20,"size":7,"font":"display","fill":"#ffffff","fadeIn":1}]}
```
