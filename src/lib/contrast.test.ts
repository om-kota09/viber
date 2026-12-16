import { describe, expect, it } from "vitest";
import { contrastRatio, relativeLuminance } from "./contrast";

// The theme colours from src/app/globals.css. Change them here when they change there.
const LIGHT = {
  paper: "#faf8f4",
  paperRaised: "#ffffff",
  ink: "#17150f",
  inkSoft: "#55514a",
  inkFaint: "#736d61",
  accent: "#4b3bd6",
  accentInk: "#ffffff",
  positive: "#1f7a4d",
  negative: "#b4341f",
  fitGood: "#0d6b63",
  accentSoft: "#eceafb",
};

const DARK = {
  paper: "#121110",
  paperRaised: "#201e1b",
  ink: "#f3f0e9",
  inkSoft: "#b8b2a6",
  inkFaint: "#908a7d",
  accent: "#8579f2",
  accentInk: "#14130f",
  positive: "#57c98b",
  negative: "#e8836f",
  fitGood: "#4fc4b4",
  accentSoft: "#221f3a",
};

describe("contrastRatio", () => {
  it("gives 21 for black on white and 1 for a colour on itself", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#4b3bd6", "#4b3bd6")).toBe(1);
  });

  it("is the same whichever colour comes first", () => {
    expect(contrastRatio("#17150f", "#faf8f4")).toBe(contrastRatio("#faf8f4", "#17150f"));
  });

  it("measures luminance from 0 for black to 1 for white", () => {
    expect(relativeLuminance("#000000")).toBe(0);
    expect(relativeLuminance("#FFFFFF")).toBe(1);
  });

  it("refuses colours that aren't six-digit hex", () => {
    expect(() => contrastRatio("#fff", "#000000")).toThrow(/#1a2b3c/);
  });
});

describe.each([
  ["light", LIGHT],
  ["dark", DARK],
])("the %s theme's text", (_theme, colors) => {
  const pairs: [string, string, string][] = [
    ["ink on paper", colors.ink, colors.paper],
    ["ink on raised paper", colors.ink, colors.paperRaised],
    ["soft ink on paper", colors.inkSoft, colors.paper],
    ["soft ink on raised paper", colors.inkSoft, colors.paperRaised],
    ["faint ink on paper", colors.inkFaint, colors.paper],
    ["faint ink on raised paper", colors.inkFaint, colors.paperRaised],
    ["accent text on paper", colors.accent, colors.paper],
    ["accent text on raised paper", colors.accent, colors.paperRaised],
    ["button text on the accent", colors.accentInk, colors.accent],
    ["positive on raised paper", colors.positive, colors.paperRaised],
    ["negative on raised paper", colors.negative, colors.paperRaised],
    // A song's fit percentage, on the page (the playing row puts the pill on --paper too).
    ["a strong fit on paper", colors.positive, colors.paper],
    ["a good fit on paper", colors.fitGood, colors.paper],
    ["an exploratory pick on paper", colors.inkFaint, colors.paper],
    // The playing row's number and reason, on its --accent-soft highlight.
    ["soft ink on the playing row", colors.inkSoft, colors.accentSoft],
  ];

  it.each(pairs)("reaches 4.5:1 for %s", (_pair, text, background) => {
    expect(contrastRatio(text, background)).toBeGreaterThanOrEqual(4.5);
  });
});
