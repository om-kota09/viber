// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import HowItWorksPage from "./page";

afterEach(cleanup);

describe("How it works", () => {
  it("keeps the fit score table in its own scrolling box, which keyboard users can reach", () => {
    // At 320 px the table was wider than the page, so the whole page scrolled sideways.
    render(<HowItWorksPage />);
    const box = screen.getByRole("region", { name: "Fit score scale" });
    expect(box.tabIndex).toBe(0);
    const table = within(box).getByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(4);
    expect(within(table).getByText("Exploratory pick")).toBeTruthy();
  });

  it("doesn't promise that clean lyrics only catches every explicit song", () => {
    const { container } = render(<HowItWorksPage />);
    expect(container.textContent).toContain("has no rating on Deezer; those stay in");
    expect(container.textContent).toContain("It isn't a guarantee.");
  });
});
