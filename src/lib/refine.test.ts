import { describe, expect, it } from "vitest";
import { applyRefinement, parseRefinement, withinBlockLimit } from "./refine";
import { NO_TUNING } from "./tune";

describe("parseRefinement", () => {
  it("reads genres to skip, an era and clean lyrics from one sentence", () => {
    const refinement = parseRefinement("no rap, only 2000s and clean");
    expect(refinement.skipGenreIds).toEqual([116]);
    expect(refinement.decade).toBe(2000);
    expect(refinement.cleanOnly).toBe(true);
    expect(refinement.understood).toEqual(["no rap", "only the 2000s", "no songs marked explicit"]);
    expect(refinement.notUnderstood).toEqual([]);
  });

  it("understands the many ways people write decades", () => {
    for (const [text, year] of [
      ["80s", 1980],
      ["the 90's", 1990],
      ["only 1970s", 1970],
      ["from the 2010s", 2010],
      ["2020s only", 2020],
    ] as const) {
      expect(parseRefinement(text).decade).toBe(year);
    }
    expect(parseRefinement("any era").decade).toBeNull();
    expect(parseRefinement("1950s").notUnderstood).toEqual(["1950s"]);
  });

  it("knows genre words, with or without 'songs' or 'music'", () => {
    expect(parseRefinement("no country music").skipGenreIds).toEqual([84]);
    expect(parseRefinement("without hip hop").skipGenreIds).toEqual([116]);
    expect(parseRefinement("skip r&b songs").skipGenreIds).toEqual([165]);
  });

  it("treats other names after 'no' as artists to block", () => {
    const refinement = parseRefinement("no Drake, no Taylor Swift");
    expect(refinement.blockArtists).toEqual(["Drake", "Taylor Swift"]);
    expect(refinement.understood).toEqual(["no songs by “Drake”", "no songs by “Taylor Swift”"]);
  });

  it("says what it didn't understand instead of guessing", () => {
    const refinement = parseRefinement("more like a movie, no weird songs, something weird");
    expect(refinement.notUnderstood).toEqual(["more like a movie", "no weird songs", "something weird"]);
    expect(refinement.blockArtists).toEqual([]);
    expect(refinement.understood).toEqual([]);
  });

  it("starts over when asked", () => {
    expect(parseRefinement("start over").reset).toBe(true);
  });
});

describe("applyRefinement", () => {
  it("adds to the current settings without losing them or doubling up", () => {
    const current = { ...NO_TUNING, skipGenreIds: [84], blockedArtists: ["Drake"] };
    const next = applyRefinement(current, parseRefinement("no rap, no drake, 80s"));
    expect(next).toEqual({
      decade: 1980,
      skipGenreIds: [84, 116],
      blockedArtists: ["Drake"],
      onlyGenreId: null,
      cleanOnly: false,
      originalsOnly: false,
      mix: null,
      feeling: null,
    });
  });

  it("clears everything first on 'start over'", () => {
    const current = { ...NO_TUNING, decade: 1990, skipGenreIds: [84], blockedArtists: ["Drake"], cleanOnly: true, originalsOnly: true, mix: "deep" as const, feeling: "sad" as const };
    expect(applyRefinement(current, parseRefinement("start over, no jazz"))).toEqual({
      ...NO_TUNING,
      skipGenreIds: [129],
    });
  });

  it("leaves settings that weren't mentioned alone", () => {
    const current = { ...NO_TUNING, decade: 1990, cleanOnly: true, originalsOnly: true, mix: "hits" as const, feeling: "calm" as const };
    expect(applyRefinement(current, parseRefinement("no metal")).decade).toBe(1990);
    expect(applyRefinement(current, parseRefinement("no metal")).cleanOnly).toBe(true);
    expect(applyRefinement(current, parseRefinement("no metal")).mix).toBe("hits");
    expect(applyRefinement(current, parseRefinement("no metal")).originalsOnly).toBe(true);
  });

  it("switches between hits, deep cuts and both", () => {
    expect(applyRefinement(NO_TUNING, parseRefinement("more popular")).mix).toBe("hits");
    expect(applyRefinement(NO_TUNING, parseRefinement("deep cuts only")).mix).toBe("deep");
    const deep = { ...NO_TUNING, mix: "deep" as const };
    expect(applyRefinement(deep, parseRefinement("balanced")).mix).toBeNull();
  });
});

