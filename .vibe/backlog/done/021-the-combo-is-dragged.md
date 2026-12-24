---
status: done
---
# The combo is outlined and dragged

## Description
Decision 018 asked the lifebar library to say which operations belong to which element; its v0.16.0 does (`owners`, its decision 010), draws the combo's text as Ikemen GO writes it (damage, lines, shakes) and takes the fighter's hit state, so that the trailing life waits.

## Acceptance Criteria
- [x] The combo of each side is outlined and dragged, as every other element is, by the owners of the list: `drawnBoundsOfOwner`, `boundsOfElement`; Chromium on GMS, MFJ2, SFZ3 and Ikemen GO's fight.def, `teamN.pos` of both teams moved, the saved file changed by those two lines only (decision 020)
- [x] The states to try give the hit state, the combo's damage and its shakes: `hitSide`, `newComboHit`, the Combo group's damage slider and "New hit" (decision 020)

## Result (2026-12-24)
v0.21.0, decision 020: every element is outlined, clicked and dragged by the owners the library's list names, the combo of each side included (four lifebars, the saved file changes by its two `pos` lines); a hit reaction, the combo's damage and a new hit among the states; the combo's fields typed; a sprite chosen among thumbnails. Not done: VHD's combo (its font is not found, nothing is drawn), a MUGEN combo with one shared `pos`, adding a key the file lacks.
