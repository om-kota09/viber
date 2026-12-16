// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { installMemoryStorage } from "@/test/memoryStorage";
import RecentPlaylists from "./RecentPlaylists";

const recent = [
  { href: "/vibe?v=road%20trip&feel=calm", title: "road trip · Calm", madeAt: 2 },
  { href: "/vibe?v=gym%20hype", title: "gym hype", madeAt: 1 },
];

let storage: Storage;
beforeEach(() => {
  storage = installMemoryStorage();
  storage.setItem("voober.recent", JSON.stringify(recent));
});
afterEach(cleanup);

describe("RecentPlaylists", () => {
  it("lets one mistaken Clear be undone, keeping focus in the section", () => {
    render(<RecentPlaylists />);
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(storage.getItem("voober.recent")).toBe("[]");
    expect(screen.queryByRole("link", { name: "Road trip · Calm" })).toBeNull();
    expect(screen.getByText(/Cleared your recent playlists/)).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Undo" }));

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(JSON.parse(storage.getItem("voober.recent") ?? "[]")).toEqual(recent);
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "Road trip · Calm" }));
    expect(screen.queryByText(/Cleared your recent playlists/)).toBeNull();
  });

  it("shows nothing on a first visit, and unmarks the page so no room is kept for it", () => {
    storage.removeItem("voober.recent");
    document.documentElement.setAttribute("data-has-recent", "");
    const { container } = render(<RecentPlaylists />);
    expect(container.textContent).toBe("");
    expect(screen.queryByRole("heading")).toBeNull();
    expect(document.documentElement.hasAttribute("data-has-recent")).toBe(false);
  });

  it("keeps the page's mark in step with the list through Clear and Undo", () => {
    render(<RecentPlaylists />);
    expect(document.documentElement.getAttribute("data-has-recent")).toBe("2");
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(document.documentElement.hasAttribute("data-has-recent")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(document.documentElement.getAttribute("data-has-recent")).toBe("2");
  });
});
