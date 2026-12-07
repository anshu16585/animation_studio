# Build pipeline skills for Claude Code

Five stage skills plus one router that sends every requirement through the same pipeline:

```
build-1-spec → build-2-review-spec → build-3-plan → build-4-implement → build-5-review-code
```

| Folder | What it does |
|---|---|
| `build/` | Router. Triggers on any requirement, decides pipeline vs quick fix, finds the current stage. Holds the shared `references/` |
| `build-1-spec/` | Writes or updates the spec |
| `build-2-review-spec/` | Read-only spec review with evidence |
| `build-3-plan/` | Writes the Implementation Plan into the spec |
| `build-4-implement/` | Builds sub-phase by sub-phase, one verified commit each |
| `build-5-review-code/` | Reviews the diff against the spec and checklist |

## Install

Keep all six folders side by side; the stage skills read `../build/references/`.

**For all your projects** (recommended):

```bash
mkdir -p ~/.claude/skills
unzip build-pipeline-skills.zip -d /tmp/bps
cp -R /tmp/bps/build-skills/build* ~/.claude/skills/
```

**For one project only:** copy the same folders into `<repo>/.claude/skills/` and commit them.

Restart Claude Code (or start a new session) so it picks them up. Each skill also works as a slash command: `/build`, `/build-1-spec`, and so on.

## Set up each project

Add this block to the project's `CLAUDE.md` and adjust the values. The skills read it for the spec folder, the verify command and the docs to check against. If it's missing, the `build` skill will offer to add it.

```markdown
## Build pipeline
- Spec folder: docs/specs/
- Spec ID prefix: SPEC
- Verify command: pnpm verify
- Project standards (read by every stage, if present):
  - docs/ARCHITECTURE.md
  - docs/DATA-MODEL.md
  - docs/CONVENTIONS.md
- Estimation: story points
- Plan phases: backend, frontend, data migration

Every new requirement goes through the `build` skill.
```

The last line is what makes Claude Code use the pipeline every time you give it a requirement, even when you don't name a skill.

## Day to day

- Give a requirement: "Add an availability poll to each fixture." The `build` skill writes the spec and stops for your approval at each gate.
- Pick work back up: "Continue the umpire rotation feature." It reads the spec's plan checkboxes and the branch, then resumes.
- Small fix: "Fix the typo on the match card." It takes the quick path (no spec) but still runs the verify command and commits.
- Jump to a stage: `/build-5-review-code` to review the branch.

Reviews (stages 2 and 5) run in a fresh subagent when the same session wrote the spec or code, so the work isn't grading itself.
