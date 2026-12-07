import { beforeEach } from "vitest";
import { installMemoryStorage } from "./memoryStorage";

// Node 26's own localStorage (empty, and warning on every read) hides jsdom's, so every component
// test starts with a fresh in-memory one. Tests that need another (full, refusing) still swap it.
beforeEach(() => {
  if (typeof window !== "undefined") installMemoryStorage();
});
