---
status: in_progress
---
# The states to try beside the preview

## Description
Seen on the captures of item 019: opening "States to try" shrinks the preview to about 300 px wide at 1440 x 900, so the message just sent can hardly be read, while the right column is empty as long as no element is selected. The combo cannot be dragged: the draw list does not say which element a glyph belongs to.

## Acceptance Criteria
- [ ] At 1440 x 900 and 1024 px, a state is changed with the preview at its full size
- [ ] The combo of each side is outlined and dragged, once the library says which glyphs are its own
- [ ] The kit's own components replace the app's copies (web-ui-kit 0.25)
