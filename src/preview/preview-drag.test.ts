import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type DragHost,
  type DragSession,
  attachPreviewDrag,
} from "./preview-drag.ts";

function pointer(
  type: string,
  x: number,
  y: number,
  init: MouseEventInit = {},
): MouseEvent {
  return new MouseEvent(type, {
    clientX: x,
    clientY: y,
    button: 0,
    bubbles: true,
    cancelable: true,
    ...init,
  });
}

function setup(
  options: {
    index?: number | null;
    refuse?: boolean;
    localWidth?: number;
  } = {},
) {
  const stage = document.createElement("div");
  const canvas = document.createElement("canvas");
  stage.appendChild(canvas);
  document.body.appendChild(stage);
  // 640 px wide on the page, a lifebar of 320 units: two pixels per unit.
  canvas.getBoundingClientRect = () =>
    ({ left: 100, top: 50, width: 640, height: 480 }) as DOMRect;
  const calls: string[] = [];
  const session: DragSession = {
    move: (dx, dy) => calls.push(`move ${dx},${dy}`),
    commit: () => calls.push("commit"),
    cancel: () => calls.push("cancel"),
  };
  const begun: number[] = [];
  const host: DragHost = {
    elementAt: () => (options.index === undefined ? 3 : options.index),
    begin: (index) => {
      begun.push(index);
      if (options.refuse === true) return null;
      return session;
    },
    localWidth: () => options.localWidth ?? 320,
  };
  const detach = attachPreviewDrag(stage, host);
  return { stage, canvas, calls, begun, detach };
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("attachPreviewDrag", () => {
  it("moves the element by the whole units of the pointer's movement, live, and commits on release", () => {
    const { canvas, calls, begun } = setup();

    canvas.dispatchEvent(pointer("pointerdown", 200, 100));
    window.dispatchEvent(pointer("pointermove", 220, 100));
    window.dispatchEvent(pointer("pointermove", 230, 110));
    window.dispatchEvent(pointer("pointerup", 230, 110));

    expect(begun).toEqual([3]);
    expect(calls).toEqual(["move 10,0", "move 15,5", "commit"]);
  });

  it("does not start for a movement of a few pixels, which is a click", () => {
    const { canvas, calls, begun } = setup();

    canvas.dispatchEvent(pointer("pointerdown", 200, 100));
    window.dispatchEvent(pointer("pointermove", 202, 101));
    window.dispatchEvent(pointer("pointerup", 202, 101));

    expect(begun).toEqual([]);
    expect(calls).toEqual([]);
  });

  it("measures from where the pointer went down, so a long drag does not drift", () => {
    const { canvas, calls } = setup();

    canvas.dispatchEvent(pointer("pointerdown", 200, 100));
    window.dispatchEvent(pointer("pointermove", 205, 100));
    window.dispatchEvent(pointer("pointermove", 211, 100));
    window.dispatchEvent(pointer("pointermove", 201, 100));

    expect(calls).toEqual(["move 3,0", "move 6,0", "move 1,0"]);
  });

  it("keeps measuring in the canvas's width when the canvas is replaced by a new picture mid-drag", () => {
    const { canvas, calls } = setup();

    canvas.dispatchEvent(pointer("pointerdown", 200, 100));
    window.dispatchEvent(pointer("pointermove", 220, 100));
    // The preview draws each new picture on a new canvas and removes the old one.
    canvas.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 0, height: 0 }) as DOMRect;
    canvas.remove();
    window.dispatchEvent(pointer("pointermove", 240, 100));

    expect(calls).toEqual(["move 10,0", "move 20,0"]);
  });

  it("moves only when the whole units changed", () => {
    const { canvas, calls } = setup();

    canvas.dispatchEvent(pointer("pointerdown", 200, 100));
    window.dispatchEvent(pointer("pointermove", 206, 100));
    window.dispatchEvent(pointer("pointermove", 206, 100));
    window.dispatchEvent(pointer("pointermove", 207, 100));

    expect(calls).toEqual(["move 3,0", "move 4,0"]);
  });

  it("puts everything back on Escape and ignores the pointer until it is released", () => {
    const { canvas, calls } = setup();

    canvas.dispatchEvent(pointer("pointerdown", 200, 100));
    window.dispatchEvent(pointer("pointermove", 220, 100));
    const escapeKey = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(escapeKey);
    window.dispatchEvent(pointer("pointermove", 260, 100));
    window.dispatchEvent(pointer("pointerup", 260, 100));

    expect(calls).toEqual(["move 10,0", "cancel"]);
    expect(escapeKey.defaultPrevented).toBe(true);
  });

  it("leaves Escape alone when nothing is being dragged", () => {
    const { calls } = setup();
    const escapeKey = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });

    window.dispatchEvent(escapeKey);

    expect(calls).toEqual([]);
    expect(escapeKey.defaultPrevented).toBe(false);
  });

  it("cancels when the browser takes the pointer away", () => {
    const { canvas, calls } = setup();

    canvas.dispatchEvent(pointer("pointerdown", 200, 100));
    window.dispatchEvent(pointer("pointermove", 220, 100));
    window.dispatchEvent(pointer("pointercancel", 220, 100));

    expect(calls).toEqual(["move 10,0", "cancel"]);
  });

  it("starts nothing where no element is drawn", () => {
    const { canvas, calls, begun } = setup({ index: null });

    canvas.dispatchEvent(pointer("pointerdown", 200, 100));
    window.dispatchEvent(pointer("pointermove", 250, 100));

    expect(begun).toEqual([]);
    expect(calls).toEqual([]);
  });

  it("starts nothing for an element the host cannot move", () => {
    const { canvas, calls, begun } = setup({ refuse: true });

    canvas.dispatchEvent(pointer("pointerdown", 200, 100));
    window.dispatchEvent(pointer("pointermove", 250, 100));
    window.dispatchEvent(pointer("pointerup", 250, 100));

    expect(begun).toEqual([3]);
    expect(calls).toEqual([]);
  });

  it("ignores a button other than the main one", () => {
    const { canvas, begun } = setup();

    canvas.dispatchEvent(pointer("pointerdown", 200, 100, { button: 2 }));
    window.dispatchEvent(pointer("pointermove", 250, 100));

    expect(begun).toEqual([]);
  });

  it("swallows the click that ends a drag, and only that one", () => {
    const { stage, canvas } = setup();
    const seen = vi.fn();
    stage.addEventListener("click", seen);

    canvas.dispatchEvent(pointer("pointerdown", 200, 100));
    window.dispatchEvent(pointer("pointermove", 250, 100));
    window.dispatchEvent(pointer("pointerup", 250, 100));
    canvas.dispatchEvent(pointer("click", 250, 100));
    canvas.dispatchEvent(pointer("click", 250, 100));

    expect(seen).toHaveBeenCalledTimes(1);
  });

  it("lets a plain click through", () => {
    const { stage, canvas } = setup();
    const seen = vi.fn();
    stage.addEventListener("click", seen);

    canvas.dispatchEvent(pointer("pointerdown", 200, 100));
    window.dispatchEvent(pointer("pointerup", 200, 100));
    canvas.dispatchEvent(pointer("click", 200, 100));

    expect(seen).toHaveBeenCalledTimes(1);
  });

  it("stops listening once detached", () => {
    const { canvas, calls, detach } = setup();
    detach();

    canvas.dispatchEvent(pointer("pointerdown", 200, 100));
    window.dispatchEvent(pointer("pointermove", 250, 100));

    expect(calls).toEqual([]);
  });

  it("starts at four pixels and not before", () => {
    const three = setup();
    three.canvas.dispatchEvent(pointer("pointerdown", 200, 100));
    window.dispatchEvent(pointer("pointermove", 203, 100));
    window.dispatchEvent(pointer("pointerup", 203, 100));
    expect(three.begun).toEqual([]);
    document.body.replaceChildren();

    const four = setup();
    four.canvas.dispatchEvent(pointer("pointerdown", 200, 100));
    window.dispatchEvent(pointer("pointermove", 204, 100));
    window.dispatchEvent(pointer("pointerup", 204, 100));
    expect(four.begun).toEqual([3]);
  });

  it("counts units of the lifebar's own space, on both axes", () => {
    const { canvas, calls } = setup({ localWidth: 640 });

    canvas.dispatchEvent(pointer("pointerdown", 200, 100));
    window.dispatchEvent(pointer("pointermove", 220, 110));

    // 20 and 10 pixels of a 640 px canvas showing 640 units.
    expect(calls).toEqual(["move 20,10"]);
  });

  it("asks the host once for an element it cannot move, however long the pointer goes on", () => {
    const { canvas, begun } = setup({ refuse: true });

    canvas.dispatchEvent(pointer("pointerdown", 200, 100));
    window.dispatchEvent(pointer("pointermove", 230, 100));
    window.dispatchEvent(pointer("pointermove", 260, 100));
    window.dispatchEvent(pointer("pointermove", 290, 100));

    expect(begun).toEqual([3]);
  });

  it("swallows the click after a drag cancelled by Escape too", () => {
    const { stage, canvas } = setup();
    const seen = vi.fn();
    stage.addEventListener("click", seen);

    canvas.dispatchEvent(pointer("pointerdown", 200, 100));
    window.dispatchEvent(pointer("pointermove", 250, 100));
    window.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    window.dispatchEvent(pointer("pointerup", 250, 100));
    canvas.dispatchEvent(pointer("click", 250, 100));

    expect(seen).not.toHaveBeenCalled();
  });

  it("leaves Escape alone once the pointer is released", () => {
    const { canvas } = setup();
    canvas.dispatchEvent(pointer("pointerdown", 200, 100));
    window.dispatchEvent(pointer("pointermove", 250, 100));
    window.dispatchEvent(pointer("pointerup", 250, 100));
    const escapeKey = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });

    window.dispatchEvent(escapeKey);

    expect(escapeKey.defaultPrevented).toBe(false);
  });

  it("leaves no listener on the window once the pointer is released, whatever it did", () => {
    const { canvas, detach } = setup();
    const added = vi.spyOn(window, "addEventListener");
    const removed = vi.spyOn(window, "removeEventListener");

    canvas.dispatchEvent(pointer("pointerdown", 200, 100));
    window.dispatchEvent(pointer("pointermove", 250, 100));
    window.dispatchEvent(pointer("pointerup", 250, 100));

    const key = (call: unknown[]) => `${String(call[0])}/${String(call[2])}`;
    expect(added.mock.calls.map(key).sort()).toEqual(
      removed.mock.calls.map(key).sort(),
    );
    expect(added.mock.calls.length).toBeGreaterThan(0);
    detach();
    vi.restoreAllMocks();
  });
});
