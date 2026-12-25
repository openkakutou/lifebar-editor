import { describe, expect, it, vi } from "vitest";
import type { SpritePixelResult } from "../wasm/lifebar-bridge.ts";
import type { DrawList } from "./draw-list.ts";
import { type ListPainterDeps, createListPainter } from "./list-painter.ts";

/** A context that writes down its calls and the blend settings in force at each draw. */
function recordingContext() {
  const calls: string[] = [];
  let composite = "source-over";
  let alpha = 1;
  const shown = (args: unknown[]) =>
    args
      .map((a) => (typeof a === "number" ? Math.round(a * 1000) / 1000 : "img"))
      .join(",");
  const ctx = {
    save: () => calls.push("save()"),
    restore: () => calls.push("restore()"),
    transform: (...a: unknown[]) => calls.push(`transform(${shown(a)})`),
    setTransform: () => {},
    beginPath: () => {},
    rect: () => {},
    clip: () => {},
    fillText: () => {},
    translate: () => {},
    scale: () => {},
    fillRect: () => calls.push(`fill[${composite}]`),
    drawImage: (...a: unknown[]) =>
      calls.push(`draw[${composite} ${alpha}](${shown(a)})`),
    set globalCompositeOperation(v: string) {
      composite = v;
    },
    get globalCompositeOperation() {
      return composite;
    },
    set globalAlpha(v: number) {
      alpha = v;
    },
    get globalAlpha() {
      return alpha;
    },
    imageSmoothingEnabled: true,
    font: "",
    fillStyle: "",
    textBaseline: "",
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

const pixels = (w: number, h: number): SpritePixelResult => ({
  ok: true,
  pixels: new Uint8Array(w * h * 4),
  width: w,
  height: h,
});

let tinted = 0;
function makeDeps(overrides: Partial<ListPainterDeps> = {}): ListPainterDeps {
  tinted = 0;
  return {
    resolveSprites: vi.fn((requests) => requests.map(() => pixels(2, 2))),
    glyph: vi.fn(() => pixels(1, 1)),
    face: vi.fn(() => ({}) as unknown as CanvasImageSource),
    bake: vi.fn(() => ({}) as unknown as CanvasImageSource),
    tint: vi.fn(() => {
      tinted += 1;
      return { tinted } as unknown as CanvasImageSource;
    }),
    onAssetError: vi.fn(),
    ...overrides,
  };
}

const list = (ops: number[][]): DrawList => ({ ops, texts: [] });
const sprite = [0, 10, 1, 4, 5, 20, 8, 0];
const drawn = (calls: string[]) => calls.filter((c) => c.startsWith("draw"));

describe("slanted sprites and glyphs", () => {
  it("draws a sprite whose top and bottom edges are shifted through one transform", () => {
    const { ctx, calls } = recordingContext();
    createListPainter(makeDeps()).paint(ctx, list([[...sprite, 3, -1]]), 1);
    // the 2 x 2 image goes to x 7 (top corner), width 20, height 8, bottom shifted 4 under the top
    expect(calls).toEqual([
      "save()",
      "transform(10,0,-2,4,7,5)",
      "draw[source-over 1](img,0,0)",
      "restore()",
    ]);
  });

  it("reads a mirrored slanted sprite from its right", () => {
    const { ctx, calls } = recordingContext();
    createListPainter(makeDeps()).paint(
      ctx,
      list([[0, 10, 1, 4, 5, 20, 8, 1, 3, -1]]),
      1,
    );
    expect(calls[1]).toBe("transform(-10,0,-2,4,27,5)");
  });

  it("slants a glyph by its own trailing numbers", () => {
    const { ctx, calls } = recordingContext();
    createListPainter(makeDeps()).paint(
      ctx,
      list([[2, 1, 0, 65, 3, 4, 6, 9, 2, 0]]),
      1,
    );
    expect(calls[1]).toBe("transform(6,0,-2,9,5,4)");
  });
});

describe("turned sprites", () => {
  // A quarter turn around 14,9: what the library writes after the slant.
  const quarter = [0, 0, 0, -1, 1, 0, 5, 23];

  it("moves the view by the turn, then draws the sprite in its upright box", () => {
    const { ctx, calls } = recordingContext();
    createListPainter(makeDeps()).paint(
      ctx,
      list([[...sprite, ...quarter]]),
      1,
    );
    expect(calls).toEqual([
      "save()",
      "transform(0,-1,1,0,5,23)",
      "draw[source-over 1](img,4,5,20,8)",
      "restore()",
    ]);
  });

  it("turns each pass of a blended sprite", () => {
    const { ctx, calls } = recordingContext();
    createListPainter(makeDeps()).paint(
      ctx,
      list([[8, 1, 127, 127], [...sprite, ...quarter], [9]]),
      1,
    );
    expect(calls.filter((c) => c.startsWith("transform"))).toHaveLength(2);
    expect(drawn(calls)).toHaveLength(2);
  });

  it("inverts the box the turned sprite lands in to subtract it, not the upright one", () => {
    const { ctx, calls } = recordingContext();
    const boxes: number[][] = [];
    const watched = Object.assign(ctx, {
      fillRect: (...box: number[]) => {
        boxes.push(box);
        calls.push("fill");
      },
    });
    createListPainter(makeDeps()).paint(
      watched,
      list([[8, 2, 255, 255], [...sprite, ...quarter], [9]]),
      1,
    );
    // The box 4..24 by 5..13 turned is 10..18 by -1..19, one row more under it.
    expect(boxes).toEqual([
      [10, -1, 8, 21],
      [10, -1, 8, 21],
    ]);
  });
});

describe("tints", () => {
  const tint = [6, 0.25, 0, 0, 0.5, 0, 0, 1, 1, 1];

  it("draws the sprites between a tint and its lifting op recoloured, and the others as they are", () => {
    const { ctx, calls } = recordingContext();
    const deps = makeDeps();
    createListPainter(deps).paint(
      ctx,
      list([[7], tint, sprite, [7], sprite]),
      1,
    );
    expect(deps.tint).toHaveBeenCalledTimes(1);
    expect(vi.mocked(deps.tint).mock.calls[0][3]).toEqual({
      hue: 0.25,
      invert: false,
      gray: 0,
      add: [0.5, 0, 0],
      mul: [1, 1, 1],
    });
    expect(drawn(calls)).toEqual([
      "draw[source-over 1](img,4,5,20,8)",
      "draw[source-over 1](img,4,5,20,8)",
    ]);
  });

  it("makes a recoloured copy once for a sprite and an effect, again for another effect", () => {
    const { ctx } = recordingContext();
    const deps = makeDeps();
    const painter = createListPainter(deps);
    painter.paint(ctx, list([tint, sprite, sprite, [7]]), 1);
    painter.paint(ctx, list([tint, sprite, [7]]), 1);
    expect(deps.tint).toHaveBeenCalledTimes(1);
    painter.paint(
      ctx,
      list([[6, 0.5, 0, 0, 0.5, 0, 0, 1, 1, 1], sprite, [7]]),
      1,
    );
    expect(deps.tint).toHaveBeenCalledTimes(2);
  });

  it("keeps a bounded number of recoloured copies when the effect changes at every tick", () => {
    const { ctx } = recordingContext();
    const deps = makeDeps();
    const painter = createListPainter(deps);
    for (let i = 0; i < 1000; i++) {
      painter.paint(
        ctx,
        list([[6, i / 1000, 0, 0, 0, 0, 0, 1, 1, 1], sprite, [7]]),
        1,
      );
    }
    expect(deps.tint).toHaveBeenCalledTimes(1000);
    // The oldest are gone: asking for the first again makes it again.
    painter.paint(ctx, list([[6, 0, 0, 0, 0, 0, 0, 1, 1, 1], sprite, [7]]), 1);
    expect(deps.tint).toHaveBeenCalledTimes(1001);
    // The newest are still there.
    painter.paint(
      ctx,
      list([[6, 0.999, 0, 0, 0, 0, 0, 1, 1, 1], sprite, [7]]),
      1,
    );
    expect(deps.tint).toHaveBeenCalledTimes(1001);
  });

  it("frees the recoloured copies with the sprites when the lifebar changes", () => {
    const { ctx } = recordingContext();
    const deps = makeDeps();
    const painter = createListPainter(deps);
    painter.paint(ctx, list([tint, sprite, [7]]), 1);
    painter.reset();
    painter.paint(ctx, list([tint, sprite, [7]]), 1);
    expect(deps.tint).toHaveBeenCalledTimes(2);
  });

  it("recolours a glyph too", () => {
    const { ctx } = recordingContext();
    const deps = makeDeps();
    createListPainter(deps).paint(
      ctx,
      list([tint, [2, 1, 0, 65, 3, 4, 6, 9], [7]]),
      1,
    );
    expect(deps.tint).toHaveBeenCalledTimes(1);
  });
});

describe("blends", () => {
  it("draws an add of 255 over 255 with the lighter operation, then goes back to a plain draw", () => {
    const { ctx, calls } = recordingContext();
    createListPainter(makeDeps()).paint(
      ctx,
      list([[8, 1, 255, 255], sprite, [9], sprite]),
      1,
    );
    expect(drawn(calls)).toEqual([
      "draw[lighter 1](img,4,5,20,8)",
      "draw[source-over 1](img,4,5,20,8)",
    ]);
  });

  it("draws an add that adds nothing as nothing and a plain one as plain", () => {
    const { ctx, calls } = recordingContext();
    createListPainter(makeDeps()).paint(
      ctx,
      list([[8, 1, 0, 255], sprite, [9], [8, 1, 255, 0], sprite, [9]]),
      1,
    );
    expect(drawn(calls)).toEqual(["draw[source-over 1](img,4,5,20,8)"]);
  });

  it("darkens the backdrop under the sprite by what the destination leaves, then adds the source share", () => {
    const { ctx, calls } = recordingContext();
    const deps = makeDeps();
    createListPainter(deps).paint(ctx, list([[8, 1, 128, 64], sprite, [9]]), 1);
    // a black copy at 1 - 64/255 over, then the sprite added at 128/255
    expect(vi.mocked(deps.tint).mock.calls[0][3]).toEqual({
      hue: 0,
      invert: false,
      gray: 0,
      add: [0, 0, 0],
      mul: [0, 0, 0],
    });
    expect(drawn(calls)).toEqual([
      `draw[source-over ${1 - 64 / 255}](img,4,5,20,8)`,
      `draw[lighter ${128 / 255}](img,4,5,20,8)`,
    ]);
  });

  it("subtracts by inverting the box under the sprite, adding the sprite and inverting again", () => {
    const { ctx, calls } = recordingContext();
    createListPainter(makeDeps()).paint(
      ctx,
      list([[8, 2, 255, 255], sprite, [9]]),
      3,
    );
    expect(
      calls.filter((c) => c.startsWith("fill") || c.startsWith("draw")),
    ).toEqual([
      "fill[difference]",
      "draw[lighter 1](img,4,5,20,8)",
      "fill[difference]",
    ]);
  });

  it("darkens by what the destination leaves before subtracting the source share", () => {
    const { ctx, calls } = recordingContext();
    createListPainter(makeDeps()).paint(
      ctx,
      list([[8, 2, 128, 64], sprite, [9]]),
      1,
    );
    expect(
      calls.filter((c) => c.startsWith("fill") || c.startsWith("draw")),
    ).toEqual([
      `draw[source-over ${1 - 64 / 255}](img,4,5,20,8)`,
      "fill[difference]",
      `draw[lighter ${128 / 255}](img,4,5,20,8)`,
      "fill[difference]",
    ]);
  });

  it("draws nothing for a subtract of nothing", () => {
    const { ctx, calls } = recordingContext();
    createListPainter(makeDeps()).paint(
      ctx,
      list([[8, 2, 0, 255], sprite, [9]]),
      1,
    );
    expect(
      calls.filter((c) => c.startsWith("fill") || c.startsWith("draw")),
    ).toEqual([]);
  });

  it("subtracts the sprite in grey by the destination share, then adds it by the source", () => {
    const { ctx, calls } = recordingContext();
    const deps = makeDeps();
    createListPainter(deps).paint(
      ctx,
      list([
        [6, 0, 0, 0, 0.3, 0, 0, 1, 1, 1],
        [8, 3, 255, 128],
        sprite,
        [9],
        [7],
      ]),
      1,
    );
    const grey = vi.mocked(deps.tint).mock.calls[0][3];
    expect(grey.gray).toBe(1);
    expect(grey.add[0]).toBeCloseTo(0.1);
    expect(
      calls.filter((c) => c.startsWith("fill") || c.startsWith("draw")),
    ).toEqual([
      "fill[difference]",
      `draw[lighter ${128 / 255}](img,4,5,20,8)`,
      "fill[difference]",
      "draw[lighter 1](img,4,5,20,8)",
    ]);
  });

  it("draws the shift sprite like a sprite under the blend in force, and a plain draw without one", () => {
    const { ctx, calls } = recordingContext();
    createListPainter(makeDeps()).paint(
      ctx,
      list([
        [10, 10, 1, 4, 5, 20, 8, 0],
        [8, 1, 255, 255],
        [10, 10, 1, 4, 5, 20, 8, 0],
        [9],
      ]),
      1,
    );
    expect(drawn(calls)).toEqual([
      "draw[source-over 1](img,4,5,20,8)",
      "draw[lighter 1](img,4,5,20,8)",
    ]);
  });
});
