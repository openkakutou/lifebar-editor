// Copied from lifebar-viewer-web v0.14.0 (src/preview/list-painter.ts), see .vibe/decisions/015.
// Paints the draw list of the lifebar library on a canvas context, as the
// game's own painter of the same list does (`game/src/rendering/lifebar-painter.ts`):
// the list only places things; the pixels of a sprite, a glyph or a face are
// asked for the first time an op needs them, baked into an image and kept. An
// asset that cannot be had is reported once, drawn as nothing and never asked
// for again. Sprites and glyphs belong to a lifebar: `reset` drops them.
//
// The effects of the library's decision 007 are painted with what a canvas 2D
// has: a slant is one transform, a turn another one around it, a tint a recoloured copy of the image (kept
// in a bounded cache, since an effect with a sine is a new one at each tick),
// an add the `lighter` operation (with a black copy for the darkening pass),
// and a subtract inverts the backdrop, adds and inverts again.
import type { SpritePixelResult } from "../wasm/lifebar-bridge.ts";
import {
  type DrawList,
  type DrawOp,
  OP,
  type Turn,
  turnOf,
  turnedBox,
} from "./draw-list.ts";
import { type Tint, greyOf } from "./pixel-effects.ts";

/** The built-in font's cell is 6 x 7 view pixels (the library's `BuiltInGlyphWidth`). */
const BUILT_IN_FONT = "7px monospace";

/** Recoloured copies kept at most (the oldest used goes first), and their pixels in bytes. */
const MAX_TINTED = 256;
const MAX_TINTED_BYTES = 64 * 1024 * 1024;

/** Where a sprite or glyph lands: its box in view pixels, its mirror, the shift of its top and bottom edges, and the transform that turns it. */
export interface Quad {
  x: number;
  y: number;
  w: number;
  h: number;
  flip: number;
  top: number;
  bottom: number;
  /** Moves the upright, slanted box where it is drawn; `null` for a sprite that is not turned. */
  turn: Turn | null;
  /** The size of the image, in its own pixels. */
  iw: number;
  ih: number;
}

export interface ListPainterDeps {
  /** The pixels of `[group, image]` sprites of the lifebar's sheet, in order. */
  resolveSprites(
    requests: readonly (readonly [number, number])[],
  ): SpritePixelResult[];
  glyph(font: number, bank: number, codepoint: number): SpritePixelResult;
  /** The portrait's image (a stand-in), or null when there is none. */
  face(portrait: number): CanvasImageSource | null;
  /** Turns decoded RGBA pixels into something a context draws; null when it cannot. */
  bake(
    pixels: Uint8Array,
    width: number,
    height: number,
  ): CanvasImageSource | null;
  /** A recoloured copy of an image of `width` x `height` pixels; null when it cannot. */
  tint(
    image: CanvasImageSource,
    width: number,
    height: number,
    tint: Tint,
  ): CanvasImageSource | null;
  /** Told once about each sprite or glyph that could not be had. */
  onAssetError(message: string): void;
}

export interface ListPainter {
  /** Paints `list` over what the context shows, the 320 x 240 view scaled by `scale`. */
  paint(ctx: CanvasRenderingContext2D, list: DrawList, scale: number): void;
  /**
   * Decodes, in one call, the sprites of several lists before they are
   * painted: decoding a sprite sends the whole sheet to the library each time,
   * so what an animation is going to show is asked for together.
   */
  preload(lists: readonly DrawList[]): void;
  /** Forgets every sprite, glyph and recoloured copy: the lifebar changed. */
  reset(): void;
}

/** An image with its size in its own pixels. */
interface Baked {
  image: CanvasImageSource;
  width: number;
  height: number;
}

/** An image of a cache; null once the asset failed (reported, not retried). */
type Cache = Map<number, Baked | null>;

interface Blend {
  type: number;
  src: number;
  dst: number;
}

// Numeric keys keep the per-frame lookups free of string building.
function spriteKey(group: number, image: number): number {
  return group * 65536 + image;
}

function glyphKey(font: number, bank: number, codepoint: number): number {
  return (font * 256 + bank) * 2097152 + codepoint;
}

