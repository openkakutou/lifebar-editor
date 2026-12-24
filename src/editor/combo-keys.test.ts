import { describe, expect, it } from "vitest";
import { comboKeyType, comboValueProblem } from "./combo-keys.ts";

describe("comboKeyType", () => {
  it("knows the keys of a team's combo as the library reads them", () => {
    expect(comboKeyType("team1.pos")).toEqual({
      kind: "numbers",
      count: 2,
      integer: true,
      parts: ["x", "y"],
    });
    expect(comboKeyType("team2.start.x")).toEqual({
      kind: "numbers",
      count: 1,
      integer: false,
      parts: ["x"],
    });
    expect(comboKeyType("team1.displaytime")).toMatchObject({
      kind: "numbers",
      count: 1,
      integer: true,
    });
    expect(comboKeyType("team1.showspeed")).toMatchObject({
      kind: "numbers",
      count: 1,
      integer: false,
    });
    expect(comboKeyType("team1.hidespeed")).toMatchObject({
      kind: "numbers",
      count: 1,
      integer: false,
    });
    expect(comboKeyType("team1.autoalign")).toEqual({ kind: "flag" });
  });

  it("knows the counter and the text, their font, text, layout and palette keys", () => {
    expect(comboKeyType("team1.counter.font")?.kind).toBe("numbers");
    expect(comboKeyType("team1.counter.font")).toMatchObject({
      count: 7,
      min: 1,
      integer: true,
    });
    expect(comboKeyType("team1.text.text")).toEqual({ kind: "text" });
    expect(comboKeyType("team1.text.offset")).toMatchObject({
      count: 2,
      integer: false,
    });
    expect(comboKeyType("team1.text.scale")).toMatchObject({
      count: 2,
      integer: false,
    });
    expect(comboKeyType("team1.text.layerno")).toMatchObject({
      count: 1,
      integer: true,
    });
    expect(comboKeyType("team1.text.facing")).toEqual({ kind: "sign" });
    expect(comboKeyType("team1.text.window")).toMatchObject({
      count: 4,
      integer: true,
    });
    expect(comboKeyType("team1.counter.palfx.add")).toMatchObject({
      count: 3,
      integer: true,
    });
    expect(comboKeyType("team1.text.palfx.sinadd")).toMatchObject({
      count: 4,
      integer: true,
    });
    expect(comboKeyType("team1.text.palfx.invertall")).toEqual({
      kind: "flag",
    });
  });

  it("knows the variants by hit count of the counter and of the text", () => {
    expect(comboKeyType("team1.counter5.font")).toMatchObject({
      kind: "numbers",
      count: 7,
    });
    expect(comboKeyType("team2.text10.text")).toEqual({ kind: "text" });
    expect(comboKeyType("team1.text5.spr")).toMatchObject({
      kind: "numbers",
      count: 2,
      integer: true,
    });
    expect(comboKeyType("team1.text5.anim")).toMatchObject({
      kind: "numbers",
      count: 1,
      integer: true,
    });
  });

  it("knows the shakes, the old keys and the new ones", () => {
    expect(comboKeyType("team1.counter.shake")).toEqual({ kind: "flag" });
    expect(comboKeyType("team1.counter.time")).toMatchObject({
      integer: true,
      count: 1,
    });
    expect(comboKeyType("team1.counter.mult")).toMatchObject({
      integer: false,
      count: 1,
    });
    for (const name of ["time"]) {
      expect(comboKeyType(`team1.text.shake.${name}`)).toMatchObject({
        integer: true,
      });
    }
    for (const name of [
      "freq",
      "phase",
      "ampl",
      "scale",
      "dir",
      "diradd",
      "decay",
    ]) {
      expect(comboKeyType(`team1.counter.shake.${name}`)).toMatchObject({
        integer: false,
        count: 1,
      });
    }
  });

  it("knows the elements the combo draws, the background and the top", () => {
    expect(comboKeyType("team1.bg0.spr")).toMatchObject({ count: 2 });
    expect(comboKeyType("team1.top.anim")).toMatchObject({ count: 1 });
  });

  it("knows the decimal format both teams share, which has no team prefix", () => {
    expect(comboKeyType("format.decimal.places")).toMatchObject({
      integer: true,
      count: 1,
    });
    expect(comboKeyType("format.decimal.separator")).toEqual({ kind: "text" });
  });

  it("knows the keys of the MUGEN form, written without a team", () => {
    expect(comboKeyType("pos")).toMatchObject({ count: 2 });
    expect(comboKeyType("counter.font")).toMatchObject({ count: 7 });
  });

  it("is nothing for a key the library does not read", () => {
    expect(comboKeyType("team1.nonsense")).toBeNull();
    expect(comboKeyType("team3.pos")).toBeNull();
    expect(comboKeyType("team1.counter.shake.speed")).toBeNull();
    // The shakes are read for the counter and the text as they are, not for a variant by hit count.
    expect(comboKeyType("team1.counter5.shake.time")).toBeNull();
    expect(comboKeyType("team1.text5.shake.ampl")).toBeNull();
    expect(comboKeyType("team1.textual.text")).toBeNull();
  });

  it("reads the key whatever its case and spaces", () => {
    expect(comboKeyType(" Team1.Counter.Font ")?.kind).toBe("numbers");
  });
});

describe("comboValueProblem", () => {
  const pos = comboKeyType("team1.pos");
  const flag = comboKeyType("team1.autoalign");
  const sign = comboKeyType("team1.text.facing");
  if (pos === null || flag === null || sign === null)
    throw new Error("no type");

  it("accepts the numbers the key takes, with spaces, and fewer than its count", () => {
    expect(comboValueProblem(pos, "10, 95")).toBeNull();
    expect(comboValueProblem(pos, "10")).toBeNull();
  });

  it("refuses a value that is not numbers, too many numbers, or a fraction where a whole number is read", () => {
    expect(comboValueProblem(pos, "ten,95")).not.toBeNull();
    expect(comboValueProblem(pos, "1,2,3")).not.toBeNull();
    expect(comboValueProblem(pos, "1.5,2")).not.toBeNull();
    expect(comboValueProblem(pos, "")).not.toBeNull();
  });

  it("takes a fraction where the key reads decimals", () => {
    const scale = comboKeyType("team1.text.scale");
    if (scale === null) throw new Error("no type");
    expect(comboValueProblem(scale, "0.5, 0.5")).toBeNull();
  });

  it("takes 0 or 1 for a flag, and 1 or -1 for a facing", () => {
    expect(comboValueProblem(flag, "1")).toBeNull();
    expect(comboValueProblem(flag, "0")).toBeNull();
    expect(comboValueProblem(flag, "yes")).not.toBeNull();
    expect(comboValueProblem(sign, "-1")).toBeNull();
    expect(comboValueProblem(sign, "0")).not.toBeNull();
  });

  it("takes any text", () => {
    expect(comboValueProblem({ kind: "text" }, "%i HITS!\\n%d")).toBeNull();
  });
});
