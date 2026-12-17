// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toLikedRow } from "@/lib/librarySync";
import { resetAccountSyncForTests, signOut, SYNC_PROBLEM_MESSAGE } from "./accountSync";
import LibrarySync from "./LibrarySync";
import SiteNav from "./SiteNav";
import SyncPanel from "./SyncPanel";

vi.mock("next/navigation", () => ({ usePathname: () => "/liked" }));

// A stand-in Supabase client: the account's rows live in `remote`, and `failWrites` makes every
// upsert and delete fail the way the real client reports it (an error, not a throw).
type AuthCallback = (event: string, session: unknown) => void;
const mock = vi.hoisted(() => ({
  createClient: vi.fn(),
  authCallback: null as AuthCallback | null,
  remote: {} as Record<string, unknown[]>,
  failWrites: false,
  upserts: [] as Array<{ table: string; rows: unknown[] }>,
  signInWithOtp: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({ createClient: mock.createClient }));

function fakeClient() {
  const writeResult = async () => ({ error: mock.failWrites ? { message: "network down" } : null });
  return {
    auth: {
      onAuthStateChange: (callback: AuthCallback) => {
        mock.authCallback = callback;
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
      signInWithOtp: mock.signInWithOtp,
      signOut: mock.signOut,
    },
    from: (table: string) => ({
      select: () => ({
        order: () => ({ range: async () => ({ data: mock.remote[table] ?? [], error: null }) }),
      }),
      upsert: async (rows: unknown[]) => {
        mock.upserts.push({ table, rows });
        return writeResult();
      },
      delete: () => ({ eq: () => ({ in: writeResult }) }),
    }),
  };
}

const session = { user: { id: "user-1", email: "listener@example.com" } };

const likedHere = {
  id: 11,
  title: "Here Comes the Sun",
  artist: "The Beatles",
  album: "Abbey Road",
  artworkUrl: null,
  previewUrl: null,
  deezerUrl: "https://www.deezer.com/track/11",
  durationSeconds: 185,
  explicit: false,
  likedAt: 1_000,
};

function storedLiked(): Record<string, unknown> {
  return JSON.parse(localStorage.getItem("voober.liked") ?? "{}");
}

async function signIn() {
  await waitFor(() => expect(mock.authCallback).not.toBeNull());
  act(() => mock.authCallback?.("SIGNED_IN", session));
}

beforeEach(() => {
  resetAccountSyncForTests();
  mock.createClient.mockReset().mockImplementation(fakeClient);
  mock.authCallback = null;
  mock.remote = {};
  mock.failWrites = false;
  mock.upserts = [];
  mock.signInWithOtp.mockReset().mockResolvedValue({ data: {}, error: null });
  mock.signOut.mockReset().mockResolvedValue({ error: null });
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("without Supabase settings", () => {
  it("shows no sign-in anywhere and makes no requests", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    render(
      <>
        <SiteNav />
        <SyncPanel />
        <LibrarySync />
      </>,
    );
    await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(screen.queryByText(/sign in/i)).toBeNull();
    expect(screen.queryByText(/sync/i)).toBeNull();
    expect(mock.createClient).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("with Supabase settings", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  });

  it("offers Sign in to sync in the nav and on the page, and sends a link back to this page", async () => {
    render(
      <>
        <SiteNav />
        <SyncPanel />
        <LibrarySync />
      </>,
    );
    await waitFor(() => expect(mock.authCallback).not.toBeNull());
    act(() => mock.authCallback?.("INITIAL_SESSION", null));
    const navLink = await screen.findByRole("link", { name: "Sign in to sync" });
    expect(navLink.getAttribute("href")).toBe("/liked#sync");

    fireEvent.click(screen.getByText("Sign in to sync", { selector: "summary" }));
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "listener@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: /send sign-in link/i }));
    expect(await screen.findByText("Check your email.")).toBeTruthy();
    expect(mock.signInWithOtp).toHaveBeenCalledWith({
      email: "listener@example.com",
      options: { emailRedirectTo: `${window.location.origin}${window.location.pathname}`, shouldCreateUser: true },
    });
  });

  it("says what went wrong when the link can't be sent", async () => {
    mock.signInWithOtp.mockResolvedValue({
      data: {},
      error: { name: "AuthApiError", status: 400, code: "email_address_invalid", message: "invalid" },
    });
    render(<><SyncPanel /><LibrarySync /></>);
    await waitFor(() => expect(mock.authCallback).not.toBeNull());
    act(() => mock.authCallback?.("INITIAL_SESSION", null));
    fireEvent.click(await screen.findByText("Sign in to sync", { selector: "summary" }));
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "test@example.invalid" } });
    fireEvent.click(screen.getByRole("button", { name: /send sign-in link/i }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/doesn't look right/);
  });

  it("merges the account into this browser on sign-in and sends this browser's likes up", async () => {
    localStorage.setItem("voober.liked", JSON.stringify({ 11: likedHere }));
    const likedThere = { ...likedHere, id: 22, title: "Something", deezerUrl: "https://www.deezer.com/track/22" };
    mock.remote = { viber_liked_songs: [toLikedRow(likedThere)] };
    render(<LibrarySync />);
    await signIn();
    await waitFor(() => expect(Object.keys(storedLiked()).sort()).toEqual(["11", "22"]));
    expect(JSON.parse(localStorage.getItem("voober.votes") ?? "{}")).toEqual({ 11: "like", 22: "like" });
    await waitFor(() =>
      expect(mock.upserts).toEqual([
        { table: "viber_liked_songs", rows: [{ ...toLikedRow(likedHere), user_id: "user-1" }] },
      ]),
    );
  });

  it("keeps the browser's library and says so quietly when sending fails", async () => {
    localStorage.setItem("voober.liked", JSON.stringify({ 11: likedHere }));
    mock.failWrites = true;
    render(<LibrarySync />);
    await signIn();
    expect(await screen.findByText(SYNC_PROBLEM_MESSAGE)).toBeTruthy();
    expect(storedLiked()).toEqual({ 11: likedHere });
    // Remembered, so it's sent again later.
    expect(JSON.parse(localStorage.getItem("voober.sync-pending") ?? "{}")).toEqual({
      userId: "user-1",
      songs: [11],
      saved: [],
    });
  });

  it("keeps the browser's library on sign-out", async () => {
    localStorage.setItem("voober.liked", JSON.stringify({ 11: likedHere }));
    render(<><SyncPanel /><LibrarySync /></>);
    await signIn();
    expect(await screen.findByText("listener@example.com")).toBeTruthy();
    await act(async () => signOut());
    expect(mock.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(await screen.findByText("Sign in to sync", { selector: "summary" })).toBeTruthy();
    expect(storedLiked()).toEqual({ 11: likedHere });
  });
});
