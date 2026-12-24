---
status: in_progress
---
# Fields that speak

## Description
Seen on the captures of item 021: an element's fields are the raw keys of the file ("p1.bg1.spr", "team1.counter.mult"), one under the other, up to several dozen, two values in one text box ("0.5,0.5"). Nothing says what a key does, nor lets the author add one the file lacks.

## Acceptance Criteria
- [ ] The fields are grouped by part (position, background, trailing life, front, text...) and named in words, in both languages, the key still readable
- [ ] A position, a scale, a colour, a font have a control of their own; an error says what is expected
- [ ] A key the library reads and the file lacks can be added, and removed, with undo; the file changes by that line only
