import { describe, expect, it, vi } from "vitest";
import type { SpritePixelResult } from "../wasm/lifebar-bridge.ts";
import type { DrawList } from "./draw-list.ts";
import { type ListPainterDeps, createListPainter } from "./list-painter.ts";

/** A context that writes each call down, with the transform as the painter set it. */
function recordingContext() {
  const calls: string[] = [];
  const record =
    (name: string) =>
    (...args: unknown[]) => {
      const shown = args.map((a) =>
        typeof a === "string" ? a : typeof a === "number" ? a : "img",
      );
      calls.push(`${name}(${shown.join(",")})`);
    };
  const ctx = {
    save: record("save"),
    restore: record("restore"),
    translate: record("translate"),
    scale: record("scale"),
    setTransform: record("setTransform"),
    beginPath: record("beginPath"),
    rect: record("rect"),
    clip: record("clip"),
    drawImage: record("drawImage"),
    fillText: record("fillText"),
    fillRect: record("fillRect"),
    clearRect: record("clearRect"),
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

function makeDeps(overrides: Partial<ListPainterDeps> = {}): ListPainterDeps {
  return {
    resolveSprites: vi.fn((requests) => requests.map(() => pixels(2, 2))),
    glyph: vi.fn(() => pixels(1, 1)),
    face: vi.fn(() => ({}) as unknown as CanvasImageSource),
    bake: vi.fn(() => ({}) as unknown as CanvasImageSource),
    tint: vi.fn(() => ({}) as unknown as CanvasImageSource),
    onAssetError: vi.fn(),
    ...overrides,
  };
}

const list = (ops: number[][], texts: string[] = []): DrawList => ({
  ops,
  texts,
});

describe("createListPainter", () => {
  it("draws a sprite at its place, scaled from the 320 x 240 view, without smoothing", () => {
    const { ctx, calls } = recordingContext();
    createListPainter(makeDeps()).paint(
      ctx,
      list([[0, 10, 1, 4, 5, 20, 8, 0]]),
      3,
    );
    expect(calls).toEqual([
      "setTransform(3,0,0,3,0,0)",
      "drawImage(img,4,5,20,8)",
    ]);
    expect(ctx.imageSmoothingEnabled).toBe(false);
  });

  it("mirrors a flipped sprite around its own box", () => {
    const { ctx, calls } = recordingContext();
    createListPainter(makeDeps()).paint(
      ctx,
      list([[0, 10, 1, 4, 5, 20, 8, 1]]),
      1,
    );
    expect(calls.slice(1)).toEqual([
      "save()",
      "translate(24,5)",
      "scale(-1,1)",
      "drawImage(img,0,0,20,8)",
      "restore()",
    ]);
  });

  it("limits the ops after a clip to its rectangle until the clip is lifted", () => {
    const { ctx, calls } = recordingContext();
    createListPainter(makeDeps()).paint(
      ctx,
      list([
        [4, 1, 2, 30, 40],
        [0, 10, 1, 0, 0, 5, 5, 0],
        [5],
        [0, 10, 1, 9, 9, 5, 5, 0],
      ]),
      1,
    );
    expect(calls.slice(1)).toEqual([
      "save()",
      "beginPath()",
      "rect(1,2,30,40)",
      "clip()",
      "drawImage(img,0,0,5,5)",
      "restore()",
      "drawImage(img,9,9,5,5)",
    ]);
  });

  it("replaces a clip by the next one and closes one left open at the end", () => {
    const { ctx, calls } = recordingContext();
    createListPainter(makeDeps()).paint(
      ctx,
      list([
        [4, 0, 0, 10, 10],
        [4, 5, 5, 10, 10],
      ]),
      1,
    );
    const saves = calls.filter((c) => c === "save()").length;
    const restores = calls.filter((c) => c === "restore()").length;
    expect(saves).toBe(2);
    expect(restores).toBe(2);
  });

  it("covers a box with a colour at its opacity, the round's fade", () => {
    const { ctx, calls } = recordingContext();
    createListPainter(makeDeps()).paint(
      ctx,
      list([[11, 0, 0, 320, 240, 1, 2, 3, 255]]),
      1,
    );
    expect(calls.slice(1)).toEqual(["fillRect(0,0,320,240)"]);
    expect(ctx.fillStyle).toBe("rgba(1, 2, 3, 1)");
  });

  it("skips an op code it does not know and keeps drawing", () => {
    const { ctx, calls } = recordingContext();
    createListPainter(makeDeps()).paint(
      ctx,
      list([
        [77, 1, 2, 3],
        [0, 10, 1, 0, 0, 5, 5, 0],
      ]),
      1,
    );
    expect(calls.slice(1)).toEqual(["drawImage(img,0,0,5,5)"]);
  });

  it("decodes each sprite once, all the missing ones of a list in one call", () => {
    const { ctx } = recordingContext();
    const deps = makeDeps();
    const painter = createListPainter(deps);
    const frame = list([
      [0, 10, 1, 0, 0, 5, 5, 0],
      [0, 11, 0, 0, 0, 5, 5, 0],
      [0, 10, 1, 9, 0, 5, 5, 0],
    ]);
    painter.paint(ctx, frame, 1);
    painter.paint(ctx, frame, 1);
    expect(deps.resolveSprites).toHaveBeenCalledTimes(1);
    expect(deps.resolveSprites).toHaveBeenCalledWith([
      [10, 1],
      [11, 0],
    ]);
    expect(deps.bake).toHaveBeenCalledTimes(2);
  });

  it("reports a sprite that cannot be decoded once, draws nothing for it and never asks again", () => {
    const { ctx, calls } = recordingContext();
    const deps = makeDeps({
      resolveSprites: vi.fn((): SpritePixelResult[] => [
        { ok: false, error: "no such sprite" },
      ]),
    });
    const painter = createListPainter(deps);
    const frame = list([[0, 10, 1, 0, 0, 5, 5, 0]]);
    painter.paint(ctx, frame, 1);
    painter.paint(ctx, frame, 1);
    expect(calls.filter((c) => c.startsWith("drawImage"))).toEqual([]);
    expect(deps.resolveSprites).toHaveBeenCalledTimes(1);
    expect(deps.onAssetError).toHaveBeenCalledTimes(1);
    expect(deps.onAssetError).toHaveBeenCalledWith(
      expect.stringContaining("10,1"),
    );
  });

  it("draws a glyph of a lifebar font, decoded once by font, bank and character", () => {
    const { ctx, calls } = recordingContext();
    const deps = makeDeps();
    const painter = createListPainter(deps);
    const frame = list([
      [2, 1, 0, 65, 3, 4, 6, 9],
      [2, 1, 0, 65, 20, 4, 6, 9],
    ]);
    painter.paint(ctx, frame, 1);
    expect(calls.filter((c) => c.startsWith("drawImage"))).toEqual([
      "drawImage(img,3,4,6,9)",
      "drawImage(img,20,4,6,9)",
    ]);
    expect(deps.glyph).toHaveBeenCalledTimes(1);
    expect(deps.glyph).toHaveBeenCalledWith(1, 0, 65);
  });

  it("draws a face by its portrait and a built-in text from the list's texts", () => {
    const { ctx, calls } = recordingContext();
    const deps = makeDeps();
    createListPainter(deps).paint(
      ctx,
      list(
        [
          [1, 0, 8, 9, 30, 40, 0],
          [3, 1, 12, 14],
        ],
        ["a", "Player 1"],
      ),
      2,
    );
    expect(calls.slice(1)).toEqual([
      "drawImage(img,8,9,30,40)",
      "fillText(Player 1,12,14)",
    ]);
    expect(deps.face).toHaveBeenCalledWith(0);
  });

  it("forgets what it decoded when told the sheet changed", () => {
    const { ctx } = recordingContext();
    const deps = makeDeps();
    const painter = createListPainter(deps);
    const frame = list([[0, 10, 1, 0, 0, 5, 5, 0]]);
    painter.paint(ctx, frame, 1);
    painter.reset();
    painter.paint(ctx, frame, 1);
    expect(deps.resolveSprites).toHaveBeenCalledTimes(2);
  });

  it("decodes the sprites of several lists in one call ahead of painting, so painting them asks for nothing", () => {
    const { ctx } = recordingContext();
    const deps = makeDeps();
    const painter = createListPainter(deps);
    painter.preload([
      list([[0, 10, 1, 0, 0, 5, 5, 0]]),
      list([
        [0, 11, 0, 0, 0, 5, 5, 0],
        [0, 10, 1, 0, 0, 5, 5, 0],
      ]),
    ]);
    expect(deps.resolveSprites).toHaveBeenCalledTimes(1);
    expect(deps.resolveSprites).toHaveBeenCalledWith([
      [10, 1],
      [11, 0],
    ]);

    painter.paint(ctx, list([[0, 11, 0, 0, 0, 5, 5, 0]]), 1);
    expect(deps.resolveSprites).toHaveBeenCalledTimes(1);
  });

  it("decodes the glyphs of the lists it preloads, each once", () => {
    const deps = makeDeps();
    const painter = createListPainter(deps);
    painter.preload([
      list([[2, 1, 0, 65, 3, 4, 6, 9]]),
      list([
        [2, 1, 0, 65, 9, 4, 6, 9],
        [2, 1, 0, 66, 15, 4, 6, 9],
      ]),
    ]);
    expect(deps.glyph).toHaveBeenCalledTimes(2);
    expect(deps.glyph).toHaveBeenCalledWith(1, 0, 65);
    expect(deps.glyph).toHaveBeenCalledWith(1, 0, 66);
  });
});
