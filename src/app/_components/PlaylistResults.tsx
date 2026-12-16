"use client";

import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { Vote } from "@/lib/feedback";
import { ENERGY_LOOKUP_LIMIT, FEELING_LABELS } from "@/lib/feelings";
import { formatPlaylistLength, formatSongList, songCount } from "@/lib/format";
import { keepPins, keptPinsMessage } from "@/lib/keepPins";
import { orderByEnergy, parseEnergyArc, type EnergyArc } from "@/lib/energyOrder";
import { songEvidence } from "@/lib/evidence";
import { newPicks } from "@/lib/newPicks";
import { matchesTempo, matchTempo, parseTempo } from "@/lib/tempoMatch";
import { hueOfTint, makePlaylistCard, type PlaylistCard } from "@/lib/playlistCard";
import { playlistName, titleCase } from "@/lib/playlistName";
import { parseSlotEdit, type SlotEdit } from "@/lib/refineSlots";
import { recentChange, recentTitle, type Remembered } from "@/lib/recent";
import type { RecommendedTrack, VibePlaylist } from "@/lib/recommend";
import { hasLikedArtists, tuneToTaste, untuneFromTaste } from "@/lib/taste";
import styles from "../ui.module.css";
import ActionToast, { useToast } from "./ActionToast";
import { track as trackEvent } from "./analytics";
import { copyText } from "./clipboard";
import DownloadCsv from "./DownloadCsv";
import DownloadM3u from "./DownloadM3u";
import EnergyShape from "./EnergyShape";
import ExportToMusicApp from "./ExportToMusicApp";
import * as Icons from "./icons";
import LoadingPlaylist from "./LoadingPlaylist";
import ShareMenu, { type ShareSend } from "./ShareMenu";
import MoreLikeThis from "./MoreLikeThis";
import NowPlayingBar from "./NowPlayingBar";
import OpenIn from "./OpenIn";
import PlaylistCover, { coverUrls } from "./PlaylistCover";
import RefineBox from "./RefineBox";
import SourcePlaylists from "./SourcePlaylists";
import TrackRow from "./TrackRow";
import { TutorialOffer } from "./Tutorial";
import WhyTheseSongs from "./WhyTheseSongs";
import { browserKeepsSaves, rememberRecent, useSavedPlaylists, useTaste, useVotes } from "./library";

/** Said after a save or a like when this browser refused to store it. */
const ONLY_THIS_VISIT =
  "This browser isn't letting Viber keep it (its storage may be full or blocked), so it'll be gone when you close this tab.";
import type { PlaylistStatus } from "./usePlaylist";
import { useCoverTint } from "./useCoverTint";
import { focusTarget, useFocusAfterRender } from "./useFocusAfterRender";
import { usePreview } from "./usePreview";
import { allMeasured, measureSongs, SoundsUnavailable, useSongSounds, type SoundAnswer } from "./useSongSounds";

/** How long a song that just took another's place stays marked (data-new). */
const FRESH_MS = 1200;

/** How many songs "Add more songs" adds per tap. */
const MORE_SONGS_AT_ONCE = 10;

/** "10 more songs", or "1 more song" for the last one. */
function moreSongs(count: number): string {
  return count === 1 ? "1 more song" : `${count} more songs`;
}

/** What a playlist can be made from, for the line above its title ("Playlist · from a vibe"). */
export type PlaylistSource = "vibe" | "songs" | "artists" | "genre" | "likes";

const SOURCE_LABELS: Record<PlaylistSource, string> = {
  vibe: "from a vibe",
  songs: "from songs",
  artists: "from artists",
  genre: "from a genre",
  likes: "from your likes",
};

/** The header's cover at its largest (desktop); phones show it smaller with CSS. */
const HERO_COVER_SIZE = 128;

/** At most this many songs are measured for "make it build" or "160 bpm" (two server requests). */
const MEASURE_LIMIT = 2 * ENERGY_LOOKUP_LIMIT;

/** Where a message about a change goes, with its Undo: under Refine it, or the toast. */
type Report = (text: string, undoAction?: (() => void) | null) => void;

const NO_SONGS: RecommendedTrack[] = [];

/**
 * Shows a playlist's loading, error, empty and finished states, with previews, Like and Dislike
 * on every song, and Swap, Trash and Pin under each song's More.
 */
