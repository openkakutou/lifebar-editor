---
status: done
---
# Adopt web-ui-kit components fully and run a UX pass

## Description
The product owner finds the viewer/editor apps ugly and hard to use. web-ui-kit item 012 found the main cause is under-adoption: bare native <button>/<input>/<select> where the kit offers styled components. Audit this app's screens, replace native controls with kit components (including the kit's select, tooltip and toast components, and the checkbox/switch once web-ui-kit 030 lands), fix layout hierarchy and spacing, and verify in the running app.

## Acceptance Criteria
- [x] Every interactive control that has a kit equivalent uses it (list of exceptions justified in the item notes)
- [x] Screens checked in light and dark themes at desktop and narrow widths
- [x] Keyboard-only walkthrough of the main flow works with visible focus
- [x] Visual-regression baselines regenerated and reviewed

## Notes
Follow-up of web-ui-kit 012. Missing components discovered here become web-ui-kit backlog items, not per-app workarounds.

## Result (2026-12-23)
v0.16.0, decisions .vibe/015 and .ux/001. The old editor drew nothing of any lifebar; the new one draws it with the viewer's preview (v0.14.0) and an edit shows in 0.3 to 0.65 s. On GMS, MFJ2, SFZ3, VHD and Ikemen GO's own lifebar, an unchanged save is byte-identical and an edit changes its own lines. Left: item 019, and item 016 (dragging an element).
