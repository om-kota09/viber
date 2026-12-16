// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LoadingPlaylist, { PLACEHOLDER_ROWS, SLOW_AFTER_MS } from "./LoadingPlaylist";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("LoadingPlaylist", () => {
  it("says what it's doing, with placeholder shapes hidden from screen readers", () => {
    const { container } = render(<LoadingPlaylist label="Finding songs for “rainy sunday”…" />);
    const label = screen.getByText(/Finding songs for “rainy sunday”/);
    expect(label.closest("[aria-hidden]")).toBeNull();
    // A row for each of the twelve songs to come.
    const rows = container.querySelector("ol");
    expect(rows?.getAttribute("aria-hidden")).toBe("true");
    expect(rows?.children.length).toBe(PLACEHOLDER_ROWS);
    expect(PLACEHOLDER_ROWS).toBe(12);
  });

  it("shows the header's shape, with a cover and four button shapes, right above the rows", () => {
    const { container } = render(<LoadingPlaylist label="Finding songs…" />);
    const header = container.querySelector("ol")?.previousElementSibling;
    expect(header?.textContent).toContain("Finding songs…");
    const cover = header?.firstElementChild?.firstElementChild;
    expect(cover?.getAttribute("aria-hidden")).toBe("true");
    const buttons = header?.lastElementChild;
    expect(buttons?.getAttribute("aria-hidden")).toBe("true");
    expect(buttons?.children.length).toBe(4);
  });

  it("leaves room for Refine it on pages that have it", () => {
    const { container } = render(<LoadingPlaylist label="Finding songs…" refinable />);
    const rows = container.querySelector("ol");
    const refine = rows?.previousElementSibling;
    expect(refine?.getAttribute("aria-hidden")).toBe("true");
    expect(refine?.children.length).toBe(2);
  });

  it("only says it's still looking once the search has taken a while", () => {
    render(<LoadingPlaylist label="Finding songs…" />);
    act(() => vi.advanceTimersByTime(SLOW_AFTER_MS - 1));
    expect(screen.queryByText(/Still looking/)).toBeNull();

    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByText(/Still looking/)).toBeTruthy();
  });
});
