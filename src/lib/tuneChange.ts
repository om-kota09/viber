// Says in a few words what a Tune it change did, for "Updating with 90s…" while the playlist is
// remade, and "Couldn't apply 90s right now" when that fails.

import { FEELING_LABELS } from "./feelings";
import { decadeLabel, type Tuning } from "./tune";

/** More changes than this at once are called "your new Tune it settings" rather than listed. */
const MAX_NAMED_CHANGES = 2;

function genreCount(count: number): string {
  return count === 1 ? "a genre" : `${count} genres`;
}

/** Each setting that differs between `before` and `after`, in the order Tune it shows them. */
function changes(before: Tuning, after: Tuning): string[] {
  const said: string[] = [];
  if (before.decade !== after.decade) said.push(after.decade === null ? "any era" : decadeLabel(after.decade));
  if (before.mix !== after.mix) {
    said.push(after.mix === "hits" ? "well-known hits" : after.mix === "deep" ? "deep cuts" : "any popularity");
  }
  if (before.feeling !== after.feeling) {
    said.push(after.feeling === null ? "any feel" : `Feel: ${FEELING_LABELS[after.feeling]}`);
  }
  if (before.onlyGenreId !== after.onlyGenreId) said.push(after.onlyGenreId === null ? "any genre" : "one genre");
  const skipped = after.skipGenreIds.filter((id) => !before.skipGenreIds.includes(id)).length;
  const unskipped = before.skipGenreIds.filter((id) => !after.skipGenreIds.includes(id)).length;
  if (skipped > 0) said.push(`${genreCount(skipped)} skipped`);
  if (unskipped > 0) said.push(`${genreCount(unskipped)} back`);
  const lower = (names: string[]) => names.map((name) => name.toLowerCase());
  for (const name of after.blockedArtists) {
    if (!lower(before.blockedArtists).includes(name.toLowerCase())) said.push(`${name} blocked`);
  }
  for (const name of before.blockedArtists) {
    if (!lower(after.blockedArtists).includes(name.toLowerCase())) said.push(`${name} unblocked`);
  }
  if (before.cleanOnly !== after.cleanOnly) said.push(after.cleanOnly ? "clean lyrics only" : "explicit lyrics allowed");
  if (before.originalsOnly !== after.originalsOnly) said.push(after.originalsOnly ? "originals only" : "all versions");
  return said;
}

/** "90s", "80s and deep cuts", or "your new Tune it settings" for several changes (or none). */
export function describeTuningChange(before: Tuning, after: Tuning): string {
  const said = changes(before, after);
  if (said.length === 0 || said.length > MAX_NAMED_CHANGES) return "your new Tune it settings";
  return said.join(" and ");
}
