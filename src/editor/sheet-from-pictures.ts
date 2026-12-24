// A sprite sheet made from pictures: each picture becomes a sprite of the sheet
// (a group and an image number, an axis), written by the character library's
// `saveSff`. Pure but for that call; the picture's pixels are decoded by the
// caller (a canvas in the browser).
import { type SheetEdit, saveSheet } from "../wasm/character-bridge.ts";
import type { LifebarBridgeOptions } from "../wasm/lifebar-bridge.ts";

/** A picture to put in the sheet. `rgba` is straight-alpha, as `getImageData` gives it: the transparency of the PNG. */
export interface Picture {
  name: string;
  width: number;
  height: number;
  rgba: Uint8Array;
  group: number;
  image: number;
  /** The point of the picture that stands on the element's position. */
  axis: [number, number];
}

/** A sprite the sheet already has. */
export interface SheetKey {
  group: number;
  image: number;
}

/**
 * The group of each picture: the first groups from 1 that the sheet and the
 * pictures before it do not use, image 0 (what a lifebar's `spr = group, image`
 * names most often).
 */
export function proposeKeys(
  taken: readonly SheetKey[],
  count: number,
): SheetKey[] {
  const used = new Set(taken.map((key) => key.group));
  const keys: SheetKey[] = [];
  let group = 1;
  while (keys.length < count) {
    if (!used.has(group)) {
      keys.push({ group, image: 0 });
      used.add(group);
    }
    group += 1;
  }
  return keys;
}

/** The keys two pictures share, or one the sheet has: the sheet refuses them, so they are told before. */
export function duplicateKeys(
  taken: readonly SheetKey[],
  pictures: readonly Picture[],
): string[] {
  const seen = new Set(taken.map((key) => `${key.group},${key.image}`));
  const duplicates: string[] = [];
  for (const picture of pictures) {
    const key = `${picture.group},${picture.image}`;
    if (seen.has(key)) duplicates.push(key);
    seen.add(key);
  }
  return duplicates;
}

export type MadeSheet =
  | { ok: true; bytes: Uint8Array }
  | { ok: false; error: string };

/** `original` (empty for a new sheet) with the pictures added. */
export async function addPictures(
  original: Uint8Array,
  pictures: readonly Picture[],
  options: LifebarBridgeOptions = {},
): Promise<MadeSheet> {
  const edits: SheetEdit[] = pictures.map((picture, index) => ({
    kind: "add",
    group: picture.group,
    image: picture.image,
    width: picture.width,
    height: picture.height,
    axisX: picture.axis[0],
    axisY: picture.axis[1],
    colors: "rgba",
    pixels: index,
  }));
  return saveSheet(
    original,
    edits,
    pictures.map((picture) => picture.rgba),
    options,
  );
}
