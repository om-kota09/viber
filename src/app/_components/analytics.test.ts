// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.unmock("@/app/_components/analytics");
const { track, trackVisit } = await import("./analytics");

const fetchMock = vi.fn(async () => new Response("{}"));

function sentBodies() {
  return fetchMock.mock.calls.map((call) => JSON.parse(String((call as unknown as [string, RequestInit])[1].body)));
}

function setPrivacySignals(gpc: boolean | undefined, dnt: string | null) {
  Object.defineProperty(navigator, "globalPrivacyControl", { value: gpc, configurable: true });
  Object.defineProperty(navigator, "doNotTrack", { value: dnt, configurable: true });
}

beforeEach(() => {
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  setPrivacySignals(undefined, null);
  sessionStorage.clear();
});

afterEach(() => vi.unstubAllGlobals());

describe("track", () => {
  it("sends the event with the same random browser id every time", () => {
    track("playlist");
    track("save");
    const [first, second] = sentBodies();
    expect(first.kind).toBe("playlist");
    expect(second.kind).toBe("save");
    expect(first.visitor).toMatch(/^[0-9a-f-]{36}$/);
    expect(second.visitor).toBe(first.visitor);
    expect(Object.keys(first).sort()).toEqual(["kind", "visitor"]);
  });

  it.each([
    ["Global Privacy Control", true, null],
    ["Do Not Track", undefined, "1"],
  ])("sends nothing when the browser asks not to be tracked (%s)", (_signal, gpc, dnt) => {
    setPrivacySignals(gpc, dnt);
    track("playlist");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("doesn't throw when the request fails", () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    expect(() => track("like")).not.toThrow();
  });
});

describe("trackVisit", () => {
  it("counts one visit per tab, however many pages it opens", () => {
    trackVisit();
    trackVisit();
    expect(sentBodies().map((body) => body.kind)).toEqual(["visit"]);
  });
});
