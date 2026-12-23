// The figures' colors are tokens that src/style.css declares three times: light, dark by the system's
// preference, and dark by the header's toggle. A token missing from one of them would draw as nothing there.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { FALLBACK_COLOR_TOKENS, FILE_OPEN_ORDER, downloadColor, methodColorToken } from "../../src/lib/methods";

const css = readFileSync(resolve(__dirname, "../../src/style.css"), "utf-8");

/** The tokens one block of the stylesheet declares, with their values. */
function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  const block = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value]));
}

const light = tokens(":root");
const darkByPreference = tokens(':root:not([data-theme="light"])');
const darkByToggle = tokens(':root[data-theme="dark"]');

describe("the figures' color tokens", () => {
  it.each([
    ...FILE_OPEN_ORDER.map((method) => [method, methodColorToken(method)]),
    ...FALLBACK_COLOR_TOKENS.map((token) => ["a method outside the palette", token]),
    ...(["hdf5", "zarr"] as const).map((format) => [`a ${format} download`, downloadColor(format).slice(4, -1)]),
  ])("declares the color of %s, %s, in light and both darks", (_name, token) => {
    for (const block of [light, darkByPreference, darkByToggle]) expect(block).toHaveProperty([token]);
  });

  it("gives each method a color of its own rather than a fallback", () => {
    const colors = FILE_OPEN_ORDER.map(methodColorToken);
    expect(new Set(colors).size).toBe(FILE_OPEN_ORDER.length);
    expect(colors.filter((token) => FALLBACK_COLOR_TOKENS.includes(token))).toEqual([]);
  });

  it("keeps the two dark blocks identical", () => {
    expect(Object.keys(darkByToggle).length).toBeGreaterThan(20);
    expect(darkByToggle).toEqual(darkByPreference);
  });
});
