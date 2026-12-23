---
slug: workspace
title: Workspace
status: implemented
source: [src/shell/workspace-shell.ts, src/shell/elements-list.ts, src/editor/fields-panel.ts, src/shell/live-view.ts, src/style.css]
---

# Workspace

## Purpose
Change a lifebar and see the change: pick an element, see where the preview draws it, edit its fields, save without breaking the file.

## Layout
`wuik-app-shell` at `100dvh`, no page scroll; each pane scrolls inside itself. Toolbar (one wrapping row): name and version, file name (ellipsis, full name as `title`) and the unsaved tag, Undo, Redo, "Open another lifebar…", Save (primary), Shortcuts, language. A notice bar under it holds Save's warnings and "Export anyway", hidden when empty. Three panes: Elements (list, sprite sheet row), Preview (stage, notes, states to try), Fields (where the selected element is drawn, then one control per entry). Under 900px: Preview, then a `wuik-select` choosing Elements or Fields.

## Interactions
| Element | Action | Result |
|---|---|---|
| Element row | Click, Enter, Space; Up and Down move the selection | The element is outlined in the preview, its fields shown |
| Preview | Click | Selects the smallest element drawn under the point (found by the sprites each names); nothing happens on an empty spot |
| Preview | Drag (mouse, pen, finger) | Moves the element under the point (the selected one where its box holds it): its `pos` follows in whole units of the lifebar's space, live in the preview and the fields; release is one undo step, Escape cancels |
| Preview focused | Arrows, Shift+arrows | Move the selected element by 1 unit, by 10; one undo step per press; the list and text fields keep their own arrows |
| Field | Change, then Tab or Enter | Value committed trimmed, one undo step, preview redrawn 150 ms later; focus stays |
| Sprite field | Choose | Written as `group, image`; "none" writes an empty value |
| States to try | Slider, select, button | Preview follows at once; never touches the file |
| Undo, Redo, Ctrl+Z, Ctrl+Y | | Fields and preview follow; Ctrl+Z inside a text field is the field's own |
| Save, Ctrl+S | | A blocking problem (a `;` in a value) is listed and nothing is saved; a warning lists and offers "Export anyway" |
| "Open another lifebar…" | Click | Asks first when unsaved; then a dialog with the folder input and the wizard |

## States
An element with no `pos` of its own as two whole numbers (and `[Combo]`) cannot be dragged: the fields panel says so under where it is drawn.

Preview: "Opening the lifebar…", the library's error in words, or why nothing is drawn. Fields with no sheet: a disabled field with a hint. A refused edit (a line break in a value): the preview keeps the last good picture and says why.

## Accessibility
Toolbar `role="banner"`; rows are real buttons; fields are labelled by their key; errors are the kit's `aria-describedby` messages; the dialogs trap focus.
