import { ImageResponse } from "next/og";
import { ViberMark } from "./ViberMark";

/**
 * Viber's brand color. Must match --accent (light) in globals.css: ImageResponse draws icons
 * outside the page, so it can't read CSS variables.
 */
export const BRAND_COLOR = "#4b3bd6";

/** The brand's gradient, matching --brand-gradient (light) in globals.css. */
export const BRAND_GRADIENT = `linear-gradient(135deg, ${BRAND_COLOR}, #8a7cf4)`;

/**
 * Viber's app icon at any size: the mark on the brand color. `padded` shrinks the V into the
 * middle of the square, because phones crop install icons into circles.
 */
export function appIcon(size: number, { padded = false }: { padded?: boolean } = {}) {
  const letter = size * (padded ? 0.46 : 0.7);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: BRAND_GRADIENT,
          borderRadius: padded ? 0 : size * 0.22,
        }}
      >
        <ViberMark size={letter} />
      </div>
    ),
    { width: size, height: size },
  );
}
