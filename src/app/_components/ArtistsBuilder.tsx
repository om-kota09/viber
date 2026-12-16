"use client";

import { useCallback, useState } from "react";
import type { ArtistChoice } from "@/lib/deezer";
import LeanVibeInput, { leanToward } from "./LeanVibeInput";
import Picker, { searchViber, type PickerItem } from "./Picker";
import PlaylistResults from "./PlaylistResults";
import TunePanel from "./TunePanel";
import { useLinkedQuery } from "./useLinkedQuery";
import { useLinkedPlaylist } from "./usePlaylist";

const fanCount = new Intl.NumberFormat("en", { notation: "compact" });

async function searchArtists(query: string): Promise<PickerItem[]> {
  const artists = await searchViber<ArtistChoice>("/api/artists", query, "artists");
  return artists.map((artist) => ({
    id: artist.id,
    name: artist.name,
    detail: `${fanCount.format(artist.fans)} fans on Deezer`,
    artworkUrl: artist.artworkUrl,
  }));
}

export default function ArtistsBuilder() {
  const playlist = useLinkedPlaylist();
  const [leanVibe, setLeanVibe] = useState("");
  // A shared link like /artists?artists=1,2&vibe=sad makes that playlist on arrival.
  const { load } = playlist;
  const loadLinked = useCallback((query: string) => load(query, "Making the shared playlist…"), [load]);
  const { remember } = useLinkedQuery(["artists", "vibe"], loadLinked);

  function findPlaylistLike(picks: PickerItem[]) {
    const names = picks.map((pick) => pick.name).join(", ");
    const [query, label] = leanToward(
      `artists=${picks.map((pick) => pick.id).join(",")}`,
      `Finding what ${names} listeners also play…`,
      leanVibe,
    );
    const link = remember(query, playlist.tunedLink);
    playlist.load(query, label, link);
  }

  return (
    <>
      <Picker
        question="Which artists do you love?"
        placeholder="Search an artist, like “Frank Ocean”"
        noun="artists"
        search={searchArtists}
        busy={playlist.busy}
        onMakePlaylist={findPlaylistLike}
      >
        <LeanVibeInput value={leanVibe} onChange={setLeanVibe} />
        <TunePanel tuning={playlist.tuning} onChange={playlist.changeTuning} updating={playlist.updating} />
      </Picker>
      <PlaylistResults
        madeFrom="artists"
        status={playlist.status}
        onChange={playlist.updatePlaylist}
        onRefine={playlist.refine}
        onRetry={playlist.retry}
        refineNote={playlist.refineNote}
        onRefineUndo={playlist.undoRefine}
        emptyMessage={() => "Couldn’t find songs that listeners connect with those artists. Try a better-known artist."}
      />
    </>
  );
}
