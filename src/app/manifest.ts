import type { MetadataRoute } from "next";
import { BRAND_COLOR } from "./_components/appIcon";

/** Lets phones install Viber ("Add to Home Screen") and open it full-screen like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Viber",
    short_name: "Viber",
    description: "Make playlists of real songs from a mood, songs, artists or a genre.",
    start_url: "/",
    display: "standalone",
    background_color: "#faf8f4",
    theme_color: BRAND_COLOR,
    icons: [
      { src: "/icons/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