const BLACK: Tint = {
  hue: 0,
  invert: false,
  gray: 0,
  add: [0, 0, 0],
  mul: [0, 0, 0],
};

function tintOf(op: readonly number[]): Tint {
  return {
    hue: op[1],
    invert: op[2] === 1,
    gray: op[3],
    add: [op[4], op[5], op[6]],
    mul: [op[7], op[8], op[9]],
  };
}

/** A tint as a cache key: the numbers to a thousandth, which no eye tells apart. */
function tintKey(t: Tint): string {
  const nums = [t.hue, t.gray, ...t.add, ...t.mul].map((n) =>
    (Math.round(n * 1000) / 1000).toString(),
  );
  return `${t.invert ? 1 : 0},${nums.join(",")}`;
}

/** Puts an image in its quad: plain, mirrored, slanted or turned. */
export function placeImage(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  q: Quad,
): void {
  if (q.turn !== null) {
    ctx.save();
    ctx.transform(...q.turn);
    placeImage(ctx, image, { ...q, turn: null });
    ctx.restore();
    return;
  }
  if (q.top === 0 && q.bottom === 0) {
    if (q.flip === 0) {
      ctx.drawImage(image, q.x, q.y, q.w, q.h);
      return;
    }
    ctx.save();
    ctx.translate(q.x + q.w, q.y);
    ctx.scale(-1, 1);
    ctx.drawImage(image, 0, 0, q.w, q.h);
    ctx.restore();
    return;
  }
  ctx.save();
  const slope = (q.bottom - q.top) / q.ih;
  if (q.flip === 0) {
    ctx.transform(q.w / q.iw, 0, slope, q.h / q.ih, q.x + q.top, q.y);
  } else {
    ctx.transform(-q.w / q.iw, 0, slope, q.h / q.ih, q.x + q.top + q.w, q.y);
  }
  ctx.drawImage(image, 0, 0);
  ctx.restore();
}

function drawImage(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource | null | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  flip: number,
): void {
  if (image === null || image === undefined) return;
  placeImage(ctx, image, {
    x,
    y,
    w,
    h,
    flip,
    top: 0,
    bottom: 0,
    turn: null,
    iw: 1,
    ih: 1,
  });
}

