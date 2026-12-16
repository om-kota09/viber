// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import RightNowVibe from "./RightNowVibe";

afterEach(cleanup);

describe("RightNowVibe", () => {
  it("is named starting with the words it shows, so voice control can find it", () => {
    render(<RightNowVibe />);
    const link = screen.getByRole("link");
    const shown = link.textContent!.trim();
    expect(link.getAttribute("aria-label")!.startsWith(shown)).toBe(true);
    expect(link.getAttribute("href")).toMatch(/^\/vibe\?v=/);
  });

  it("holds its place with a hidden stand-in of the same kind on the server, so nothing below moves", () => {
    const holder = document.createElement("div");
    holder.innerHTML = renderToString(<RightNowVibe />);
    const standIn = holder.firstElementChild!;
    render(<RightNowVibe />);

    expect(standIn.tagName).toBe(screen.getByRole("link").tagName);
    expect(standIn.getAttribute("aria-hidden")).toBe("true");
    expect(standIn.hasAttribute("href")).toBe(false);
    expect(standIn.textContent).toBe("A vibe for right now");
  });
});
