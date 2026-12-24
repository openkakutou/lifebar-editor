import { t } from "../i18n/i18n.ts";
import type { LifebarDocument, LifebarEntry } from "../lifebar/document.ts";
import type { SpriteGroup } from "../wasm/types.ts";
import {
  isSpriteReferenceKey,
  resolveSpriteReference,
} from "./sprite-reference.ts";

export interface EntryProblem {
  message: string;
  severity: "blocking" | "warning";
}

export interface ExportProblem extends EntryProblem {
  sectionName: string;
}

/**
 * A face is the character's own portrait, read from the character's sheet
 * (`9000,0` in every real lifebar), never from the lifebar's: it cannot be
 * checked against the lifebar's sheet.
 */
function isFaceSprite(key: string): boolean {
  return key.trim().toLowerCase().endsWith("face.spr");
}

/** What is wrong with one entry, `null` when nothing is. The export lists these, and the field shows its own. */
export function findEntryProblem(
  entry: LifebarEntry,
  spriteGroups: SpriteGroup[] | null,
): EntryProblem | null {
  if (entry.value.includes(";")) {
    return {
      message: t(
        "validation.semicolonBlocking",
        '"{{key}}" contains a ";", which this file format can\'t store in a value.',
        { key: entry.key },
      ),
      severity: "blocking",
    };
  }

  if (!isSpriteReferenceKey(entry.key)) return null;
  if (isFaceSprite(entry.key)) return null;

  const status = resolveSpriteReference(entry.value, spriteGroups);
  if (status.kind === "invalid") {
    // Verified in the real program (docker image ikemen-record, VHD's lifebar, `p2.bg1.spr = 11,4`
    // absent from its sheet): Ikemen GO plays the fight, logs `missing sprite 11,4` once on its
    // standard error, and draws nothing for that layer (.vibe/decisions/017).
    return {
      message: t(
        "validation.spriteInvalid",
        '"{{key}}" does not match any sprite in the loaded sheet: Ikemen GO draws nothing for it and carries on.',
        { key: entry.key },
      ),
      severity: "warning",
    };
  }
  if (status.kind === "no-sheet") {
    return {
      message: t(
        "validation.spriteUnverified",
        '"{{key}}" can\'t be verified -- load a sprite sheet first.',
        { key: entry.key },
      ),
      severity: "warning",
    };
  }
  return null;
}

/** Every export problem in `document`, one per offending entry, in
 * document order. Returns an empty array when the document is safe to
 * export as-is. */
export function findExportProblems(
  document: LifebarDocument,
  spriteGroups: SpriteGroup[] | null,
): ExportProblem[] {
  const problems: ExportProblem[] = [];

  for (const section of document.sections) {
    for (const entry of section.entries) {
      const problem = findEntryProblem(entry, spriteGroups);
      if (problem !== null) {
        problems.push({ sectionName: section.name, ...problem });
      }
    }
  }

  return problems;
}
