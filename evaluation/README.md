# How well Viber's picks hold up

Run on 2026-12-16 with live Deezer data, by `npm run evaluate` (`scripts/evaluate.ts`).

For each vibe, the listener playlists Deezer finds are split in two. Viber builds its 12 songs from
one half, exactly as the app does. The other half is held out. A pick **agrees** if at least one
held-out playlist, made by a listener Viber never read, also has it. Held-out playlists that are
copies of one Viber read (over 80% the same songs) are dropped.

The same check is run on three baselines: Deezer's own song search for the words, the 12 most
popular songs among everything Viber read, and 12 random songs from that same pool. All four lists
are capped at two songs per artist, like the app.

## Results

Average share of the 12 songs that held-out listeners agree with, over 24 vibes:

| Method | Agreement |
| --- | --- |
| Viber | 36% |
| Deezer song search | 16% |
| Most popular in the pool | 22% |
| Random from the pool | 8% |

Viber matched or beat every baseline on 17 of 24 vibes.

## What this does and doesn't show

- It checks agreement with other listeners, not whether a person would enjoy the playlist.
- Popular songs are in more playlists, so "most popular" is a strong baseline, not a straw man.
- Most vibes come from Viber's Explore page, which were picked in October for having plenty of
  playlists. Three vibes taken off Explore then for weak results (golden hour, city lights, focus) are
  still included here, as are the Vibe page's examples.
- Deezer's data changes, so numbers move a little between runs. Each run is dated, and earlier
  runs are listed in [HISTORY.md](HISTORY.md).

## Per vibe

| Vibe | Playlists (Viber read / held out) | Viber | Deezer song search | Most popular in the pool | Random from the pool |
| --- | --- | --- | --- | --- | --- |
| early morning coffee | 13 / 6 | 8% | 0% | 0% | 0% |
| sunday morning | 15 / 15 | 50% | 25% | 0% | 0% |
| late night drive | 15 / 15 | 33% | 50% | 17% | 17% |
| 3am thoughts | 14 / 14 | 33% | 0% | 8% | 8% |
| gym hype | 15 / 15 | 25% | 17% | 8% | 17% |
| chill study | 14 / 13 | 8% | 0% | 8% | 0% |
| road trip | 15 / 15 | 42% | 33% | 17% | 0% |
| cooking dinner | 15 / 14 | 33% | 13% | 8% | 8% |
| cleaning the house | 11 / 10 | 42% | 0% | 42% | 17% |
| pregame | 15 / 14 | 25% | 75% | 0% | 8% |
| dinner party | 15 / 15 | 33% | 8% | 17% | 0% |
| feel good | 15 / 15 | 42% | 8% | 25% | 8% |
| confidence boost | 15 / 14 | 92% | 8% | 17% | 25% |
| heartbreak | 15 / 14 | 25% | 17% | 17% | 8% |
| nostalgic | 15 / 15 | 50% | 0% | 25% | 8% |
| sad rainy day | 12 / 8 | 83% | 0% | 50% | 17% |
| summer nights | 15 / 13 | 17% | 0% | 25% | 0% |
| cozy fall | 14 / 15 | 75% | 0% | 33% | 8% |
| beach day | 15 / 14 | 0% | 0% | 17% | 0% |
| christmas | 15 / 15 | 100% | 100% | 100% | 8% |
| golden hour | 15 / 14 | 8% | 8% | 25% | 0% |
| city lights | 15 / 15 | 17% | 0% | 17% | 17% |
| focus | 15 / 14 | 8% | 25% | 8% | 17% |
| rainy sunday morning | 14 / 14 | 25% | 0% | 33% | 0% |
