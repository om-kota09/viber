import { describe, expect, it } from "vitest";
import { songEvidence } from "./evidence";
import type { EvidenceSource } from "./recommend";

/** A genre's sources: three listener playlists, then its chart. */
const sources: EvidenceSource[] = [
  { id: 1, title: "indie 1", trackCount: 40, weight: "full" },
  { id: 2, title: "indie 2", trackCount: 40, weight: "full" },
  { id: 3, title: "indie 3", trackCount: 40, weight: "full" },
  { id: 4, title: "Indie chart", trackCount: 100, weight: "full", chart: true },
];

describe("songEvidence", () => {
  it("counts the listener playlists a song is in, and says when it's on the chart too", () => {
    expect(songEvidence({ sourceBits: 0b0011 }, sources)?.text).toBe("in 2 of 3 listener playlists");
    expect(songEvidence({ sourceBits: 0b1001 }, sources)?.text).toBe("in 1 of 3 listener playlists · on the chart");
  });

  it("says only 'on the chart' for a song from the chart alone, not 'in 0 of 3'", () => {
    const evidence = songEvidence({ sourceBits: 0b1000 }, sources);
    expect(evidence?.text).toBe("on the chart");
    expect(evidence).toMatchObject({ filled: 1, total: 4, listenerHits: 0 });
  });
});
