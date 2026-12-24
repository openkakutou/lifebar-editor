# 019 — The states to try are the second tab of the right column

## Context
Backlog item 020. The states to try were a strip under the preview, folded; opened, they took the height and the preview went down to about 300 px wide at 1440 x 900, so a message just sent could hardly be read, while the right column showed only a hint as long as no element was selected.

## What the viewers do
`lifebar-viewer-web` (v0.14.0, `.preview-layout`) puts the preview and a fixed column of values side by side (`grid-template-columns: minmax(0, 1fr) 22rem`), stacking them under 640 px. `stage-viewer-web` keeps its controls beside the stage too. Neither puts values under the picture.

## Decision
The right column holds `<wuik-tabs>` with two panels: "Fields" (the fields of the selected element) and "States to try". The preview keeps the centre column whatever the tab: at 1440 x 900 its canvas is 752 px wide with the states open (a visual test compares it before and after opening them, and again at 1024 px: 432 px).
- Why a tab and not the column beside the fields at once: the column is 23 rem (20 rem under 1200 px); both at once would have to share its height, and each is long (a lifebar's fields, the states' groups). A tab gives each the whole height, and selecting an element brings "Fields" forward; a drag keeps the tab it started in (the states may be what is being tried, with the messages kept on screen).
- The states are folded into groups under the kit's headings (`<wuik-list-row expandable heading-level="4">`): life, power, combo, messages and calls open; guard, stun, red life, the timer, the rounds won and the team folded.
- Under 900 px the page scrolls: the preview is first and **sticks to the top** while what is under it scrolls, so a state or a field is changed with the picture in sight; the choice under it is between the elements and "the fields and the states" (the tabs are in that pane).
- The kit's tabs have no way to select a tab from the code: the shell clicks the tab's button in its shadow root (`showFieldsTab`). A kit gap, reported.
