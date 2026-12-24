// The size of the screenpack (the motif: system.def) a lifebar is made for. A
// lifebar that says no `[Info] localcoord` is drawn at the screenpack's, which a
// fight.def does not say: a system.def in the folder may (`localcoord` of its
// `[Info]`), else the person chooses. See lifebar's backlog 019.
import type { LifebarDocument } from "../lifebar/document.ts";

/** The sizes offered, the engine's own default first. */
export const SCREENPACK_SIZES: readonly (readonly [number, number])[] = [
  [320, 240],
  [640, 480],
  [1280, 720],
  [1920, 1080],
];

export interface FoundScreenpack {
  size: [number, number];
  /** The system.def that says it, by its path in the folder. */
  file: string;
}

function directoryOf(path: string): string {
  const slash = path.lastIndexOf("/");
  if (slash < 0) return "";
  return path.slice(0, slash);
}

function localcoordOf(text: string): [number, number] | null {
  let inInfo = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/;.*$/, "").trim();
    if (line.startsWith("[")) {
      inInfo = /^\[info\]/i.test(line);
      continue;
    }
    if (!inInfo) continue;
    const match = line.match(/^localcoord\s*=\s*(\d+)\s*,\s*(\d+)/i);
    if (match !== null) return [Number(match[1]), Number(match[2])];
  }
  return null;
}

/**
 * The size a system.def of the folder says: the one in the lifebar's own folder,
 * then those of its parent folders, then any other, the shallowest first.
 * `paths` are the files of the folder, `textOf` reads one as text.
 */
export function screenpackSizeFromFolder(
  defPath: string,
  paths: readonly string[],
  textOf: (path: string) => string | null,
): FoundScreenpack | null {
  const candidates = paths.filter(
    (path) => path === "system.def" || path.endsWith("/system.def"),
  );
  const ordered: string[] = [];
  let folder = directoryOf(defPath);
  for (;;) {
    const own = folder === "" ? "system.def" : `${folder}/system.def`;
    if (candidates.includes(own)) ordered.push(own);
    if (folder === "") break;
    folder = directoryOf(folder);
  }
  const rest = candidates
    .filter((path) => !ordered.includes(path))
    .sort(
      (a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b),
    );
  for (const file of [...ordered, ...rest]) {
    const text = textOf(file);
    if (text === null) continue;
    const size = localcoordOf(text);
    if (size !== null) return { size, file };
  }
  return null;
}

/** Whether the lifebar says its own size (`[Info] localcoord`), so no screenpack's is needed. */
export function lifebarNamesItsSize(document: LifebarDocument): boolean {
  const info = document.sections.find(
    (section) => section.name.trim().toLowerCase() === "info",
  );
  if (info === undefined) return false;
  return info.entries.some(
    (entry) => entry.key.trim().toLowerCase() === "localcoord",
  );
}
