// A value of a key is written by the author as `0.5,0.5` or `0.5, 0.5` or
// `  10 ,  20`. Changing one of its numbers writes that number only: the spaces
// around the others, the commas, the way it was written, stay. The library
// reads the value back the same, and the saved file differs by that number.

interface Piece {
  lead: string;
  text: string;
  trail: string;
}

function pieces(value: string): { items: Piece[]; separators: string[] } {
  const raw = value.split(",");
  const items = raw.map((part): Piece => {
    const lead = part.match(/^\s*/)?.[0] ?? "";
    const trail = part.slice(lead.length).match(/\s*$/)?.[0] ?? "";
    return {
      lead,
      text: part.slice(lead.length, part.length - trail.length),
      trail,
    };
  });
  return { items, separators: [] };
}

/** The values of a list, trimmed (an empty text is one empty value). */
export function readTokens(value: string): string[] {
  return pieces(value).items.map((piece) => piece.text);
}

/**
 * `value` with its number number `index` written `text`, the rest as written.
 * Past the last number, the numbers missing are written `fill` and the new one
 * follows in the style of the list (`, ` when the author wrote a space after a
 * comma, `,` when not).
 */
export function setToken(
  value: string,
  index: number,
  text: string,
  fill = "0",
): string {
  const { items } = pieces(value);
  if (index < items.length) {
    const piece = items[index];
    items[index] = { ...piece, text };
    return items.map((p) => `${p.lead}${p.text}${p.trail}`).join(",");
  }
  const second = items[1];
  const style = second?.lead ?? "";
  const kept = items.map((p) => `${p.lead}${p.text}${p.trail}`);
  if (items.length === 1 && items[0].text === "") kept.length = 0;
  while (kept.length < index) kept.push(fill);
  kept.push(text);
  return kept
    .map((part, i) =>
      i === 0 || part.startsWith(" ") ? part : `${style}${part}`,
    )
    .join(",");
}

function byte(n: number): number {
  return Math.min(255, Math.max(0, Math.round(n)));
}

/** `#rrggbb` of three numbers, each clamped to a byte. */
export function hexOfRgb(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((n) => byte(n).toString(16).padStart(2, "0")).join("")}`;
}

/** The three bytes of a `#rrggbb` colour, `null` when it is not one. */
export function rgbOfHex(hex: string): [number, number, number] | null {
  const match = hex.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (match === null) return null;
  return [
    Number.parseInt(match[1], 16),
    Number.parseInt(match[2], 16),
    Number.parseInt(match[3], 16),
  ];
}
