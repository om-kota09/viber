import { ImageResponse } from "next/og";

/** VooBer's brand color, from --accent in globals.css. */
export const BRAND_COLOR = "#4b3bd6";

/** The brand's gradient, from the brand color to a lighter purple. */
export const BRAND_GRADIENT = `linear-gradient(135deg, ${BRAND_COLOR}, #8a7cf4)`;

/** VooBer's mark: a bold white "V", drawn as a shape so it stays thick at every size. */
export function VooBerMark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100">
      <path
        d="M18 20 L50 82 L82 20"
        fill="none"
        stroke="white"
        strokeWidth="20"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * VooBer's app icon at any size: the mark on the brand color. `padded` shrinks the V into the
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
        <VooBerMark size={letter} />
      </div>
    ),
    { width: size, height: size },
  );
}