export default function PlaylistResults({
  status,
  onChange,
  emptyMessage,
  shareable = true,
  onRefine,
  refineNote = "",
  onRefineUndo,
  onRetry,
  madeFrom,
}: {
  status: PlaylistStatus;
  onChange: (playlist: VibePlaylist) => void;
  emptyMessage: (playlist: VibePlaylist) => string;
  /** Whether the page's address makes this playlist, so "Copy link" can share it. */
  shareable?: boolean;
  /** "Refine it" under the playlist; left out where refining isn't offered. */
  onRefine?: (text: string) => void;
  refineNote?: string;
  /** Undo for what Refine it last applied, while it can still be taken back. */
  onRefineUndo?: () => void;
  /** "Try again" under a failed request that might work the second time. */
  onRetry?: () => void;
  /** What the page makes playlists from, named above the title; left out, it just says "Playlist". */
  madeFrom?: PlaylistSource;
}) {
  const preview = usePreview();
  // How each song sounds, for the energy shape in the header; measured after the songs show.
  const sounds = useSongSounds(status.kind === "done" ? status.playlist.tracks : NO_SONGS);
  // The order Build, Wind down or Peak last put these songs in, so its button shows pressed
  // until the songs change.
  const [arcOrder, setArcOrder] = useState<{ tracks: RecommendedTrack[]; arc: EnergyArc } | null>(null);
  // The header takes a soft tint of the playlist's album covers.
  const tint = useCoverTint(status.kind === "done" ? coverUrls(status.playlist.tracks) : []);
  const { votes, setVote } = useVotes();
  const { save, titleOf } = useSavedPlaylists();
  // The playlist as last saved, and the id it was saved under, so saving again updates it.
  const [savedCopy, setSavedCopy] = useState<{ id: string; playlist: VibePlaylist } | null>(null);
  // The last action's message, with Undo when it can be undone. Only the latest Trash or Swap can
  // be undone; any newer action replaces it.
  const { toast, show: showToast, clear: clearToast } = useToast();
  const taste = useTaste();
  // Copy link and Copy song list answer inside the Share & export panel, next to the button
  // pressed, rather than in the message at the bottom of the screen.
  const [shareNote, setShareNote] = useState("");
  // The song whose More panel is open; one at a time, so the list doesn't fill with panels.
  const [openMoreId, setOpenMoreId] = useState<number | null>(null);
  // The playlist left empty by trashing or swapping out its last song, so its empty state says so.
  const [emptiedHere, setEmptiedHere] = useState<VibePlaylist | null>(null);
  // Songs pinned to stay when "New picks" swaps the rest; a new playlist starts with none.
  const [pinned, setPinned] = useState<ReadonlySet<number>>(new Set());
  // Read after a lookup, so a song pinned while it ran is kept too.
  const pinnedRef = useRef(pinned);
  useEffect(() => {
    pinnedRef.current = pinned;
  }, [pinned]);
  // Songs that just took others' places, marked for a moment so the eye finds them.
  const [freshIds, setFreshIds] = useState<ReadonlySet<number>>(new Set());
  useEffect(() => {
    if (freshIds.size === 0) return;
    const timer = setTimeout(() => setFreshIds(new Set()), FRESH_MS);
    return () => clearTimeout(timer);
  }, [freshIds]);
  // What Refine it did with "keep the first 5" or "swap songs 4-6", shown under the box with Undo.
  const [slotNote, setSlotNote] = useState<{ text: string; undo: (() => void) | null } | null>(null);

  /**
   * Numbers each song lookup ("make it build", "160 bpm"). Any later action or a new search moves
   * it on, so a lookup that finishes after that drops its answer instead of reporting over newer
   * messages or changing songs it no longer knows about.
   */
  const lookupRef = useRef(0);
  // The playlist as this page last swapped, added to or reordered it, so "Why these songs?" can
  // say the order changed here only when it did.
  const [changedHere, setChangedHere] = useState<VibePlaylist | null>(null);
  /** A swap, a song added or a new order, made here: passed up to the page like any change. */
  function changeHere(playlist: VibePlaylist) {
    setChangedHere(playlist);
    onChange(playlist);
  }
  /** Shows a message about the last action, with an Undo button when `undoAction` is given. */
  function say(message: string, undoAction: (() => void) | null = null) {
    lookupRef.current += 1; // A newer action: a lookup still running mustn't report over it.
    showToast(message, undoAction);
    // Only the latest change can be undone, so an older swap's Undo under Refine it goes.
    setSlotNote(null);
  }
  const sectionRef = useRef<HTMLElement | null>(null);
  const playlistEndId = useId();
  const playlistEndRef = useRef<HTMLDivElement>(null);
  const focusAfterRender = useFocusAfterRender();
  // "Play all" reads the songs through this, so it follows songs added, trashed or swapped while playing.
  const tracksRef = useRef<RecommendedTrack[]>([]);
  useEffect(() => {
    tracksRef.current = status.kind === "done" ? status.playlist.tracks : [];
  }, [status]);

  // A new playlist with songs goes into "Pick up where you left off" on the home page,
  // if this page's address can make it again.
  // Refining changes the link but not the playlist's name: the refined link takes the place of
  // the one it was refined from, so the list doesn't fill with versions of one playlist.
  const madePlaylist = status.kind === "done" && status.playlist.tracks.length > 0 ? status.playlist : null;
  // The playlist's own link: the address bar can still be catching up with a new search.
  const madeLink = status.kind === "done" ? status.link : undefined;
  const remembered = useRef<Remembered | null>(null);
  useEffect(() => {
    if (!madePlaylist || !shareable) return;
    const next = {
      href: madeLink ?? window.location.pathname + window.location.search,
      title: recentTitle(madePlaylist),
      vibe: madePlaylist.vibe,
    };
    const change = recentChange(remembered.current, next);
    if (!change.add) return;
    rememberRecent(next.href, next.title, change.replaces);
    remembered.current = next;
  }, [madePlaylist, madeLink, shareable]);

  // A new search clears the last message.
  const [seenStatus, setSeenStatus] = useState(status);
  if (status !== seenStatus) {
    setSeenStatus(status);
    if (status.kind === "loading") {
      clearToast();
      setShareNote("");
      setFreshIds(new Set());
      setSavedCopy(null);
      setPinned(new Set());
      setSlotNote(null);
      setOpenMoreId(null);
    } else if (status.kind === "done" && status.pending && !(seenStatus.kind === "done" && seenStatus.pending)) {
      // A remake starting: what an older New picks or swap under Refine it would undo is going.
      setSlotNote(null);
    }
  }

  // Pins the last remake dropped, for Refine it's Undo to bring back with the songs from before.
  const pinsDroppedByRemake = useRef<ReadonlySet<number>>(new Set());
  /**
   * A remake by Tune it or Refine it has come: pins on songs it still has stay (moved on screen
   * from its reserve if need be), and the message says how many. An older Trash or Swap's Undo
   * goes, since it would bring back songs from before the remake. It's a new playlist, so Save
   * makes a new save rather than replacing the old one. A song playing that the remake left out
   * stops, or during Play all gives way to the new playlist, so it never plays on with no bar.
   */
  const remakeArrived = useEffectEvent((playlist: VibePlaylist, before: VibePlaylist) => {
    clearToast();
    setSavedCopy(null);
    setFreshIds(new Set());
    const pins = pinnedRef.current;
    let shown = playlist;
    pinsDroppedByRemake.current = new Set();
    if (pins.size > 0) {
      const { playlist: withPins, kept } = keepPins(playlist, pins);
      pinsDroppedByRemake.current = new Set([...pins].filter((id) => !kept.has(id)));
      setPinned(kept);
      showToast(keptPinsMessage(kept.size, pins.size));
      if (withPins !== playlist) onChange(withPins);
      shown = withPins;
    }
    // Play all moves on through the new songs.
    tracksRef.current = shown.tracks;
    const stays = new Set(shown.tracks.map((track) => track.id));
    const gone = before.tracks.filter((track) => !stays.has(track.id));
    // The song playing last, so a song lined up after it is let go first.
    gone.sort((a, b) => Number(a.id === preview.playingId) - Number(b.id === preview.playingId));
    for (const song of gone) preview.skip(song.id);
  });
  const lastStatus = useRef(status);
  // Before paint, so pinned songs brought on screen don't flash in after the rest.
  useLayoutEffect(() => {
    const before = lastStatus.current;
    lastStatus.current = status;
    const wasRemaking = before.kind === "done" && Boolean(before.pending);
    const arrived = status.kind === "done" && !status.pending && !status.pendingError;
    if (wasRemaking && arrived && status.playlist !== before.playlist) {
      remakeArrived(status.playlist, before.playlist);
    }
  }, [status]);
  // ...and stops the preview, which lives outside React.
  const { stop } = preview;
  useEffect(() => {
    if (status.kind !== "loading") return;
    stop();
    // On long pages (like the genre grid) the results start below the fold; bring them into view.
    const section = sectionRef.current;
    // With reduced motion asked for, it jumps there instead of gliding (CSS can't reach this).
    if (section && section.getBoundingClientRect().top > window.innerHeight * 0.6) {
      const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      section.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    }
  }, [status.kind, stop]);

  function savePlaylist(playlist: VibePlaylist) {
    if (savedCopy?.playlist === playlist) return; // Already saved as it is ("✓ Saved").
    // Written like a title, with its Feel ("Rainy Sunday Morning, Unplugged"), so a calm and a
    // plain version can be told apart. Updating an earlier save keeps a name given on Saved.
    const id = save(savedCopy?.id ?? null, playlistName(playlist), playlist.basedOn, playlist.tracks);
    // Updating keeps a name given on the Saved page, so say that one rather than the suggestion.
    const name = titleOf(id) ?? playlistName(playlist);
    setSavedCopy({ id, playlist });
    trackEvent("save");
    if (!browserKeepsSaves()) say(`Saved “${name}” for this visit only. ${ONLY_THIS_VISIT}`);
    else say(savedCopy ? `Updated “${name}” in Saved.` : `Saved “${name}”. Find it under Saved.`);
  }

  /** This page's address, which makes the same playlist for whoever opens it. */
  function playlistLink(): string {
    return madeLink ? window.location.origin + madeLink : window.location.href;
  }

  /** Copies this page's address, which makes the same playlist for whoever opens it. */
  async function copyLink() {
    const link = playlistLink();
    const copied = await copyText(link);
    if (copied) trackEvent("share");
    setShareNote(
      copied
        ? "Link copied. Whoever opens it gets this playlist, made fresh, so a few songs may differ."
        : `Couldn't copy automatically. Copy this link instead: ${link}`,
    );
  }

  /** Copies the songs as numbered "Title – Artist" lines, to paste into a message or a music app. */
  async function copySongList(playlist: VibePlaylist) {
    const copied = await copyText(formatSongList(recentTitle(playlist), playlist.tracks));
    if (copied) trackEvent("export");
    setShareNote(
      copied
        ? `Copied ${songCount(playlist.tracks.length)} as text. Paste them into a message, notes or a music app.`
        : "Couldn't copy here (your browser blocked it). Try another browser or a normal window.",
    );
  }

  /**
   * What Send to… shares: the link with a line about it, or, where there's no link to share, the
   * songs as text. If the share sheet fails, it copies the same thing instead.
   */
  function sendDetails(playlist: VibePlaylist): ShareSend {
    const title = recentTitle(playlist);
    if (!shareable) {
      return { title, text: formatSongList(title, playlist.tracks), onFallback: () => copySongList(playlist) };
    }
    return {
      title,
      text: `${songCount(playlist.tracks.length)} for “${playlist.vibe}”, picked by Viber`,
      url: playlistLink(),
      onFallback: copyLink,
    };
  }

  /** Share as image's picture of the playlist: its title, Feel, energy line and cover colour. */
  function cardFor(playlist: VibePlaylist): PlaylistCard {
    const energy =
      sounds.status === "done"
        ? playlist.tracks.map((track) => {
            const sound = sounds.sounds.get(track.id);
            return sound && sound !== "unmeasured" ? sound.energy : null;
          })
        : undefined;
    return makePlaylistCard({
      title: titleCase(playlist.vibe),
      songs: playlist.tracks,
      feeling: playlist.feeling,
      energy,
      hue: hueOfTint(tint),
    });
  }

  async function sendVote(track: RecommendedTrack, to: Vote | null): Promise<boolean> {
    const problem = await setVote(track, to);
    if (problem) say(problem);
    return problem === null;
  }

  async function toggleVote(track: RecommendedTrack, kind: Vote) {
    const to = votes[track.id] === kind ? null : kind;
    if (!(await sendVote(track, to))) return;
    if (to) trackEvent(to);
    if (to === "like" && !browserKeepsSaves()) {
      say(
        `Liked “${track.title}”, and Viber will rank it higher for everyone. This browser isn't letting Viber keep your likes (its storage may be full or blocked), so it'll leave Liked songs when you close this tab.`,
      );
    } else if (to === "like") {
      say(`Liked “${track.title}”. It's in Liked songs, and Viber will rank it higher for everyone.`);
    } else if (to === "dislike" && !browserKeepsSaves()) {
      say(
        `Disliked “${track.title}”, and it ranks lower for everyone. This browser isn't letting Viber keep your dislikes (its storage may be full or blocked), so it can come back in new playlists after you close this tab.`,
      );
    } else if (to === "dislike") {
      say(`Disliked “${track.title}”. It won't come back in your new playlists, and ranks lower for everyone.`);
    } else {
      say(`Took back your vote on “${track.title}”.`);
    }
  }

  /**
   * Swaps a song for the next-best one from this playlist, or drops it if none are left. The
   * song's row goes with its open More panel, so keyboard focus moves to More on the song taking
   * its place (or the next one, or the playlist), with that song's panel left closed.
   */
  function replaceTrack(track: RecommendedTrack): RecommendedTrack | null {
    if (status.kind !== "done") return null;
    const { tracks, reserve } = status.playlist;
    const [replacement, ...rest] = reserve;
    const index = tracks.findIndex((current) => current.id === track.id);
    const nextTracks = replacement
      ? tracks.map((current) => (current.id === track.id ? replacement : current))
      : tracks.filter((current) => current.id !== track.id);
    preview.skip(track.id);
    const next = { ...status.playlist, tracks: nextTracks, reserve: rest };
    if (nextTracks.length === 0) setEmptiedHere(next);
    if (replacement) setFreshIds(new Set([replacement.id]));
    changeHere(next);
    setOpenMoreId(null);
    const nextInLine = nextTracks[Math.min(index, nextTracks.length - 1)];
    focusAfterRender(() => (nextInLine ? focusTarget(`more-${nextInLine.id}`) : sectionRef.current));
    return replacement ?? null;
  }

  /** Undo for Trash and Swap: puts the playlist back and focus on the song's More button. */
  function bringBack(before: VibePlaylist, track: RecommendedTrack) {
    onChange(before);
    setOpenMoreId(null);
    focusAfterRender(() => focusTarget(`more-${track.id}`));
  }

  function trashTrack(track: RecommendedTrack) {
    if (status.kind !== "done") return;
    const before = status.playlist;
    const voteBefore = votes[track.id] ?? null;
    const replacement = replaceTrack(track);
    say(
      replacement
        ? `Trashed “${track.title}” and added “${replacement.title}”.`
        : `Trashed “${track.title}”. No more songs left for this playlist.`,
      () => {
        bringBack(before, track);
        // Take back the dislike that trashing added (if it wasn't already disliked).
        if (voteBefore !== "dislike") sendVote(track, voteBefore);
        say(`Brought back “${track.title}”.`);
      },
    );
    if (voteBefore !== "dislike") sendVote(track, "dislike");
  }

  /** Turns "Tuned to your likes" on or off for this playlist, and remembers the choice. */
  function switchTaste(playlist: VibePlaylist, on: boolean) {
    taste.setOn(on);
    setSlotNote(null);
    onChange(on ? tuneToTaste(playlist, taste.artists) : untuneFromTaste(playlist));
    focusAfterRender(() => focusTarget("taste-switch"));
  }

  /** Moves the next-best songs from the reserve onto the end of the playlist. */
  function addMoreSongs(playlist: VibePlaylist) {
    const added = playlist.reserve.slice(0, MORE_SONGS_AT_ONCE);
    const rest = playlist.reserve.slice(added.length);
    changeHere({ ...playlist, tracks: [...playlist.tracks, ...added], reserve: rest });
    say(
      rest.length > 0
        ? `Added ${moreSongs(added.length)}. ${rest.length} more available.`
        : `Added ${moreSongs(added.length)}. That's every song Viber found for this one.`,
    );
    // The button goes away with the last of them; keep keyboard users at the playlist.
    if (rest.length === 0) sectionRef.current?.focus({ preventScroll: true });
  }

  function togglePin(track: RecommendedTrack) {
    const next = new Set(pinned);
    if (next.has(track.id)) next.delete(track.id);
    else next.add(track.id);
    setPinned(next);
  }

  /**
   * Says what a swap near the top of the playlist did (New picks, or Refine it keeping songs):
   * under Refine it, right below the buttons, or in the message at the bottom of the screen where
   * there's no Refine it.
   */
  function reportSwap(text: string, undoAction: (() => void) | null = null) {
    lookupRef.current += 1;
    // Undo removes itself, so keyboard focus goes to where the change was asked for instead of
    // the top of the page: Refine it, or New picks where there's no Refine it.
    const undoAndRefocus = undoAction && (() => {
      undoAction();
      focusAfterRender(() => focusTarget(onRefine ? "refine" : "new-picks") ?? sectionRef.current);
    });
    if (!onRefine) {
      say(text, undoAndRefocus);
      return;
    }
    setSlotNote({ text, undo: undoAndRefocus });
    // ...and an older Trash or Swap can't be undone after this either.
    clearToast();
  }

  /** Refine it's Undo removes itself, so keyboard focus goes back to the Refine it box. */
  function undoRefine() {
    onRefineUndo?.();
    // The songs from before come back with the pins the remake had to drop.
    const dropped = pinsDroppedByRemake.current;
    if (dropped.size > 0) setPinned((current) => new Set([...current, ...dropped]));
    pinsDroppedByRemake.current = new Set();
    focusAfterRender(() => focusTarget("refine") ?? sectionRef.current);
  }

  /** "New picks": swaps every unpinned song for the next-best ones, keeping pinned songs in place. */
  function swapForNewPicks(playlist: VibePlaylist) {
    const keptCount = playlist.tracks.filter((track) => pinned.has(track.id)).length;
    if (keptCount === playlist.tracks.length) {
      reportSwap("Every song is pinned. Unpin some to get new picks for them.");
      return;
    }
    const { playlist: next, swappedOut } = newPicks(playlist, pinned);
    if (swappedOut.length === 0) {
      reportSwap("No more songs left for this playlist.");
      return;
    }
    for (const song of swappedOut) preview.skip(song.id);
    changeHere(next);
    const before = new Set(playlist.tracks.map((track) => track.id));
    setFreshIds(new Set(next.tracks.filter((track) => !before.has(track.id)).map((track) => track.id)));
    const kept = keptCount > 0 ? `, kept ${songCount(keptCount)} you pinned` : "";
    reportSwap(`New picks: swapped ${songCount(swappedOut.length)}${kept}.`, () => {
      onChange(playlist);
      reportSwap("Brought back the songs from before.");
    });
  }

  /**
   * Refine it: "keep the first 5" and "swap songs 4-6" change which songs are on screen, here;
   * anything else goes to the page, which remakes the playlist with new settings.
   */
  function refine(text: string) {
    const bpm = status.kind === "done" ? parseTempo(text) : null;
    if (status.kind === "done" && bpm) {
      keepTempo(status.playlist, bpm);
      return;
    }
    const arc = status.kind === "done" ? parseEnergyArc(text) : null;
    if (status.kind === "done" && arc) {
      orderByArc(status.playlist, arc);
      return;
    }
    const edit = status.kind === "done" ? parseSlotEdit(text, status.playlist.tracks.length) : null;
    if (status.kind === "done" && edit) {
      keepAndSwap(status.playlist, edit);
      return;
    }
    setSlotNote(null);
    onRefine?.(text);
  }

  /**
   * Asks how the songs sound (energy and tempo, by song id), from this tab's answers where it can.
   * Says why and gives null when it couldn't, or when the songs changed while it was asking (a
   * Trash, Add more).
   */
  async function measure(
    playlist: VibePlaylist,
    songs: RecommendedTrack[],
    checking: string,
    report: Report,
  ): Promise<{ energies: Map<number, number>; tempos: Map<number, number> } | null> {
    // Up to two server requests' worth, the songs on screen first.
    const asked = songs.slice(0, MEASURE_LIMIT);
    // Songs the energy shape has measured already need no request, so no "Checking…" either.
    if (!allMeasured(asked)) report(checking);
    const ticket = lookupRef.current; // After the "Checking…" note, which moves it on itself.
    let answers: Map<number, SoundAnswer>;
    try {
      answers = await measureSongs(asked);
    } catch (error) {
      if (lookupRef.current === ticket) {
        report(error instanceof SoundsUnavailable ? error.message : "Couldn't reach Viber. Check your connection and try again.");
      }
      return null;
    }
    if (lookupRef.current !== ticket) return null;
    if (tracksRef.current !== playlist.tracks) {
      report("The songs changed while Viber was checking them, so nothing changed. Try again.");
      return null;
    }
    const measured = { energies: new Map<number, number>(), tempos: new Map<number, number>() };
    for (const [id, answer] of answers) {
      if (answer === "unmeasured") continue;
      measured.energies.set(id, answer.energy);
      if (answer.tempo) measured.tempos.set(id, answer.tempo);
    }
    return measured;
  }

  /** "160 bpm", "for running": keeps songs that keep step with the pace and swaps the rest. */
  async function keepTempo(playlist: VibePlaylist, bpm: number) {
    const measured = await measure(
      playlist,
      [...playlist.tracks, ...playlist.reserve],
      `Checking which songs are near ${bpm} BPM…`,
      reportSwap,
    );
    if (!measured) return;
    const { tempos } = measured;
    if (tempos.size === 0) {
      reportSwap("Couldn't find the tempo of any of these songs, so nothing changed.");
      return;
    }
    const pins = pinnedRef.current;
    const { playlist: next, swappedOut, stillOff } = matchTempo(playlist, tempos, bpm, pins);
    const near = (track: RecommendedTrack) => {
      const tempo = tempos.get(track.id);
      return tempo !== undefined && matchesTempo(tempo, bpm);
    };
    const nearCount = playlist.tracks.filter(near).length;
    const pinnedOff = playlist.tracks.filter((track) => pins.has(track.id) && !near(track)).length;
    const kept = `${songCount(nearCount)}${pinnedOff > 0 ? `, plus ${pinnedOff} you pinned` : ""}`;
    const off = stillOff > 0 ? ` ${songCount(stillOff)} still ${stillOff === 1 ? "isn't" : "aren't"} near it: no more songs were.` : "";
    if (swappedOut.length === 0) {
      reportSwap(
        stillOff === 0
          ? `Every song is already near ${bpm} BPM (or half or double it).`
          : `Kept ${kept} near ${bpm} BPM.${off}`,
      );
      return;
    }
    for (const song of swappedOut) preview.skip(song.id);
    changeHere(next);
    reportSwap(
      `Near ${bpm} BPM (or half or double it): ${
        nearCount + pinnedOff > 0 ? `kept ${kept}, ` : ""
      }swapped in ${songCount(swappedOut.length)}.${off}`,
      () => {
        onChange(playlist);
        reportSwap("Brought back the songs from before.");
      },
    );
  }

  // A new search, or a remake by Tune it or Refine it, makes any song lookup still running out
  // of date.
  useEffect(() => {
    if (status.kind !== "done" || status.pending) lookupRef.current += 1;
  }, [status]);

  /**
   * "Make it build", "wind down" or "peak in the middle" in Refine it (reported under it), or
   * Build, Wind down or Peak under the energy shape (reported in the toast, nearer the header).
   */
  async function orderByArc(playlist: VibePlaylist, arc: EnergyArc, report: Report = reportSwap) {
    const measured = await measure(playlist, playlist.tracks, "Checking how energetic each song is…", report);
    if (!measured) return;
    const { energies } = measured;
    if (energies.size === 0) {
      report("Couldn't find how any of these songs sound, so the order stayed.");
      return;
    }
    const { tracks, unmeasured } = orderByEnergy(playlist.tracks, energies, arc);
    changeHere({ ...playlist, tracks });
    setArcOrder({ tracks, arc });
    const order = {
      build: "Ordered from calmest to most energetic.",
      "wind down": "Ordered from most energetic to calmest.",
      peak: "Ordered to build to the most energetic songs in the middle, then wind down.",
    }[arc];
    const leftOver = unmeasured > 0 ? ` ${songCount(unmeasured)} couldn't be measured and went to the end.` : "";
    report(`${order}${leftOver}`, () => {
      onChange(playlist);
      report("Put the songs back in their old order.");
    });
  }

  /** Build, Wind down or Peak under the energy shape; Undo puts focus back on the button. */
  function orderFromShape(playlist: VibePlaylist, arc: EnergyArc) {
    orderByArc(playlist, arc, (text, undoAction) =>
      say(
        text,
        undoAction &&
          (() => {
            undoAction();
            focusAfterRender(() => focusTarget(`arc-${arc}`));
          }),
      ),
    );
  }

  /** Keeps the songs `edit` names (and pinned ones) and gives the rest new picks. */
  function keepAndSwap(playlist: VibePlaylist, edit: SlotEdit) {
    if (edit.noneThere) {
      reportSwap(`This playlist has ${songCount(playlist.tracks.length)}, so no song is at those places. Nothing was swapped.`);
      return;
    }
    const named = new Set(edit.keep.map((position) => playlist.tracks[position - 1].id));
    const keep = new Set([...pinned, ...named]);
    const toSwap = playlist.tracks.filter((track) => !keep.has(track.id)).length;
    if (toSwap === 0) {
      reportSwap("That keeps every song, so nothing was swapped.");
      return;
    }
    const { playlist: next, swappedOut } = newPicks(playlist, keep);
    if (swappedOut.length === 0) {
      reportSwap("No more songs left for this playlist, so nothing was swapped.");
      return;
    }
    for (const song of swappedOut) preview.skip(song.id);
    changeHere(next);
    // Pinned songs stay even when the words didn't name them; say so, or it looks like a mistake.
    const pinnedKept = playlist.tracks.filter((track) => pinned.has(track.id) && !named.has(track.id)).length;
    const alsoPinned = pinnedKept > 0 ? `, including ${pinnedKept} you pinned` : "";
    const ranOut =
      swappedOut.length < toSwap ? ` No more songs left, so ${songCount(toSwap - swappedOut.length)} stayed.` : "";
    reportSwap(
      `Swapped ${songCount(swappedOut.length)}, kept ${songCount(playlist.tracks.length - swappedOut.length)}${alsoPinned}.${ranOut}`,
      () => {
        onChange(playlist);
        reportSwap("Brought back the songs from before.");
      },
    );
  }

  function swapTrack(track: RecommendedTrack) {
    if (status.kind !== "done") return;
    const before = status.playlist;
    const replacement = replaceTrack(track);
    say(
      replacement
        ? `Swapped “${track.title}” for “${replacement.title}”.`
        : `No more songs left for this playlist, so “${track.title}” was removed.`,
      () => {
        bringBack(before, track);
        say(`Brought back “${track.title}”.`);
      },
    );
  }

  const removedEverySong = status.kind === "done" && status.playlist === emptiedHere;
  // The song in the now-playing bar, and where it is in the list.
  const shownTracks = status.kind === "done" ? status.playlist.tracks : [];
  const playingIndex = shownTracks.findIndex((track) => track.id === preview.playingId);
  const playingTrack = shownTracks[playingIndex] ?? null;
  // Only blame the settings when there were songs for them to filter out.
  const settingsLeftNothing =
    status.kind === "done" && !removedEverySong && status.playlist.tuned && status.playlist.sourcePlaylistCount > 0;
  const emptyText = removedEverySong
    ? "You've removed every song in this playlist. Undo brings the last one back, or make a new one."
    : settingsLeftNothing
      ? "No songs fit your settings. Loosen them in Tune it, or clear them all."
      : status.kind === "done"
        ? emptyMessage(status.playlist)
        : "";

  // With every song gone there's nothing to cover, so the message and Undo sit under the empty
  // playlist's note (which mentions Undo) rather than at the bottom of the screen.
  const emptiedLine = (
    <p className={styles.feedbackMessage} aria-live="polite">
      {toast?.text}
      {toast?.undo && (
        <>
          {" "}
          <button type="button" className={styles.linkButton} onClick={toast.undo}>
            Undo
          </button>
        </>
      )}
    </p>
  );

  // What a screen reader announces as a playlist loads: one short line, not every song. Changes
  // to a finished playlist (Add more, Trash…) are announced by the message at the bottom instead.
  let announcement = "";
  if (status.kind === "loading") announcement = status.label;
  else if (status.kind === "error") announcement = status.message;
  else if (status.kind === "done" && status.pending) announcement = "Updating playlist…";
  else if (status.kind === "done" && status.pendingError) announcement = status.pendingError.message;
  else if (status.kind === "done" && status.playlist.tracks.length === 0) announcement = emptyText;
  else if (status.kind === "done") announcement = `Playlist ready: ${recentTitle(status.playlist)}.`;

  return (
    // tabIndex -1: focus can be put here (after "Clear all Tune it settings"), but Tab skips it.
    <section ref={sectionRef} className={styles.results} tabIndex={-1}>
      <p className={styles.srOnly} role="status">
        {announcement}
      </p>
      {/* Keyed by label, so a new search while one loads starts its "still looking" wait over. */}
      {status.kind === "loading" && (
        <LoadingPlaylist key={status.label} label={status.label} refinable={Boolean(onRefine)} />
      )}
      {/* data-tour-problem tells the tutorial there's no playlist to walk through. */}
      {status.kind === "error" && (
        <p className={styles.error} data-tour-problem>
          {status.message}
          {status.retryable && onRetry && (
            <>
              {" "}
              <button
                type="button"
                className={styles.linkButton}
                onClick={() => {
                  onRetry();
                  // The button goes with the error; keep focus at the playlist as it loads.
                  focusAfterRender(() => sectionRef.current);
                }}
              >
                Try again
              </button>
            </>
          )}
        </p>
      )}
      {status.kind === "done" && status.playlist.tracks.length === 0 && (
        <>
          {/* After a refinement that left nothing, you can loosen it right here. When the search
              itself matched nothing there's nothing to refine: only new words in the search help,
              and a Refine it box beside "try other words" would invite them in the wrong place. */}
          {onRefine && (removedEverySong || status.playlist.sourcePlaylistCount > 0) && (
            <RefineBox onRefine={onRefine} note={refineNote} />
          )}
          <p className={styles.notice} data-tour-problem>
            {emptyText}
          </p>
          {/* One tap back to songs, the same as typing “start over” in Refine it. */}
          {settingsLeftNothing && onRefine && (
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => {
                onRefine("start over");
                // The button goes away with the empty message; keep keyboard users at the playlist.
                sectionRef.current?.focus({ preventScroll: true });
              }}
            >
              Clear all Tune it settings
            </button>
          )}
          {removedEverySong && emptiedLine}
        </>
      )}
      {status.kind === "done" && status.playlist.tracks.length > 0 && (
        <>
          <TutorialOffer />
          <div
            className={styles.playlistHeader}
            style={tint ? ({ "--cover-tint": tint } as CSSProperties) : undefined}
          >
            {status.pending && (
              <p className={styles.updating}>
                <span className={styles.updatingBar} aria-hidden="true" />
                {status.pending.label}
              </p>
            )}
            <div className={styles.playlistHeading}>
              <PlaylistCover songs={status.playlist.tracks} size={HERO_COVER_SIZE} className={styles.heroCover} />
              <div className={styles.playlistHeadingText}>
                <p className={styles.playlistEyebrow}>
                  Playlist{madeFrom && ` · ${SOURCE_LABELS[madeFrom]}`}
                </p>
                <h2 className={styles.playlistTitle}>{status.playlist.vibe}</h2>
                <p className={styles.playlistMeta}>
                  {songCount(status.playlist.tracks.length)} · from {status.playlist.basedOn} ·{" "}
                  {formatPlaylistLength(
                    status.playlist.tracks.reduce((sum, track) => sum + track.durationSeconds, 0),
                  )}
                  {!!status.playlist.leftOutDisliked &&
                    ` · left out ${status.playlist.leftOutDisliked} ${
                      status.playlist.leftOutDisliked === 1 ? "song" : "songs"
                    } you disliked`}
                </p>
                {status.playlist.feeling && (
                  <p className={styles.playlistFeeling}>Feel: {FEELING_LABELS[status.playlist.feeling]}</p>
                )}
                {status.playlist.tunedToTaste ? (
                  <p className={styles.tasteNote}>
                    <Icons.Heart /> Tuned to your likes: {status.playlist.tunedToTaste === 1 ? "1 song" : `${status.playlist.tunedToTaste} songs`}{" "}
                    moved up.{" "}
                    <button
                      type="button"
                      className={styles.linkButton}
                      data-focus="taste-switch"
                      onClick={() => switchTaste(status.playlist, false)}
                    >
                      Turn off
                    </button>
                  </p>
                ) : (
                  !taste.on &&
                  hasLikedArtists(status.playlist, taste.artists) && (
                    <p className={styles.tasteNote}>
                      <button
                        type="button"
                        className={styles.linkButton}
                        data-focus="taste-switch"
                        onClick={() => switchTaste(status.playlist, true)}
                      >
                        <Icons.Heart /> Tune to your likes
                      </button>
                    </p>
                  )
                )}
              </div>
              <EnergyShape
                songs={status.playlist.tracks}
                sounds={sounds}
                playingId={preview.playingId}
                onPlay={(song) => preview.toggle(song)}
                arc={arcOrder?.tracks === status.playlist.tracks ? arcOrder.arc : null}
                onArc={(arc) => orderFromShape(status.playlist, arc)}
                disabled={Boolean(status.pending)}
              />
            </div>
            {/* The header's full width, under the cover, so its evidence grid has room for every column. */}
            <WhyTheseSongs playlist={status.playlist} changedHere={changedHere === status.playlist} />
            <div className={styles.playlistActions}>
              {/* The page's one hero action, so it alone wears the brand gradient. */}
              <button
                type="button"
                className={`${styles.button} ${styles.heroButton}`}
                data-tour="play"
                onClick={() => (preview.playingAll ? preview.stop() : preview.playAll(() => tracksRef.current))}
                disabled={!status.playlist.tracks.some((track) => track.previewUrl)}
              >
                {preview.playingAll ? (
                  <>
                    <Icons.Stop /> Stop
                  </>
                ) : (
                  <>
                    <Icons.Play /> Play all
                  </>
                )}
              </button>
              <button
                type="button"
                className={styles.secondaryButton}
                data-tour="play"
                onClick={() => preview.playAll(() => tracksRef.current, { shuffle: true })}
                disabled={!status.playlist.tracks.some((track) => track.previewUrl)}
              >
                <Icons.Shuffle /> Shuffle
              </button>
              {/* Shown once a song is pinned, so the main row stays two lines on phones until it's wanted. */}
              {status.playlist.reserve.length > 0 && status.playlist.tracks.some((track) => pinned.has(track.id)) && (
                <button
                  type="button"
                  className={styles.secondaryButton}
                  data-focus="new-picks"
                  onClick={() => swapForNewPicks(status.playlist)}
                  title="Swap every song you haven't pinned for different ones"
                >
                  <Icons.Dice /> New picks
                </button>
              )}
              <button
                type="button"
                className={styles.secondaryButton}
                data-tour="keep"
                onClick={() => savePlaylist(status.playlist)}
                // Marked unavailable once saved, not disabled, so it keeps keyboard focus as it
                // turns into "Saved".
                aria-disabled={savedCopy?.playlist === status.playlist || undefined}
              >
                {/* Phones show just "Save" / "Update", so the main buttons fit on two lines. */}
                {savedCopy?.playlist === status.playlist ? (
                  "✓ Saved"
                ) : savedCopy ? (
                  <>
                    <Icons.Save /> Update<span className={styles.wideOnly}> saved playlist</span>
                  </>
                ) : (
                  <>
                    <Icons.Save /> Save<span className={styles.wideOnly}> playlist</span>
                  </>
                )}
              </button>
              {/* Last, so its panel opens under the whole row of buttons. */}
              <ShareMenu
                tourTarget="keep"
                send={() => sendDetails(status.playlist)}
                card={() => cardFor(status.playlist)}
                note={shareNote}
                onNote={setShareNote}
              >
                {shareable && (
                  <button type="button" className={styles.secondaryButton} onClick={copyLink}>
                    <Icons.Link /> Copy link
                  </button>
                )}
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={() => copySongList(status.playlist)}
                >
                  <Icons.Clipboard /> Copy song list
                </button>
                <DownloadCsv title={recentTitle(status.playlist)} songs={status.playlist.tracks} />
                <DownloadM3u title={recentTitle(status.playlist)} songs={status.playlist.tracks} />
                {/* Last, so what it shows after a press sits under the other buttons. */}
                <ExportToMusicApp songs={status.playlist.tracks} />
              </ShareMenu>
            </div>
          </div>
          {/* Read out by the status line above; Try again asks for the same change again. */}
          {status.pendingError && (
            <p className={`${styles.error} ${styles.remakeError}`}>
              {status.pendingError.message}
              {status.pendingError.retryable && onRetry && (
                <>
                  {" "}
                  <button
                    type="button"
                    className={styles.linkButton}
                    onClick={() => {
                      onRetry();
                      // The button goes with the message; keep focus at the playlist as it updates.
                      focusAfterRender(() => sectionRef.current);
                    }}
                  >
                    Try again
                  </button>
                </>
              )}
            </p>
          )}
          {status.playlist.searchedInstead && (
            <p className={styles.notice}>
              No listener playlists are named after “{status.playlist.vibe}”, so these are songs for
              “{status.playlist.searchedInstead}”.
            </p>
          )}
          {status.playlist.feelingUnchecked && (
            <p className={styles.notice}>
              Couldn&apos;t check how these songs sound right now, so the feeling you picked wasn&apos;t
              applied. Try again in a minute.
            </p>
          )}
          {onRefine && (
            <RefineBox
              onRefine={refine}
              note={slotNote?.text ?? refineNote}
              onUndo={slotNote ? (slotNote.undo ?? undefined) : onRefineUndo && undoRefine}
            />
          )}
          {/* Twelve rows of buttons is a long way to Tab; this jumps past them to Add more. */}
          <a
            href={`#${playlistEndId}`}
            className={styles.skipLink}
            onClick={(event) => {
              event.preventDefault();
              playlistEndRef.current?.focus();
            }}
          >
            Skip to end of playlist
          </a>
          {/* While Tune it or Refine it remakes it, the old list stays, dimmed and out of reach. */}
          <ol
            className={status.pending ? `${styles.trackList} ${styles.trackListUpdating}` : styles.trackList}
            aria-busy={Boolean(status.pending) || undefined}
            inert={Boolean(status.pending)}
          >
            {status.playlist.tracks.map((track, index) => {
              const evidence = songEvidence(track, status.playlist.evidenceSources);
              return (
                <TrackRow
                  key={track.id}
                  song={track}
                  position={index + 1}
                  fit={{ label: track.fitLabel, score: track.fitScore }}
                  reason={track.reason}
                  evidence={evidence}
                  note={
                    track.likedArtistLift && (
                      <span className={styles.tasteTag}>
                        <Icons.Heart /> Moved up: you&apos;ve liked {track.artist}
                      </span>
                    )
                  }
                  pinned={pinned.has(track.id)}
                  playing={preview.playingId === track.id}
                  paused={preview.paused}
                  loading={preview.loading}
                  onPlay={() => preview.toggle(track)}
                  tutorialTarget={index === 0}
                  fresh={freshIds.has(track.id)}
                  moreOpen={openMoreId === track.id}
                  onMoreOpenChange={(open) => setOpenMoreId(open ? track.id : null)}
                  actions={
                    <>
                      <button
                        type="button"
                        className={styles.rowAction}
                        aria-pressed={votes[track.id] === "like"}
                        data-tour={index === 0 ? "votes" : undefined}
                        onClick={() => toggleVote(track, "like")}
                        title="Like: rank this song higher for everyone"
                      >
                        <Icons.ThumbUp />
                        <span className={styles.srOnly}>Like {track.title}</span>
                      </button>
                      <button
                        type="button"
                        className={styles.rowAction}
                        aria-pressed={votes[track.id] === "dislike"}
                        data-tour={index === 0 ? "votes" : undefined}
                        onClick={() => toggleVote(track, "dislike")}
                        title="Dislike: rank this song lower for everyone"
                      >
                        <Icons.ThumbDown />
                        <span className={styles.srOnly}>Dislike {track.title}</span>
                      </button>
                    </>
                  }
                  moreActions={
                    <>
                      <button
                        type="button"
                        className={styles.action}
                        onClick={() => swapTrack(track)}
                        title="Swap in a different song, without voting"
                      >
                        <Icons.Redo /> Swap for another<span className={styles.srOnly}> {track.title}</span>
                      </button>
                      <button
                        type="button"
                        className={styles.action}
                        onClick={() => trashTrack(track)}
                        title="Swaps it for another song and counts as a dislike"
                      >
                        <Icons.Trash /> Trash<span className={styles.srOnly}> {track.title}</span>
                      </button>
                      <button
                        type="button"
                        className={styles.action}
                        aria-pressed={pinned.has(track.id)}
                        onClick={() => togglePin(track)}
                        title="Keep this song when you press New picks"
                      >
                        <Icons.Pin /> {pinned.has(track.id) ? "Pinned" : "Pin"}
                        <span className={styles.srOnly}> {track.title}</span>
                      </button>
                      <MoreLikeThis songId={track.id} title={track.title} />
                      <OpenIn title={track.title} artist={track.artist} />
                      <SourcePlaylists playlists={track.sourcePlaylists} listenerHits={evidence?.listenerHits} />
                    </>
                  }
                />
              );
            })}
          </ol>
          {/* Where "Skip to end of playlist" lands; Tab goes on to Add more from here. */}
          <div id={playlistEndId} ref={playlistEndRef} tabIndex={-1} className={styles.playlistEnd}>
            {status.playlist.reserve.length > 0 && (
              <button
                type="button"
                className={`${styles.secondaryButton} ${styles.moreSongs}`}
                onClick={() => addMoreSongs(status.playlist)}
              >
                ＋ Add {moreSongs(Math.min(MORE_SONGS_AT_ONCE, status.playlist.reserve.length))}
              </button>
            )}
          </div>
        </>
      )}
      {/* After the list in reading order, but fixed at the bottom of the screen. */}
      <ActionToast
        toast={removedEverySong ? null : toast}
        onDismiss={clearToast}
        name="playlist"
        reserveSpace
      />
      <NowPlayingBar
        song={playingTrack}
        position={playingIndex + 1}
        total={shownTracks.length}
        audio={preview.audio}
        playingAll={preview.playingAll}
        paused={preview.paused}
        loading={preview.loading}
        tint={tint}
        liked={playingTrack ? votes[playingTrack.id] === "like" : false}
        onToggleLike={playingTrack ? () => toggleVote(playingTrack, "like") : undefined}
        playButton={() => sectionRef.current?.querySelector<HTMLElement>(`[data-play="${preview.playingId}"]`)}
        onPauseResume={preview.pauseResume}
        onPrevious={preview.previous}
        onNext={preview.next}
        onSeek={preview.seek}
        onStop={() => {
          // The bar goes away with its Stop button; keep focus on the song that was playing.
          const playing = preview.playingId;
          preview.stop();
          focusAfterRender(() => sectionRef.current?.querySelector<HTMLElement>(`[data-play="${playing}"]`));
        }}
      />
    </section>
  );
}
