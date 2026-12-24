// Adding an animation: a `[Begin Action N]` of frames to the lifebar, one undo
// step. A frame is a line of its own (`group,image, x,y, ticks`), not a
// `key = value`, so the section carries them as `lines`, which the library
// writes as they are after the section's entries.
import { commandStack } from "../document/command-stack-store.ts";
import {
  getLifebarDocument,
  notifyLifebarDocumentChanged,
} from "../document/lifebar-document-store.ts";
import type { LifebarSection } from "../lifebar/document.ts";

export interface FrameSpec {
  group: number;
  image: number;
  /** How many ticks it lasts; -1 holds it for good. */
  time: number;
}

/** A frame as Ikemen GO reads it: sprite, offset (none), ticks. */
export function frameLine(frame: FrameSpec): string {
  return `${frame.group},${frame.image}, 0,0, ${frame.time}`;
}

const ACTION_HEADER = /^begin action\s+(-?\d+)/i;

/** Whether the lifebar has a `[Begin Action N]` of that number. */
function hasAction(
  sections: readonly LifebarSection[],
  number: number,
): boolean {
  return sections.some((section) => {
    const match = section.name.trim().match(ACTION_HEADER);
    return match !== null && Number(match[1]) === number;
  });
}

/** Adds the action `number` made of `frames`; `false` when the file has that number or there is no frame. */
export function addAction(
  number: number,
  frames: readonly FrameSpec[],
): boolean {
  const document = getLifebarDocument()?.document;
  if (document === undefined || frames.length === 0) return false;
  if (hasAction(document.sections, number)) return false;
  const section: LifebarSection = {
    name: `Begin Action ${number}`,
    line: 0,
    entries: [],
    lines: frames.map(frameLine),
  };
  commandStack.push({
    do: () => {
      document.sections.push(section);
      notifyLifebarDocumentChanged();
    },
    undo: () => {
      const at = document.sections.indexOf(section);
      if (at >= 0) document.sections.splice(at, 1);
      notifyLifebarDocumentChanged();
    },
  });
  return true;
}
