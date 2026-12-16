// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ActionToast, { TOAST_MS, useToast } from "./ActionToast";

/** A page with one toast, a text box and a button that trashes something with Undo. */
function Page({ onUndo }: { onUndo: () => void }) {
  const { toast, show, clear } = useToast();
  return (
    <>
      <input aria-label="Search" />
      <button type="button" onClick={() => show("Trashed “Hey”.", onUndo)}>
        Trash
      </button>
      <button type="button" onClick={() => show("Liked “Debaser”.")}>
        Like
      </button>
      <button
        type="button"
        onClick={() => {
          clear();
          show("Kept 2 of your 3 pins.");
        }}
      >
        Remake
      </button>
      <ActionToast toast={toast} onDismiss={clear} name="test" />
    </>
  );
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("ActionToast", () => {
  it("shows the message with Undo and Dismiss, and hides after 8 seconds", () => {
    render(<Page onUndo={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Trash" }));
    expect(screen.getByText("Trashed “Hey”.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Undo" }).getAttribute("aria-keyshortcuts")).toBe("Control+Z Meta+Z");
    expect(screen.getByRole("button", { name: "Dismiss" })).toBeTruthy();

    act(() => vi.advanceTimersByTime(TOAST_MS - 100));
    expect(screen.getByText("Trashed “Hey”.")).toBeTruthy();
    act(() => vi.advanceTimersByTime(200));
    expect(screen.queryByText("Trashed “Hey”.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("stays while keyboard focus is on it, and goes a little after focus leaves", () => {
    render(<Page onUndo={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Trash" }));
    act(() => screen.getByRole("button", { name: "Undo" }).focus());

    act(() => vi.advanceTimersByTime(TOAST_MS * 3));
    expect(screen.getByText("Trashed “Hey”.")).toBeTruthy();

    act(() => screen.getByLabelText("Search").focus());
    act(() => vi.advanceTimersByTime(TOAST_MS));
    expect(screen.queryByText("Trashed “Hey”.")).toBeNull();
  });

  it("gives a new message its own 8 seconds, and drops the old Undo", () => {
    render(<Page onUndo={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Trash" }));
    act(() => vi.advanceTimersByTime(TOAST_MS - 1000));
    fireEvent.click(screen.getByRole("button", { name: "Like" }));
    expect(screen.queryByText("Trashed “Hey”.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();

    act(() => vi.advanceTimersByTime(TOAST_MS - 1000));
    expect(screen.getByText("Liked “Debaser”.")).toBeTruthy();
  });

  it("gives a message shown right after a clear its own 8 seconds", () => {
    render(<Page onUndo={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Like" }));
    act(() => vi.advanceTimersByTime(TOAST_MS - 1000));
    fireEvent.click(screen.getByRole("button", { name: "Remake" }));
    act(() => vi.advanceTimersByTime(TOAST_MS - 1000));
    expect(screen.getByText("Kept 2 of your 3 pins.")).toBeTruthy();
  });

  it("presses Undo on Ctrl+Z or Cmd+Z, but not while typing in a text box", () => {
    const onUndo = vi.fn();
    render(<Page onUndo={onUndo} />);
    fireEvent.click(screen.getByRole("button", { name: "Trash" }));

    fireEvent.keyDown(screen.getByLabelText("Search"), { key: "z", ctrlKey: true });
    expect(onUndo).not.toHaveBeenCalled();

    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
    expect(onUndo).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document.body, { key: "z", metaKey: true });
    expect(onUndo).toHaveBeenCalledTimes(2);
  });

  it("leaves Ctrl+Z alone when there's nothing to undo", () => {
    render(<Page onUndo={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Like" }));
    const event = new KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true, cancelable: true });
    document.body.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  it("Dismiss hides it and puts focus back where it came from", () => {
    render(<Page onUndo={() => {}} />);
    const trash = screen.getByRole("button", { name: "Trash" });
    act(() => trash.focus());
    fireEvent.click(trash);
    const dismiss = screen.getByRole("button", { name: "Dismiss" });
    fireEvent.focus(dismiss, { relatedTarget: trash });
    act(() => dismiss.focus());
    fireEvent.click(dismiss);
    expect(screen.queryByText("Trashed “Hey”.")).toBeNull();
    expect(document.activeElement).toBe(trash);
  });

  it("keeps one live region, with the message in it", () => {
    const { container } = render(<Page onUndo={() => {}} />);
    expect(container.querySelectorAll('[aria-live="polite"]')).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Trash" }));
    const live = container.querySelectorAll('[aria-live="polite"]');
    expect(live).toHaveLength(1);
    expect(live[0].textContent).toBe("Trashed “Hey”.");
  });

  it("makes way when another toast on the page shows a message", () => {
    function TwoToasts() {
      const first = useToast();
      const second = useToast();
      return (
        <>
          <button type="button" onClick={() => first.show("Removed “Hey” from Liked songs.", () => {})}>
            Unlike
          </button>
          <button type="button" onClick={() => second.show("Trashed “Debaser”.")}>
            Trash
          </button>
          <ActionToast toast={first.toast} onDismiss={first.clear} name="first" />
          <ActionToast toast={second.toast} onDismiss={second.clear} name="second" />
        </>
      );
    }
    render(<TwoToasts />);
    fireEvent.click(screen.getByRole("button", { name: "Unlike" }));
    fireEvent.click(screen.getByRole("button", { name: "Trash" }));
    expect(screen.queryByText("Removed “Hey” from Liked songs.")).toBeNull();
    expect(screen.getByText("Trashed “Debaser”.")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Dismiss" })).toHaveLength(1);
  });
});
