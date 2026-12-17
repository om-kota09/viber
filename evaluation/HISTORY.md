# Evaluation runs

Every run of `npm run evaluate` that was published, newest first. The method is the same in all of
them (see [README.md](README.md)); Deezer's data changes between days, so the baselines move too.
Percentages are to one decimal place, over 24 vibes.

| Date | Picker | Viber | Most popular in the pool | Random from the pool | Deezer song search | Viber matched or beat every baseline |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-16 | With MMR variety (as shipped) | 36.5% | 21.5% | 8.0% | 16.1% | 17 of 24 |
| 2026-12-16 | Same day, MMR turned off (`DIVERSITY_LAMBDA = 1`) | 36.5% | 21.5% | 8.0% | 16.1% | 17 of 24 |
| 2026-12-16 | Same day, with MMR, run again | 36.1% | 21.5% | 8.0% | 16.1% | 17 of 24 |
| 2026-12-07 | Before MMR was added | 36.8% | 25.0% | 6.9% | 5.2% | 18 of 24 |

Notes:

- The same-day runs on 2026-12-16 show MMR changing Viber's score by between 0 and -0.4 points, so
  most of the difference from 2026-12-07 comes from Deezer's data, not from MMR. MMR picked
  different songs for 4 of the 24 vibes (sunday morning, late night drive, 3am thoughts, nostalgic).
- The two MMR runs differ a little because MMR counts release years only for albums the app has
  already looked up, so what it knows depends on what ran before.
- [results.json](results.json) and [README.md](README.md) hold the full per-vibe figures for the
  2026-12-16 run with MMR. The 2026-12-07 figures are in this repository's history at commit
  `d0a79f4` (`git show d0a79f4:evaluation/results.json`).
