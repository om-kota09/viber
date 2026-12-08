import { beforeEach, vi } from "vitest";
import { installMemoryStorage } from "./memoryStorage";

// Node 26's own localStorage (empty, and warning on every read) hides jsdom's, so every component
// test starts with a fresh in-memory one. Tests that need another (full, refusing) still swap it.
beforeEach(() => {
  if (typeof window !== "undefined") installMemoryStorage();
});

// Usage counts go out as their own requests; left on, they'd show up in tests that count a
// component's requests. analytics.test.ts tests the real module.
vi.mock("@/app/_components/analytics", () => ({
  track: vi.fn(),
  trackVisit: vi.fn(),
  trackingDeclined: vi.fn(() => false),
}));
