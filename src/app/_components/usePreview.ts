"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { previewExpired } from "@/lib/deezer";
import { inShuffledOrder, shuffledIds } from "@/lib/shuffle";

export interface PreviewSong {
  id: number;
  previewUrl: string | null;
  /** Shown on the phone's lock screen and in media controls while it plays. */
  title?: string;
  artist?: string;
  artworkUrl?: string | null;
}

/** Sets one lock-screen / headphone control, ignoring ones a browser doesn't offer. */
function setDeviceControl(action: MediaSessionAction, handler: (() => void) | null) {
  try {
    navigator.mediaSession.setActionHandler(action, handler);
  } catch {
    // Some browsers don't support every action (older Safari has no "stop").
  }
}

/**
 * Tells the phone or computer what's playing, so it shows on the lock screen and headphone or
 * keyboard media keys work: play/pause pause and resume, stop stops, next and previous skip (in
 * Play all).
 */
function showOnDevice(
  song: PreviewSong,
  controls: { pauseResume: () => void; stop: () => void; next: (() => void) | null; previous: (() => void) | null },
) {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: song.title ?? "Song preview",
    artist: song.artist ?? "",
    album: "30-second preview · Viber",
    artwork: song.artworkUrl ? [{ src: song.artworkUrl, sizes: "250x250", type: "image/jpeg" }] : [],
  });
  setDeviceControl("play", controls.pauseResume);
  setDeviceControl("pause", controls.pauseResume);
  setDeviceControl("stop", controls.stop);
  setDeviceControl("nexttrack", controls.next);
  setDeviceControl("previoustrack", controls.previous);
}

function clearFromDevice() {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
  navigator.mediaSession.metadata = null;
  for (const action of ["play", "pause", "stop", "nexttrack", "previoustrack"] as const) setDeviceControl(action, null);
}

/** The song after `currentId` in the list that has a preview, or null at the end. */
export function nextPlayable(songs: PreviewSong[], currentId: number | null): PreviewSong | null {
  const start = currentId === null ? 0 : songs.findIndex((song) => song.id === currentId) + 1;
  // A song that's gone from the list (trashed while playing) restarts from the top.
  if (currentId !== null && start === 0) return songs.find((song) => song.previewUrl) ?? null;
  return songs.slice(start).find((song) => song.previewUrl) ?? null;
}

/** The song before `currentId` in the list that has a preview, or null at the top (or if it's gone). */
export function previousPlayable(songs: PreviewSong[], currentId: number): PreviewSong | null {
  const index = songs.findIndex((song) => song.id === currentId);
  return index <= 0 ? null : (songs.slice(0, index).findLast((song) => song.previewUrl) ?? null);
}

/** After this many seconds into a song, Previous starts it again instead of going back a song. */
const RESTART_AFTER_SECONDS = 3;

/**
 * The player playing now, across the whole page. A page can have two lists with their own player
 * (Liked songs, and a playlist made from them), and starting one stops the other, so only one
 * preview plays and only one now-playing bar shows.
 */
let activePlayer: { stop: () => void } | null = null;

