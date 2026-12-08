import { describe, expect, it } from "vitest";
import { apiBase } from "./apiBase";

const REAL = "https://api.deezer.com";

describe("apiBase", () => {
  it("uses the real address when nothing overrides it", () => {
    expect(apiBase(undefined, REAL)).toBe(REAL);
    expect(apiBase("", REAL)).toBe(REAL);
  });

  it("accepts a fake server on this computer, without a trailing slash", () => {
    expect(apiBase("http://localhost:4010/", REAL)).toBe("http://localhost:4010");
    expect(apiBase("http://127.0.0.1:4010/deezer", REAL)).toBe("http://127.0.0.1:4010/deezer");
  });

  it("accepts any HTTPS address", () => {
    expect(apiBase("https://example.org/api", REAL)).toBe("https://example.org/api");
  });

  it("ignores plain HTTP to other machines and addresses that don't parse", () => {
    expect(apiBase("http://example.org", REAL)).toBe(REAL);
    expect(apiBase("not a url", REAL)).toBe(REAL);
    expect(apiBase("ftp://localhost", REAL)).toBe(REAL);
  });
});
