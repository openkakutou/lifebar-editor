import { describe, expect, it } from "vitest";
import { characterWasmTestOptions } from "../wasm/character-wasm-test-options.ts";
import { loadSpriteSheet } from "../wasm/lifebar-bridge.ts";
import { lifebarWasmTestOptions } from "../wasm/lifebar-wasm-test-options.ts";
import {
  type Picture,
  addPictures,
  duplicateKeys,
  proposeKeys,
} from "./sheet-from-pictures.ts";

function picture(name: string, group: number, image = 0): Picture {
  const rgba = new Uint8Array(4 * 3 * 2);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba.set([200, 30, 30, i === 0 ? 0 : 255], i);
  }
  return { name, width: 3, height: 2, rgba, group, image, axis: [1, 1] };
}

describe("proposeKeys", () => {
  it("proposes the first groups the sheet does not use, image 0", () => {
    expect(
      proposeKeys(
        [
          { group: 1, image: 0 },
          { group: 3, image: 2 },
        ],
        3,
      ),
    ).toEqual([
      { group: 2, image: 0 },
      { group: 4, image: 0 },
      { group: 5, image: 0 },
    ]);
  });

  it("starts at group 1 for a new sheet", () => {
    expect(proposeKeys([], 2)).toEqual([
      { group: 1, image: 0 },
      { group: 2, image: 0 },
    ]);
  });
});

describe("duplicateKeys", () => {
  it("names a key the sheet has and a key two pictures share", () => {
    const taken = [{ group: 1, image: 0 }];
    const pictures = [picture("a", 1), picture("b", 2), picture("c", 2)];
    expect(duplicateKeys(taken, pictures)).toEqual(["1,0", "2,0"]);
  });
});

describe("addPictures", () => {
  it("makes a new sheet from nothing, which the lifebar library reads back with each picture's key and size", async () => {
    const made = await addPictures(
      new Uint8Array(0),
      [picture("bar", 1), picture("face", 2, 3)],
      characterWasmTestOptions,
    );
    if (!made.ok) throw new Error(made.error);

    const read = await loadSpriteSheet(made.bytes, lifebarWasmTestOptions);
    if (!read.ok) throw new Error(read.error);
    const sprites = read.spriteGroups.flatMap((group) => group.sprites);
    expect(
      sprites.map((s) => [
        s.group,
        s.image,
        s.width,
        s.height,
        s.axisX,
        s.axisY,
      ]),
    ).toEqual([
      [1, 0, 3, 2, 1, 1],
      [2, 3, 3, 2, 1, 1],
    ]);
  });

  it("adds to a sheet that exists and says which sprite the sheet refuses", async () => {
    const first = await addPictures(
      new Uint8Array(0),
      [picture("bar", 1)],
      characterWasmTestOptions,
    );
    if (!first.ok) throw new Error(first.error);

    const more = await addPictures(
      first.bytes,
      [picture("again", 1)],
      characterWasmTestOptions,
    );
    expect(more.ok).toBe(false);
    if (!more.ok) expect(more.error).toContain("1");
  });
});
