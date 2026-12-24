---
status: done
---
# Leftovers of the editor's new screens

## Description
Left by item 015: at 390 px in French the launch screen's drop zone showed no button to choose a folder (cause not looked for); no theme switch, the app stays dark; the preview is small at 1440 because the states to try take the lower half; [Begin Action] blocks fill the list of elements between the real ones; the result saved by the new editor was compared with the original, not opened again; VHD still warns about `p2.bg1.spr = 11,4`, not checked in the game. docs/architecture.md, CLAUDE.md and .vibe/modules describe the old structure.
The preview is a copy of lifebar-viewer-web's src/preview: a shared home for the two is to be decided in the roadmap.
🔒 MUST: MUGEN 1.0/1.1 and Ikemen GO, verified against Ikemen GO (roadmap decision 038).

## Acceptance Criteria
- [x] The folder can be chosen at 390 px in both languages
- [x] The theme follows the system, can be switched and is remembered
- [x] The preview is the largest thing on a 1440x900 screen, and the animation blocks are grouped apart in the list

## Result (2026-12-24)
v0.17.0 (drag), v0.18.0 (a larger preview, light theme, groups and filter) and v0.19.0 (lifebar library 0.15.0; the 20 action messages sent for a side, held on screen and dragged; toolbar of two rows on a phone), decisions 016 and 017. After one edit of each kind, five lifebars (GMS, MFJ2, SFZ3, VHD, Ikemen GO's own) open again and save byte for byte the same. Not done: the combo is not dragged (its glyphs are not attributed to an element by the library); what Ikemen GO does with VHD's missing sprite is read in its source, not seen. Left: item 020.
