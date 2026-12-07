import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Put every page title in the page head up front, as Next already does for chat-app link
  // previewers. Streaming a shared link's title in later (Next's default for browsers) left the
  // song picker unresponsive for 40+ seconds, so shared links didn't load.
  // Side effect, only in `next dev`: /vibe, /songs, /artists and /genres log "did not produce a
  // static shell … This is a bug in Next.js" on every visit, because their link-based titles make
  // the head wait for each visit. The pages work and production builds pass; checked 2026-11-15
  // (turning this setting off stops the message).
  htmlLimitedBots: /.*/,
  images: {
    remotePatterns: [new URL("https://cdn-images.dzcdn.net/**"), new URL("https://e-cdns-images.dzcdn.net/**")],
  },
};

export default nextConfig;
