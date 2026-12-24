---
status: done
---
# The states to try beside the preview

## Description
Seen on the captures of item 019: opening "States to try" shrinks the preview to about 300 px wide at 1440 x 900, so the message just sent can hardly be read, while the right column is empty as long as no element is selected. The combo cannot be dragged: the draw list does not say which element a glyph belongs to.

## Acceptance Criteria
- [x] At 1440 x 900 and 1024 px, a state is changed with the preview at its full size: the states are the second tab of the right column (visual tests "changing a state leaves the preview at its size" at 1440 and 1024, and "stays in sight at 390 px"); decision 019
- [ ] The combo of each side is outlined and dragged, once the library says which glyphs are its own: waits for the library, what it has to give is in decision 018
- [x] The kit's own components replace the app's copies (web-ui-kit 0.26): list navigation, theme, search field, group headings, icon buttons; `src/types/web-ui-kit.d.ts` stays while the published version ships no types (0.25.0 does not; the next one does)

## Result (2026-12-24)
v0.20.0, decisions 018 and 019: the states to try are a tab beside the fields, so the preview keeps its full size (752 px wide at 1440 x 900 with the states open, about 300 before); the kit 0.26 replaces the app's copies; the toolbar fits in both languages from 1024 to 1440 px. VHD's missing sprite was seen in the real program (a warning, the match goes on). The combo can be dragged once the app takes lifebar 0.16.0, whose list names the owner of each operation: item 021.
