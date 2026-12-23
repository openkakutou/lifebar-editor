// Copied from lifebar-viewer-web v0.14.0 (src/preview/view-files.ts), see .vibe/decisions/015.
// The files of a lifebar folder the library needs to open it for composing:
// the lifebar file, its sheets, bitmap fonts and animation files, read once as
// bytes by path. Sounds and everything else are left: the preview plays none.
import type { GatheredFile } from "../input/folder-entries.ts";

const VIEW_EXTENSIONS = [
  ".def",
  ".sff",
  ".fnt",
  ".air",
  ".act",
  ".ttf",
  ".otf",
];
const FONT_EXTENSIONS = [".fnt", ".ttf", ".otf"];

export interface CollectedViewFiles {
  /** Bytes by path, the keys the library reads the lifebar's file names against. */
  files: Record<string, Uint8Array>;
  defPath: string;
  /** Paths of the files that could not be read. */
  unreadable: string[];
  /** The text of a `.def` file of the folder by its file name, `null` when there is none. */
  textOf(name: string): string | null;
}

function hasExtension(path: string, extensions: readonly string[]): boolean {
  const lower = path.toLowerCase();
  return extensions.some((extension) => lower.endsWith(extension));
}

function directoryOf(path: string): string {
  const slash = path.lastIndexOf("/");
  if (slash < 0) return "";
  return path.slice(0, slash);
}

function baseNameOf(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

function inFontFolder(path: string): boolean {
  return directoryOf(path).toLowerCase().split("/").pop() === "font";
}

/**
 * Reads the files the library may need. A font in a `font` folder is also
 * offered beside the lifebar file under its own name (unless a font of that
 * name is already there), since Ikemen GO looks for a font in `font/` and
 * `data/` as well as next to the lifebar, and the library is given only
 * what is here by path.
 */
export async function collectViewFiles(
  gathered: readonly GatheredFile[],
  defPath: string,
  readBytes: (file: File) => Promise<Uint8Array>,
): Promise<CollectedViewFiles> {
  const wanted = gathered.filter((entry) =>
    hasExtension(entry.relativePath, VIEW_EXTENSIONS),
  );
  const files: Record<string, Uint8Array> = {};
  const unreadable: string[] = [];
  const decoder = new TextDecoder();
  const definitions = new Map<string, Uint8Array>();

  await Promise.all(
    wanted.map(async (entry) => {
      try {
        files[entry.relativePath] = await readBytes(entry.file);
      } catch {
        unreadable.push(entry.relativePath);
      }
    }),
  );

  const defDirectory = directoryOf(defPath);
  for (const entry of wanted) {
    const path = entry.relativePath;
    const bytes = files[path];
    if (bytes === undefined) continue;
    if (path.toLowerCase().endsWith(".def")) {
      definitions.set(baseNameOf(path).toLowerCase(), bytes);
    }
    if (!hasExtension(path, FONT_EXTENSIONS) || !inFontFolder(path)) continue;
    const beside =
      defDirectory === ""
        ? baseNameOf(path)
        : `${defDirectory}/${baseNameOf(path)}`;
    if (files[beside] === undefined) files[beside] = bytes;
  }

  return {
    files,
    defPath,
    unreadable,
    textOf(name) {
      const bytes = definitions.get(name.toLowerCase());
      if (bytes === undefined) return null;
      return decoder.decode(bytes);
    },
  };
}
