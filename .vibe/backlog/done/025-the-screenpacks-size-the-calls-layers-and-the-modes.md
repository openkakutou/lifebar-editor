---
status: done
---
# The screenpack's size, the calls' layers and the modes

## Description
A lifebar that writes no size was drawn four times too large (Blazblue Central Fiction's). The layers of the round, fight and KO calls could not be edited, and the sections some game modes show could not be tried.

## Acceptance Criteria
- [x] A lifebar with no size is drawn at its screenpack's, found in the folder or chosen, and the picture says which
- [x] The layers of a call are selected, moved and edited
- [x] The single and final rounds and the sections of each mode can be tried

## Result (2026-12-24)
v0.25.0, with lifebar v0.21.0: the one lifebar of 19 that writes no readable size (Blazblue Central Fiction Extend) is drawn at the size of the real program's once its screenpack's size is chosen. Mode sections are tested against Ikemen GO's source, not beside the real program.
