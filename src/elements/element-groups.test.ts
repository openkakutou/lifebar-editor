import { describe, expect, it } from "vitest";
import { GROUP_ORDER, groupOf, matchesFilter } from "./element-groups.ts";
import type { LifebarElement } from "./lifebar-elements.ts";

function element(
  name: string,
  mode: LifebarElement["mode"] = null,
  player: LifebarElement["player"] = null,
): LifebarElement {
  return { name, line: 1, player, team: false, mode, sprites: [] };
}

describe("groupOf", () => {
  it("puts the sections of the single match in the main group", () => {
    expect(groupOf(element("Lifebar", null, 1))).toBe("main");
    expect(groupOf(element("Info"))).toBe("main");
  });

  it("puts each team mode's sections, whatever the team size, in that mode's group", () => {
    expect(groupOf(element("Simul Lifebar", "simul"))).toBe("simul");
    expect(groupOf(element("Simul_4P Face", "simul"))).toBe("simul");
    expect(groupOf(element("Turns Name", "turns"))).toBe("turns");
    expect(groupOf(element("Tag_3P Lifebar", "tag"))).toBe("tag");
  });

  it("puts the [Begin Action] blocks apart, whatever their number or case", () => {
    expect(groupOf(element("Begin Action 40"))).toBe("action");
    expect(groupOf(element("begin action 400"))).toBe("action");
  });

  it("keeps [Action], the lifebar's messages, in the main group", () => {
    expect(groupOf(element("Action"))).toBe("main");
  });

  it("does not take a section merely containing the words for a block", () => {
    expect(groupOf(element("Begin Actions list"))).toBe("main");
    expect(groupOf(element("My Begin Action"))).toBe("main");
  });
});

describe("GROUP_ORDER", () => {
  it("lists the single match first, then the modes, then the action blocks", () => {
    expect(GROUP_ORDER).toEqual(["main", "simul", "turns", "tag", "action"]);
  });
});

describe("matchesFilter", () => {
  it("keeps everything for an empty or blank filter", () => {
    expect(matchesFilter(element("Lifebar"), "")).toBe(true);
    expect(matchesFilter(element("Lifebar"), "   ")).toBe(true);
  });

  it("finds a name by a part of it, whatever the case", () => {
    expect(matchesFilter(element("Powerbar"), "POWER")).toBe(true);
    expect(matchesFilter(element("Powerbar"), "bar")).toBe(true);
    expect(matchesFilter(element("Powerbar"), "life")).toBe(false);
  });

  it("ignores the spaces around the filter", () => {
    expect(matchesFilter(element("Time"), "  tim ")).toBe(true);
  });

  it("finds a section of a mode by its full name", () => {
    expect(matchesFilter(element("Simul_3P Lifebar", "simul"), "3p life")).toBe(
      true,
    );
  });
});
