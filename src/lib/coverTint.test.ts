import { describe, expect, it } from "vitest";
import { coverTint } from "./coverTint";

/** RGBA pixels from [r, g, b] colors, fully opaque. */
const pixels = (...colors: [number, number, number][]) => colors.flatMap((color) => [...color, 255]);
const hueOf = (tint: string | null) => Number(tint?.match(/^hsl\((\d+) /)?.[1]);

describe("coverTint", () => {
  it("finds the hue of a cover, at a fixed strength", () => {
    expect(coverTint(pixels([200, 40, 40]))).toBe("hsl(0 60% 50%)");
    expect(hueOf(coverTint(pixels([30, 160, 60])))).toBe(134);
    expect(hueOf(coverTint(pixels([20, 60, 220])))).toBe(228);
  });

  it("lets a few vivid pixels outweigh many dull ones", () => {
    const dull = Array.from({ length: 6 }, (): [number, number, number] => [120, 110, 105]);
    expect(hueOf(coverTint(pixels(...dull, [20, 60, 220])))).toBeGreaterThan(200);
  });

  it("still tints muted covers, by their hue", () => {
    expect(hueOf(coverTint(pixels([146, 112, 80], [114, 88, 78])))).toBeLessThan(40);
  });

  it("gives no tint for black-and-white covers or empty images", () => {
    expect(coverTint(pixels([10, 10, 10], [240, 240, 240], [130, 128, 129]))).toBeNull();
    expect(coverTint([])).toBeNull();
  });

  it("ignores see-through pixels", () => {
    expect(hueOf(coverTint([255, 0, 0, 0, 30, 160, 60, 255]))).toBe(134);
  });
});
