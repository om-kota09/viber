"use client";

import { useCallback, useState } from "react";
import type { SongChoice } from "@/lib/deezer";
import LeanVibeInput, { leanToward } from "./LeanVibeInput";
import Picker, { searchViber, type PickerItem } from "./Picker";
import PlaylistResults from "./PlaylistResults";
import TunePanel from "./TunePanel";
import { useLinkedQuery } from "./useLinkedQuery";
import { useLinkedPlaylist } from "./usePlaylist";

async function searchSongs(query: string): Promise<PickerItem[]> {
  const songs = await searchViber<SongChoice>("/api/songs", query, "songs");
  return songs.map((song) => ({ id: song.id, name: song.title, detail: song.artist, artworkUrl: song.artworkUrl }));
}

export default function SongsBuilder() {
  const playlist = useLinkedPlaylist();
  const [leanVibe, setLeanVibe] = useState("");
  // A shared link like /songs?seeds=1,2&vibe=sad makes that playlist on arrival.
  const { load } = playlist;
  const loadLinked = useCallback((query: string) => load(query, "Making the shared playlist…"), [load]);
  const { remember } = useLinkedQuery(["seeds", "vibe"], loadLinked);

  function findPlaylistLike(picks: PickerItem[]) {
    const names = picks.map((pick) => `“${pick.name}”`).join(", ");
    const [query, label] = leanToward(
      `seeds=${picks.map((pick) => pick.id).join(",")}`,
      `Finding what listeners of ${names} also play…`,
      leanVibe,
    );
    const link = remember(query, playlist.tunedLink);
    playlist.load(query, label, link);
  }

  return (
    <>
      <Picker
        question="Which songs do you love?"
        placeholder="Search a song or artist, like “Nightcall”"
        noun="songs"
        search={searchSongs}
        busy={playlist.busy}
        onMakePlaylist={findPlaylistLike}
      >
        <LeanVibeInput value={leanVibe} onChange={setLeanVibe} />
        <TunePanel tuning={playlist.tuning} onChange={playlist.changeTuning} updating={playlist.updating} />
      </Picker>
      <PlaylistResults
        madeFrom="songs"
        status={playlist.status}
        onChange={playlist.updatePlaylist}
        onRefine={playlist.refine}
        onRetry={playlist.retry}
        refineNote={playlist.refineNote}
        onRefineUndo={playlist.undoRefine}
        emptyMessage={() => "Couldn’t find songs that listeners connect with those picks. Try a better-known song."}
      />
    </>
  );
}
