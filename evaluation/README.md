# How well Viber's picks hold up

Run on 2026-12-07 with live Deezer data, by `npm run evaluate` (`scripts/evaluate.ts`).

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
| Viber | 37% |
| Deezer song search | 5% |
| Most popular in the pool | 25% |
| Random from the pool | 7% |

Viber matched or beat every baseline on 18 of 24 vibes.

## What this does and doesn't show

- It checks agreement with other listeners, not whether a person would enjoy the playlist.
- Popular songs are in more playlists, so "most popular" is a strong baseline, not a straw man.
- Most vibes come from Viber's Explore page, which were picked in October for having plenty of
  playlists. Three vibes dropped then for weak results (golden hour, city lights, focus) and the
  Vibe page's examples are included too.
- Deezer's data changes, so numbers move a little between runs. Each run is dated.

## Per vibe

| Vibe | Playlists (Viber read / held out) | Viber | Deezer song search | Most popular in the pool | Random from the pool |
| --- | --- | --- | --- | --- | --- |
| early morning coffee | 13 / 5 | 8% | 0% | 0% | 0% |
| sunday morning | 15 / 15 | 42% | 17% | 25% | 8% |
| late night drive | 15 / 15 | 67% | 0% | 17% | 8% |
| 3am thoughts | 14 / 14 | 33% | 0% | 8% | 0% |
| gym hype | 15 / 14 | 8% | 8% | 17% | 0% |
| chill study | 12 / 15 | 17% | 0% | 33% | 0% |
| road trip | 15 / 15 | 42% | 0% | 42% | 8% |
| cooking dinner | 15 / 14 | 50% | 0% | 8% | 17% |
| cleaning the house | 12 / 9 | 50% | 0% | 25% | 8% |
| pregame | 15 / 13 | 58% | 0% | 17% | 25% |
| dinner party | 15 / 13 | 25% | 0% | 25% | 0% |
| feel good | 15 / 15 | 25% | 17% | 33% | 0% |
| confidence boost | 15 / 15 | 83% | 0% | 17% | 8% |
| heartbreak | 15 / 14 | 58% | 0% | 58% | 17% |
| nostalgic | 15 / 15 | 8% | 0% | 25% | 8% |
| sad rainy day | 10 / 8 | 50% | 0% | 33% | 0% |
| summer nights | 13 / 11 | 33% | 0% | 17% | 0% |
| cozy fall | 14 / 15 | 58% | 0% | 50% | 17% |
| beach day | 15 / 14 | 17% | 0% | 25% | 8% |
| christmas | 15 / 15 | 92% | 75% | 75% | 25% |
| golden hour | 15 / 12 | 25% | 8% | 0% | 0% |
| city lights | 15 / 14 | 0% | 0% | 25% | 0% |
| focus | 14 / 15 | 8% | 0% | 0% | 8% |
| rainy sunday morning | 15 / 15 | 25% | 0% | 25% | 0% |
