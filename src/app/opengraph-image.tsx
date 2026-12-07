import { ImageResponse } from "next/og";
import { BRAND_GRADIENT, VooBerMark } from "./_components/appIcon";

// The preview card shown when a VooBer link is pasted into a chat or a post.
export const alt = "VooBer: playlists of real songs from a mood, songs, artists or a genre";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "0 96px",
          background: BRAND_GRADIENT,
          color: "white",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          <VooBerMark size={150} />
          <div style={{ fontSize: 128, fontWeight: 700, letterSpacing: -4 }}>VooBer</div>
        </div>
        <div style={{ marginTop: 40, fontSize: 52, lineHeight: 1.25, maxWidth: 960 }}>
          Playlists of real songs from a mood, songs, artists or a genre.
        </div>
        <div style={{ marginTop: 28, fontSize: 34, opacity: 0.85 }}>
          Every song comes with a fit score and why it was picked.
        </div>
      </div>
    ),
    size,
  );
}
