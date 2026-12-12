"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { titleWithFeeling } from "@/lib/feelings";
import { leaveOutDisliked, type VibePlaylist } from "@/lib/recommend";
import { applyRefinement, parseRefinement, withinBlockLimit } from "@/lib/refine";
import { tuneToTaste } from "@/lib/taste";
import { linkWithTuning, MAX_BLOCKED_ARTISTS, NO_TUNING, tuningFromLink, tuningParams, type Tuning } from "@/lib/tune";
import { track } from "./analytics";
import { dislikedSongIds, tasteArtists } from "./library";

/** How long Tune it waits after the last change before remaking the playlist, so a few quick taps make one request. */
const TUNE_PAUSE_MS = 600;

export type PlaylistStatus =
  | { kind: "idle" }
  | { kind: "loading"; label: string }
  /** `retryable`: the connection or the server failed, so the same request may work if tried again. */
  | { kind: "error"; message: string; retryable?: boolean }
  /** `link`: the page address that makes this playlist, with its tuning, on pages that have one. */
  | { kind: "done"; playlist: VibePlaylist; link?: string };

/**
 * Puts the playlist's link in the address bar (where the page's own search may not have landed
 * yet), so Copy link and bookmarks carry its tuning, and keeps the tab's title naming the same
 * feeling as a link to this page would ("(Calm)").
 */
function showLink(link: string, tuning: Tuning) {
  if (link !== window.location.pathname + window.location.search) {
    window.history.replaceState(null, "", link + window.location.hash);
  }
  const title = titleWithFeeling(document.title, tuning.feeling);
  if (title !== document.title) document.title = title;
}

/**
 * Loads playlists from /api/playlist, with the page's "Tune it" settings, and tracks their state.
 * Pages whose address makes the playlist pass the tuning their link carried as `linkedTuning`;
 * their address then keeps the current tuning, so Copy link and bookmarks share it too.
 */
