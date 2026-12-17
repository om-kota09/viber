"use client";

// Optional sign-in that syncs the library between devices. Only switched on when the deployment
// sets NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY; without them nothing
// here loads Supabase or touches the network, and no sign-in shows anywhere.
//
// Signed in, every change still goes to localStorage first (instant, and it works offline), then
// is sent to the account in the background. On load and on sign-in the account's copy is read and
// merged in (src/lib/librarySync.ts has the rules). A send that fails keeps the change in this
// browser, remembers it as pending (in localStorage too), and tries again on the next change, when
// the connection comes back, or on the next visit. Signing out leaves the browser's copy as it is.

import { useSyncExternalStore } from "react";
import type { AuthError, Session, SupabaseClient } from "@supabase/supabase-js";
import {
  applyPush,
  changedBetween,
  changesToPush,
  DISLIKED_TABLE,
  isEmptyPush,
  LIKED_TABLE,
  libraryFromRows,
  mergeSynced,
  readPending,
  SAVED_TABLE,
  type SyncedLibrary,
  type SyncPush,
} from "@/lib/librarySync";
import { syncSettings } from "@/lib/syncSettings";
import { onSyncedPartsWritten, readSyncedParts, writeSyncedParts } from "./library";

export type AccountState =
  | { status: "off" }
  | { status: "loading" }
  | { status: "signedOut" }
  | { status: "signedIn"; email: string };

const OFF: AccountState = { status: "off" };
const LOADING: AccountState = { status: "loading" };
const SIGNED_OUT: AccountState = { status: "signedOut" };

/** The message shown when the account couldn't be updated or read. */
export const SYNC_PROBLEM_MESSAGE = "Couldn't sync — kept on this device";

const PENDING_KEY = "voober.sync-pending";
/** Waits this long after a change before sending, so a burst of changes goes in one go. */
const PUSH_DELAY_MS = 400;
/** Rows per request: well under the API's limits, and the account's row caps. */
const CHUNK = 500;
const PAGE = 1000;

let started = false;
let state: AccountState | null = null;
let linkProblem: string | null = null;
const stateListeners = new Set<() => void>();
const problemListeners = new Set<(message: string) => void>();

let clientPromise: Promise<SupabaseClient> | null = null;
let userId: string | null = null;
/** The user whose library this page has already merged, so a repeat sign-in event doesn't redo it. */
let mergedUserId: string | null = null;
/** What the account holds, as far as this page knows; null until it's been read. */
let knownRemote: SyncedLibrary | null = null;
/** The library as this page last saw it, to tell which songs and playlists a write changed. */
let lastSeen: SyncedLibrary = { liked: {}, disliked: {}, saved: {} };
let pending = { songs: new Set<number>(), saved: new Set<string>(), userId: null as string | null };
let applyingMerge = false;
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let syncing = false;
let pushing = false;
let pushAgain = false;
let failing = false;
let stopListening: Array<() => void> = [];

function getState(): AccountState {
  return state ?? (syncSettings() ? LOADING : OFF);
}

function setState(next: AccountState) {
  state = next;
  stateListeners.forEach((listener) => listener());
}

function subscribeState(listener: () => void) {
  stateListeners.add(listener);
  return () => stateListeners.delete(listener);
}

const serverState = () => OFF;

/** Whether sign-in is available here and who is signed in. "off" on the server and when not set up. */
export function useAccount(): AccountState {
  return useSyncExternalStore(subscribeState, getState, serverState);
}

/** A problem with the sign-in link the listener just opened (expired, already used), if any. */
export function signInLinkProblem(): string | null {
  return linkProblem;
}

/** Calls `listener` with a short message when syncing fails (once until it works again). */
export function onSyncProblem(listener: (message: string) => void): () => void {
  problemListeners.add(listener);
  return () => problemListeners.delete(listener);
}

function reportProblem() {
  if (failing) return;
  failing = true;
  problemListeners.forEach((listener) => listener(SYNC_PROBLEM_MESSAGE));
}

