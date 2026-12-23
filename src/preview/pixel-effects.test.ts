import { describe, expect, it } from "vitest";
import { type Tint, greyOf, tintPixels } from "./pixel-effects.ts";

const neutral: Tint = {
  hue: 0,
  invert: false,
  gray: 0,
  add: [0, 0, 0],
  mul: [1, 1, 1],
};

function pixel(r: number, g: number, b: number, a = 255): Uint8ClampedArray {
  return new Uint8ClampedArray([r, g, b, a]);
}

describe("tintPixels", () => {
  it("leaves the colours of a neutral tint as they are", () => {
    const p = pixel(200, 100, 50);
    tintPixels(p, neutral);
    expect(Array.from(p)).toEqual([200, 100, 50, 255]);
  });

  it("turns a third of the colour wheel, which takes pure red to pure green", () => {
    const p = pixel(255, 0, 0);
    tintPixels(p, { ...neutral, hue: 1 / 3 });
    expect(Array.from(p)).toEqual([0, 255, 0, 255]);
  });

  it("inverts the colours and keeps the alpha", () => {
    const p = pixel(200, 100, 0, 128);
    tintPixels(p, { ...neutral, invert: true });
    expect(Array.from(p)).toEqual([55, 155, 255, 128]);
  });

  it("takes the colours to their mean at a gray of 1 and half way at 0.5", () => {
    const full = pixel(255, 0, 0);
    tintPixels(full, { ...neutral, gray: 1 });
    expect(Array.from(full)).toEqual([85, 85, 85, 255]);
    const half = pixel(255, 0, 0);
    tintPixels(half, { ...neutral, gray: 0.5 });
    expect(Array.from(half)).toEqual([170, 42, 42, 255]);
  });

  it("adds, then multiplies, and cuts to the range", () => {
    const p = pixel(100, 200, 10);
    tintPixels(p, { ...neutral, add: [0.2, 0, 0], mul: [0.5, 2, 1] });
    // (100/255 + 0.2) * 0.5 = 0.296, 75.5 bytes, rounded to the even 76 ; 200/255 * 2 = cut to 1 ; 10/255 = 0.039
    expect(Array.from(p)).toEqual([76, 255, 10, 255]);
  });
});

describe("greyOf", () => {
  it("is the tint with its add and multiply averaged and the colour taken to grey", () => {
    expect(
      greyOf({ ...neutral, hue: 0.3, add: [0.3, 0, 0], mul: [1, 0.5, 0] }),
    ).toEqual({
      hue: 0,
      invert: false,
      gray: 1,
      add: [0.1, 0.1, 0.1],
      mul: [0.5, 0.5, 0.5],
    });
  });
});
