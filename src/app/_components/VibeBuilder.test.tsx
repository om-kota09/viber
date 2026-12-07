// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import VibeBuilder from "./VibeBuilder";

// The page's router and address, as Next would give them.
const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }));
const address = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(address.search),
  usePathname: () => "/vibe",
}));

function fakeServer() {
  const asked: URLSearchParams[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const query = new URLSearchParams(String(input).split("?")[1]);
      asked.push(query);
      const playlist = { vibe: query.get("vibe"), sourcePlaylistCount: 3, basedOn: "3", tracks: [], reserve: [], tuned: true };
      return new Response(JSON.stringify(playlist));
    }),
  );
  return asked;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  router.replace.mockClear();
});

describe("VibeBuilder", () => {
  it("sends a new search, with the link's Tune it settings, to the router and the server", async () => {
    address.search = "v=late%20night%20drive&feel=sad";
    const asked = fakeServer();
    render(<VibeBuilder />);
    await waitFor(() => expect(asked.length).toBe(1));
    expect(asked[0].get("feel")).toBe("sad");

    fireEvent.change(screen.getByLabelText("What's the vibe?"), { target: { value: "gym hype" } });
    fireEvent.click(screen.getByRole("button", { name: "Make playlist" }));

    // The router gets the tuned link itself, so the settings survive however fast the answer is.
    expect(router.replace).toHaveBeenCalledWith("/vibe?v=gym%20hype&feel=sad", { scroll: false });
    await waitFor(() => expect(asked.length).toBe(2));
    expect(asked[1].get("vibe")).toBe("gym hype");
    expect(asked[1].get("feel")).toBe("sad");
  });
});

describe("VibeBuilder while a playlist loads", () => {
  it("keeps focus on the button pressed, marks the buttons unavailable and ignores more presses", async () => {
    address.search = "";
    let answer: (response: Response) => void = () => {};
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => (answer = resolve)));
    vi.stubGlobal("fetch", fetchMock);
    render(<VibeBuilder />);

    const chip = screen.getByRole("button", { name: "chill study" });
    chip.focus();
    fireEvent.click(chip);
    expect(document.activeElement).toBe(chip);
    expect(chip.getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByRole("button", { name: "Finding songs…" }).getAttribute("aria-disabled")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "gym hype" }));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const playlist = { vibe: "chill study", sourcePlaylistCount: 3, basedOn: "3", tracks: [], reserve: [], tuned: false };
    answer(new Response(JSON.stringify(playlist)));
    await waitFor(() => expect(chip.getAttribute("aria-disabled")).toBeNull());
    expect(document.activeElement).toBe(chip);
  });
});
