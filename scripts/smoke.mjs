// Checks a running VooBer end to end: every page loads and every API answers.
//
//   npm run smoke                              (checks http://localhost:3000)
//   npm run smoke -- https://voober.vercel.app (checks the live site)
//
// It uses real Deezer data, so it needs the internet and takes about a minute.
// Votes it casts are taken back before it finishes.

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
let failures = 0;

async function check(name, run) {
  const started = Date.now();
  try {
    const detail = await run();
    console.log(`  ok    ${name} (${((Date.now() - started) / 1000).toFixed(1)}s)${detail ? ` - ${detail}` : ""}`);
  } catch (error) {
    failures += 1;
    console.log(`  FAIL  ${name}: ${error.message}`);
  }
}

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

async function get(path) {
  const response = await fetch(base + path, { signal: AbortSignal.timeout(60_000) });
  const text = await response.text();
  let body = text;
  try {
    body = JSON.parse(text);
  } catch {
    // Pages are HTML, not JSON.
  }
  return { status: response.status, body };
}

async function playlist(query) {
  const { status, body } = await get(`/api/playlist?${query}`);
  expect(status === 200, `HTTP ${status}: ${body.error ?? ""}`);
  expect(body.tracks.length > 0, "no songs");
  expect(body.tracks.every((t) => t.fitScore > 0 && t.fitScore < 1 && t.reason), "a song is missing its score or reason");
  return body;
}

console.log(`Checking ${base}\n`);

console.log("Pages");
for (const path of ["/", "/explore", "/vibe", "/songs", "/artists", "/genres", "/liked", "/saved", "/how-it-works"]) {
  await check(path, async () => {
    const { status, body } = await get(path);
    expect(status === 200, `HTTP ${status}`);
    expect(String(body).includes("VooBer"), "page doesn't mention VooBer");
  });
}
await check("unknown page is a 404", async () => {
  expect((await get("/no-such-page")).status === 404, "expected 404");
});
await check("installable (manifest and icon)", async () => {
  const { status, body } = await get("/manifest.webmanifest");
  expect(status === 200 && body.name === "VooBer", "manifest missing or unnamed");
  const icon = await fetch(base + body.icons[0].src, { signal: AbortSignal.timeout(60_000) });
  expect(icon.ok && icon.headers.get("content-type") === "image/png", `icon ${body.icons[0].src} isn't a PNG`);
});
await check("share card", async () => {
  const { body } = await get("/");
  const image = String(body).match(/<meta property="og:image" content="([^"]+)"/)?.[1];
  expect(image, "no og:image on the home page");
  const url = new URL(image);
  // A laptop's build can't know its own address, but a hosted one must point at itself.
  if (!/localhost|127\.0\.0\.1/.test(base)) {
    expect(url.host === new URL(base).host, `card points at ${url.host}, not ${new URL(base).host}`);
  }
  const card = await fetch(base + url.pathname + url.search, { signal: AbortSignal.timeout(60_000) });
  expect(card.ok && card.headers.get("content-type") === "image/png", "card isn't a PNG");
});
await check("shared vibe link is titled after its vibe", async () => {
  const { body } = await get("/vibe?v=rainy%20day");
  expect(String(body).includes("<title>“rainy day” playlist · VooBer</title>"), "title doesn't name the vibe");
});
await check("shared genre link is titled after its genre", async () => {
  const { body } = await get("/genres?genre=152");
  expect(String(body).includes("<title>Rock playlist · VooBer</title>"), "title doesn't name the genre");
});

