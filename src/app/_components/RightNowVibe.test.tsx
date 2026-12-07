// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import RightNowVibe from "./RightNowVibe";

afterEach(cleanup);

describe("RightNowVibe", () => {
  it("is named starting with the words it shows, so voice control can find it", () => {
    render(<RightNowVibe />);
    const link = screen.getByRole("link");
    const shown = link.textContent!.replace("🕗", "").trim();
    expect(link.getAttribute("aria-label")!.startsWith(shown)).toBe(true);
    expect(link.getAttribute("href")).toMatch(/^\/vibe\?v=/);
  });
});
