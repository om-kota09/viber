// A playlist's accent color, taken from its album covers, for tinting its header.

/** Below this average colorfulness (0 to 1) the covers count as grey and get no tint. */
const MIN_COLORFULNESS = 0.04;

/** The tint's saturation and lightness are fixed, so every tint is as readable as every other. */
const TINT_SATURATION = 60;
const TINT_LIGHTNESS = 50;

/** The hue (0–360) of a color. */
function hueOf(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b);
  const range = max - Math.min(r, g, b);
  if (range === 0) return 0;
  let hue: number;
  if (max === r) hue = ((g - b) / range) % 6;
  else if (max === g) hue = (b - r) / range + 2;
  else hue = (r - g) / range + 4;
  return Math.round((hue * 60 + 360) % 360);
}

/**
 * The main hue of some image pixels (RGBA, 4 numbers each), as a CSS color.
 * Vivid pixels count far more than grey, black and white ones, so a cover's
 * character shows rather than a muddy average. Null for grey or empty images.
 */
export function coverTint(pixels: ArrayLike<number>): string | null {
  let red = 0;
  let green = 0;
  let blue = 0;
  let weight = 0;
  let colorfulnessTotal = 0;
  let counted = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
    const colorfulness = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
    const pull = colorfulness ** 2;
    counted += 1;
    colorfulnessTotal += colorfulness;
    red += r * pull;
    green += g * pull;
    blue += b * pull;
    weight += pull;
  }
  if (counted === 0 || colorfulnessTotal / counted < MIN_COLORFULNESS) return null;
  const hue = hueOf(red / weight, green / weight, blue / weight);
  return `hsl(${hue} ${TINT_SATURATION}% ${TINT_LIGHTNESS}%)`;
}
