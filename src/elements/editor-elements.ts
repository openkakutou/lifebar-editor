// The elements of a lifebar as the editor lists them: what `listElements`
// finds, each with the index of the section it comes from, which is what an
// edit and the fields need (a section's name and line are not unique: a
// wizard's sections all have line 0, and a file may repeat a name).
import type { LifebarDocument } from "../lifebar/document.ts";
import { type LifebarElement, listElements } from "./lifebar-elements.ts";

export interface EditorElement {
  sectionIndex: number;
  element: LifebarElement;
}

export function listEditorElements(document: LifebarDocument): EditorElement[] {
  return document.sections.flatMap((section, sectionIndex) =>
    listElements({ sections: [section] }).map((element) => ({
      sectionIndex,
      element,
    })),
  );
}
