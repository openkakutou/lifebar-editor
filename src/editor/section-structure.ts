// Adding an element a lifebar lacks: a section Ikemen GO reads, with the few
// keys that make it a valid start, as one step of the undo history. The library
// writes a section with no line after a blank line at the end of the file and
// changes nothing else.
import { commandStack } from "../document/command-stack-store.ts";
import {
  getLifebarDocument,
  notifyLifebarDocumentChanged,
} from "../document/lifebar-document-store.ts";
import type { LifebarDocument, LifebarSection } from "../lifebar/document.ts";

export interface SectionTemplate {
  name: string;
  keys: readonly (readonly [string, string])[];
}

const TEMPLATES: readonly SectionTemplate[] = [
  { name: "Info", keys: [["localcoord", "320, 240"]] },
  { name: "Files", keys: [["sff", "fight.sff"]] },
  {
    name: "Lifebar",
    keys: [
      ["p1.pos", "12, 10"],
      ["p1.range.x", "0, 100"],
      ["p2.pos", "308, 10"],
      ["p2.range.x", "0, -100"],
    ],
  },
  {
    name: "Powerbar",
    keys: [
      ["p1.pos", "12, 30"],
      ["p1.range.x", "0, 100"],
      ["p2.pos", "308, 30"],
      ["p2.range.x", "0, -100"],
    ],
  },
  {
    name: "Face",
    keys: [
      ["p1.pos", "6, 6"],
      ["p2.pos", "314, 6"],
    ],
  },
  {
    name: "Name",
    keys: [
      ["p1.pos", "40, 8"],
      ["p2.pos", "280, 8"],
    ],
  },
  {
    name: "Time",
    keys: [
      ["pos", "160, 12"],
      ["framespercount", "60"],
    ],
  },
  {
    name: "Combo",
    keys: [
      ["team1.pos", "0, 70"],
      ["team2.pos", "320, 70"],
    ],
  },
  { name: "Round", keys: [["pos", "160, 120"]] },
  {
    name: "WinIcon",
    keys: [
      ["p1.pos", "20, 40"],
      ["p2.pos", "300, 40"],
    ],
  },
];

/** Every section the editor can add, with its starting keys. */
export function sectionTemplates(): readonly SectionTemplate[] {
  return TEMPLATES;
}

function has(document: LifebarDocument, name: string): boolean {
  const wanted = name.toLowerCase();
  return document.sections.some(
    (section) => section.name.trim().toLowerCase() === wanted,
  );
}

/** The sections of the templates that the document does not hold yet. */
export function addableSections(document: LifebarDocument): SectionTemplate[] {
  return TEMPLATES.filter((template) => !has(document, template.name));
}

/** Adds the section of that name after the others, one undo step; nothing when it is unknown or already there. */
export function addSection(name: string): void {
  const document = getLifebarDocument()?.document;
  const template = TEMPLATES.find((candidate) => candidate.name === name);
  if (document === undefined || template === undefined) return;
  if (has(document, name)) return;
  const section: LifebarSection = {
    name: template.name,
    line: 0,
    entries: template.keys.map(([key, value]) => ({ key, value, line: 0 })),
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
}