export function usePlaylist(linkedTuning?: Tuning) {
  const [status, setStatus] = useState<PlaylistStatus>({ kind: "idle" });
  const [tuning, setTuning] = useState<Tuning>(linkedTuning ?? NO_TUNING);
  const keepsLink = linkedTuning !== undefined;
  // What "Refine it" understood last time, shown above the refined playlist.
  const [refineNote, setRefineNote] = useState("");
  // The last request, so "Refine it" can make the same playlist again with new settings.
  const lastRequest = useRef<{ query: string; label: string } | null>(null);
  // Only the newest request's answer counts, so a slow earlier one can't replace it.
  const latest = useRef(0);
  // A Tune it change waiting to remake the playlist (see changeTuning).
  const pendingTune = useRef<ReturnType<typeof setTimeout> | null>(null);

  function cancelPendingTune() {
    if (pendingTune.current) clearTimeout(pendingTune.current);
    pendingTune.current = null;
  }

  /**
   * `pagePath` is the page address this playlist belongs to, without tuning; when it's left out,
   * it's the address the page is at now (for refining the playlist already on screen).
   */
  const fetchPlaylist = useCallback(
    async (query: string, label: string, withTuning: Tuning, pagePath?: string) => {
      const mine = ++latest.current;
      // Worked out now: the page's own search may still be on its way into the address bar.
      const link = keepsLink
        ? linkWithTuning(pagePath ?? window.location.pathname + window.location.search, withTuning)
        : undefined;
      lastRequest.current = { query, label };
      setStatus({ kind: "loading", label });
      try {
        const tuned = tuningParams(withTuning).toString();
        const response = await fetch(`/api/playlist?${query}${tuned ? `&${tuned}` : ""}`);
        // An answer that isn't Viber's own (a hosting error page) gets the general message below.
        const body = await response.json().catch(() => ({}));
        if (mine !== latest.current) return;
        if (!response.ok) {
          setStatus({
            kind: "error",
            message: body.error ?? "Something went wrong. Try again.",
            // A busy or failing server (or a rate limit) may answer next time; bad words won't.
            retryable: response.status >= 500 || response.status === 429,
          });
          return;
        }
        // A page moving to `pagePath` has already sent the router there with this tuning; changing
        // the address under the router mid-navigation stops it updating the tab's title.
        if (link && pagePath === undefined) showLink(link, withTuning);
        // This listener's own dislikes and likes reorder it here, in their browser only.
        const yours = tuneToTaste(leaveOutDisliked(body as VibePlaylist, dislikedSongIds()), tasteArtists());
        setStatus({ kind: "done", playlist: yours, link });
        track("playlist");
      } catch {
        if (mine !== latest.current) return;
        setStatus({ kind: "error", message: "Couldn't reach Viber. Check your connection and try again.", retryable: true });
      }
    },
    [keepsLink],
  );

  /**
   * `query` is the API's query string, such as "vibe=..."; `label` describes the wait. `pagePath`
   * is the page address that makes this playlist ("/vibe?v=..."), when the page is moving to it.
   */
  const load = useCallback(
    (query: string, label: string, pagePath?: string) => {
      if (pendingTune.current) clearTimeout(pendingTune.current);
      pendingTune.current = null;
      setRefineNote("");
      return fetchPlaylist(query, label, tuning, pagePath);
    },
    [fetchPlaylist, tuning],
  );

  /** The page address that makes a playlist, with the current tuning, for the page's own search to go to. */
  const tunedLink = useCallback((pagePath: string) => linkWithTuning(pagePath, tuning), [tuning]);

  /** "Refine it": applies plain words like "no rap, only 2000s" and makes the same playlist again. */
  function refine(text: string) {
    const refinement = withinBlockLimit(tuning, parseRefinement(text));
    const missed = refinement.notUnderstood.map((part) => `“${part}”`).join(", ");
    // Artists that didn't fit under the blocking limit, said plainly instead of claimed as applied.
    const tooMany = refinement.tooMany.map((name) => `“${name}”`).join(", ");
    const full = tooMany
      ? ` Can't block ${tooMany}: up to ${MAX_BLOCKED_ARTISTS} artists can be blocked. Unblock one in Tune it first.`
      : "";
    // "80s and 90s": Tune it holds one era, so the later one wins; say which was left out.
    const replaced = refinement.replaced.map((said) => `“${said}”`).join(", ");
    const oneAtATime = replaced
      ? ` Left out ${replaced}: Tune it keeps one era, genre, feeling and popularity at a time.`
      : "";
    if (refinement.understood.length === 0) {
      setRefineNote(
        full
          ? `${full.trim()}${missed ? ` Didn't understand ${missed}.` : ""}`
          : missed
            ? `Didn't understand ${missed}. Try things like “no rap”, “only 90s”, “deep cuts”, “calmer”, “clean” or “no Drake”.`
            : "Type how to change it, like “no rap, only 90s”.",
      );
      return;
    }
    cancelPendingTune();
    const nextTuning = applyRefinement(tuning, refinement);
    setTuning(nextTuning);
    setRefineNote(
      `Applied: ${refinement.understood.join(", ")}.${oneAtATime}${full}${missed ? ` Didn't understand ${missed}.` : ""}`,
    );
    if (lastRequest.current) {
      fetchPlaylist(lastRequest.current.query, "Refining the playlist…", nextTuning);
    }
  }

  /**
   * A change in the Tune it panel: remakes the playlist on screen with it, after a short pause, so
   * the change shows right away instead of waiting for the next search.
   */
  function changeTuning(nextTuning: Tuning) {
    setTuning(nextTuning);
    setRefineNote("");
    cancelPendingTune();
    const request = lastRequest.current;
    if (!request) return;
    pendingTune.current = setTimeout(() => {
      pendingTune.current = null;
      fetchPlaylist(request.query, "Updating the playlist with your Tune it settings…", nextTuning);
    }, TUNE_PAUSE_MS);
  }

  /** "Try again" after a failed request: asks for the same playlist, with the same settings. */
  function retry() {
    const request = lastRequest.current;
    if (request) fetchPlaylist(request.query, request.label, tuning);
  }

  function showError(message: string) {
    setStatus({ kind: "error", message });
  }

  function updatePlaylist(playlist: VibePlaylist) {
    setStatus({ kind: "done", playlist });
  }

  return {
    status,
    load,
    refine,
    refineNote,
    retry,
    showError,
    updatePlaylist,
    tuning,
    tunedLink,
    changeTuning,
    busy: status.kind === "loading",
  };
}

/** usePlaylist for a page whose address makes the playlist: starts with the link's tuning and keeps it there. */
export function useLinkedPlaylist() {
  return usePlaylist(tuningFromLink(useSearchParams()));
}
