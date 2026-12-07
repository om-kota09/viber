// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Picker, { searchVooBer, type PickerItem } from "./Picker";

const item = (id: number, name: string): PickerItem => ({ id, name, detail: "Pixies", artworkUrl: null });

function renderPicker(search: (query: string) => Promise<PickerItem[]>) {
  render(
    <Picker question="Which songs do you love?" placeholder="" noun="songs" search={search} busy={false} onMakePlaylist={() => {}} />,
  );
}

async function searchFor(text: string) {
  fireEvent.change(screen.getByLabelText("Which songs do you love?"), { target: { value: text } });
  await act(async () => fireEvent.submit(screen.getByLabelText("Which songs do you love?").closest("form")!));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Picker", () => {
  it("shows the newest search's results even when an earlier search answers last", async () => {
    let answerSlowSearch: (items: PickerItem[]) => void = () => {};
    const search = vi
      .fn()
      .mockReturnValueOnce(new Promise<PickerItem[]>((resolve) => (answerSlowSearch = resolve)))
      .mockResolvedValueOnce([item(2, "Debaser")]);
    renderPicker(search);

    await searchFor("pixies hey");
    await searchFor("debaser");
    await act(async () => answerSlowSearch([item(1, "Hey")]));

    expect(screen.getByRole("list", { name: "Results for “debaser”" })).toBeTruthy();
    expect(screen.queryByText("Hey")).toBeNull();
  });

  it("keeps saying what to do when the box is cleared while a search is on its way", async () => {
    let answerSlowSearch: (items: PickerItem[]) => void = () => {};
    const search = vi.fn().mockReturnValueOnce(new Promise<PickerItem[]>((resolve) => (answerSlowSearch = resolve)));
    renderPicker(search);

    await searchFor("pixies hey");
    await searchFor("");
    await act(async () => answerSlowSearch([item(1, "Hey")]));

    expect(screen.getByText("Type something to search for.")).toBeTruthy();
    expect(screen.queryByText("Hey")).toBeNull();
  });

  it("keeps keyboard focus on the picks when one is removed, then on the search box", async () => {
    renderPicker(async () => [item(1, "Hey"), item(2, "Debaser")]);
    await searchFor("pixies");
    fireEvent.click(screen.getByRole("button", { name: "Add Hey" }));
    fireEvent.click(screen.getByRole("button", { name: "Add Debaser" }));

    fireEvent.click(screen.getByRole("button", { name: "Remove Hey" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Remove Debaser" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove Debaser" }));
    expect(document.activeElement).toBe(screen.getByLabelText("Which songs do you love?"));
  });
});

describe("Picker adding picks", () => {
  it("keeps focus on + Add as it turns into Added, and won't add a song twice", async () => {
    renderPicker(async () => [item(1, "Hey")]);
    await searchFor("pixies");
    const add = screen.getByRole("button", { name: "Add Hey" });
    add.focus();
    fireEvent.click(add);
    const added = screen.getByRole("button", { name: "Hey added" });
    expect(document.activeElement).toBe(added);
    expect(added.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(added);
    expect(screen.getAllByRole("button", { name: "Remove Hey" })).toHaveLength(1);
  });
});

describe("searchVooBer", () => {
  it("gives the general message, not a parsing error, when the answer is a hosting error page", async () => {
    vi.stubGlobal("fetch", async () => new Response("<html>504 Gateway Timeout</html>", { status: 504 }));
    await expect(searchVooBer("/api/songs", "debaser", "songs")).rejects.toThrow("Something went wrong. Try again.");
  });
});
