import { FEELING_LABELS, type Feeling } from "./feelings";

/** A playlist made recently, as a link that makes it again. */
export interface RecentPlaylist {
  /** The page address that makes it, like "/vibe?v=road%20trip". */
  href: string;
  title: string;
  /** When it was made, in milliseconds since 1970. */
  madeAt: number;
}

export const MAX_RECENT = 6;

/** Where the list is kept in the browser (the app's earlier name, VooBer, so old lists survive). */
export const RECENT_STORAGE_KEY = "voober.recent";

/** Set on <html> to how many recent playlists this browser has, so the home page keeps room for them. */
export const HAS_RECENT_ATTRIBUTE = "data-has-recent";

/**
 * Run in <head> before the page is drawn: marks <html> with how many recent playlists the browser
 * has, so their room is kept before the list is read. Storage may be blocked, hence the try.
 */
export const MARK_RECENT_SCRIPT = `(function(){try{var r=JSON.parse(localStorage.getItem(${JSON.stringify(
  RECENT_STORAGE_KEY,
)})||"[]");if(Array.isArray(r)&&r.length)document.documentElement.setAttribute(${JSON.stringify(
  HAS_RECENT_ATTRIBUTE,
)},String(r.length))}catch(e){}})()`;

/**
 * Adds a playlist to the front of the list, dropping an older copy of it and anything past
 * MAX_RECENT. `replaces` is the link of the version it was refined from, which it takes the place of.
 */
export function addRecent(list: RecentPlaylist[], entry: RecentPlaylist, replaces?: string): RecentPlaylist[] {
  return [entry, ...list.filter((recent) => recent.href !== entry.href && recent.href !== replaces)].slice(
    0,
    MAX_RECENT,
  );
}

/** A playlist a page last put in the recent list: its link, name, and the vibe it was made for. */
export interface Remembered {
  href: string;
  title: string;
  vibe: string;
}

/**
 * Whether a newly shown playlist goes into the recent list, and which entry it takes the place
 * of: refining keeps the vibe but changes the link, and the refined version replaces the one it
 * came from, while a new vibe gets an entry of its own. Showing the same playlist again adds
 * nothing.
 */
export function recentChange(
  last: Remembered | null,
  next: Remembered,
): { add: false } | { add: true; replaces?: string } {
  if (last && last.href === next.href && last.title === next.title) return { add: false };
  return last && last.vibe === next.vibe ? { add: true, replaces: last.href } : { add: true };
}

/** How a recent playlist is named: its title, plus the feeling it leans toward ("Late Night Drive · Calm"). */
export function recentTitle(playlist: { vibe: string; feeling?: Feeling }): string {
  return playlist.feeling ? `${playlist.vibe} · ${FEELING_LABELS[playlist.feeling]}` : playlist.vibe;
}
