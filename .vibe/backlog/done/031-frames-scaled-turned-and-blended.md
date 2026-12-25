---
status: done
---
# Frames scaled, turned and blended

## Description
The frames of an action that has a scale or an angle, and the `Interpolate Scale`, `Interpolate Angle` and `Interpolate Blend` lines, were not drawn: the round and fight calls of VHD, Citrix and Infinite Dream stood still or jumped. The library (its decision 012) ends a turned sprite's op with a transform.
🔒 MUST: MUGEN 1.0/1.1 and Ikemen GO, verified against Ikemen GO (roadmap decision 038). `list-painter.ts` and `draw-list.ts` stay the copies of the viewer's (decision 015).

## Acceptance Criteria
- [x] The painter draws a turned sprite, blended or not, as the library's `docs/draw-list.md` says
- [x] The outline of an element, and the click that finds it, hold the turned sprite
- [x] The picture is the real Ikemen GO's at the same tick, on VHD, Citrix and Infinite Dream
- [x] The pin of the library raised to v0.25.0

## Result (2026-12-25)
v0.29.0, with lifebar v0.25.0 (same painter as the viewer's).
