"use client";

import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Genre } from "@/lib/genres";
import styles from "../ui.module.css";
import PlaylistResults from "./PlaylistResults";
import TunePanel from "./TunePanel";
import { useLinkedPlaylist } from "./usePlaylist";

type GenreList =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "done"; genres: Genre[] };

async function fetchGenres(): Promise<GenreList> {
  try {
    const response = await fetch("/api/genres");
    // An answer that isn't Viber's own (a hosting error page) gets the general message.
    const body = await response.json().catch(() => ({}));
    if (!response.ok) return { kind: "error", message: body.error ?? "Couldn't load the genres." };
    return { kind: "done", genres: body.genres as Genre[] };
  } catch {
    return { kind: "error", message: "Couldn't reach Viber. Check your connection and reload the page." };
  }
}

export default function GenresBuilder() {
  // A link like /genres?genre=165 (from Explore, or shared) starts with that genre.
  const linkedId = Number(useSearchParams().get("genre")) || null;
  const router = useRouter();
  const [list, setList] = useState<GenreList>({ kind: "loading" });
  const [chosenId, setChosenId] = useState<number | null>(linkedId);
  const playlist = useLinkedPlaylist();
  const lastLoaded = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    fetchGenres().then((result) => {
      if (active) setList(result);
    });
    return () => {
      active = false;
    };
  }, []);

  // While a playlist loads, the tiles are marked unavailable (aria-disabled) rather than disabled,
  // so the one just pressed keeps keyboard focus; presses meanwhile are ignored.
  function choose(genre: Genre) {
    if (playlist.busy) return;
    setChosenId(genre.id);
    lastLoaded.current = genre.id;
    // Put the genre in the address bar so the playlist can be shared or bookmarked.
    const link = playlist.tunedLink(`/genres?genre=${genre.id}`);
    router.replace(link, { scroll: false });
    playlist.load(`genre=${genre.id}`, `Reading the ${genre.name} chart and listener playlists…`, link);
  }

  // Arriving from a link loads its genre once the genre names are in; our own address-bar updates don't.
  const { load } = playlist;
  const linkedGenre = list.kind === "done" ? list.genres.find((genre) => genre.id === linkedId) : undefined;
  useEffect(() => {
    if (!linkedGenre || linkedGenre.id === lastLoaded.current) return;
    lastLoaded.current = linkedGenre.id;
    load(`genre=${linkedGenre.id}`, `Reading the ${linkedGenre.name} chart and listener playlists…`);
  }, [linkedGenre, load]);

  return (
    <>
      <div className={styles.form}>
        <TunePanel
          tuning={playlist.tuning}
          onChange={playlist.changeTuning}
          updating={playlist.updating}
          hideGenreId={chosenId}
          offerOnlyGenre={false}
        />
        <p className={styles.label} id="genre-label">
          Pick a genre
        </p>
        {list.kind === "loading" && <p className={styles.notice}>Loading genres…</p>}
        {list.kind === "error" && <p className={styles.error}>{list.message}</p>}
        {/* An old or hand-edited link (?genre=999) would otherwise just show the list, unexplained. */}
        {list.kind === "done" && linkedId !== null && !linkedGenre && (
          <p className={styles.notice}>The genre in that link isn&apos;t on Deezer any more. Pick one below.</p>
        )}
        {list.kind === "done" && (
          <ul className={styles.genreGrid} aria-labelledby="genre-label">
            {list.genres.map((genre) => (
              <li key={genre.id}>
                <button
                  type="button"
                  className={styles.genreTile}
                  aria-pressed={chosenId === genre.id}
                  onClick={() => choose(genre)}
                  aria-disabled={playlist.busy || undefined}
                >
                  {genre.artworkUrl ? (
                    <Image src={genre.artworkUrl} alt="" width={64} height={64} className={styles.genreArt} />
                  ) : (
                    <span className={styles.genreArt} aria-hidden="true" />
                  )}
                  <span>{genre.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <PlaylistResults
        madeFrom="genre"
        status={playlist.status}
        onChange={playlist.updatePlaylist}
        onRefine={playlist.refine}
        onRetry={playlist.retry}
        refineNote={playlist.refineNote}
        onRefineUndo={playlist.undoRefine}
        emptyMessage={(result) => `Couldn’t find songs for ${result.vibe} right now. Try another genre.`}
      />
    </>
  );
}
