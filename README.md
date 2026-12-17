# Viber

[![CI](https://github.com/om-kota09/viber/actions/workflows/ci.yml/badge.svg)](https://github.com/om-kota09/viber/actions/workflows/ci.yml)

Type how you want to feel ("late night drive", "rainy sunday, kind of sad") and get a playlist of
real songs that fit it, each with a score for how well it fits and why it was picked.

**Try it:** https://viberapp.vercel.app

![A "late night drive" playlist with Why these songs? open](docs/screenshots/playlist.png)

Streaming apps are good at "more of what you already play" and bad at "I know the mood, not the
songs." Viber starts from the mood. You can also start from songs or artists you like, or from a
genre, and then push the result around with plain filters ("no rap, deep cuts, calmer").

## How the recommendations work

There's no machine-learning model behind this, on purpose. Deezer has no endpoint for "songs that
feel like X", but thousands of people have already made playlists called things like "late night
drive". Viber leans on that:

1. Search Deezer for listener playlists whose names match the vibe, and pull up to 100 songs from
   each of the top 15.
2. Weight each playlist by how much of the vibe its name covers. A playlist named after the whole
   phrase counts fully; one that matches a single word counts half.
3. Drop near-duplicates. If two playlists share more than 80% of their songs, they're treated as
   one, so a single person reposting the same list can't stack the votes.
4. Score each song by how many playlists independently include it:
   `fit = 1 - 0.5^evidence`. One playlist gives 50%, two give 75%, three give about 88%. Each new
   playlist removes half of the remaining doubt, so the score climbs fast and never quite hits
   100%.
5. Cap it at two songs per artist and merge versions like "Song (Remastered)" with the original.
6. Nudge the ranking with everyone's likes and dislikes. A vote counts fully for the song and a
   quarter for the artist. Votes change the order but never the fit score, so the score always
   means the same thing.
7. Pick the 12 shown one at a time for fit and variety (maximal marginal relevance). Each turn
   takes the song with the best `0.75 × fit − 0.25 × likeness to the closest song already picked`
   (fit here counts votes too), where likeness counts the same album as identical, the same artist
   as very alike, and otherwise
   goes by how the songs sound (energy, mood, danceability, acoustic, tempo, from ReccoBeats when a
   Feel looked them up) and their release years (when Tune it looked their albums up). So a
   slightly weaker song that sounds different can beat a near-copy of one already in, but variety
   never overturns a gap in fit of more than a third. This only changes which songs are shown and
   in what order; the fit score stays the evidence. The rest follow as backups in order of fit.
   Playlists from songs or artists skip this step, since they deliberately take turns between
   your picks.

If a long, chatty vibe matches nothing, it retries with shorter phrases pulled from it before
giving up.

Starting from songs or artists works the same way, except the evidence comes from each artist's
Deezer radio (what their listeners also play) and related artists instead of playlist names.

## Does it work?

To check the ranking against something other than my own taste, `npm run evaluate` hides half of
each vibe's listener playlists from Viber and checks how many of its 12 picks those unseen
listeners also chose. Over 24 vibes (run on 2026-12-16, with step 7's variety included), held-out
listeners agreed with 36% of Viber's picks, compared with 22% for the most popular songs in the same
pool, 16% for Deezer's own song search and 8% for random picks. Viber matched or beat every baseline
on 17 of the 24. Method,
caveats and per-vibe numbers are in [evaluation/README.md](evaluation/README.md), and every
published run, including the 2026-12-07 one (36.8% vs 25.0%), is in
[evaluation/HISTORY.md](evaluation/HISTORY.md).

## Filters

**Tune it** narrows a playlist by decade, hits vs. deep cuts, genre (keep one or skip some),
blocked artists, clean lyrics, and originals only (no remixes, live, sped-up, slowed or nightcore
versions). **Feel** (upbeat, calm, happy, sad, danceable, acoustic) keeps the half of the best songs that
sound most that way, using audio measurements from [ReccoBeats](https://reccobeats.com), looked up
by each song's ISRC code.

**Refine it** takes the same filters in plain words. When the deployment has an
`ANTHROPIC_API_KEY`, Claude reads the words first, so looser phrasing like "nothing too loud" works
too. Claude can only answer in a fixed JSON shape (structured outputs) and only pick from the same
genres, decades, feelings and other settings Tune it offers; the server and the page both check
every value, and artists it blocks must appear in what you typed. The note under the playlist ends
with "Understood by Claude." when its reading was used. Without a key, or on any problem (no
answer within 4 seconds, an API error, a refusal, an answer that doesn't check out, more than 10
refinements a minute from one visitor, or the day's cap of Claude calls used up, 300 by default),
a rule-based parser reads the words instead, exactly as it always has: it only applies what it's
sure about and tells you which words it didn't understand, so it never quietly guesses. The words
you type are never logged.

It also edits the playlist in place without remaking it:

- "keep the first 5", "replace songs 3-6" or "swap the second half" keep the songs you name and
  bring in the next-best ones for the rest.
- "make it build", "wind down" or "peak in the middle" put the same songs in order of how
  energetic they sound: calm to intense, the reverse, or a rise and fall.
- "160 bpm" or "for running" keeps the songs whose beat matches that pace (or half or double
  it) and swaps the rest for ones that do.

![Refine it after "make it build": the same songs, ordered calmest first](docs/screenshots/refine-build.png)

Every edit can be undone. All the settings live in the URL, so a copied link opens the exact same
tuned playlist.

## Other things it does

- 30-second previews with Play all and Shuffle, and a now-playing bar with Pause, Previous, Next
  and seeking, plus lock-screen controls on phones
- **Why these songs?** under each playlist says how it was made: how many listener playlists were
  searched, the most shared song, the mix of strong and exploratory fits, and which filters or
  votes changed the picks. It only mentions steps that actually happened.
- Pin the songs you want to keep and press **New picks** to swap out everything else.
- Like, dislike, trash or swap any song, with Undo. Disliked songs stay out of future playlists,
  and new playlists lift songs by artists you've liked (with a switch to turn that off).
- Save playlists (named like "Rainy Sunday Morning, Unplugged" from the vibe and its Feel), rename
  and edit them (reorder or remove songs), keep a searchable, sortable list of
  liked songs, and back the whole library up to a file to restore in another browser (stored in
  the browser; signing in to sync it between devices is optional)
- Open any song in Spotify, Apple Music or YouTube Music, send a whole playlist to another app
  through TuneMyMusic, or download it as a CSV spreadsheet or an M3U playlist file
- Installable to a phone's home screen, and shared links get a preview card titled after the
  playlist

## Stack

- **Next.js 16, React 19, TypeScript.** Pages and API routes live in one app.
- **Vitest and Playwright** for unit, component and end-to-end tests, run by GitHub Actions.
- **Deezer public API** for songs, playlists, charts and previews. No key needed.
- **ReccoBeats API** for how songs sound (energy, mood, danceability).
- **Claude** (Anthropic's API, through `@anthropic-ai/sdk`) for reading Refine it's words, only
  when the deployment sets `ANTHROPIC_API_KEY`.
- **Supabase** (Auth and Postgres, through `@supabase/supabase-js`) for the optional sign-in that
  syncs a library between devices, only when the deployment sets its two public settings.
- **Upstash Redis** for shared votes and anonymous usage counts when deployed, or local JSON files
  in development.
- **Vercel** for hosting.

A few details that took some work:

- Deezer rate-limits pretty aggressively, so the server caches its responses (10 minutes, or a day
  for album data). Repeat searches come back almost instantly.
- Both outside services can be slow or down, so every request to them gives up after 8 seconds.
  If Deezer is out, the page says so and offers Try again. If ReccoBeats is out, the playlist
  still comes back, with a note that Feel couldn't be checked.
- Voting is limited to 30 votes a minute per visitor, and Refine it's calls to Claude to 10 a
  minute, keyed by a hash of the IP address. The address itself is never stored.
- Everything personal (likes, saves, history) stays in the browser's `localStorage` unless you
  choose to sign in. If you do (an emailed link, no password), your liked and disliked songs and
  saved playlists are also stored in Supabase Postgres, protected by row-level security so each
  account can only read and write its own rows (the schema is in
  [`supabase/migrations`](supabase/migrations), and [`supabase/tests/rls_check.sql`](supabase/tests/rls_check.sql)
  checks that one account can't see or change another's). Changes still go to `localStorage`
  first and reach the account in the background, so the app works offline; if a sync fails it
  says "Couldn't sync — kept on this device" and tries again later. Signing out keeps the
  browser's copy. If the browser blocks storage, the app says changes will only last for this
  visit instead of crashing.
- Every `/api/playlist` request is timed by stage: Deezer playlist search, Deezer track fetch,
  audio features (ReccoBeats), reading votes, scoring and variety (MMR), and the whole request. The
  answer carries the times in a `Server-Timing` header (browser dev tools show it under Network →
  Timing). Calls that run at the same time count once, so a stage is how long at least one of its
  calls was running, and scoring is the time nothing was being waited on (`src/lib/latency.ts`).

## Running it locally

Needs Node.js 22+.

```bash
npm install
npm run dev
```

Then open http://localhost:3000. No API keys are needed. Votes are saved to `data/feedback.json`.
To try Claude in Refine it, put `ANTHROPIC_API_KEY=...` in `.env.local` (see `.env.example`).

## Tests

```bash
npm test          # unit and component tests (Vitest + React Testing Library)
npm run e2e       # end-to-end tests in Chromium (run `npx playwright install chromium` once)
npm run lint
npm run typecheck
npm run build
npm run evaluate  # how well picks match held-out listeners, on live Deezer data
npm run smoke     # end-to-end check against a running server and real Deezer data
```

The end-to-end tests build the app and drive it in Chromium at desktop and phone sizes against a
small fake Deezer and ReccoBeats (`e2e/fakeApis.mjs`), so they give the same results every run and
don't depend on either service being up. They cover making playlists, Tune it and Refine it,
liking, saving, and opening a shared link in a fresh browser.

GitHub Actions runs lint, the type check, the unit tests, the build and the end-to-end tests on
every push.

`npm run smoke -- https://your-deployment.vercel.app` runs the same checks against a deployed copy.

## Deploying

```bash
npx vercel deploy --prod
```

For shared votes, add Upstash Redis from the project's Storage tab in Vercel and redeploy. Without
it, everything works except saving votes.

To let Claude read Refine it's words, set `ANTHROPIC_API_KEY` the same way and redeploy. Optional:
`ANTHROPIC_MODEL` (default `claude-opus-5-5`) and `ANTHROPIC_DAILY_CALL_CAP` (default 300 calls a
day across all visitors, counted in the same database; if it can't be reached, Claude isn't
called). `.env.example` lists every setting. Without a key, Refine it uses the rule-based parser.

### Optional: sign-in to sync the library

Without these settings the app keeps everything in the browser and shows no sign-in. To turn
sync on:

1. In a Supabase project, run [`supabase/migrations/20261216000000_synced_library.sql`](supabase/migrations/20261216000000_synced_library.sql)
   (SQL editor, or `supabase db push`). To check row-level security, run
   [`supabase/tests/rls_check.sql`](supabase/tests/rls_check.sql) as `postgres`; it prints PASS
   or FAIL for each check and rolls everything back.
2. Set `NEXT_PUBLIC_SUPABASE_URL` (Project URL) and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   (the `sb_publishable_…` key from Project Settings → API Keys) in `.env.local` for local
   development and under the Vercel project's Settings → Environment Variables, then redeploy.
   Both are public by design; never use the secret or service-role key here.
3. In Supabase, Authentication → URL Configuration: set **Site URL** to
   `https://viberapp.vercel.app`, and add these **Redirect URLs** so the emailed link can come
   back to whichever page asked for it: `https://viberapp.vercel.app/**` and
   `http://localhost:3000/**` (add another `http://localhost:PORT/**` if you run the dev server
   on a different port).
4. Authentication → Sign In / Providers: keep Email enabled. Supabase's built-in email sender
   only delivers to the email addresses of the Supabase organization's team members (anyone else
   sees "Sign-in emails can only go to a few approved addresses…") and only a few an hour. Set up custom SMTP
   (Authentication → Emails → SMTP Settings) before classmates or anyone else signs in.

Usage counts (playlists made, saves, return visits) go to the same database, and `/stats` shows
them to whoever knows `STATS_KEY`. Set it to a long random secret under the Vercel project's
Settings → Environment Variables and redeploy; without it `/stats` stays switched off. Browsers
sending Global Privacy Control or Do Not Track aren't counted.

`/stats` also shows p50 and p95 times for each playlist stage over the last 7 days. The timings
of finished playlists are kept in the same store (`data/analytics.json` locally), as numbers only:
at most 300 a day, the newest replacing the oldest, deleted after 35 days. Failed requests and
requests sending Global Privacy Control or Do Not Track aren't kept.

## Credits

Music data, artwork and previews come from [Deezer](https://developers.deezer.com). Audio features
come from [ReccoBeats](https://reccobeats.com). Viber isn't affiliated with either and is a
non-commercial personal project.
