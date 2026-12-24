import { describe, expect, it, vi } from "vitest";
import { canvasFit, createFrameLoop } from "./frame-loop.ts";

/** A clock and a frame scheduler the test drives by hand. */
function harness(
  step: (tick: number) => "changed" | "same",
  startTick?: number,
) {
  let time = 0;
  let pending: (() => void) | null = null;
  const loop = createFrameLoop({
    now: () => time,
    requestFrame: (callback) => {
      pending = callback;
      return 1;
    },
    cancelFrame: () => {
      pending = null;
    },
    step,
    idleTicks: 10,
    startTick,
  });
  return {
    loop,
    isScheduled: () => pending !== null,
    /** Runs the scheduled frame `ms` later. */
    frame(ms: number) {
      time += ms;
      const callback = pending;
      pending = null;
      callback?.();
    },
  };
}

describe("createFrameLoop", () => {
  it("does nothing until something wakes it", () => {
    const step = vi.fn(() => "same" as const);
    const h = harness(step);
    expect(h.isScheduled()).toBe(false);
    expect(step).not.toHaveBeenCalled();
  });

  it("steps at the 60 Hz tick of the clock and goes on while the picture changes", () => {
    const ticks: number[] = [];
    const h = harness((tick) => {
      ticks.push(tick);
      return "changed";
    });
    h.loop.wake();
    h.frame(0);
    h.frame(100);
    h.frame(100);
    expect(ticks).toEqual([0, 6, 12]);
    expect(h.isScheduled()).toBe(true);
  });

  it("counts from the tick it is given, so a lifebar shown again carries on the clock of the one it replaces", () => {
    const ticks: number[] = [];
    const h = harness((tick) => {
      ticks.push(tick);
      return "changed";
    }, 600);
    expect(h.loop.tick()).toBe(600);
    h.loop.wake();
    h.frame(0);
    h.frame(100);
    expect(ticks).toEqual([600, 606]);
  });

  it("stops after the picture stayed the same for the idle ticks, and wakes again on demand", () => {
    const step = vi.fn(() => "same" as const);
    const h = harness(step);
    h.loop.wake();
    h.frame(0);
    h.frame(200);
    expect(h.isScheduled()).toBe(false);
    const stepsAtRest = step.mock.calls.length;

    h.loop.wake();
    expect(h.isScheduled()).toBe(true);
    h.frame(50);
    expect(step.mock.calls.length).toBe(stepsAtRest + 1);
  });

  it("counts a change as a restart of the wait for rest", () => {
    let answer: "changed" | "same" = "same";
    const h = harness(() => answer);
    h.loop.wake();
    h.frame(0);
    h.frame(200);
    expect(h.isScheduled()).toBe(false);
    answer = "changed";
    h.loop.wake();
    h.frame(100);
    h.frame(100);
    expect(h.isScheduled()).toBe(true);
  });

  it("does not run while hidden and runs again once shown", () => {
    const step = vi.fn(() => "changed" as const);
    const h = harness(step);
    h.loop.wake();
    h.loop.setVisible(false);
    expect(h.isScheduled()).toBe(false);
    h.loop.wake();
    expect(h.isScheduled()).toBe(false);
    h.loop.setVisible(true);
    expect(h.isScheduled()).toBe(true);
  });

  it("tells the tick of the clock, counted from its creation", () => {
    const h = harness(() => "same");
    expect(h.loop.tick()).toBe(0);
    h.loop.wake();
    h.frame(500);
    expect(h.loop.tick()).toBe(30);
  });

  it("stops for good once destroyed", () => {
    const h = harness(() => "changed");
    h.loop.wake();
    h.loop.destroy();
    expect(h.isScheduled()).toBe(false);
    h.loop.wake();
    expect(h.isScheduled()).toBe(false);
  });
});

describe("canvasFit", () => {
  it("fits the 4:3 view in the room there is, at a whole scale of the 320 x 240 view", () => {
    expect(canvasFit(1000, 800, 1)).toEqual({
      scale: 3,
      width: 960,
      height: 720,
      cssWidth: 1000,
      cssHeight: 750,
    });
  });

  it("is limited by the height when the room is wide and short", () => {
    const fit = canvasFit(1400, 480, 1);
    expect(fit.cssHeight).toBe(480);
    expect(fit.cssWidth).toBe(640);
    expect(fit.scale).toBe(2);
  });

  it("paints more pixels on a denser screen so that it stays sharp", () => {
    expect(canvasFit(640, 480, 2).scale).toBe(4);
  });

  it("never goes under the 320 x 240 view, even with no room", () => {
    expect(canvasFit(0, 0, 1).scale).toBe(1);
    expect(canvasFit(100, 100, 1).scale).toBe(1);
  });
});