describe("parseRefinement popularity", () => {
  it("understands words for well-known songs and for deep cuts", () => {
    for (const words of ["hits", "more popular", "only hits", "hits only", "mainstream songs", "well-known", "bangers"]) {
      expect(parseRefinement(words), words).toMatchObject({ mix: "hits", notUnderstood: [] });
    }
    for (const words of ["deep cuts", "underground", "more obscure", "lesser known songs", "hidden gems", "less popular"]) {
      expect(parseRefinement(words), words).toMatchObject({ mix: "deep", notUnderstood: [] });
    }
  });

  it("doesn't mistake “less popular” for blocking an artist", () => {
    expect(parseRefinement("less popular").blockArtists).toEqual([]);
  });

  it("combines with other refinements", () => {
    const refinement = parseRefinement("no rap, deep cuts, 90s");
    expect(refinement).toMatchObject({ mix: "deep", decade: 1990, skipGenreIds: [116] });
    expect(refinement.understood).toEqual(["no rap", "deep cuts", "only the 90s"]);
  });
});

describe("feelings in Refine it", () => {
  it("still reads “no acoustic” as no acoustic versions, not a feeling", () => {
    for (const text of ["no acoustic", "less acoustic"]) {
      const refinement = parseRefinement(text);
      expect(refinement.originalsOnly, text).toBe(true);
      expect(refinement.feeling, text).toBeUndefined();
    }
  });

  it("reads the ways people ask for a feeling", () => {
    const cases: [string, string][] = [
      ["more upbeat", "upbeat"],
      ["more energy", "upbeat"],
      ["hype", "upbeat"],
      ["calmer", "calm"],
      ["a bit more chill", "calm"],
      ["make it mellow", "calm"],
      ["happier songs", "happy"],
      ["feel good vibes", "happy"],
      ["sadder", "sad"],
      ["moody", "sad"],
      ["more danceable", "danceable"],
      ["something to dance to", "danceable"],
      ["more acoustic", "acoustic"],
      ["unplugged", "acoustic"],
      ["a bit more stripped back", "acoustic"],
    ];
    for (const [typed, feeling] of cases) {
      const refinement = parseRefinement(typed);
      expect(refinement.feeling, typed).toBe(feeling);
      expect(refinement.notUnderstood, typed).toEqual([]);
    }
  });

  it("reads 'no' and 'less' as the opposite feeling, not as an artist to block", () => {
    for (const [typed, feeling] of [
      ["no sad songs", "happy"],
      ["less chill", "upbeat"],
      ["not so chill", "upbeat"],
      ["less energy", "calm"],
    ] as const) {
      const refinement = parseRefinement(typed);
      expect(refinement.feeling, typed).toBe(feeling);
      expect(refinement.blockArtists, typed).toEqual([]);
    }
  });

  it("says back what it applied", () => {
    expect(parseRefinement("calmer, no rap").understood).toEqual(["calmer songs", "no rap"]);
  });

  it("still treats 'dance' as the genre, and 'any feeling' clears it", () => {
    expect(parseRefinement("no dance").skipGenreIds).toEqual([113]);
    expect(parseRefinement("no dance").feeling).toBeUndefined();
    const cleared = applyRefinement({ ...NO_TUNING, feeling: "sad" }, parseRefinement("any feeling"));
    expect(cleared.feeling).toBeNull();
  });

  it("keeps the feeling when other things are refined, and 'start over' clears it", () => {
    const current = { ...NO_TUNING, feeling: "happy" as const };
    expect(applyRefinement(current, parseRefinement("no jazz")).feeling).toBe("happy");
    expect(applyRefinement(current, parseRefinement("start over")).feeling).toBeNull();
  });
});

describe("originals only in Refine it", () => {
  it("reads the ways people ask to skip remixes and other versions", () => {
    for (const text of ["no remixes", "originals only", "no live versions", "no sped up songs", "no slowed", "only originals"]) {
      const refinement = parseRefinement(text);
      expect(refinement.originalsOnly, text).toBe(true);
      expect(refinement.blockArtists, text).toEqual([]);
      expect(refinement.understood, text).toEqual(["originals only"]);
    }
  });

  it("lets remixes back in, and combines with other refinements", () => {
    expect(parseRefinement("remixes are fine").originalsOnly).toBe(false);
    const refinement = parseRefinement("no remixes, calmer, no Drake");
    expect(refinement.originalsOnly).toBe(true);
    expect(refinement.feeling).toBe("calm");
    expect(refinement.blockArtists).toEqual(["Drake"]);
  });
});

