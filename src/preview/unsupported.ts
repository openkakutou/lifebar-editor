// Copied from lifebar-viewer-web v0.14.0 (src/preview/unsupported.ts), see .vibe/decisions/015.
// What a lifebar file asks for that the viewer does not draw, read from the
// lifebar's own text so the Files section can name it. Tints, slants and
// blends are composed by the library and painted (its decision 007); what is
// left is a rotated or projected element (`angle`, `xangle`, `yangle`,
// `projection`, `focallength`, which the library does not read) and TrueType
// fonts (a TrueType text is the built-in font's, its decision 006).

export type UnsupportedKind = "rotation" | "truetype";

export interface UnsupportedPlace {
  section: string;
  line: number;
}

export interface Unsupported {
  kind: UnsupportedKind;
  count: number;
  where: UnsupportedPlace[];
}

const KIND_ORDER: UnsupportedKind[] = ["rotation", "truetype"];

const SECTION_HEADER = /^\s*\[([^\]]*)\]?/;
const KEY_VALUE = /^\s*([^=;\s][^=;]*?)\s*=\s*([^;]*)/;
const ROTATION_KEY = /(^|\.)(angle|xangle|yangle|projection|focallength)$/i;
const FONT_KEY = /^font\d+$/i;

function baseName(path: string): string {
  const parts = path.trim().replace(/\\/g, "/").split("/");
  return parts[parts.length - 1];
}

function isTrueTypeFont(
  value: string,
  readText: (name: string) => string | null,
): boolean {
  const name = baseName(value);
  const lower = name.toLowerCase();
  if (lower.endsWith(".ttf") || lower.endsWith(".otf")) return true;
  if (!lower.endsWith(".def")) return false;
  const text = readText(name);
  return text !== null && /^\s*type\s*=\s*truetype/im.test(text);
}

/**
 * Reads `defText` for what the viewer cannot draw. `readText` gives the text
 * of a font definition of the folder by file name, `null` when it has none.
 */
export function findUnsupported(
  defText: string,
  readText: (name: string) => string | null,
): Unsupported[] {
  const places = new Map<UnsupportedKind, UnsupportedPlace[]>();
  const note = (kind: UnsupportedKind, section: string, line: number): void => {
    const list = places.get(kind) ?? [];
    list.push({ section, line });
    places.set(kind, list);
  };

  let section = "";
  defText.split(/\r\n|\r|\n/).forEach((text, index) => {
    const line = index + 1;
    const header = text.match(SECTION_HEADER);
    if (header !== null && text.trim().startsWith("[")) {
      section = header[1].trim();
      return;
    }
    const entry = text.match(KEY_VALUE);
    if (entry === null) return;
    const key = entry[1].trim();
    if (ROTATION_KEY.test(key)) note("rotation", section, line);
    if (FONT_KEY.test(key) && isTrueTypeFont(entry[2], readText)) {
      note("truetype", section, line);
    }
  });

  return KIND_ORDER.flatMap((kind): Unsupported[] => {
    const where = places.get(kind);
    if (where === undefined) return [];
    return [{ kind, count: where.length, where }];
  });
}