console.log("\nPlaylists");
await check("vibe", async () => {
  const body = await playlist("vibe=late%20night%20drive");
  return `${body.tracks.length} songs from ${body.basedOn}, top: ${body.tracks[0].title}`;
});
await check("song search + songs", async () => {
  const { body } = await get("/api/songs?q=nightcall%20kavinsky");
  expect(body.songs?.length > 0, "song search found nothing");
  const result = await playlist(`seeds=${body.songs[0].id}`);
  return result.vibe;
});
await check("songs + a vibe to lean toward", async () => {
  const { body } = await get("/api/songs?q=sweater%20weather%20neighbourhood");
  const result = await playlist(`seeds=${body.songs[0].id}&vibe=sad`);
  expect(result.basedOn.includes("fit “sad”"), `expected songs to fit the vibe, got "${result.basedOn}"`);
  return result.basedOn;
});
await check("artist search + artists", async () => {
  const { body } = await get("/api/artists?q=frank%20ocean");
  expect(body.artists?.length > 0, "artist search found nothing");
  const result = await playlist(`artists=${body.artists[0].id}`);
  return result.vibe;
});
await check("genre list + genre", async () => {
  const { body } = await get("/api/genres");
  expect(body.genres?.length > 20, "too few genres");
  const result = await playlist("genre=129");
  return `${result.vibe}, ${result.basedOn}`;
});
await check("a chatty vibe falls back to shorter words", async () => {
  const body = await playlist("vibe=I%20just%20got%20dumped");
  expect(body.tracks.length > 0, "no songs");
  expect(typeof body.searchedInstead === "string", "didn't say what it searched for instead");
  return `searched “${body.searchedInstead}”, ${body.tracks.length} songs`;
});
await check("a vibe Deezer's firewall refuses still makes a playlist", async () => {
  const body = await playlist("vibe=alert(1)");
  expect(body.tracks.length > 0, "no songs");
  return `searched “${body.searchedInstead}”`;
});
await check("tune it: 80s, clean, blocked artist", async () => {
  const body = await playlist("vibe=road%20trip&decade=1980&clean=1&block=Queen");
  expect(body.tuned, "not marked as tuned");
  expect(!body.tracks.some((t) => t.explicit || t.artist === "Queen"), "explicit or blocked song got through");
  return `${body.tracks.length} songs`;
});
await check("tune it: deep cuts differ from hits", async () => {
  const [hits, deep] = await Promise.all([playlist("vibe=road%20trip&mix=hits"), playlist("vibe=road%20trip&mix=deep")]);
  const hitIds = new Set(hits.tracks.map((t) => t.id));
  expect(deep.tuned, "not marked as tuned");
  expect(!deep.tracks.some((t) => hitIds.has(t.id)), "a song is in both the hits and the deep cuts");
  return `deep cuts start with ${deep.tracks[0].title}`;
});
await check("tune it: one genre (late night drive, rock only)", async () => {
  const body = await playlist("vibe=late%20night%20drive&onlyGenre=152");
  expect(body.tracks.length >= 8, `only ${body.tracks.length} songs`);
  return body.tracks[0].reason;
});
await check("tune it: originals only leaves out remixes", async () => {
  const body = await playlist("vibe=slowed%20and%20reverb&originals=1");
  const versions = /\b(remix|sped up|slowed|reverb|nightcore|live)\b/i;
  const alternate = [...body.tracks, ...body.reserve].filter(
    (t) => /[([].*[)\]]| - /.test(t.title) && versions.test(t.title),
  );
  expect(body.tracks.length > 0, "no songs left");
  expect(alternate.length === 0, `still has ${alternate.map((t) => t.title).join(", ")}`);
  return `${body.tracks.length} songs, no remixes`;
});
await check("feel: calm and upbeat differ, and say which", async () => {
  const [calm, upbeat] = await Promise.all([
    playlist("vibe=late%20night%20drive&feel=calm"),
    playlist("vibe=late%20night%20drive&feel=upbeat"),
  ]);
  expect(!calm.feelingUnchecked && !upbeat.feelingUnchecked, "ReccoBeats couldn't be reached");
  expect(calm.feeling === "calm" && upbeat.feeling === "upbeat", "the playlist doesn't name its feeling");
  const calmIds = new Set(calm.tracks.map((t) => t.id));
  expect(upbeat.tracks.some((t) => !calmIds.has(t.id)), "calm and upbeat gave the same songs");
  return `calm starts with ${calm.tracks[0].title}, upbeat with ${upbeat.tracks[0].title}`;
});
await check("feel on songs (song codes looked up one by one)", async () => {
  const { body } = await get("/api/songs?q=nightcall%20kavinsky");
  const sad = await playlist(`seeds=${body.songs[0].id}&feel=sad`);
  expect(!sad.feelingUnchecked, "couldn't check how the songs sound");
  expect(sad.feeling === "sad", "the playlist doesn't name its feeling");
  return `${sad.tracks.length} songs`;
});

console.log("\nBad input is turned away");
for (const [path, want] of [
  ["/api/playlist?vibe=%20", 400],
  ["/api/playlist?decade=1985&vibe=x", 400],
  ["/api/playlist?mix=famous&vibe=x", 400],
  ["/api/playlist?feel=angry&vibe=x", 400],
  ["/api/playlist?seeds=abc", 400],
  ["/api/playlist?genre=999", 404],
  ["/api/playlist?seeds=99999999999", 404],
  ["/api/songs?q=", 400],
]) {
  await check(path, async () => {
    const { status, body } = await get(path);
    expect(status === want, `expected ${want}, got ${status}`);
    expect(typeof body.error === "string", "no error message");
  });
}

console.log("\nVotes");
await check("like, then take it back", async () => {
  const vote = (from, to) =>
    fetch(`${base}/api/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trackId: 3135556, artist: "Daft Punk", from, to }),
    });
  const liked = await vote(null, "like");
  expect(liked.ok, `saving a vote failed with HTTP ${liked.status} (is the vote database set up?)`);
  const undone = await vote("like", null);
  expect(undone.ok, `taking the vote back failed with HTTP ${undone.status}`);
});

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
