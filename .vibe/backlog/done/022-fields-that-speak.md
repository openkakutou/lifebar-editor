---
status: done
---
# Fields that speak

## Description
Seen on the captures of item 021: an element's fields are the raw keys of the file ("p1.bg1.spr", "team1.counter.mult"), one under the other, up to several dozen, two values in one text box ("0.5,0.5"). Nothing says what a key does, nor lets the author add one the file lacks.

## Acceptance Criteria
- [x] The fields are grouped by part (position, background, trailing life, front, text...) and named in words, in both languages, the key still readable
- [x] A position, a scale, a colour, a font have a control of their own; an error says what is expected
- [x] A key the library reads and the file lacks can be added, and removed, with undo; the file changes by that line only

## Result (2026-12-24)
v0.22.0, decision 021: the fields are grouped by part and named in words in both languages, the key beside; a control for each kind of value, the author's own spacing kept; a key the library reads is added or removed, one line of the file, with undo. One edit of each kind on five lifebars, saved, opened again and saved the same. An added key goes at the end of its section: the library writes it nowhere else (lifebar item to write). VHD's font is found; whether its combo is drawn was not looked at again.
