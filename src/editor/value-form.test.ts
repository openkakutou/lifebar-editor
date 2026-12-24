import { describe, expect, it } from "vitest";
import { hexOfRgb, readTokens, rgbOfHex, setToken } from "./value-form.ts";

describe("readTokens", () => {
  it("gives the values of a list, trimmed", () => {
    expect(readTokens("0.5, 0.5")).toEqual(["0.5", "0.5"]);
    expect(readTokens("  10 ,20,  30 ")).toEqual(["10", "20", "30"]);
  });

  it("gives one empty value for an empty text, and keeps empty values between commas", () => {
    expect(readTokens("")).toEqual([""]);
    expect(readTokens("1,,3")).toEqual(["1", "", "3"]);
  });
});

describe("setToken, the author's own form", () => {
  it("changes one number and keeps the spaces and the other numbers as written", () => {
    expect(setToken("0.5,0.5", 1, "0.6")).toBe("0.5,0.6");
    expect(setToken("0.5, 0.5", 1, "0.6")).toBe("0.5, 0.6");
    expect(setToken("  0.5 ,   0.5  ", 0, "9")).toBe("  9 ,   0.5  ");
  });

  it("keeps a tab or any run of spaces beside the comma", () => {
    expect(setToken("1,\t2", 0, "7")).toBe("7,\t2");
  });

  it("changes the only number of a value", () => {
    expect(setToken("90", 0, "100")).toBe("100");
    expect(setToken(" 90 ", 0, "100")).toBe(" 100 ");
  });

  it("adds a number after the last in the style of the list, padding what is missing", () => {
    expect(setToken("10, 20", 2, "30")).toBe("10, 20, 30");
    expect(setToken("10,20", 2, "30")).toBe("10,20,30");
    expect(setToken("10", 3, "7", "0")).toBe("10,0,0,7");
  });

  it("starts a value that was empty without a leading space", () => {
    expect(setToken("", 0, "5")).toBe("5");
    expect(setToken("", 1, "5", "0")).toBe("0,5");
  });

  it("leaves a number the author did not touch exactly as written, whatever its form", () => {
    expect(setToken("+1.50, 0x10", 1, "3")).toBe("+1.50, 3");
  });
});

describe("colours", () => {
  it("turns three numbers into a hex colour and back, clamped to a byte", () => {
    expect(hexOfRgb(255, 0, 16)).toBe("#ff0010");
    expect(hexOfRgb(300, -5, 0)).toBe("#ff0000");
    expect(rgbOfHex("#ff0010")).toEqual([255, 0, 16]);
  });

  it("refuses what is not a hex colour", () => {
    expect(rgbOfHex("red")).toBeNull();
    expect(rgbOfHex("#12")).toBeNull();
  });
});