function getClient(): Promise<SupabaseClient> | null {
  const settings = syncSettings();
  if (!settings) return null;
  clientPromise ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(settings.url, settings.key, {
      auth: {
        // The link opens a page here with the session in its #fragment (never sent to a server),
        // and the client reads it from there. The implicit flow, not PKCE, so the link still works
        // when the mail app opens it in a different browser from the one that asked for it.
        flowType: "implicit",
        detectSessionInUrl: true,
        persistSession: true,
        autoRefreshToken: true,
      },
    }),
  );
  return clientPromise;
}

function loadPending() {
  let stored: unknown = null;
  try {
    stored = JSON.parse(localStorage.getItem(PENDING_KEY) ?? "null");
  } catch {
    stored = null;
  }
  const read = readPending(stored);
  pending = { songs: new Set(read.songs), saved: new Set(read.saved), userId: read.userId };
}

function savePending() {
  try {
    if (pending.songs.size === 0 && pending.saved.size === 0) localStorage.removeItem(PENDING_KEY);
    else {
      localStorage.setItem(
        PENDING_KEY,
        JSON.stringify({ userId: pending.userId, songs: [...pending.songs], saved: [...pending.saved] }),
      );
    }
  } catch {
    // Blocked storage: pending changes are then kept for this visit only, like the library itself.
  }
}

/** Reads an error the sign-in link brought back in the address (#error_code=…) and clears it. */
function readLinkProblem() {
  const hash = window.location.hash.slice(1);
  if (!hash.includes("error")) return;
  const params = new URLSearchParams(hash);
  const code = params.get("error_code");
  const description = params.get("error_description");
  if (!params.get("error") && !code) return;
  linkProblem =
    code === "otp_expired"
      ? "That sign-in link has expired or was already used. Send yourself a new one."
      : `Sign-in didn't finish${description ? `: ${description}` : ""}. Send yourself a new link.`;
  window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
}

/**
 * Starts sign-in and sync for this page: once per page, and only when sync is set up here.
 * Rendered from the layout, so every page picks up a sign-in link and keeps the library in step.
 */
export function startAccountSync() {
  if (started || !syncSettings()) return;
  started = true;
  readLinkProblem();
  loadPending();
  lastSeen = readSyncedParts();
  const onOnline = () => {
    if (userId && !knownRemote) void fullSync();
    else schedulePush();
  };
  window.addEventListener("online", onOnline);
  stopListening = [onSyncedPartsWritten(noteLocalWrite), () => window.removeEventListener("online", onOnline)];
  void getClient()?.then(
    (client) => {
      client.auth.onAuthStateChange((_event, session) => {
        // Calling the client from inside this callback can deadlock it, so wait a tick.
        setTimeout(() => void onSession(session), 0);
      });
    },
    () => {
      setState(SIGNED_OUT);
      reportProblem();
    },
  );
}

async function onSession(session: Session | null) {
  const user = session?.user;
  if (!user) {
    userId = null;
    mergedUserId = null;
    knownRemote = null;
    if (pushTimer) clearTimeout(pushTimer);
    setState(SIGNED_OUT);
    return;
  }
  userId = user.id;
  setState({ status: "signedIn", email: user.email ?? "your account" });
  if (mergedUserId !== user.id) {
    mergedUserId = user.id;
    await fullSync();
  }
}

/** After this page changes the library: remembers what changed and sends it if signed in. */
function noteLocalWrite() {
  const now = readSyncedParts();
  const changes = changedBetween(lastSeen, now);
  lastSeen = now;
  if (applyingMerge || !userId) return;
  if (pending.userId !== userId) {
    pending = { songs: new Set(), saved: new Set(), userId };
  }
  changes.songs.forEach((id) => pending.songs.add(id));
  changes.saved.forEach((id) => pending.saved.add(id));
  savePending();
  schedulePush();
}

function schedulePush() {
  if (!userId) return;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    pushTimer = null;
    void pushPending();
  }, PUSH_DELAY_MS);
}

function chunks<T>(list: T[]): T[][] {
  const result: T[][] = [];
  for (let start = 0; start < list.length; start += CHUNK) result.push(list.slice(start, start + CHUNK));
  return result;
}

