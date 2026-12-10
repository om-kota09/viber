// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import ShareMenu from "./ShareMenu";

afterEach(cleanup);

function renderMenu() {
  render(
    <ShareMenu>
      <button type="button">🔗 Copy link</button>
    </ShareMenu>,
  );
  return screen.getByRole("button", { name: /Share & export/ });
}

describe("ShareMenu", () => {
  it("hides the sharing buttons until it's pressed, then shows them under it", () => {
    const toggle = renderMenu();
    expect(screen.queryByRole("button", { name: "🔗 Copy link" })).toBeNull();
    expect(toggle.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(toggle);

    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    const panel = screen.getByRole("group", { name: "Share and export" });
    expect(toggle.getAttribute("aria-controls")).toBe(panel.id);
    expect(screen.getByRole("button", { name: "🔗 Copy link" })).toBeTruthy();
  });

  it("stays open after a button inside is used, so its message stays in view", () => {
    const toggle = renderMenu();
    fireEvent.click(toggle);

    fireEvent.click(screen.getByRole("button", { name: "🔗 Copy link" }));

    expect(screen.getByRole("button", { name: "🔗 Copy link" })).toBeTruthy();
  });

  it("closes on a second press, or on Escape with focus back on the toggle", () => {
    const toggle = renderMenu();
    fireEvent.click(toggle);
    fireEvent.click(toggle);
    expect(screen.queryByRole("group")).toBeNull();

    fireEvent.click(toggle);
    const inside = screen.getByRole("button", { name: "🔗 Copy link" });
    inside.focus();
    fireEvent.keyDown(inside, { key: "Escape" });

    expect(screen.queryByRole("group")).toBeNull();
    expect(document.activeElement).toBe(toggle);
  });
});
