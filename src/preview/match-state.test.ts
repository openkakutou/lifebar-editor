import { describe, expect, it } from "vitest";
import {
  type MatchControls,
  buildMatchState,
  defaultMatchControls,
  hitSide,
} from "./match-state.ts";

const FACE = 28;
const noFeatures = { guard: false, stun: false, redLife: false };

function controls(
  change: (c: MatchControls) => void = () => {},
): MatchControls {
  const c = defaultMatchControls();
  change(c);
  return c;
}

describe("defaultMatchControls", () => {
  it("looks like the middle of a match: both sides hurt, one round won, a combo, no call", () => {
    const c = defaultMatchControls();
    expect(c.mode).toBe("single");
    expect(c.sides[0].life).toBeGreaterThan(c.sides[1].life);
    expect(c.sides[1].life).toBeGreaterThan(0);
    expect(c.sides[0].life).toBeLessThan(100);
    expect(c.sides[0].roundsWon + c.sides[1].roundsWon).toBe(1);
    expect(c.round).toBe(2);
    expect(c.noTimeLimit).toBe(false);
    expect(c.sides[0].comboHits + c.sides[1].comboHits).toBeGreaterThan(1);
    expect(c.call).toBeNull();
  });
});

describe("buildMatchState", () => {
  it("turns life and power percentages into points of their caps", () => {
    const c = controls((x) => {
      x.sides[0].life = 70;
      x.sides[0].power = 1500;
    });
    const state = buildMatchState(c, noFeatures, 0, FACE);
    const fighter = state.sides[0].fighters[0];
    expect(fighter.life).toBe(700);
    expect(fighter.lifeMax).toBe(1000);
    expect(fighter.power).toEqual({ value: 1500, max: 3000 });
  });

  it("gives a side as many fighters as its team has, with their names", () => {
    const c = controls((x) => {
      x.mode = "simul";
      x.size = 3;
      x.sides[1].names = ["P", "Q", "R", "S"];
    });
    const state = buildMatchState(c, noFeatures, 0, FACE);
    expect(state.sides[1].team).toEqual({ mode: "simul", size: 3 });
    expect(state.sides[1].fighters.slice(0, 3).map((f) => f.name)).toEqual([
      "P",
      "Q",
      "R",
    ]);
    expect(state.sides[1].sharedPower).toBe(true);
  });

  it("lists the members of a turns side and keeps the first on the field", () => {
    const c = controls((x) => {
      x.mode = "turns";
      x.size = 2;
      x.sides[0].names = ["A", "B", "C", "D"];
    });
    const state = buildMatchState(c, noFeatures, 0, FACE);
    expect(state.sides[0].team).toEqual({ mode: "turns", size: 2 });
    expect(state.sides[0].members.slice(0, 2).map((m) => m.name)).toEqual([
      "A",
      "B",
    ]);
    expect(state.sides[0].out).toBe(0);
    expect(state.sides[0].fighters[0].name).toBe("A");
  });

  it("is a one against one fight whatever the size was before the mode changed", () => {
    const c = controls((x) => {
      x.mode = "single";
      x.size = 4;
    });
    expect(buildMatchState(c, noFeatures, 0, FACE).sides[0].team).toEqual({
      mode: "single",
      size: 1,
    });
  });

  it("has no time limit as the library says it, -1 seconds", () => {
    const c = controls((x) => {
      x.noTimeLimit = true;
      x.seconds = 33;
    });
    expect(buildMatchState(c, noFeatures, 0, FACE).seconds).toBe(-1);
    c.noTimeLimit = false;
    expect(buildMatchState(c, noFeatures, 0, FACE).seconds).toBe(33);
  });

  it("lists each round won with its kind and whether it was perfect", () => {
    const c = controls((x) => {
      x.sides[0].roundsWon = 2;
      x.sides[0].winKind = "hyper";
      x.sides[0].perfect = true;
      x.sides[1].roundsWon = 0;
    });
    const state = buildMatchState(c, noFeatures, 0, FACE);
    expect(state.wins[0]).toEqual([
      { type: 2, perfect: true },
      { type: 2, perfect: true },
    ]);
    expect(state.wins[1]).toEqual([]);
  });

  it("shows a combo counter only from two hits", () => {
    const c = controls((x) => {
      x.sides[0].comboHits = 5;
      x.sides[1].comboHits = 1;
    });
    const state = buildMatchState(c, noFeatures, 0, FACE);
    expect(state.combos[0]).toMatchObject({ shown: true, hits: 5, x: 0 });
    expect(state.combos[1].shown).toBe(false);
  });

  it("plays a call from the tick it was started, in the slot of its kind", () => {
    const c = controls((x) => {
      x.call = { name: "dko", startTick: 100 };
    });
    const state = buildMatchState(c, noFeatures, 112, FACE);
    expect(state.calls).toEqual([
      { call: 0, elapsed: 0 },
      { call: 0, elapsed: 0 },
      { call: 4, elapsed: 12 },
      { call: 0, elapsed: 0 },
    ]);
  });

  it("maps every call to the library's number", () => {
    const numberOf = (name: MatchControls["call"]) => {
      const c = controls((x) => {
        x.call = name;
      });
      const calls = buildMatchState(c, noFeatures, 0, FACE).calls;
      return calls.find((shown) => shown.call !== 0)?.call;
    };
    expect(numberOf({ name: "round", startTick: 0 })).toBe(1);
    expect(numberOf({ name: "fight", startTick: 0 })).toBe(2);
    expect(numberOf({ name: "ko", startTick: 0 })).toBe(3);
    expect(numberOf({ name: "dko", startTick: 0 })).toBe(4);
    expect(numberOf({ name: "timeover", startTick: 0 })).toBe(5);
    expect(numberOf({ name: "win", startTick: 0 })).toBe(6);
    expect(numberOf({ name: "draw", startTick: 0 })).toBe(7);
  });

  it("names the winning team for a win call", () => {
    const c = controls((x) => {
      x.mode = "simul";
      x.size = 2;
      x.winner = 1;
      x.sides[1].names = ["Ren", "Sui", "Tao", "Uma"];
      x.call = { name: "win", startTick: 0 };
    });
    const state = buildMatchState(c, noFeatures, 3, FACE);
    expect(state.winner).toBe(1);
    expect(state.winnerNames).toEqual(["Ren", "Sui"]);
  });

  it("gives guard, stun and red life only to a lifebar that has them", () => {
    const c = controls((x) => {
      x.sides[0].life = 50;
      x.sides[0].guard = 80;
      x.sides[0].stun = 10;
      x.sides[0].redLife = 20;
    });
    const without = buildMatchState(c, noFeatures, 0, FACE).sides[0]
      .fighters[0];
    expect(without.guard.on).toBe(false);
    expect(without.stun.on).toBe(false);
    expect(without.redLifeOn).toBe(false);

    const withAll = buildMatchState(
      c,
      { guard: true, stun: true, redLife: true },
      0,
      FACE,
    ).sides[0].fighters[0];
    expect(withAll.guard).toEqual({ on: true, points: 800, max: 1000 });
    expect(withAll.stun).toEqual({ on: true, points: 100, max: 1000 });
    // The red life is life that can be won back: never under the life itself.
    expect(withAll.redLife).toBe(500);
    expect(withAll.redLifeOn).toBe(true);
  });

  it("gives every portrait the size asked for, so a face is drawn wherever the lifebar puts one", () => {
    const state = buildMatchState(controls(), noFeatures, 0, 50);
    expect(state.faces).toHaveLength(16);
    for (const face of state.faces) {
      expect(face.size).toEqual([50, 50]);
    }
  });
});

describe("hitSide", () => {
  it("takes 20 percent of life, never below zero", () => {
    const c = controls((x) => {
      x.sides[0].life = 50;
      x.sides[1].life = 10;
    });
    hitSide(c, 0);
    hitSide(c, 1);
    expect(c.sides[0].life).toBe(30);
    expect(c.sides[1].life).toBe(0);
  });
});
