# Animation Studio

A local app that turns a rough idea into a short 2D animated video through a chat with Claude. The original design is `Docs/SPEC.md`; the current requirements are the specs in `Docs/specs/`.

## Build pipeline
- Spec folder: Docs/specs/
- Spec ID prefix: SPEC            # specs are SPEC-001-kebab-name.md
- Verify command: npm run verify  # syntax check + node:test; created by SPEC-001's first sub-phase
- Project standards (read by every stage, if present):
  - Docs/SPEC.md                  # source design doc; where a spec in Docs/specs/ differs, the spec wins
- Estimation: story points
- Plan phases: backend, frontend

Every new requirement goes through the `build` skill.