export function createListPainter(deps: ListPainterDeps): ListPainter {
  const sprites: Cache = new Map();
  const glyphs: Cache = new Map();
  const faces: Map<number, CanvasImageSource | null> = new Map();
  /** Recoloured copies, oldest used first. */
  const tinted = new Map<string, { image: CanvasImageSource; bytes: number }>();
  let tintedBytes = 0;

  function store(
    cache: Cache,
    key: number,
    what: string,
    result: SpritePixelResult,
  ): void {
    if (!result.ok) {
      cache.set(key, null);
      deps.onAssetError(`Could not load the ${what}: ${result.error}`);
      return;
    }
    const image = deps.bake(result.pixels, result.width, result.height);
    if (image === null) {
      cache.set(key, null);
      deps.onAssetError(`Could not draw the ${what}`);
      return;
    }
    cache.set(key, { image, width: result.width, height: result.height });
  }

  /** Decodes, in one call, the sprites of the lists that are not cached or tried yet. */
  function loadSprites(lists: readonly DrawList[]): void {
    const missing: [number, number][] = [];
    for (const list of lists) {
      for (const op of list.ops) {
        if (op[0] !== OP.SPRITE && op[0] !== OP.SHIFT) continue;
        const key = spriteKey(op[1], op[2]);
        if (sprites.has(key)) continue;
        sprites.set(key, null);
        missing.push([op[1], op[2]]);
      }
    }
    if (missing.length === 0) return;
    const results = deps.resolveSprites(missing);
    missing.forEach(([group, image], index) => {
      const result = results[index] ?? {
        ok: false as const,
        error: "no answer",
      };
      store(
        sprites,
        spriteKey(group, image),
        `sprite ${group},${image}`,
        result,
      );
    });
  }

  function glyphImage(
    font: number,
    bank: number,
    codepoint: number,
  ): Baked | null {
    const key = glyphKey(font, bank, codepoint);
    if (!glyphs.has(key)) {
      store(
        glyphs,
        key,
        `glyph ${codepoint} of font ${font}`,
        deps.glyph(font, bank, codepoint),
      );
    }
    return glyphs.get(key) ?? null;
  }

  function faceImage(portrait: number): CanvasImageSource | null {
    if (!faces.has(portrait)) faces.set(portrait, deps.face(portrait));
    return faces.get(portrait) ?? null;
  }

  /** The recoloured copy of an image, made once and kept while it is among the latest used. */
  function recoloured(id: string, baked: Baked, tint: Tint): CanvasImageSource {
    const key = `${id}|${tintKey(tint)}`;
    const known = tinted.get(key);
    if (known !== undefined) {
      tinted.delete(key);
      tinted.set(key, known);
      return known.image;
    }
    const image = deps.tint(baked.image, baked.width, baked.height, tint);
    if (image === null) return baked.image;
    const bytes = baked.width * baked.height * 4;
    tinted.set(key, { image, bytes });
    tintedBytes += bytes;
    for (const [oldest, entry] of tinted) {
      if (tinted.size <= MAX_TINTED && tintedBytes <= MAX_TINTED_BYTES) break;
      if (oldest === key) break;
      tinted.delete(oldest);
      tintedBytes -= entry.bytes;
    }
    return image;
  }

  /** One pass of an image over the canvas, with a composite operation and an alpha. */
  function pass(
    ctx: CanvasRenderingContext2D,
    image: CanvasImageSource,
    q: Quad,
    composite: GlobalCompositeOperation,
    alpha: number,
  ): void {
    ctx.globalCompositeOperation = composite;
    ctx.globalAlpha = alpha;
    placeImage(ctx, image, q);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }

  /** Inverts the colours of the canvas under a quad's box, inside the clip in force. */
  function invertBox(
    ctx: CanvasRenderingContext2D,
    q: Quad,
    scale: number,
  ): void {
    const slantLeft = Math.min(q.top, q.bottom, 0);
    const slantRight = Math.max(q.top, q.bottom, 0);
    let box = {
      x: q.x + slantLeft,
      y: q.y,
      w: q.w + slantRight - slantLeft,
      h: q.h,
    };
    if (q.turn !== null) box = turnedBox(box, q.turn);
    const left = Math.floor(box.x * scale);
    const right = Math.ceil((box.x + box.w) * scale);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "difference";
    ctx.fillStyle = "#fff";
    ctx.fillRect(
      left,
      Math.floor(box.y * scale),
      right - left,
      Math.ceil(box.h * scale) + 1,
    );
    ctx.restore();
  }

  /**
   * Takes `alpha` of the image's colours off the backdrop, which a canvas has
   * no operation for: `b - c` is `1 - ((1 - b) + c)`, so the box is inverted
   * (`difference` with white), the image is added (`lighter`, which cuts at
   * the top, as the subtraction cuts at the bottom) and the box is inverted
   * again. Where the image does not cover, the two inversions cancel.
   */
  function subtractPass(
    ctx: CanvasRenderingContext2D,
    image: CanvasImageSource,
    q: Quad,
    scale: number,
    alpha: number,
  ): void {
    invertBox(ctx, q, scale);
    pass(ctx, image, q, "lighter", alpha);
    invertBox(ctx, q, scale);
  }

  /** Draws a sprite or glyph through the tint and the blend in force (decision 007's table). */
  function drawEffect(
    ctx: CanvasRenderingContext2D,
    id: string,
    baked: Baked,
    q: Quad,
    tint: Tint | null,
    blend: Blend | null,
    scale: number,
  ): void {
    const colours = (t: Tint | null): CanvasImageSource =>
      t === null ? baked.image : recoloured(id, baked, t);
    const type = blend === null ? 0 : blend.type;
    if (blend === null || type === 0) {
      // No blend, or one with no type: the plain draw (its destination share is 0).
      if (blend !== null && blend.src === 0 && blend.dst === 255) return;
      placeImage(ctx, colours(tint), q);
      return;
    }
    const s = blend.src / 255;
    const d = blend.dst / 255;
    if (type === 1) {
      if (s === 0 && d === 1) return;
      if (s === 1 && d === 0) {
        placeImage(ctx, colours(tint), q);
        return;
      }
      if (s === 1 && d === 1) {
        pass(ctx, colours(tint), q, "lighter", 1);
        return;
      }
      if (d < 1)
        pass(ctx, recoloured(id, baked, BLACK), q, "source-over", 1 - d);
      if (s > 0) pass(ctx, colours(tint), q, "lighter", s);
      return;
    }
    if (type === 2) {
      if (s === 0 && d === 1) return;
      if (d < 1)
        pass(ctx, recoloured(id, baked, BLACK), q, "source-over", 1 - d);
      if (s > 0) subtractPass(ctx, colours(tint), q, scale, s);
      return;
    }
    // type 3: subtract the sprite in grey by the destination share, then add it.
    if (d > 0) {
      const grey = greyOf(tint ?? { ...BLACK, mul: [1, 1, 1] });
      subtractPass(ctx, recoloured(id, baked, grey), q, scale, d);
    }
    if (s > 0) pass(ctx, colours(tint), q, "lighter", s);
  }

  function drawOps(
    ctx: CanvasRenderingContext2D,
    list: DrawList,
    scale: number,
  ): void {
    let clipped = false;
    let tint: Tint | null = null;
    let blend: Blend | null = null;

    function drawBaked(
      baked: Baked | null | undefined,
      id: string,
      op: DrawOp,
      at: number,
      flip: number,
      turn: Turn | null,
    ): void {
      if (baked === null || baked === undefined) return;
      const q: Quad = {
        x: op[at],
        y: op[at + 1],
        w: op[at + 2],
        h: op[at + 3],
        flip,
        top: op[8] ?? 0,
        bottom: op[9] ?? 0,
        turn,
        iw: baked.width,
        ih: baked.height,
      };
      if (tint === null && blend === null) {
        placeImage(ctx, baked.image, q);
        return;
      }
      drawEffect(ctx, id, baked, q, tint, blend, scale);
    }

    for (const op of list.ops) {
      switch (op[0]) {
        case OP.SPRITE:
        case OP.SHIFT:
          drawBaked(
            sprites.get(spriteKey(op[1], op[2])),
            `s${op[1]},${op[2]}`,
            op,
            3,
            op[7],
            turnOf(op),
          );
          break;
        case OP.FACE:
          drawImage(ctx, faceImage(op[1]), op[2], op[3], op[4], op[5], op[6]);
          break;
        case OP.GLYPH:
          drawBaked(
            glyphImage(op[1], op[2], op[3]),
            `g${op[1]},${op[2]},${op[3]}`,
            op,
            4,
            0,
            null,
          );
          break;
        case OP.TEXT:
          ctx.fillText(list.texts[op[1]], op[2], op[3]);
          break;
        case OP.CLIP:
          if (clipped) ctx.restore();
          ctx.save();
          ctx.beginPath();
          ctx.rect(op[1], op[2], op[3], op[4]);
          ctx.clip();
          clipped = true;
          break;
        case OP.NO_CLIP:
          if (clipped) ctx.restore();
          clipped = false;
          break;
        case OP.TINT:
          tint = tintOf(op);
          break;
        case OP.NO_TINT:
          tint = null;
          break;
        case OP.BLEND:
          blend = { type: op[1], src: op[2], dst: op[3] };
          break;
        case OP.NO_BLEND:
          blend = null;
          break;
        case OP.FILL:
          ctx.fillStyle = `rgba(${op[5]}, ${op[6]}, ${op[7]}, ${op[8] / 255})`;
          ctx.fillRect(op[1], op[2], op[3], op[4]);
          break;
        default:
          // A code a later version of the library adds: skipped (decision 006).
          break;
      }
    }
    if (clipped) ctx.restore();
  }

  return {
    paint(ctx, list, scale) {
      loadSprites([list]);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.font = BUILT_IN_FONT;
      ctx.fillStyle = "#fff";
      ctx.textBaseline = "top";
      drawOps(ctx, list, scale);
    },
    preload(lists) {
      loadSprites(lists);
      for (const list of lists) {
        for (const op of list.ops) {
          if (op[0] === OP.GLYPH) glyphImage(op[1], op[2], op[3]);
        }
      }
    },
    reset() {
      sprites.clear();
      glyphs.clear();
      faces.clear();
      tinted.clear();
      tintedBytes = 0;
    },
  };
}