describe("phrases people actually type into Refine it", () => {
  it("reads 'less mainstream' as deep cuts, not as an artist called Mainstream", () => {
    for (const text of ["less mainstream", "not so popular", "less famous", "unpopular"]) {
      const refinement = parseRefinement(text);
      expect(refinement.mix, text).toBe("deep");
      expect(refinement.blockArtists, text).toEqual([]);
    }
  });

  it("blocks each artist in 'no drake or kanye', and skips each genre in 'no rap or country'", () => {
    expect(parseRefinement("no Drake or Kanye").blockArtists).toEqual(["Drake", "Kanye"]);
    expect(parseRefinement("no rap or country").skipGenreIds).toEqual([116, 84]);
  });

  it("ignores please and thanks", () => {
    expect(parseRefinement("no remixes please").originalsOnly).toBe(true);
    expect(parseRefinement("please no Drake").blockArtists).toEqual(["Drake"]);
    expect(parseRefinement("calmer, thanks").feeling).toBe("calm");
  });

  it("understands more ways of asking for originals and clean lyrics", () => {
    for (const text of ["fewer remixes", "remove sped up versions", "get rid of the remixes", "without live versions"]) {
      expect(parseRefinement(text).originalsOnly, text).toBe(true);
    }
    expect(parseRefinement("nothing explicit").cleanOnly).toBe(true);
  });

  it("reads an era written as a phrase", () => {
    expect(parseRefinement("only songs from the 2000s").decade).toBe(2000);
    expect(parseRefinement("music from the 80s").decade).toBe(1980);
  });

  it("still quotes back what it can't map to a setting", () => {
    expect(parseRefinement("older songs").notUnderstood).toEqual(["older songs"]);
    expect(parseRefinement("throwbacks").notUnderstood).toEqual(["throwbacks"]);
  });
});

describe("keeping one genre in Refine it", () => {
  it("reads 'only rock', 'more rock' and 'rock songs only' as rock only", () => {
    for (const text of ["only rock", "more rock", "just rock", "rock only", "rock songs only", "mostly hip hop"]) {
      const refinement = parseRefinement(text);
      expect(refinement.onlyGenreId, text).toBe(text.includes("hip hop") ? 116 : 152);
      expect(refinement.notUnderstood, text).toEqual([]);
    }
    expect(parseRefinement("only rock").understood).toEqual(["only rock"]);
  });

  it("doesn't take eras, feelings or popularity for a genre, and 'any genre' clears it", () => {
    expect(parseRefinement("only 90s").onlyGenreId).toBeUndefined();
    expect(parseRefinement("more upbeat").onlyGenreId).toBeUndefined();
    expect(parseRefinement("more popular").onlyGenreId).toBeUndefined();
    expect(applyRefinement({ ...NO_TUNING, onlyGenreId: 152 }, parseRefinement("any genre")).onlyGenreId).toBeNull();
  });
});

describe("odd and half-typed refinements", () => {
  it("blocks artists whose names have $, / or +", () => {
    expect(parseRefinement("no AC/DC").blockArtists).toEqual(["AC/DC"]);
    expect(parseRefinement("no $uicideboy$").blockArtists).toEqual(["$uicideboy$"]);
    expect(parseRefinement("no Florence + the Machine").blockArtists).toEqual(["Florence + the Machine"]);
  });

  it("doesn't block leftover words, and drops a hanging 'or'", () => {
    expect(parseRefinement("no no").blockArtists).toEqual([]);
    expect(parseRefinement("no drake or").blockArtists).toEqual(["drake"]);
  });

  it("says each setting once, and reads 'no slow songs' as more upbeat", () => {
    expect(parseRefinement("no remixes or live versions").understood).toEqual(["originals only"]);
    expect(parseRefinement("no slow songs").feeling).toBe("upbeat");
  });

  it("keeps the last of two eras, genres, feelings or popularities, and says which it left out", () => {
    // Tune it holds one of each; "80s and 90s" used to claim both while applying only the 90s.
    const eras = parseRefinement("80s and 90s");
    expect(eras.decade).toBe(1990);
    expect(eras.understood).toEqual(["only the 90s"]);
    expect(eras.replaced).toEqual(["only the 80s"]);

    const mixed = parseRefinement("only rock, calmer, hits, only jazz, happier, deep cuts, no Drake");
    expect(mixed.understood).toEqual(["only jazz", "happier songs", "deep cuts", "no songs by “Drake”"]);
    expect(mixed.replaced).toEqual(["only rock", "calmer songs", "well-known hits"]);
  });

  it("leaves nothing out when the same setting is asked for twice", () => {
    const twice = parseRefinement("calmer, more chill, 90s, the 1990s");
    expect(twice.understood).toEqual(["calmer songs", "only the 90s"]);
    expect(twice.replaced).toEqual([]);
  });

  it("blocks the artist in 'no songs by Drake', 'no more Drake' and 'nothing by Drake'", () => {
    // These used to block an "artist" called "songs by Drake", so Drake kept playing.
    for (const said of ["no songs by Drake", "no music by Drake", "no more Drake", "nothing by Drake", "no tracks by Drake"]) {
      const refinement = parseRefinement(said);
      expect(refinement.blockArtists, said).toEqual(["Drake"]);
      expect(refinement.understood, said).toEqual(["no songs by “Drake”"]);
    }
    expect(parseRefinement("no songs by drake or kanye").blockArtists).toEqual(["drake", "kanye"]);
    expect(parseRefinement("no more sad songs").feeling).toBe("happy");
    expect(parseRefinement("no more rap").skipGenreIds).toEqual([116]);
  });

  it("doesn't take a description of songs for an artist's name", () => {
    for (const said of ["no songs from before 1990", "no songs over 5 minutes", "no tracks with swearing"]) {
      const refinement = parseRefinement(said);
      expect(refinement.blockArtists, said).toEqual([]);
      expect(refinement.notUnderstood, said).toEqual([said]);
    }
    expect(parseRefinement("nothing older than 2010").blockArtists).toEqual([]);
    expect(parseRefinement("no Music Machine").blockArtists).toEqual(["Music Machine"]);
  });
});

