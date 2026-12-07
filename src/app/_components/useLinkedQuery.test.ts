// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { linkWithTuning, NO_TUNING } from "@/lib/tune";
import { useLinkedQuery } from "./useLinkedQuery";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
const address = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(address.search),
  usePathname: () => "/songs",
}));

afterEach(() => {
  cleanup();
  router.replace.mockClear();
});

describe("useLinkedQuery", () => {
  it("loads a shared link once, ignoring Tune it settings in it", () => {
    address.search = "seeds=1,2&vibe=sad&feel=calm";
    const load = vi.fn();
    const { rerender } = renderHook(() => useLinkedQuery(["seeds", "vibe"], load));
    rerender();
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith("seeds=1%2C2&vibe=sad");
  });

  it("sends the page's own search to the router with its settings, and doesn't load it again", () => {
    address.search = "";
    const load = vi.fn();
    const { result, rerender } = renderHook(() => useLinkedQuery(["seeds", "vibe"], load));
    const calm = { ...NO_TUNING, feeling: "calm" as const };
    let link = "";
    act(() => {
      link = result.current.remember("seeds=3", (path) => linkWithTuning(path, calm));
    });
    expect(link).toBe("/songs?seeds=3&feel=calm");
    expect(router.replace).toHaveBeenCalledWith("/songs?seeds=3&feel=calm", { scroll: false });
    // The router lands on it: the page's own address change isn't a new link to load.
    address.search = "seeds=3&feel=calm";
    rerender();
    expect(load).not.toHaveBeenCalled();
  });
});
