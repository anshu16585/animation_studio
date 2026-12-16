# Animation Studio

A local app that turns a rough idea into a short animated video. You chat with Claude to shape the idea, approve **one final prompt**, watch a preview, correct it in the same chat, and save the approved video as an MP4 on your computer.

Everything runs on your machine at `http://127.0.0.1:5173`. Nothing is hosted.

## Setup

1. Install **Node.js 22 or later** (the LTS version) from [nodejs.org](https://nodejs.org).
2. Open this folder in VS Code and open the terminal (`` Ctrl+` ``).
3. Run `npm install`.
4. Copy `.env.example` to `.env` and set `ANTHROPIC_API_KEY=sk-ant-…`. Get a key from the Claude Console at [console.anthropic.com](https://console.anthropic.com) → **API Keys**.
   The app uses only this key. It never uses a Claude login saved on your computer, so all usage is billed to this key.
5. Start the app in any of these ways; your browser opens at `http://127.0.0.1:5173`:
   - run `npm start`
   - press **F5** in VS Code (**Run Animation Studio**)
   - double-click `start-windows.bat` (Windows) or `start-mac.command` (macOS). These install dependencies the first time.

Settings can also come from your shell environment; a value set there wins over `.env`.

## Where things are saved

- **Videos** go to `output/<title>_<date>_<time>/`, along with `prompt.txt`, `brief.json`, `animation-spec.json` and, if you made them, the Veo / Kling / Runway prompts.
- **Your current project** is kept in `data/` and restored when you restart the app.

Both folders stay on your computer and are ignored by git.

## The app's skills

Claude uses the skills in **`studio-skills/skills/`**: the app's own `animation-director` skill plus eight third-party skills from the "Social Media Skills" plugin by Frank Heijdenrijk (MIT licence, see `studio-skills/THIRD-PARTY-LICENSES.md`).

To add a skill, put its folder (with its `SKILL.md`) in `studio-skills/skills/` and restart the app. To remove one of the third-party skills, delete its folder; the app works without them. Claude in this app never sees your personal Claude skills or settings.

## Optional settings (`.env`)

| Setting | Default | What it does |
|---|---|---|
| `PORT` | `5173` | The local port |
| `CLAUDE_MODEL` | empty (the default model) | For example `claude-sonnet-5-5` for faster, cheaper runs |
| `OPEN_BROWSER` | `1` | Set to `0` to stop the browser opening automatically |

## Cost

Each Claude step uses API credits from your key. Generating and revising the animation are the largest calls, because they send the full animation spec.

## Development

`npm run verify` checks that every script parses and runs the tests (Node's built-in test runner; no extra dependencies). Requirements live in `Docs/specs/`.
