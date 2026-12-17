import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

function ask(body: unknown) {
  return POST(
    new Request("http://localhost/api/refine", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.7" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/refine", () => {
  it("tells the page to read the words itself when there's no Claude key", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    const response = await ask({ text: "calmer, no rap" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ by: "rules", reason: "no-key" });
  });

  it("turns away words that are missing, empty or too long", async () => {
    expect((await ask("not json")).status).toBe(400);
    expect((await ask({ text: "   " })).status).toBe(400);
    expect((await ask({ text: 42 })).status).toBe(400);
    expect((await ask({ text: "a".repeat(201) })).status).toBe(400);
  });
});
