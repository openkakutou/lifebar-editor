---
slug: launch-screen
title: Launch screen
status: implemented
source: [src/shell/launch-screen.ts, src/input/lifebar-folder-input-view.ts]
---

# Launch screen

## Purpose
The first step of a session: name the app, say what it does, and take the lifebar to change (a folder) or start a new one.

## Layout
One centred column on a full frame, the theme switch and the language switcher in the top-right corner (both stay on the screen at 320 px, in French too). App name (`h1`), one sentence, a `wuik-file-drop-zone` for a folder, "or start from nothing" and the wizard's buttons (blank lifebar, starter template), one sentence on what comes next. No toolbar: there is nothing to navigate to yet.

## Interactions
| Element | Action | Result |
|---|---|---|
| Drop zone | Click, Enter, Space, or a dropped folder | The folder's `fight.def` (nearest the top) loads at once; with no single `fight.def`, the `.def` files are listed, `fight.def` first, to choose from |
| Wizard buttons | Click | The workspace opens on a new lifebar (nothing at risk: nothing is loaded) |
| A failed load | | Error under the zone in words (empty folder, no `.def`, cannot read, cannot parse); "Choose another folder" resets the zone and focuses it |

## Accessibility
Status line is `role="status"`; the zone is the kit's, keyboard operable with a visible focus.
