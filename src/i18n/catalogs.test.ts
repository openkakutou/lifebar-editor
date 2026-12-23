import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import en from "./en.json";
import fr from "./fr.json";

function flatten(
  catalog: Record<string, unknown>,
  prefix = "",
): Record<string, string> {
  const flat: Record<string, string> = {};
  for (const [key, value] of Object.entries(catalog)) {
    const name = prefix === "" ? key : `${prefix}.${key}`;
    if (typeof value === "string") {
      flat[name] = value;
    } else {
      Object.assign(flat, flatten(value as Record<string, unknown>, name));
    }
  }
  return flat;
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    if (full.endsWith(".ts") && !full.endsWith(".test.ts")) return [full];
    return [];
  });
}

const english = flatten(en);
const french = flatten(fr);
const sources = sourceFiles(path.resolve(import.meta.dirname, ".."))
  .filter((file) => !file.endsWith("types/web-ui-kit.d.ts"))
  .map((file) => readFileSync(file, "utf-8"));
const source = sources.join("\n");

/** The keys the code asks for with a literal: `t("a.b", "default"`. */
const usedKeys = new Set(
  Array.from(source.matchAll(/\bt\(\s*"([\w.]+)"\s*,/g), (m) => m[1]),
);

describe("the English and French catalogs", () => {
  it("have the same keys, so no text is left untranslated", () => {
    expect(Object.keys(french).sort()).toEqual(Object.keys(english).sort());
  });

  it("have no empty text", () => {
    for (const [key, value] of Object.entries({ ...english })) {
      expect(value.trim(), key).not.toBe("");
      expect(french[key].trim(), key).not.toBe("");
    }
  });

  it("hold every key the code asks for with a literal", () => {
    const missing = [...usedKeys].filter((key) => !(key in english));
    expect(missing).toEqual([]);
  });

  it("hold no key that nothing uses any more", () => {
    // A key built from a template (`launchScreen.features.${id}`) counts as used.
    const dead = Object.keys(english).filter((key) => {
      const prefix = key.slice(0, key.lastIndexOf(".") + 1);
      return !source.includes(`"${key}"`) && !source.includes(`${prefix}\${`);
    });
    expect(dead).toEqual([]);
  });

  it("give a default value to each key that equals the English text", () => {
    const wrong: string[] = [];
    for (const match of source.matchAll(
      /\bt\(\s*"([\w.]+)"\s*,\s*"((?:[^"\\]|\\.)*)"/g,
    )) {
      const [, key, fallback] = match;
      if (
        english[key] !== undefined &&
        english[key] !== JSON.parse(`"${fallback}"`)
      ) {
        wrong.push(key);
      }
    }
    expect(wrong).toEqual([]);
  });
});
