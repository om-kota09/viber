// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LoadingPlaylist, { SLOW_AFTER_MS } from "./LoadingPlaylist";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("LoadingPlaylist", () => {
  it("says what it's doing, with placeholder rows hidden from screen readers", () => {
    const { container } = render(<LoadingPlaylist label="Finding songs for “rainy sunday”…" />);
    expect(screen.getByText(/Finding songs for “rainy sunday”/)).toBeTruthy();
    const rows = container.querySelector("ol");
    expect(rows?.getAttribute("aria-hidden")).toBe("true");
    expect(rows?.children.length).toBeGreaterThan(0);
  });

  it("only says it's still looking once the search has taken a while", () => {
    render(<LoadingPlaylist label="Finding songs…" />);
    act(() => vi.advanceTimersByTime(SLOW_AFTER_MS - 1));
    expect(screen.queryByText(/Still looking/)).toBeNull();

    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByText(/Still looking/)).toBeTruthy();
  });
});
