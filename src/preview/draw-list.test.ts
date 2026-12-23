import { describe, expect, it } from "vitest";
import { drawnBoundsOfSprites, parseDrawList } from "./draw-list.ts";

describe("parseDrawList", () => {
  it("reads the ops and the texts of the library's compact JSON", () => {
    const parsed = parseDrawList(
      '{"ops":[[0,10,1,2.5,3,40,8,1],[3,0,5,6]],"texts":["Player 1"]}',
    );
    expect(parsed).toEqual({
      ok: true,
      list: {
        ops: [
          [0, 10, 1, 2.5, 3, 40, 8, 1],
          [3, 0, 5, 6],
        ],
        texts: ["Player 1"],
      },
    });
  });

  it("returns a typed error for text that is not a list", () => {
    expect(parseDrawList("{not json").ok).toBe(false);
    expect(parseDrawList('{"ops":3}').ok).toBe(false);
    expect(parseDrawList("null").ok).toBe(false);
  });
});

describe("drawnBoundsOfSprites", () => {
  const sprite = (
    g: number,
    i: number,
    x: number,
    y: number,
    w: number,
    h: number,
  ) => [0, g, i, x, y, w, h, 0];

  it("is the union of the boxes of the sprites asked for, and nothing else", () => {
    const list = {
      ops: [
        sprite(1, 0, 10, 10, 20, 5),
        sprite(1, 0, 100, 40, 20, 5),
        sprite(2, 0, 0, 0, 300, 200),
      ],
      texts: [],
    };
    expect(drawnBoundsOfSprites(list, new Set(["1,0"]))).toEqual({
      x: 10,
      y: 10,
      w: 110,
      h: 35,
    });
  });

  it("keeps only what shows inside the clip in force", () => {
    const list = {
      ops: [
        [4, 0, 0, 30, 240],
        sprite(1, 0, 10, 10, 100, 5),
        [5],
        sprite(1, 0, 200, 50, 10, 10),
      ],
      texts: [],
    };
    expect(drawnBoundsOfSprites(list, new Set(["1,0"]))).toEqual({
      x: 10,
      y: 10,
      w: 200,
      h: 50,
    });
    const clippedOnly = { ops: list.ops.slice(0, 3), texts: [] };
    expect(drawnBoundsOfSprites(clippedOnly, new Set(["1,0"]))).toEqual({
      x: 10,
      y: 10,
      w: 20,
      h: 5,
    });
  });

  it("is null when no op draws one of the sprites, an op code it does not know being skipped", () => {
    const list = {
      ops: [[99, 1, 0, 0, 0, 5, 5], sprite(3, 3, 0, 0, 5, 5)],
      texts: [],
    };
    expect(drawnBoundsOfSprites(list, new Set(["1,0"]))).toBeNull();
  });

  it("keeps to one half of the view when the element belongs to one side", () => {
    const list = {
      ops: [sprite(1, 0, 10, 10, 20, 5), sprite(1, 0, 250, 10, 20, 5)],
      texts: [],
    };
    const refs = new Set(["1,0"]);
    expect(drawnBoundsOfSprites(list, refs, 0)).toEqual({
      x: 10,
      y: 10,
      w: 20,
      h: 5,
    });
    expect(drawnBoundsOfSprites(list, refs, 1)).toEqual({
      x: 250,
      y: 10,
      w: 20,
      h: 5,
    });
    expect(drawnBoundsOfSprites(list, refs, null)).toEqual({
      x: 10,
      y: 10,
      w: 260,
      h: 5,
    });
  });
});
