// A small stand-in for Deezer and ReccoBeats, so the end-to-end tests give the
// same results every run and never depend on either service being up.
//
// It knows 60 made-up songs by 12 made-up artists. Every playlist search finds
// 15 listener playlists, each holding 30 songs in a row from the 60 (wrapping
// around), so neighbouring playlists overlap and some songs get more evidence
// than others, as with real listener playlists. A search containing "zzz"
// finds nothing, for the empty states, and a playlist search containing
// "slowly" waits HOLD_MS before answering, so tests can see the loading view.
//
// Run on its own with: node e2e/fakeApis.mjs [port]

import { createServer } from "node:http";

const ARTIST_COUNT = 12;
const SONG_COUNT = 60;
const PLAYLISTS_PER_SEARCH = 15;
const SONGS_PER_PLAYLIST = 30;
const HOLD_MS = 3000;
const GENRES = [
  { id: 0, name: "All" },
  { id: 132, name: "Pop" },
  { id: 116, name: "Rap/Hip Hop" },
  { id: 152, name: "Rock" },
];

const WORDS = ["Neon", "Midnight", "Golden", "Paper", "Velvet", "Static", "Ocean", "Glass", "Echo", "Ember"];
const NOUNS = ["Drive", "Hearts", "Skyline", "Rain", "Summer", "Lights", "Signal", "Avenue", "Waves", "Dreams"];

const artists = Array.from({ length: ARTIST_COUNT }, (_, index) => ({
  id: 100 + index,
  name: `The ${WORDS[index % WORDS.length]} ${["Band", "Kids", "Club"][index % 3]}`,
  nb_fan: 1000 * (ARTIST_COUNT - index),
}));

function song(id) {
  const index = id - 1;
  const artist = artists[index % ARTIST_COUNT];
  return {
    id,
    title: `${WORDS[index % WORDS.length]} ${NOUNS[Math.floor(index / WORDS.length) % NOUNS.length]}`,
    readable: true,
    duration: 150 + index,
    rank: 900000 - index * 10000,
    explicit_lyrics: index % 7 === 0,
    preview: `PREVIEW_BASE/preview/${id}.wav`,
    link: `https://www.deezer.com/track/${id}`,
    isrc: `USFAK26${String(id).padStart(5, "0")}`,
    artist: { id: artist.id, name: artist.name },
    album: { id: 5000 + (index % 20), title: `Album ${(index % 20) + 1}` },
  };
}

const songs = Array.from({ length: SONG_COUNT }, (_, index) => song(index + 1));

function playlistSongs(playlistIndex) {
  return Array.from({ length: SONGS_PER_PLAYLIST }, (_, offset) => songs[(playlistIndex * 3 + offset) % SONG_COUNT]);
}

/** Half a second of silence, so preview playback has something real to play. */
function silentWav() {
  const sampleRate = 8000;
  const samples = sampleRate / 2;
  const buffer = Buffer.alloc(44 + samples);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + samples, 4);
  buffer.write("WAVEfmt ", 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate, 28);
  buffer.writeUInt16LE(1, 32);
  buffer.writeUInt16LE(8, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(samples, 40);
  buffer.fill(128, 44);
  return buffer;
}
const SILENCE = silentWav();

function deezerAnswer(path, params) {
  const query = (params.get("q") ?? "").toLowerCase();
  const nothing = query.includes("zzz");
  let match;

  if (path === "/search/playlist") {
    if (nothing) return { data: [] };
    return {
      data: Array.from({ length: PLAYLISTS_PER_SEARCH }, (_, index) => ({
        id: 9000 + index,
        title: index % 2 === 0 ? `${query} ${index + 1}` : `${query.split(" ")[0]} mix`,
        nb_tracks: SONGS_PER_PLAYLIST,
      })),
    };
  }
  if ((match = path.match(/^\/playlist\/(\d+)\/tracks$/))) {
    return { data: playlistSongs(Number(match[1]) - 9000) };
  }
  if (path === "/search/track") {
    if (nothing) return { data: [] };
    const found = songs.filter((track) => `${track.title} ${track.artist.name}`.toLowerCase().includes(query));
    return { data: (found.length > 0 ? found : songs).slice(0, 10) };
  }
  if (path === "/search/artist") {
    if (nothing) return { data: [] };
    const found = artists.filter((artist) => artist.name.toLowerCase().includes(query));
    return { data: (found.length > 0 ? found : artists).slice(0, 8) };
  }
  if (path === "/genre") return { data: GENRES };
  if ((match = path.match(/^\/chart\/(\d+)\/tracks$/))) {
    return { data: songs.slice(Number(match[1]) % 10, (Number(match[1]) % 10) + 20) };
  }
  if ((match = path.match(/^\/track\/(\d+)$/))) {
    const track = songs[Number(match[1]) - 1];
    return track ?? { error: { code: 800, message: "no data" } };
  }
  if ((match = path.match(/^\/artist\/(\d+)(\/radio|\/related)?$/))) {
    const index = Number(match[1]) - 100;
    const artist = artists[index];
    if (!artist) return { error: { code: 800, message: "no data" } };
    if (match[2] === "/radio") return { data: songs.filter((_, songIndex) => songIndex % 4 === index % 4).slice(0, 25) };
    if (match[2] === "/related") return { data: artists.filter((_, other) => other !== index).slice(0, 5) };
    return artist;
  }
  if ((match = path.match(/^\/album\/(\d+)$/))) {
    const index = Number(match[1]) - 5000;
    return {
      id: Number(match[1]),
      release_date: `${1985 + index * 2}-06-01`,
      genre_id: GENRES[1 + (index % 3)].id,
      genres: { data: [{ id: GENRES[1 + (index % 3)].id }] },
    };
  }
  return { error: { code: 800, message: "no data" } };
}

function reccoBeatsAnswer(params) {
  const isrcs = (params.get("ids") ?? "").split(",").filter(Boolean);
  return {
    content: isrcs.map((isrc) => {
      const index = Number(isrc.slice(-5));
      return { isrc, energy: (index % 10) / 10, valence: ((index * 3) % 10) / 10, danceability: ((index * 7) % 10) / 10, acousticness: ((index * 9) % 10) / 10, tempo: 80 + (index % 10) * 10 };
    }),
  };
}

export function startFakeApis(port) {
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", `http://localhost:${port}`);
    if (url.pathname.startsWith("/preview/")) {
      response.writeHead(200, { "Content-Type": "audio/wav", "Access-Control-Allow-Origin": "*" });
      response.end(SILENCE);
      return;
    }
    const body = url.pathname.startsWith("/v1/audio-features")
      ? reccoBeatsAnswer(url.searchParams)
      : deezerAnswer(url.pathname, url.searchParams);
    const text = JSON.stringify(body).replaceAll("PREVIEW_BASE", `http://localhost:${port}`);
    const held = url.pathname === "/search/playlist" && (url.searchParams.get("q") ?? "").toLowerCase().includes("slowly");
    setTimeout(() => {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(text);
    }, held ? HOLD_MS : 0);
  });
  return new Promise((resolve) => server.listen(port, () => resolve(server)));
}

if (process.argv[1]?.endsWith("fakeApis.mjs")) {
  const port = Number(process.argv[2] ?? 4010);
  await startFakeApis(port);
  console.log(`Fake Deezer and ReccoBeats on http://localhost:${port}`);
}