async function readTable(client: SupabaseClient, table: string, order: string): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await client
      .from(table)
      .select("*")
      .order(order)
      .range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

/** Sends `push` for `owner`; throws on the first request that fails. */
async function send(client: SupabaseClient, owner: string, push: SyncPush) {
  const withOwner = <T extends object>(rows: T[]) => rows.map((row) => ({ ...row, user_id: owner }));
  const requests: Array<() => PromiseLike<{ error: unknown }>> = [
    ...chunks(push.likedDeletes).map(
      (ids) => () => client.from(LIKED_TABLE).delete().eq("user_id", owner).in("song_id", ids),
    ),
    ...chunks(push.dislikedDeletes).map(
      (ids) => () => client.from(DISLIKED_TABLE).delete().eq("user_id", owner).in("song_id", ids),
    ),
    ...chunks(push.savedDeletes).map(
      (ids) => () => client.from(SAVED_TABLE).delete().eq("user_id", owner).in("playlist_id", ids),
    ),
    ...chunks(push.likedUpserts).map(
      (rows) => () => client.from(LIKED_TABLE).upsert(withOwner(rows), { onConflict: "user_id,song_id" }),
    ),
    ...chunks(push.dislikedUpserts).map(
      (rows) => () => client.from(DISLIKED_TABLE).upsert(withOwner(rows), { onConflict: "user_id,song_id" }),
    ),
    ...chunks(push.savedUpserts).map(
      (rows) => () => client.from(SAVED_TABLE).upsert(withOwner(rows), { onConflict: "user_id,playlist_id" }),
    ),
  ];
  for (const request of requests) {
    const { error } = await request();
    if (error) throw error;
  }
}

/** Reads the account, merges it with this browser's library, keeps the result here and sends the rest. */
async function fullSync() {
  const owner = userId;
  const clientReady = getClient();
  if (!owner || !clientReady) return;
  if (syncing) return;
  syncing = true;
  try {
    const client = await clientReady;
    const [liked, disliked, saved] = await Promise.all([
      readTable(client, LIKED_TABLE, "song_id"),
      readTable(client, DISLIKED_TABLE, "song_id"),
      readTable(client, SAVED_TABLE, "playlist_id"),
    ]);
    if (userId !== owner) return;
    const remote = libraryFromRows({ liked, disliked, saved });
    if (pending.userId !== owner) {
      // Left over from another account on this browser: not this account's changes to make.
      pending = { songs: new Set(), saved: new Set(), userId: owner };
    }
    const local = readSyncedParts();
    const merged = mergeSynced(local, remote, { songs: [...pending.songs], saved: [...pending.saved] });
    const changedHere = changedBetween(local, merged);
    if (changedHere.songs.length > 0 || changedHere.saved.length > 0) {
      applyingMerge = true;
      try {
        writeSyncedParts(merged);
      } finally {
        applyingMerge = false;
      }
      lastSeen = readSyncedParts();
    }
    knownRemote = remote;
    const push = changesToPush(merged, remote);
    push.likedUpserts.forEach((row) => pending.songs.add(row.song_id));
    push.dislikedUpserts.forEach((row) => pending.songs.add(row.song_id));
    push.likedDeletes.forEach((id) => pending.songs.add(id));
    push.dislikedDeletes.forEach((id) => pending.songs.add(id));
    push.savedUpserts.forEach((row) => pending.saved.add(row.playlist_id));
    push.savedDeletes.forEach((id) => pending.saved.add(id));
    savePending();
    failing = false;
  } catch {
    reportProblem();
    return;
  } finally {
    syncing = false;
  }
  await pushPending();
}

