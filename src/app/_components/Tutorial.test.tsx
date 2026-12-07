// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installMemoryStorage } from "@/test/memoryStorage";
import Tutorial from "./Tutorial";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

/** The home page's lit button, with a size so the tutorial can find it on screen. */
function HomePage() {
  return (
    <button type="button" data-tour="surprise" ref={(button) => {
        if (button) sized(button);
      }}>
      🎲 Surprise me
    </button>
  );
}

function sized(element: HTMLElement) {
  element.getBoundingClientRect = () => ({ top: 100, left: 100, width: 120, height: 40, bottom: 140, right: 220, x: 100, y: 100, toJSON: () => ({}) });
}

beforeEach(() => {
  installMemoryStorage(); // A first visit: the tutorial starts by itself.
  Element.prototype.scrollIntoView = () => {}; // jsdom doesn't lay pages out, so it has none.
});
afterEach(cleanup);

describe("Tutorial", () => {
  it.each(["Skip tutorial", "Escape"])("puts focus on the lit button when closed with %s", async (how) => {
    render(
      <>
        <HomePage />
        <Tutorial />
      </>,
    );
    const card = await screen.findByRole("dialog");
    expect(document.activeElement).toBe(card);

    await act(async () => {
      if (how === "Escape") fireEvent.keyDown(document, { key: "Escape" });
      else fireEvent.click(screen.getByRole("button", { name: "Skip tutorial" }));
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "🎲 Surprise me" }));
    expect(localStorage.getItem("voober.tutorial")).toBe("done");
  });

  it("still starts and closes when reading localStorage throws (Chrome and Edge with site data blocked)", async () => {
    // Seen in Edge: the home page and shared playlist links showed "This page couldn't load".
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new DOMException("Access is denied for this document.", "SecurityError");
      },
    });
    render(
      <>
        <HomePage />
        <Tutorial />
      </>,
    );
    expect(await screen.findByRole("dialog")).toBeTruthy();
    await act(async () => {
      fireEvent.keyDown(document, { key: "Escape" });
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
