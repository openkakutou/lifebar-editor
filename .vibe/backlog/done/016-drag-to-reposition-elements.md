---
status: done
---
# Reposition elements by dragging in the preview

## Description
Element positions are edited as numbers. Let the user drag an element in the preview to set its offset, snapping optional, keeping numeric inputs in sync.

## Acceptance Criteria
- [x] Dragging updates the element's `pos` (not offset, see decision 016) and the numeric fields: `src/editor/element-move.test.ts`, visual test "dragging an element in the preview moves its pos live", real Chromium drag on GMS, MFJ2, SFZ3, Ikemen GO (both players, mouse and touch), saved file differs by that one line
- [x] Each drag is one undo step: `element-move.test.ts`, visual test, Chromium (undo once restores, then Undo is disabled)
- [x] Keyboard nudge with arrow keys (1, Shift 10, Escape cancels a drag): `reposition.test.ts`, `preview-drag.test.ts`, visual test "Escape cancels a drag and the arrows move…"

## Result (2026-12-23)
v0.17.0, decision 016: the drag writes `pos`, in whole units of the lifebar's space. Tried in Chromium on GMS, MFJ2, SFZ3 and Ikemen GO's own lifebar, both players, mouse, touch and arrows: the saved file differs from the original by that one line. Not dragged: an element with no `pos` of its own, [Combo], and the `team1.pos` keys.
