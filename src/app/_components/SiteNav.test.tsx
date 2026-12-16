// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import SiteNav from "./SiteNav";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

afterEach(cleanup);

describe("SiteNav", () => {
  it("calls the Vibe page “A vibe”", () => {
    render(<SiteNav />);
    expect(screen.getByRole("link", { name: "A vibe" }).getAttribute("href")).toBe("/vibe");
    expect(screen.queryByRole("link", { name: "A mood" })).toBeNull();
  });

  it("keeps the full names of Liked songs and Saved playlists for screen readers, though phones show one word", () => {
    render(<SiteNav />);
    expect(screen.getByRole("link", { name: "Liked songs" }).getAttribute("href")).toBe("/liked");
    expect(screen.getByRole("link", { name: "Saved playlists" }).getAttribute("href")).toBe("/saved");
  });
});
