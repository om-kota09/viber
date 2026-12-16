// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NO_TUNING } from "@/lib/tune";
import TunePanel from "./TunePanel";

const genres = [
  { id: 152, name: "Rock", artworkUrl: null },
  { id: 129, name: "Jazz", artworkUrl: null },
];

/** Opens the panel the way a tap on its summary does (jsdom then fires "toggle" itself). */
function open(details: HTMLElement) {
  (details as HTMLDetailsElement).open = true;
}

function close(details: HTMLElement) {
  (details as HTMLDetailsElement).open = false;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("TunePanel", () => {
  it("names the feeling and counts the settings in its summary", () => {
    render(<TunePanel tuning={{ ...NO_TUNING, feeling: "calm", cleanOnly: true }} onChange={() => {}} />);
    expect(screen.getByText(/^Tune it/).textContent).toBe("Tune it · Feel: Calm · 2 settings on");
  });

  it("says it's updating in its summary while the playlist is remade", () => {
    render(<TunePanel tuning={{ ...NO_TUNING, decade: 1990 }} onChange={() => {}} updating />);
    expect(screen.getByText(/^Tune it/).textContent).toBe("Tune it · 1 setting on · Updating…");
  });

  it("says clean lyrics goes by Deezer's explicit tag rather than promising every song is clean", () => {
    const { container } = render(<TunePanel tuning={NO_TUNING} onChange={() => {}} />);
    expect(screen.getByRole("checkbox", { name: "Clean lyrics only (leave out songs marked explicit)" })).toBeTruthy();
    expect(container.textContent).toContain("songs Deezer hasn't rated stay in");
  });

  it("names a skip-genre chip “Skip Pop” and shows it as left out once pressed", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ genres: [{ id: 132, name: "Pop", artworkUrl: null }] }))));
    function Panel() {
      const [tuning, setTuning] = useState(NO_TUNING);
      return <TunePanel tuning={tuning} onChange={setTuning} />;
    }
    const { container } = render(<Panel />);
    open(container.querySelector("details")!);
    const pop = await screen.findByRole("button", { name: "Skip Pop" });
    expect(pop.getAttribute("aria-pressed")).toBe("false");
    expect(pop.querySelector("svg")).toBeNull();
    fireEvent.click(pop);
    const skipped = screen.getByRole("button", { name: "Skip Pop" });
    expect(skipped.getAttribute("aria-pressed")).toBe("true");
    expect(skipped.querySelector("svg")).not.toBeNull();
    expect(skipped.textContent).not.toContain("✕");
    fireEvent.click(skipped);
    expect(screen.getByRole("button", { name: "Skip Pop" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("tries the genre list again when reopened after it failed to load", async () => {
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        calls++;
        if (calls === 1) throw new TypeError("offline");
        return new Response(JSON.stringify({ genres }));
      }),
    );
    const { container } = render(<TunePanel tuning={NO_TUNING} onChange={() => {}} />);
    const details = container.querySelector("details")!;
    open(details);
    await screen.findByText("Couldn't load genres. Close and reopen Tune it to try again.");
    expect(screen.getByRole("combobox", { name: "Only one genre" })).toHaveProperty("disabled", true);
    close(details);
    await waitFor(() => expect((details as HTMLDetailsElement).open).toBe(false));
    open(details);
    await waitFor(() => expect(screen.getByRole("option", { name: "Jazz" })).toBeTruthy());
    expect(calls).toBe(2);
  });

  it("keeps one genre from the list, and leaves that choice out on the Genres page", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ genres }))));
    const onChange = vi.fn();
    const { container, unmount } = render(<TunePanel tuning={NO_TUNING} onChange={onChange} />);
    open(container.querySelector("details")!);
    const list = await screen.findByRole("combobox", { name: "Only one genre" });
    await waitFor(() => expect(list).toHaveProperty("disabled", false));
    fireEvent.change(list, { target: { value: "129" } });
    expect(onChange).toHaveBeenCalledWith({ ...NO_TUNING, onlyGenreId: 129 });
    unmount();
    render(<TunePanel tuning={NO_TUNING} onChange={() => {}} offerOnlyGenre={false} />);
    expect(screen.queryByRole("combobox", { name: "Only one genre" })).toBeNull();
  });
});

describe("TunePanel's blocked artists", () => {
  it("says why Block is greyed out once the list is full", () => {
    const ten = Array.from({ length: 10 }, (_, index) => `Artist ${index}`);
    const { rerender } = render(<TunePanel tuning={{ ...NO_TUNING, blockedArtists: ten.slice(1) }} onChange={() => {}} />);
    expect(screen.queryByText(/most Viber can block/)).toBeNull();
    const onChange = vi.fn();
    rerender(<TunePanel tuning={{ ...NO_TUNING, blockedArtists: ten }} onChange={onChange} />);
    const block = screen.getByRole("button", { name: "Block" });
    expect(block.getAttribute("aria-disabled")).toBe("true");
    block.focus();
    fireEvent.change(screen.getByLabelText("Artist to block"), { target: { value: "Drake" } });
    fireEvent.click(block);
    expect(onChange).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(block);
    expect(screen.getByText("That's the most Viber can block (10). Unblock one to add another.")).toBeTruthy();
  });
});

describe("TunePanel unblocking an artist", () => {
  it("keeps focus on the next blocked artist, then the name box", () => {
    function Panel() {
      const [tuning, setTuning] = useState({ ...NO_TUNING, blockedArtists: ["Drake", "Kanye"] });
      return <TunePanel tuning={tuning} onChange={setTuning} />;
    }
    render(<Panel />);
    fireEvent.click(screen.getByRole("button", { name: "Unblock Drake" }));
    expect(screen.queryByRole("button", { name: "Unblock Drake" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Unblock Kanye" }));
    fireEvent.click(screen.getByRole("button", { name: "Unblock Kanye" }));
    expect(document.activeElement).toBe(screen.getByLabelText("Artist to block"));
  });
});
