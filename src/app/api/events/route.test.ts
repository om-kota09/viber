import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

let folder = "";
let file = "";
let POST: (request: Request) => Promise<Response>;

beforeAll(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "viber-events-"));
  file = path.join(folder, "analytics.json");
  // The store is picked when the module loads, so point it at a test file first.
  vi.stubEnv("ANALYTICS_FILE", file);
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
  vi.stubEnv("KV_REST_API_URL", "");
  ({ POST } = await import("./route"));
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(folder, { recursive: true, force: true });
});

function postEvent(body: unknown, address = "198.51.100.1") {
  return POST(
    new Request("http://localhost/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": address },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

const browser = "3f6c2a9e-1b7d-4c55-9e1a-2f0b8d7c6a51";

describe("the events route", () => {
  it("counts an event under a hashed visitor, never the browser's own id", async () => {
    expect((await postEvent({ kind: "playlist", visitor: browser })).status).toBe(200);
    const saved = await readFile(file, "utf8");
    expect(saved).toContain('"playlist": 1');
    expect(saved).not.toContain(browser);
    expect(saved).not.toContain("198.51.100.1");
  });

  it.each([
    ["not JSON", "{oops"],
    ["null", "null"],
    ["an unknown kind", { kind: "purchase", visitor: browser }],
    ["no visitor", { kind: "save" }],
    ["a visitor id with odd characters", { kind: "save", visitor: "<script>alert(1)</script>" }],
    ["a far too long visitor id", { kind: "save", visitor: "a".repeat(200) }],
  ])("refuses %s", async (_case, body) => {
    expect((await postEvent(body)).status).toBe(400);
  });

  it("slows down one address sending far too many", async () => {
    // A fixed clock, so the burst can't straddle two one-minute windows.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-07T18:00:10Z"));
    const statuses: number[] = [];
    for (let i = 0; i < 65; i++) statuses.push((await postEvent({ kind: "visit", visitor: browser }, "192.0.2.9")).status);
    expect(statuses.slice(0, 60).every((status) => status === 200)).toBe(true);
    expect(statuses.at(-1)).toBe(429);
    vi.useRealTimers();
  });
});
