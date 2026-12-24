import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DrawList } from "./draw-list.ts";
import {
  type LifebarPreviewDeps,
  createLifebarPreview,
} from "./lifebar-preview.ts";
import { defaultMatchControls } from "./match-state.ts";

const noFeatures = {
  guard: false,
  stun: false,
  redLife: false,
  action: true,
};

function setup(options: { lists?: string[]; composeError?: boolean } = {}) {
  const stage = document.createElement("div");
  let time = 0;
  let pending: (() => void) | null = null;
  const lists = options.lists ?? ['{"ops":[[0,1,0,10,10,20,8,0]],"texts":[]}'];
  let composed = 0;
  const compose = vi.fn((_view: number, _state: string, _tick: number) => {
    if (options.composeError)
      return { ok: false as const, error: "no such view" };
    const list = lists[Math.min(composed, lists.length - 1)];
    composed += 1;
    return { ok: true as const, list };
  });
  const painted: DrawList[] = [];
  const scales: number[] = [];
  const painter = {
    paint: vi.fn((_ctx: unknown, list: DrawList, scale: number) => {
      painted.push(list);
      scales.push(scale);
    }),
    reset: vi.fn(),
    preload: vi.fn(),
  };
  const ctx = {
    createLinearGradient: () => ({ addColorStop: vi.fn() }),
    fillRect: vi.fn(),
    setTransform: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    strokeRect: vi.fn(),
    setLineDash: vi.fn(),
    lineWidth: 0,
    strokeStyle: "",
  } as unknown as CanvasRenderingContext2D;
  const deps: LifebarPreviewDeps = {
    compose,
    createPainter: () => painter,
    getContext2d: () => ctx,
    now: () => time,
    requestFrame: (callback) => {
      pending = callback;
      return 1;
    },
    cancelFrame: () => {
      pending = null;
    },
    observe: () => () => {},
  };
  const controls = defaultMatchControls();
  const onOutline = vi.fn();
  const onProblem = vi.fn();
  const onBlank = vi.fn();
  const preview = createLifebarPreview(
    {
      stage,
      view: 7,
      sheet: new Uint8Array(4),
      controls,
      features: noFeatures,
      faceSize: 28,
      onOutline,
      onProblem,
      onBlank,
    },
    deps,
  );
  // What opening the preview composed ahead is kept apart from what the tests ask.
  const warm = {
    composed: compose.mock.calls.map((c) => ({ state: c[1], tick: c[2] })),
    preloaded: painter.preload.mock.calls.map((c) => c[0]),
  };
  compose.mockClear();
  painter.preload.mockClear();
  composed = 0;
  return {
    warm,
    stage,
    controls,
    preview,
    compose,
    painter,
    painted,
    ctx,
    onOutline,
    onProblem,
    onBlank,
    runFrame(ms = 0) {
      time += ms;
      const callback = pending;
      pending = null;
      callback?.();
    },
    isScheduled: () => pending !== null,
  };
}

let h: ReturnType<typeof setup>;

beforeEach(() => {
  h = setup();
});