/** Plays 30-second song previews: one at a time, or a whole list in order ("Play all"). */
export function usePreview() {
  const [playingId, setPlayingId] = useState<number | null>(null);
  const [playingAll, setPlayingAll] = useState(false);
  // True while the song playing is paused (it keeps its place, and the bar stays).
  const [paused, setPausedState] = useState(false);
  // The same, readable from callbacks (the audio's own flag is briefly wrong while a song loads).
  const pausedRef = useRef(false);
  const setPaused = useCallback((value: boolean) => {
    pausedRef.current = value;
    setPausedState(value);
  }, []);
  // The audio playing now, for the now-playing bar to follow its progress.
  const [audio, setAudio] = useState<HTMLAudioElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  // The same id as playingId, readable from callbacks without making them change every render.
  const playingRef = useRef<number | null>(null);
  // While playing all: reads the list as it is now, so added or trashed songs are followed.
  const queueRef = useRef<(() => PreviewSong[]) | null>(null);
  // Fresh preview links fetched this visit, by song id (Deezer's expire after 15 minutes).
  const freshLinks = useRef(new Map<number, string>());
  // Bumped whenever playback changes, so a fresh link that arrives late doesn't start a stale song.
  const turn = useRef(0);
  // The lock screen's controls are set once per song, so they reach the newest versions here.
  const pauseResumeRef = useRef<() => void>(() => {});
  const previousRef = useRef<() => void>(() => {});
  // This player, as other players on the page see it (its stop is set once `stop` exists).
  const self = useRef({ stop: () => {} });

  const setPlaying = useCallback((id: number | null) => {
    playingRef.current = id;
    setPlayingId(id);
    setPaused(false);
  }, [setPaused]);

  /** Pauses the song playing, or carries on from where it was paused. */
  const pauseResume = useCallback(() => {
    const player = audioRef.current;
    if (!player || playingRef.current === null) return;
    if (pausedRef.current) {
      player.play().catch(() => setPaused(true));
      setPaused(false);
    } else {
      player.pause();
      setPaused(true);
    }
  }, [setPaused]);

  const finish = useCallback(() => {
    if (activePlayer === self.current) activePlayer = null;
    clearFromDevice();
    turn.current += 1;
    queueRef.current = null;
    setPlayingAll(false);
    setPlaying(null);
  }, [setPlaying]);

  // Leaving the page stops the music. Next.js keeps visited pages alive in the background, so
  // the player is reset too; otherwise coming back would show a song as playing that isn't.
  useEffect(
    () => () => {
      audioRef.current?.pause();
      if (activePlayer === self.current) activePlayer = null;
      clearFromDevice();
      turn.current += 1;
      queueRef.current = null;
      playingRef.current = null;
      setPlayingId(null);
      setPlayingAll(false);
      setPaused(false);
      setAudio(null);
    },
    [setPaused],
  );

  /** The song's preview link, swapped for a fresh one when it has expired (or `refresh` asks). */
  const linkFor = useCallback(async (song: PreviewSong, refresh: boolean): Promise<string | null> => {
    const known = freshLinks.current.get(song.id) ?? song.previewUrl;
    if (known && !refresh && !previewExpired(known)) return known;
    try {
      const response = await fetch(`/api/preview?id=${song.id}`);
      if (!response.ok) return null;
      const { previewUrl } = (await response.json()) as { previewUrl: string | null };
      if (previewUrl) freshLinks.current.set(song.id, previewUrl);
      return previewUrl;
    } catch {
      return null;
    }
  }, []);

  /** Plays a song; while playing all, each song that ends (or can't play) starts the next one. */
  const start = useCallback(
    (first: PreviewSong) => {
      const playNext = (after: PreviewSong) => {
        const next = queueRef.current ? nextPlayable(queueRef.current(), after.id) : null;
        if (next) playSong(next);
        else finish();
      };

      const playSong = async (song: PreviewSong, retried = false) => {
        const myTurn = ++turn.current;
        audioRef.current?.pause();
        // Until the new song's link arrives, Pause and seeking have nothing to act on: they mustn't
        // reach the old song (or Pause would leave the new one playing under a "paused" bar).
        audioRef.current = null;
        setAudio(null);
        setPlaying(song.id);
        const link = await linkFor(song, retried);
        if (myTurn !== turn.current) return; // Something else was tapped meanwhile.
        if (!link) {
          playNext(song);
          return;
        }
        const player = new Audio(link);
        player.addEventListener("ended", () => {
          if (myTurn === turn.current) playNext(song);
        });
        // A link that fails anyway gets one try with a fresh link, then the song is skipped.
        player.addEventListener("error", () => {
          if (myTurn !== turn.current) return;
          if (retried) playNext(song);
          else playSong(song, true);
        });
        player.play().catch((error: unknown) => {
          // The browser refused to play without a recent tap; stop rather than skip through the list.
          if (error instanceof DOMException && error.name === "NotAllowedError") finish();
        });
        audioRef.current = player;
        setAudio(player);
        showOnDevice(song, {
          pauseResume: () => pauseResumeRef.current(),
          stop: () => {
            player.pause();
            finish();
          },
          next: queueRef.current ? () => playNext(song) : null,
          previous: queueRef.current ? () => previousRef.current() : null,
        });
      };

      if (activePlayer && activePlayer !== self.current) activePlayer.stop();
      activePlayer = self.current;
      playSong(first);
    },
    [finish, linkFor, setPlaying],
  );

  /** Plays one song (leaving "play all"), or pauses or resumes it if it's the one playing. */
  const toggle = useCallback(
    (song: PreviewSong) => {
      if (!song.previewUrl) return;
      if (playingRef.current === song.id) {
        pauseResume();
        return;
      }
      audioRef.current?.pause();
      queueRef.current = null;
      setPlayingAll(false);
      start(song);
    },
    [pauseResume, start],
  );

  /**
   * Plays every song with a preview, from the top: in order, or shuffled (an
   * order fixed now, which still follows songs added or removed while playing).
   */
  const playAll = useCallback(
    (getSongs: () => PreviewSong[], { shuffle = false }: { shuffle?: boolean } = {}) => {
      const order = shuffle ? shuffledIds(getSongs().map((song) => song.id)) : null;
      const queue = order ? () => inShuffledOrder(getSongs(), order) : getSongs;
      const first = nextPlayable(queue(), null);
      if (!first) return;
      queueRef.current = queue;
      setPlayingAll(true);
      start(first);
    },
    [start],
  );

  /** Stops whatever is playing; with an id, only if that song is the one playing. */
  const stop = useCallback(
    (id?: number) => {
      if (id !== undefined && id !== playingRef.current) return;
      audioRef.current?.pause();
      finish();
    },
    [finish],
  );

  /**
   * For a song about to leave the list (trashed or swapped): while playing all,
   * move on to the next song; otherwise stop it if it's the one playing.
   */
  const skip = useCallback(
    (id: number) => {
      if (id !== playingRef.current) return;
      const next = queueRef.current ? nextPlayable(queueRef.current(), id) : null;
      if (next) start(next);
      else stop(id);
    },
    [start, stop],
  );

  /** During Play all: jumps to the song after the one playing (or stops at the end). */
  const next = useCallback(() => {
    if (playingRef.current !== null) skip(playingRef.current);
  }, [skip]);

  /**
   * During Play all: back to the song before (skipping ones without a preview), or to the start
   * of this one once it's a few seconds in, like a music player's Previous.
   */
  const previous = useCallback(() => {
    const player = audioRef.current;
    const current = playingRef.current;
    if (current === null) return;
    const before = queueRef.current ? previousPlayable(queueRef.current(), current) : null;
    if (before && !(player && player.currentTime > RESTART_AFTER_SECONDS)) {
      start(before);
      return;
    }
    if (!player) return;
    player.currentTime = 0;
    if (pausedRef.current) pauseResume();
  }, [pauseResume, start]);

  useEffect(() => {
    pauseResumeRef.current = pauseResume;
    previousRef.current = previous;
    self.current.stop = () => stop();
  }, [pauseResume, previous, stop]);

  /** Moves the song playing to a point between 0 (its start) and 1 (its end). */
  const seek = useCallback((fraction: number) => {
    const player = audioRef.current;
    if (!player || !player.duration) return;
    player.currentTime = Math.min(1, Math.max(0, fraction)) * player.duration;
  }, []);

  return { playingId, playingAll, paused, audio, toggle, playAll, stop, skip, next, previous, pauseResume, seek };
}
