import { describe, expect, it } from "vitest";
import { GET } from "./route";

const ask = (query: string) => GET(new Request(`http://localhost/api/energy${query}`));

describe("GET /api/energy", () => {
  it("turns away missing, bad or too many ids before asking anyone", async () => {
    for (const query of ["", "?ids=", "?ids=abc", "?ids=1,-2", "?ids=1.5", `?ids=${Array.from({ length: 61 }, (_, i) => i + 1).join(",")}`]) {
      const response = await ask(query);
      expect(response.status, query).toBe(400);
      expect((await response.json()).error).toContain("song ids");
    }
  });
});
