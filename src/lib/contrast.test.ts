import { describe, expect, it } from "vitest";
import { contrastRatio, relativeLuminance } from "./contrast";
import { coverTint } from "./coverTint";

// The theme colours from src/app/globals.css. Change them here when they change there.
const LIGHT = {
  paper: "#faf8f4",
  paperRaised: "#ffffff",
  ink: "#17150f",
  inkSoft: "#55514a",
  inkFaint: "#736d61",
  accent: "#4b3bd6",
  accent2: "#8a7cf4",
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
  accent2: "#b3a8ff",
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

/** "hsl(200 60% 50%)", the way coverTint writes a tint, as "#rrggbb". */
function hslToHex(color: string): string {
  const match = /^hsl\((\d+) (\d+)% (\d+)%\)$/.exec(color);
  if (!match) throw new Error(`Expected a colour like hsl(200 60% 50%), got "${color}"`);
  const [hue, saturation, lightness] = [Number(match[1]), Number(match[2]) / 100, Number(match[3]) / 100];
  const spread = saturation * Math.min(lightness, 1 - lightness);
  const channel = (offset: number) => {
    const k = (offset + hue / 30) % 12;
    return Math.round(255 * (lightness - spread * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return `#${[channel(0), channel(8), channel(4)].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

/** CSS color-mix(in srgb, first share, second), with share from 0 to 1. */
function mix(first: string, share: number, second: string): string {
  const channels = (color: string) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
  const [from, to] = [channels(first), channels(second)];
  const mixed = from.map((value, index) => Math.round(value * share + to[index] * (1 - share)));
  return `#${mixed.map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

/** The tint coverTint gives covers of one pure hue, as "#rrggbb". */
function tintOfHue(hue: number): string {
  const pure = hslToHex(`hsl(${hue} 100% 50%)`);
  const pixel = [1, 3, 5].map((at) => parseInt(pure.slice(at, at + 2), 16));
  const tint = coverTint([...pixel, 255]);
  if (!tint) throw new Error(`No tint for hue ${hue}`);
  return hslToHex(tint);
}

// The playlist header's wash (.playlistHeader in ui.module.css): the covers' tint mixed into
// --paper, 30% in light mode and 25% in dark, fading to plain paper. Without a tint it's --accent.
// At its strongest corner sits the cover; the words start beside it, where the light 160° wash
// (fading out at 85%) is at most 85% as strong (worked out for headers from 320px to 1280px wide).
// The dark wash fades out later, so there the words are checked against its full strength.
const WASH = [
  ["light", LIGHT, 0.3, 0.85],
  ["dark", DARK, 0.25, 1],
] as const;
const HUES = Array.from({ length: 360 }, (_, hue) => hue);

describe.each(WASH)("the %s playlist header's wash", (_theme, colors, share, wordsShare) => {
  it.each([
    ["yellow", 60],
    ["cyan", 180],
  ])("keeps ink and soft ink at 4.5:1 at its strongest, for %s covers", (_name, hue) => {
    const wash = mix(tintOfHue(hue), share, colors.paper);
    expect(contrastRatio(colors.ink, wash)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.inkSoft, wash)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps ink (the title and the header's links) at 4.5:1 at its strongest, for every hue", () => {
    for (const tint of [...HUES.map(tintOfHue), colors.accent]) {
      expect(contrastRatio(colors.ink, mix(tint, share, colors.paper))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps soft ink (the eyebrow and meta line) at 4.5:1 where the words are, for every hue", () => {
    for (const tint of [...HUES.map(tintOfHue), colors.accent]) {
      const wash = mix(tint, share * wordsShare, colors.paper);
      expect(contrastRatio(colors.inkSoft, wash), tint).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe.each([
  ["light", LIGHT],
  ["dark", DARK],
])("Play all on the %s brand gradient", (_theme, colors) => {
  // Its words are large text (20px bold), which needs 3:1, from --accent to --accent-2.
  it("keeps its words at 3:1 across the whole gradient", () => {
    expect(contrastRatio(colors.accentInk, colors.accent)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(colors.accentInk, colors.accent2)).toBeGreaterThanOrEqual(3);
  });
});
