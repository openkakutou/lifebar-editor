---
status: todo
---
# Refresh Stale Planned Docs

## Description
CLAUDE.md lists src/wasm, src/lifebar, src/editor and src/wizard as planned although they exist.

## Acceptance Criteria
- [x] CLAUDE.md status paragraph and layout tree match the packages that actually exist in src/ (the tree lists all twelve: wasm, lifebar, input, document, shell, preview, elements, editor, shortcuts, i18n, wizard, viewer; there is no status paragraph left)
- [x] No Planned entry remains for a shipped feature (no "planned" left in CLAUDE.md, README.md, docs/ or .vibe/modules/)
- [ ] /vibe:sync runs clean (not run: that command is not available to the agent that closed the other two)

## Notes
Same drift already tracked in stage (018), web-ui-kit (034) and game (026).
