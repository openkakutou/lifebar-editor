import { describe, expect, it } from "vitest";
import {
  drawnBoundsOfOwner,
  drawnBoundsOfSprites,
  parseDrawList,
} from "./draw-list.ts";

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

  it("reads the owners of the runs of ops, and leaves them out of a list that has none", () => {
    const parsed = parseDrawList(
      '{"ops":[[0,1,0,0,0,5,5,0],[2,1,0,65,1,1,4,4]],"texts":[],"layers":[[0,0,2]],"owners":[["lifebar",0,0,1],["combo",1,1,2]]}',
    );
    expect(parsed.ok && parsed.list.owners).toEqual([
      { section: "lifebar", side: 0, from: 0, to: 1 },
      { section: "combo", side: 1, from: 1, to: 2 },
    ]);
    const bare = parseDrawList('{"ops":[],"texts":[]}');
    expect(bare.ok && bare.list.owners).toBeUndefined();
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

  it("is where a turned sprite lands, not its upright box", () => {
    const list = {
      ops: [[...sprite(1, 0, 4, 5, 20, 8), 0, 0, 0, -1, 1, 0, 5, 23]],
      texts: [],
    };
    expect(drawnBoundsOfSprites(list, new Set(["1,0"]))).toEqual({
      x: 10,
      y: -1,
      w: 8,
      h: 20,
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

describe("drawnBoundsOfOwner", () => {
  const sprite = (
    g: number,
    i: number,
    x: number,
    y: number,
    w: number,
    h: number,
  ) => [0, g, i, x, y, w, h, 0];
  const glyph = (x: number, y: number, w: number, h: number) => [
    2,
    1,
    0,
    65,
    x,
    y,
    w,
    h,
  ];
  const list = {
    ops: [
      sprite(1, 0, 10, 10, 20, 5), // 0: lifebar, left
      sprite(1, 0, 200, 10, 20, 5), // 1: lifebar, right
      glyph(20, 100, 8, 12), // 2: combo, left (the counter)
      glyph(30, 100, 8, 12), // 3: combo, left (the text)
      glyph(250, 100, 8, 12), // 4: combo, right
      [6, 0, 0, 0, 0, 0, 0, 1, 1, 1], // 5: a palette effect of the time, which draws nothing
      sprite(5, 0, 150, 20, 10, 10), // 6: time, shared
    ],
    texts: ["47"],
    owners: [
      { section: "lifebar", side: 0, from: 0, to: 1 },
      { section: "lifebar", side: 1, from: 1, to: 2 },
      { section: "combo", side: 0, from: 2, to: 4 },
      { section: "combo", side: 1, from: 4, to: 5 },
      { section: "time", side: -1, from: 5, to: 7 },
    ],
  };

  it("is the union of the boxes of the ops of the owner's runs, a glyph's box included", () => {
    expect(drawnBoundsOfOwner(list, { section: "combo", side: 0 })).toEqual({
      x: 20,
      y: 100,
      w: 18,
      h: 12,
    });
  });

  it("keeps a side's own runs apart, and both sides' together when no side is asked", () => {
    expect(drawnBoundsOfOwner(list, { section: "lifebar", side: 1 })).toEqual({
      x: 200,
      y: 10,
      w: 20,
      h: 5,
    });
    expect(
      drawnBoundsOfOwner(list, { section: "lifebar", side: null }),
    ).toEqual({ x: 10, y: 10, w: 210, h: 5 });
  });

  it("takes the runs both sides share whichever side is asked, and ignores an op with no box", () => {
    expect(drawnBoundsOfOwner(list, { section: "time", side: 0 })).toEqual({
      x: 150,
      y: 20,
      w: 10,
      h: 10,
    });
  });

  it("gives a built-in text a box from its length (it carries only its top left corner)", () => {
    const text = {
      ops: [[3, 0, 20, 100]],
      texts: ["Rush!"],
      owners: [{ section: "combo", side: 0, from: 0, to: 1 }],
    };
    const bounds = drawnBoundsOfOwner(text, { section: "combo", side: 0 });
    expect(bounds?.x).toBe(20);
    expect(bounds?.y).toBe(100);
    expect(bounds?.w).toBeCloseTo(21, 0);
    expect(bounds?.h).toBe(8);
  });

  it("is null for an owner that draws nothing, and for a list that names no owner", () => {
    expect(drawnBoundsOfOwner(list, { section: "name", side: 0 })).toBeNull();
    expect(
      drawnBoundsOfOwner(
        { ops: list.ops, texts: [] },
        { section: "combo", side: 0 },
      ),
    ).toBeNull();
  });

  it("cuts each box to the clip in force, as the sprites' bounds do", () => {
    const clipped = {
      ops: [[4, 0, 0, 25, 240], glyph(20, 100, 30, 12), [5]],
      texts: [],
      owners: [{ section: "combo", side: 0, from: 0, to: 3 }],
    };
    expect(drawnBoundsOfOwner(clipped, { section: "combo", side: 0 })).toEqual({
      x: 20,
      y: 100,
      w: 5,
      h: 12,
    });
  });

  it("narrows to the sprites asked for when some of the owner's sprites are those, and keeps every op when none is", () => {
    const shared = {
      ops: [
        sprite(1, 0, 10, 10, 20, 5),
        sprite(2, 0, 40, 10, 20, 5),
        glyph(70, 10, 5, 5),
      ],
      texts: [],
      owners: [{ section: "lifebar", side: 0, from: 0, to: 3 }],
    };
    expect(
      drawnBoundsOfOwner(
        shared,
        { section: "lifebar", side: 0 },
        new Set(["2,0"]),
      ),
    ).toEqual({ x: 40, y: 10, w: 20, h: 5 });
    expect(
      drawnBoundsOfOwner(
        shared,
        { section: "lifebar", side: 0 },
        new Set(["9,9"]),
      ),
    ).toEqual({ x: 10, y: 10, w: 65, h: 5 });
  });
});