describe("artist names with a comma", () => {
  it("keeps 'Tyler, The Creator' together, but not a separate setting after a comma", () => {
    const tyler = parseRefinement("no Tyler, The Creator");
    expect(tyler.blockArtists).toEqual(["Tyler, The Creator"]);
    expect(tyler.notUnderstood).toEqual([]);
    const separate = parseRefinement("no rap, the 90s");
    expect(separate.skipGenreIds).toEqual([116]);
    expect(separate.decade).toBe(1990);
  });
});

describe("decades and 'but' in Refine it", () => {
  it("never blocks a decade as if it were an artist", () => {
    for (const text of ["no 2020s", "no 80s", "without the 90's"]) {
      const refinement = parseRefinement(text);
      expect(refinement.blockArtists).toEqual([]);
      expect(refinement.notUnderstood).toEqual([text]);
    }
  });

  it("reads decades written as words", () => {
    expect(parseRefinement("nineties").decade).toBe(1990);
    expect(parseRefinement("only the eighties").decade).toBe(1980);
    expect(parseRefinement("sixties music").decade).toBe(1960);
  });

  it("splits at 'but' like at 'and'", () => {
    const refinement = parseRefinement("more upbeat but no rap");
    expect(refinement.feeling).toBe("upbeat");
    expect(refinement.skipGenreIds).toEqual([116]);
    expect(refinement.notUnderstood).toEqual([]);
  });
});

describe("the words Tune it uses, in Refine it", () => {
  it("reads 'block', 'ban' and 'remove' like 'no'", () => {
    expect(parseRefinement("block Drake").blockArtists).toEqual(["Drake"]);
    expect(parseRefinement("remove The Weeknd").blockArtists).toEqual(["The Weeknd"]);
    expect(parseRefinement("ban kanye or drake").blockArtists).toEqual(["kanye", "drake"]);
    expect(parseRefinement("block Tyler, The Creator").blockArtists).toEqual(["Tyler, The Creator"]);
    expect(parseRefinement("remove rap").skipGenreIds).toEqual([116]);
    expect(parseRefinement("block sad songs").feeling).toBe("happy");
    expect(parseRefinement("block no").blockArtists).toEqual([]);
  });
});

describe("withinBlockLimit", () => {
  it("keeps names that fit or are already blocked, and moves the rest to tooMany", () => {
    const nine = { ...NO_TUNING, blockedArtists: Array.from({ length: 9 }, (_, index) => `Artist ${index}`) };
    const refinement = withinBlockLimit(nine, parseRefinement("no drake, no kanye, no artist 2"));
    expect(refinement.blockArtists).toEqual(["drake", "artist 2"]);
    expect(refinement.tooMany).toEqual(["kanye"]);
    expect(refinement.understood).toEqual(["no songs by “drake”", "no songs by “artist 2”"]);
    expect(withinBlockLimit(nine, parseRefinement("start over, no a, no b")).tooMany).toEqual([]);
  });
});
