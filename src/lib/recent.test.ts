import { describe, expect, it } from "vitest";
import {
  addRecent,
  HAS_RECENT_ATTRIBUTE,
  MARK_RECENT_SCRIPT,
  MAX_RECENT,
  recentChange,
  recentTitle,
  type RecentPlaylist,
} from "./recent";

const made = (href: string, madeAt: number): RecentPlaylist => ({ href, title: href, madeAt });

describe("addRecent", () => {
  it("puts the newest first and moves a repeat to the front instead of listing it twice", () => {
    let list = addRecent([], made("/vibe?v=a", 1));
    list = addRecent(list, made("/vibe?v=b", 2));
    list = addRecent(list, made("/vibe?v=a", 3));
    expect(list.map((recent) => recent.href)).toEqual(["/vibe?v=a", "/vibe?v=b"]);
    expect(list[0].madeAt).toBe(3);
  });

  it("keeps only the most recent few", () => {
    let list: RecentPlaylist[] = [];
    for (let i = 0; i < 10; i++) list = addRecent(list, made(`/vibe?v=${i}`, i));
    expect(list).toHaveLength(MAX_RECENT);
    expect(list[0].href).toBe("/vibe?v=9");
  });
});

describe("refined playlists", () => {
  it("take the place of the version they were refined from", () => {
    let list = addRecent([], made("/vibe?v=a", 1));
    list = addRecent(list, made("/vibe?v=b", 2));
    list = addRecent(list, made("/vibe?v=b&feel=calm", 3), "/vibe?v=b");
    expect(list.map((recent) => recent.href)).toEqual(["/vibe?v=b&feel=calm", "/vibe?v=a"]);
  });

  it("are named with the feeling they lean toward", () => {
    expect(recentTitle({ vibe: "Late Night Drive", feeling: "calm" })).toBe("Late Night Drive · Calm");
    expect(recentTitle({ vibe: "Late Night Drive" })).toBe("Late Night Drive");
  });
});

describe("recentChange", () => {
  const drive = { href: "/vibe?v=drive", title: "drive", vibe: "drive" };

  it("adds a first playlist, and a new vibe as an entry of its own", () => {
    expect(recentChange(null, drive)).toEqual({ add: true });
    expect(recentChange(drive, { href: "/vibe?v=gym", title: "gym", vibe: "gym" })).toEqual({ add: true });
  });

  it("puts a refined playlist in place of the version it came from", () => {
    const calm = { href: "/vibe?v=drive&feel=calm", title: "drive · Calm", vibe: "drive" };
    expect(recentChange(drive, calm)).toEqual({ add: true, replaces: "/vibe?v=drive" });
  });

  it("adds nothing when the same playlist shows again (after Trash or Add more)", () => {
    expect(recentChange(drive, { ...drive })).toEqual({ add: false });
  });
});

describe("MARK_RECENT_SCRIPT", () => {
  /** Runs the script against a stand-in storage and page, and gives the page's mark, if any. */
  function mark(getItem: () => string | null): string | undefined {
    const attributes = new Map<string, string>();
    const page = { documentElement: { setAttribute: (name: string, value: string) => attributes.set(name, value) } };
    new Function("localStorage", "document", MARK_RECENT_SCRIPT)({ getItem }, page);
    return attributes.get(HAS_RECENT_ATTRIBUTE);
  }

  it("marks the page with how many recent playlists the browser has, and only then", () => {
    expect(mark(() => JSON.stringify([made("/vibe?v=a", 2), made("/vibe?v=b", 1)]))).toBe("2");
    expect(mark(() => "[]")).toBeUndefined();
    expect(mark(() => null)).toBeUndefined();
  });

  it("leaves the page alone when storage is blocked or the list is unreadable", () => {
    expect(mark(() => "not json")).toBeUndefined();
    expect(
      mark(() => {
        throw new Error("blocked");
      }),
    ).toBeUndefined();
  });
});