/** Sends what changed here and isn't in the account yet. */
async function pushPending() {
  const owner = userId;
  const clientReady = getClient();
  if (!owner || !knownRemote || !clientReady || pending.userId !== owner) return;
  if (pushing) {
    pushAgain = true;
    return;
  }
  const only = { songs: [...pending.songs], saved: [...pending.saved] };
  if (only.songs.length === 0 && only.saved.length === 0) return;
  pushing = true;
  try {
    const push = changesToPush(readSyncedParts(), knownRemote, only);
    if (!isEmptyPush(push)) await send(await clientReady, owner, push);
    if (userId !== owner || !knownRemote) return;
    knownRemote = applyPush(knownRemote, push);
    // Whatever changed again while this was on its way stays pending for the next send.
    const left = changesToPush(readSyncedParts(), knownRemote, only);
    const stillSongs = new Set<number>([
      ...left.likedUpserts.map((row) => row.song_id),
      ...left.dislikedUpserts.map((row) => row.song_id),
      ...left.likedDeletes,
      ...left.dislikedDeletes,
    ]);
    const stillSaved = new Set<string>([...left.savedUpserts.map((row) => row.playlist_id), ...left.savedDeletes]);
    only.songs.forEach((id) => {
      if (!stillSongs.has(id)) pending.songs.delete(id);
    });
    only.saved.forEach((id) => {
      if (!stillSaved.has(id)) pending.saved.delete(id);
    });
    savePending();
    failing = false;
  } catch {
    reportProblem();
  } finally {
    pushing = false;
  }
  if (pushAgain) {
    pushAgain = false;
    schedulePush();
  }
}

/** A sign-in error in words a listener can act on. */
function describeSignInError(error: AuthError): string {
  if (error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit" || error.status === 429) {
    return "Too many sign-in emails just now. Wait a minute, then try again.";
  }
  if (error.code === "email_address_invalid") return "That email address doesn't look right. Check it and try again.";
  if (error.code === "email_address_not_authorized") {
    return "Sign-in emails can only go to a few approved addresses while Viber's email is being set up. Your library stays in this browser.";
  }
  if (error.code === "signup_disabled" || error.code === "otp_disabled" || error.code === "email_provider_disabled") {
    return "Signing in by email is switched off for Viber right now. Your library stays in this browser.";
  }
  if (error.name === "AuthRetryableFetchError" || !error.status) {
    return "Couldn't reach the sign-in service. Check your connection and try again.";
  }
  return `Couldn't send the link (${error.message}). Try again in a minute.`;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Emails a sign-in link that comes back to this page. Returns null when sent, or what went wrong. */
export async function sendSignInLink(email: string): Promise<string | null> {
  const address = email.trim();
  if (!EMAIL_PATTERN.test(address) || address.length > 254) {
    return "Enter your email address, like name@example.com.";
  }
  const clientReady = getClient();
  if (!clientReady) return "Sign-in isn't set up here.";
  try {
    const client = await clientReady;
    const { error } = await client.auth.signInWithOtp({
      email: address,
      options: {
        // Back to this same page, on whichever address Viber is open at (the live site or localhost).
        emailRedirectTo: `${window.location.origin}${window.location.pathname}`,
        shouldCreateUser: true,
      },
    });
    if (error) return describeSignInError(error);
    linkProblem = null;
    return null;
  } catch {
    return "Couldn't reach the sign-in service. Check your connection and try again.";
  }
}

/** Signs out on this browser only. The library stays here as it is. */
export async function signOut(): Promise<void> {
  const clientReady = getClient();
  if (!clientReady) return;
  const client = await clientReady;
  await client.auth.signOut({ scope: "local" }).catch(() => undefined);
  // The sign-out event does this too; doing it here means the page never waits on the network.
  await onSession(null);
}

/** Puts everything back as a fresh page would have it, between tests. */
export function resetAccountSyncForTests() {
  stopListening.forEach((stop) => stop());
  stopListening = [];
  started = false;
  state = null;
  linkProblem = null;
  stateListeners.clear();
  problemListeners.clear();
  clientPromise = null;
  userId = null;
  mergedUserId = null;
  knownRemote = null;
  lastSeen = { liked: {}, disliked: {}, saved: {} };
  pending = { songs: new Set(), saved: new Set(), userId: null };
  applyingMerge = false;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = null;
  syncing = false;
  pushing = false;
  pushAgain = false;
  failing = false;
}
