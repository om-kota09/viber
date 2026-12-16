// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installMemoryStorage } from "@/test/memoryStorage";
import HomePage from "./page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

afterEach(cleanup);

describe("Home page", () => {
  it("starts with a vibe box that opens the Vibe page with what was typed", () => {
    installMemoryStorage();
    render(<HomePage />);

    const box = screen.getByRole("textbox", { name: "What's the vibe?" }) as HTMLInputElement;
    expect(box.name).toBe("v");
    expect(box.required).toBe(true);
    const form = box.closest("form")!;
    expect(form.getAttribute("action")).toBe("/vibe");
    expect(within(form).getByRole("button", { name: "Make playlist" }).getAttribute("type")).toBe("submit");
  });

  it("offers four vibes to try, each a link to its playlist, and no Describe a vibe card", () => {
    installMemoryStorage();
    render(<HomePage />);

    const tries = ["late night drive", "rainy sunday morning", "gym hype", "chill study"].map((vibe) =>
      screen.getByRole("link", { name: vibe }),
    );
    expect(tries.map((link) => link.getAttribute("href"))).toEqual([
      "/vibe?v=late%20night%20drive",
      "/vibe?v=rainy%20sunday%20morning",
      "/vibe?v=gym%20hype",
      "/vibe?v=chill%20study",
    ]);
    expect(screen.queryByRole("link", { name: /Describe a vibe/ })).toBeNull();
    const others = within(screen.getByRole("region", { name: "Or start from" })).getAllByRole("link");
    expect(others.map((link) => link.getAttribute("href"))).toEqual(["/songs", "/artists", "/genres", "/explore"]);
  });
});