describe("createLifebarPreview", () => {
  it("puts a canvas in the stage and draws the first frame once the page has woken it", () => {
    expect(h.stage.querySelector("canvas")).not.toBeNull();
    h.preview.wake();
    h.runFrame();
    expect(h.compose).toHaveBeenCalledTimes(1);
    expect(h.compose.mock.calls[0][0]).toBe(7);
    const state = JSON.parse(h.compose.mock.calls[0][1]);
    expect(state.sides).toHaveLength(2);
    expect(state.faces[0].size).toEqual([28, 28]);
    expect(h.painted).toHaveLength(1);
    expect(h.painted[0].ops).toEqual([[0, 1, 0, 10, 10, 20, 8, 0]]);
    // The ground is painted first, so what a lifebar blends with is opaque.
    expect(h.ctx.fillRect).toHaveBeenCalled();
  });

  it("composes at the clock's tick and paints only when the picture changed", () => {
    h = setup({
      lists: [
        '{"ops":[[0,1,0,0,0,5,5,0]],"texts":[]}',
        '{"ops":[[0,1,0,0,0,5,5,0]],"texts":[]}',
        '{"ops":[[0,1,0,9,0,5,5,0]],"texts":[]}',
      ],
    });
    h.preview.wake();
    h.runFrame(0);
    h.runFrame(50);
    h.runFrame(50);
    expect(h.compose.mock.calls.map((c) => c[2])).toEqual([0, 3, 6]);
    expect(h.painted).toHaveLength(2);
  });

  it("stops asking for frames once the picture rests, and draws again when woken", () => {
    h.preview.wake();
    h.runFrame(0);
    h.runFrame(4000);
    expect(h.isScheduled()).toBe(false);
    const composed = h.compose.mock.calls.length;
    h.preview.wake();
    expect(h.isScheduled()).toBe(true);
    h.runFrame(10);
    expect(h.compose.mock.calls.length).toBe(composed + 1);
  });

  it("does not draw while hidden", () => {
    h.preview.setVisible(false);
    h.preview.wake();
    expect(h.isScheduled()).toBe(false);
    h.preview.setVisible(true);
    expect(h.isScheduled()).toBe(true);
  });

  it("tells where the outlined element is really drawn, and clears it", () => {
    h.preview.setOutline({ sprites: new Set(["1,0"]), side: null });
    h.runFrame();
    expect(h.onOutline).toHaveBeenLastCalledWith({ x: 10, y: 10, w: 20, h: 8 });
    expect(h.ctx.strokeRect).toHaveBeenCalled();

    h.preview.setOutline({ sprites: new Set(["9,9"]), side: null });
    h.runFrame();
    expect(h.onOutline).toHaveBeenLastCalledWith(null);

    h.preview.setOutline(null);
    h.runFrame();
    expect(h.onOutline).toHaveBeenLastCalledWith(null);
  });

  it("outlines an element by the owners of the list, glyphs of a text-only element included, whatever sprites it names", () => {
    h = setup({
      lists: [
        '{"ops":[[0,1,0,10,10,20,8,0],[2,3,0,65,40,60,6,9]],"texts":[],"owners":[["lifebar",0,0,1],["combo",0,1,2]]}',
      ],
    });

    h.preview.setOutline({
      sprites: new Set(),
      side: 0,
      owner: { section: "combo", side: 0, narrow: false },
    });
    h.runFrame();

    expect(h.onOutline).toHaveBeenLastCalledWith({ x: 40, y: 60, w: 6, h: 9 });
  });

  it("falls back to the sprites it names when the list has no owners", () => {
    h.preview.setOutline({
      sprites: new Set(["1,0"]),
      side: null,
      owner: { section: "lifebar", side: 0, narrow: false },
    });
    h.runFrame();

    expect(h.onOutline).toHaveBeenLastCalledWith({ x: 10, y: 10, w: 20, h: 8 });
  });

  it("says when the list draws no sprite or glyph of the lifebar, a face or a built-in text at most, and when it draws again", () => {
    h = setup({
      lists: [
        '{"ops":[[4,0,0,320,240],[1,0,0,0,28,28,0],[3,0,10,10],[5]],"texts":["3 hits"]}',
        '{"ops":[[0,1,0,0,0,5,5,0]],"texts":[]}',
      ],
    });
    h.preview.wake();
    h.runFrame(0);
    expect(h.onBlank).toHaveBeenLastCalledWith(true);
    h.runFrame(50);
    expect(h.onBlank).toHaveBeenLastCalledWith(false);
    expect(h.onBlank).toHaveBeenCalledTimes(2);
  });

  it("tells where the element is drawn even while hidden, from the last picture it composed", () => {
    h.preview.wake();
    h.runFrame();
    h.preview.setVisible(false);
    h.preview.setOutline({ sprites: new Set(["1,0"]), side: null });
    expect(h.onOutline).toHaveBeenLastCalledWith({ x: 10, y: 10, w: 20, h: 8 });
  });

  it("decodes what the lifebar shows by itself before the first frame, so a looping animation does not stop at each new sprite", () => {
    const ticks = h.warm.composed.map((c) => c.tick);
    expect(ticks.length).toBeGreaterThan(50);
    expect(ticks[0]).toBe(0);
    expect(ticks.every((t, i) => i === 0 || t > ticks[i - 1])).toBe(true);
    expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(300);
    for (const c of h.warm.composed) {
      expect(
        JSON.parse(c.state).calls.every((x: { call: number }) => x.call === 0),
      ).toBe(true);
    }
    expect(h.warm.preloaded).toHaveLength(1);
    expect(h.warm.preloaded[0]).toHaveLength(ticks.length);
    expect(h.painted).toHaveLength(0);
  });

  it("composes a call's frames ahead at the same tick and hands them to the painter in one go", () => {
    h.preview.wake();
    h.runFrame(100);
    h.compose.mockClear();
    h.preview.prepareCall("ko");
    const ticks = new Set(h.compose.mock.calls.map((c) => c[2]));
    expect(ticks.size).toBe(1);
    const elapsed = h.compose.mock.calls.map(
      (c) => JSON.parse(c[1]).calls[2].elapsed,
    );
    expect(elapsed[0]).toBe(0);
    expect(elapsed[elapsed.length - 1]).toBeGreaterThanOrEqual(240);
    // Every tick, since a frame that lasts one tick is a sprite decoded in mid-play otherwise.
    expect(elapsed.map((e: number, i: number) => e - i)).toEqual(
      elapsed.map(() => 0),
    );
    expect(h.painter.preload).toHaveBeenCalledTimes(1);
    expect(h.painter.preload.mock.calls[0][0]).toHaveLength(elapsed.length);
  });

  it("prepares a call only once while nothing it shows changes", () => {
    h.preview.wake();
    h.runFrame(100);
    h.preview.prepareCall("ko");
    h.compose.mockClear();
    h.preview.prepareCall("ko");
    expect(h.compose).not.toHaveBeenCalled();
    h.preview.prepareCall("fight");
    expect(h.compose).toHaveBeenCalled();
  });

  it("prepares a round call again for another round, which shows another number", () => {
    h.preview.wake();
    h.runFrame(100);
    h.preview.prepareCall("round");
    h.compose.mockClear();
    h.preview.prepareCall("round");
    expect(h.compose).not.toHaveBeenCalled();
    h.controls.round = 3;
    h.preview.prepareCall("round");
    expect(h.compose).toHaveBeenCalled();
  });

  it("starts its clock at the tick it is given, so the messages and the call of the preview it replaces go on", () => {
    const stage = document.createElement("div");
    const compose = vi.fn(() => ({
      ok: true as const,
      list: '{"ops":[],"texts":[]}',
    }));
    const preview = createLifebarPreview(
      {
        stage,
        view: 1,
        sheet: null,
        controls: defaultMatchControls(),
        features: noFeatures,
        faceSize: 28,
        startTick: 450,
      },
      {
        compose,
        createPainter: () => ({
          paint: vi.fn(),
          reset: vi.fn(),
          preload: vi.fn(),
        }),
        getContext2d: () => null,
        now: () => 5000,
        requestFrame: () => 1,
        cancelFrame: () => {},
        observe: () => () => {},
      },
    );

    expect(preview.currentTick()).toBe(450);
  });

  it("prepares a message on its side, composing it sliding at several ticks so its sprite is decoded before it is sent", () => {
    h.preview.wake();
    h.runFrame(100);
    h.compose.mockClear();

    h.preview.prepareMessage(1, "danger");

    const states = h.compose.mock.calls.map((c) => JSON.parse(c[1]));
    expect(states.length).toBeGreaterThan(1);
    for (const state of states) {
      expect(state.messages[0]).toEqual([]);
      expect(state.messages[1]).toHaveLength(1);
      expect(state.messages[1][0].sprite).toEqual([405, 0]);
    }
    const starts = states.map((state) => state.messages[1][0].start);
    expect(new Set(starts).size).toBe(starts.length);
    expect(h.painter.preload).toHaveBeenCalledTimes(1);
    expect(h.painter.preload.mock.calls[0][0]).toHaveLength(states.length);
  });

  it("prepares a message only once for a side, and again for another side or message", () => {
    h.preview.wake();
    h.runFrame(100);
    h.preview.prepareMessage(0, "danger");
    h.compose.mockClear();

    h.preview.prepareMessage(0, "danger");
    expect(h.compose).not.toHaveBeenCalled();
    h.preview.prepareMessage(1, "danger");
    expect(h.compose).toHaveBeenCalled();
    h.compose.mockClear();
    h.preview.prepareMessage(0, "dizzy");
    expect(h.compose).toHaveBeenCalled();
  });

  it("reports a view that cannot be composed and keeps the last picture", () => {
    h = setup({ composeError: true });
    h.preview.wake();
    h.runFrame();
    expect(h.onProblem).toHaveBeenCalledWith("no such view");
    expect(h.painted).toHaveLength(0);
  });

  it("forgets the decoded sprites when told the lifebar changed, and stops on destroy", () => {
    h.preview.reset();
    expect(h.painter.reset).toHaveBeenCalled();
    h.preview.wake();
    h.preview.destroy();
    expect(h.isScheduled()).toBe(false);
    expect(h.stage.querySelector("canvas")).toBeNull();
    expect(h.painter.reset).toHaveBeenCalledTimes(2);
  });
});
