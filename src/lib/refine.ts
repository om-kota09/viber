// "Refine it": turning plain words under a playlist ("no rap, only 2000s,
// clean, more upbeat") into Tune it settings. It only acts on what it's sure of and lists
// the rest back as not understood, so it never quietly guesses.

import type { Feeling } from "./feelings";
import { DECADES, decadeLabel, MAX_BLOCKED_ARTISTS, NO_TUNING, type Mix, type Tuning } from "./tune";

export const MAX_REFINE_LENGTH = 200;

/**
 * Words people use for genres, mapped to Deezer's genre ids (which don't
 * change). Longer phrases are matched before shorter ones.
 */
export const GENRE_WORDS: Record<string, number> = {
  "hip hop": 116,
  "hip-hop": 116,
  rap: 116,
  pop: 132,
  reggaeton: 122,
  rock: 152,
  dance: 113,
  edm: 106,
  electro: 106,
  electronic: 106,
  techno: 106,
  house: 106,
  "r&b": 165,
  rnb: 165,
  alternative: 85,
  indie: 85,
  christian: 186,
  gospel: 186,
  folk: 466,
  reggae: 144,
  jazz: 129,
  country: 84,
  salsa: 67,
  classical: 98,
  soundtrack: 173,
  soundtracks: 173,
  metal: 464,
  soul: 169,
  funk: 169,
  afrobeats: 2,
  "k-pop": 16,
  kpop: 16,
  blues: 153,
  latin: 197,
  cumbia: 71,
  kids: 95,
};

/** Words for each feeling, as people say them after "more", "a bit" or "make it". */
const FEELING_WORDS: Record<Feeling, string[]> = {
  upbeat: ["upbeat", "energetic", "energy", "hype", "hyped", "lively", "faster", "pump up", "pumped up", "intense", "high energy", "louder"],
  calm: ["calm", "calmer", "chill", "chiller", "relaxed", "relaxing", "mellow", "mellower", "slow", "slower", "softer", "quieter", "low energy", "laid back", "laid-back", "peaceful"],
  happy: ["happy", "happier", "cheerful", "feel good", "feel-good", "positive", "uplifting", "brighter", "sunny", "joyful", "fun"],
  sad: ["sad", "sadder", "melancholy", "melancholic", "moody", "moodier", "emotional", "darker", "gloomy", "heartbroken", "heartbreak", "depressing"],
  danceable: ["danceable", "dancey", "dance-y", "groovy", "groovier", "to dance to"],
  // "less acoustic" / "no acoustic" mean no acoustic versions (Originals only), read before this.
  acoustic: ["acoustic", "unplugged", "stripped back", "stripped-back", "stripped down", "stripped-down"],
};

/** The feeling "no …" or "less …" asks for: "less chill" means more upbeat. */
const OPPOSITE_FEELING: Partial<Record<Feeling, Feeling>> = {
  upbeat: "calm",
  calm: "upbeat",
  happy: "sad",
  sad: "happy",
};

/** How each feeling is said back: "applied: calmer songs". */
export const FEELING_SAID: Record<Feeling, string> = {
  upbeat: "more upbeat songs",
  calm: "calmer songs",
  happy: "happier songs",
  sad: "sadder songs",
  danceable: "more danceable songs",
  acoustic: "more acoustic songs",
};

/** "more upbeat", "a bit calmer", "make it happier", "sad songs" → the feeling, or null. */
function feelingFor(text: string): Feeling | null {
  const word = text
    .replace(/^((make it|make them|more|much|way|a bit|a little|a lot|slightly|bit|even|kinda|something|somewhat|so|too)\s+)+/, "")
    .replace(/\s+(songs?|music|tracks?|ones|stuff|vibes?|please|pls)$/, "")
    .trim();
  for (const feeling of Object.keys(FEELING_WORDS) as Feeling[]) {
    if (FEELING_WORDS[feeling].includes(word)) return feeling;
  }
  return null;
}

export interface Refinement {
  skipGenreIds: number[];
  blockArtists: string[];
  /** A decade's first year, null for "any era", undefined when not mentioned. */
  decade?: number | null;
  cleanOnly?: boolean;
  originalsOnly?: boolean;
  /** A genre to keep only songs from, null for "any genre", undefined when not mentioned. */
  onlyGenreId?: number | null;
  /** Well-known songs, deep cuts, null for both, undefined when not mentioned. */
  mix?: Mix | null;
  /** A feeling to lean toward, null for "any feeling", undefined when not mentioned. */
  feeling?: Feeling | null;
  /** "start over": clear every setting first. */
  reset: boolean;
  /** Plain-English list of what will change, to show back to the person. */
  understood: string[];
  /** Parts that weren't understood, quoted back as typed. */
  notUnderstood: string[];
  /** One-at-a-time settings a later part replaced ("80s and 90s" keeps the 90s), as they were said. */
  replaced: string[];
}

/** Settings Tune it holds one of at a time: a later mention replaces an earlier one. */
type OneAtATime = "decade" | "onlyGenreId" | "mix" | "feeling";

/** How each one-at-a-time setting in a refinement was said back, to take back if it's replaced. */
const saidBack = new WeakMap<Refinement, Partial<Record<OneAtATime, string>>>();

/**
 * Sets a one-at-a-time setting and says it back. A different earlier choice of the same setting
 * moves from `understood` to `replaced`, so the note never claims both were applied.
 */
function choose<K extends OneAtATime>(refinement: Refinement, key: K, value: Refinement[K], said: string) {
  const said_ = saidBack.get(refinement) ?? {};
  saidBack.set(refinement, said_);
  const previous = said_[key];
  if (previous !== undefined) {
    if (refinement[key] === value) return; // Asked for again ("calmer, more chill"): said once.
    refinement.understood = refinement.understood.filter((text) => text !== previous);
    refinement.replaced.push(previous);
  }
  refinement[key] = value;
  refinement.replaced = refinement.replaced.filter((text) => text !== said);
  refinement.understood.push(said);
  said_[key] = said;
}

const STRIP_ENDINGS = /\s+(songs?|music|tracks?|stuff|please|pls)$/;

/** "80s", "the 80's", "1980s", "2000s" → 1980 / 2000; null when it isn't a decade Viber offers. */
function decadeFrom(text: string): number | null {
  const match = text.match(/\b(?:the\s+)?((?:19|20)?\d0)'?s\b/);
  if (!match) return null;
  let year = Number(match[1]);
  if (year < 100) year += year >= 60 ? 1900 : 2000;
  return (DECADES as readonly number[]).includes(year) ? year : null;
}

/** Decades written as words, read as their numbers ("nineties" → "90s"). */
const DECADE_WORDS: Record<string, string> = { sixties: "60s", seventies: "70s", eighties: "80s", nineties: "90s" };

/** Any decade, offered or not ("the 80s", "1950s", "2020's"), so it's never taken for an artist's name. */
const ANY_DECADE = /^(the\s+)?((19|20)?\d0)'?s$/;

function genreFor(text: string): number | null {
  const cleaned = text.replace(STRIP_ENDINGS, "").trim();
  return GENRE_WORDS[cleaned] ?? null;
}

/** Words between "no" and who it's about: "no songs by Drake", "no more Drake", "nothing by Drake". */
const WHO_PREFIX = /^(?:more\s+|(?:(?:songs?|music|tracks?|stuff|anything)\s+)?by\s+)/i;

/** Reads one comma-, "and"- or "but"-separated part, adding what it understood to `refinement`. */
function readPart(raw: string, refinement: Refinement) {
  // "please" and "thanks" don't change what's asked for.
  const said = raw
    .trim()
    .replace(/^(please|pls)\s+/i, "")
    .replace(/\s+(please|pls|thanks|thank you)[.!]*$/i, "")
    .replace(/[.!]+$/, "");
  const part = said.toLowerCase().replace(/\b(sixties|seventies|eighties|nineties)\b/g, (word) => DECADE_WORDS[word]);
  if (!part) return;

  if (/^(start over|reset|clear( all)?|undo all)$/.test(part)) {
    refinement.reset = true;
    refinement.understood.push("started over");
    return;
  }
  if (
    /^(clean|clean only|clean lyrics|family friendly|(no|nothing|without|remove|skip) (explicit|swearing|cursing|bad words))( songs| lyrics)?$/.test(
      part,
    )
  ) {
    refinement.cleanOnly = true;
    refinement.understood.push("no songs marked explicit");
    return;
  }
  // Before "no …" below, which would read "no remixes" as an artist called Remixes.
  const versions = "(remix(es)?|live( versions?| recordings?)?|sped[ -]?up|slowed( down)?|covers?|nightcore|acoustic)";
  if (
    new RegExp(
      `^(originals?( only| versions?)?|only originals|original versions( only)?|(no|without|remove|drop|skip|fewer|less|cut( out)?|get rid of( the)?|stop( the)?) (${versions})( (songs|versions|ones|tracks))?)$`,
    ).test(part)
  ) {
    refinement.originalsOnly = true;
    refinement.understood.push("originals only");
    return;
  }
  if (/^(remix(es)? (are )?(ok|okay|fine)|allow remix(es)?|any versions?)$/.test(part)) {
    refinement.originalsOnly = false;
    refinement.understood.push("remixes and other versions allowed");
    return;
  }
  if (/^(explicit (is )?(ok|okay|fine)|allow explicit)$/.test(part)) {
    refinement.cleanOnly = false;
    refinement.understood.push("explicit songs allowed");
    return;
  }
  // Before "no …"/"less …" below, which would read "less popular" as an artist called Popular.
  const ones = "( songs| ones| stuff| tracks)?( only)?";
  if (new RegExp(`^(more |only |just )?(hits|popular|mainstream|well[- ]known|famous|bangers)${ones}$`).test(part)) {
    choose(refinement, "mix", "hits", "well-known hits");
    return;
  }
  const deepWords = "deep cuts|underground|obscure|lesser[- ]known|less[- ]known|less popular|hidden gems|niche|unknown";
  // "less mainstream" and "not so popular" mean deep cuts, not an artist called Mainstream.
  const notPopular = "(less|not( so)?|no|un) ?(mainstream|popular|famous|well[- ]known)";
  if (new RegExp(`^((more |only |just )?(${deepWords})|${notPopular})${ones}$`).test(part)) {
    choose(refinement, "mix", "deep", "deep cuts");
    return;
  }
  if (/^(balanced|any popularity|mixed popularity|hits or deep cuts)$/.test(part)) {
    choose(refinement, "mix", null, "hits and deep cuts");
    return;
  }
  if (/^(any (feeling|feel|mood|energy)|all (feelings|moods))$/.test(part)) {
    choose(refinement, "feeling", null, "any feeling");
    return;
  }
  const feeling = feelingFor(part);
  if (feeling !== null) {
    choose(refinement, "feeling", feeling, FEELING_SAID[feeling]);
    return;
  }
  if (/^(any (era|decade|year)|all eras|any time)$/.test(part)) {
    choose(refinement, "decade", null, "any era");
    return;
  }

  if (/^(any|all) genres?$/.test(part)) {
    choose(refinement, "onlyGenreId", null, "any genre");
    return;
  }
  // "only rock", "more rock", "rock only": keep just that genre. (Feelings and eras came first.)
  const onlyGenre = part.match(/^(?:only|just|more|mostly|all)\s+(.+?)(?:\s+only)?$/) ?? part.match(/^(.+?)\s+only$/);
  if (onlyGenre) {
    const genre = genreFor(onlyGenre[1].trim());
    if (genre !== null) {
      choose(refinement, "onlyGenreId", genre, `only ${onlyGenre[1].trim().replace(STRIP_ENDINGS, "")}`);
      return;
    }
  }

  const negated = part.match(
    /^(?:no|without|skip|not|less|minus|exclude|block|ban|remove|nothing(?=\s+by\s))\s+(.+)$/,
  );
  if (negated) {
    const target = negated[1].trim().replace(WHO_PREFIX, "");
    // "no drake or kanye", "no rap nor country": each one on its own.
    if (/\s(or|nor)\s/.test(target)) {
      const word = said.split(/\s+/)[0];
      for (const piece of said.replace(/^\S+\s+/, "").split(/\s+(?:or|nor)\s+/i)) readPart(`${word} ${piece}`, refinement);
      return;
    }
    // "no sad songs", "less chill": the opposite feeling, before "chill" could be read as an artist.
    const unwanted = feelingFor(target);
    const opposite = unwanted && OPPOSITE_FEELING[unwanted];
    if (opposite) {
      choose(refinement, "feeling", opposite, FEELING_SAID[opposite]);
      return;
    }
    // "no 80s": Tune it keeps one era but can't leave one out, and a decade isn't an artist.
    if (ANY_DECADE.test(target)) {
      refinement.notUnderstood.push(raw.trim());
      return;
    }
    const genre = genreFor(target);
    if (genre !== null) {
      refinement.skipGenreIds.push(genre);
      refinement.understood.push(`no ${target.replace(STRIP_ENDINGS, "")}`);
      return;
    }
    // "no sad songs" isn't an artist; only single names without a filler word are treated as one.
    // Names may start with "$" ("$uicideboy$") and hold "/", "+" or "," ("AC/DC", "Florence + the
    // Machine", "Tyler, The Creator", rejoined by joinNameParts).
    if (
      !STRIP_ENDINGS.test(target) &&
      !NOT_ARTIST_NAMES.has(target) &&
      // "no songs over 5 minutes" describes songs; it doesn't name an artist.
      !/^(songs?|tracks?)\s/.test(target) &&
      /^[\p{L}\p{N}$][\p{L}\p{N} .,'&$!/+-]{0,60}$/u.test(target)
    ) {
      // The name as typed ("Daft Punk", not "daft punk"); blocking ignores case either way.
      const asTyped = said.replace(/^\S+\s+/, "").replace(WHO_PREFIX, "");
      refinement.blockArtists.push(asTyped);
      refinement.understood.push(`no songs by “${asTyped}”`);
      return;
    }
    refinement.notUnderstood.push(raw.trim());
    return;
  }

  const decade = decadeFrom(part);
  const era = /^(only |just |all |more )?((songs|music|stuff|tracks) )?(from )?(the )?((?:19|20)?\d0)'?s( only| songs| music)?$/;
  if (decade !== null && era.test(part)) {
    choose(refinement, "decade", decade, `only the ${decadeLabel(decade)}`);
    return;
  }

  refinement.notUnderstood.push(raw.trim());
}

/** Words left over from half-typed phrases ("no no", "no drake or"), never an artist's name. */
const NOT_ARTIST_NAMES = new Set(["no", "not", "only", "more", "less", "or", "and", "nor", "the", "a", "an"]);

/**
 * Puts artist names with a comma back together: in "no Tyler, The Creator", "The Creator"
 * means nothing on its own and follows a "no …", so it's part of that name. A part that does
 * mean something ("no rap, the 90s") stays separate.
 */
function joinNameParts(parts: string[]): string[] {
  const joined: string[] = [];
  for (const part of parts) {
    const previous = joined[joined.length - 1];
    const continuesName =
      previous !== undefined &&
      /^\s*(no|without|skip|exclude|block|ban|remove)\s+\S/i.test(previous) &&
      /^\s*the\s+\S/i.test(part) &&
      parseOnePart(part).understood.length === 0;
    if (continuesName) joined[joined.length - 1] = `${previous},${part}`;
    else joined.push(part);
  }
  return joined;
}

function emptyRefinement(): Refinement {
  return { skipGenreIds: [], blockArtists: [], reset: false, understood: [], notUnderstood: [], replaced: [] };
}

/** What one part means on its own. */
function parseOnePart(part: string): Refinement {
  const refinement = emptyRefinement();
  readPart(part, refinement);
  return refinement;
}

/** Reads plain words like "no rap, only 2000s, clean" into a Refinement. */
export function parseRefinement(text: string): Refinement {
  const refinement = emptyRefinement();
  for (const part of joinNameParts(text.slice(0, MAX_REFINE_LENGTH).split(/,|;|\band\b|\bbut\b|\n/))) {
    // A phrase left hanging ("no drake or") means the same without its last joining word.
    readPart(part.replace(/\s+(or|and|nor)\s*$/i, ""), refinement);
  }
  // "no remixes or live versions" reads as originals only twice; say it once.
  refinement.understood = [...new Set(refinement.understood)];
  return refinement;
}

/**
 * Moves artists that won't fit under MAX_BLOCKED_ARTISTS (with those `tuning` already blocks) out
 * of the refinement and into `tooMany`, so it doesn't claim to block them.
 */
export function withinBlockLimit(tuning: Tuning, refinement: Refinement): Refinement & { tooMany: string[] } {
  const blocked = (refinement.reset ? [] : tuning.blockedArtists).map((name) => name.toLowerCase());
  const fits: string[] = [];
  const tooMany: string[] = [];
  for (const name of refinement.blockArtists) {
    if (blocked.includes(name.toLowerCase())) fits.push(name);
    else if (blocked.length < MAX_BLOCKED_ARTISTS) {
      blocked.push(name.toLowerCase());
      fits.push(name);
    } else tooMany.push(name);
  }
  const leftOut = new Set(tooMany.map((name) => `no songs by “${name}”`));
  return {
    ...refinement,
    blockArtists: fits,
    understood: refinement.understood.filter((said) => !leftOut.has(said)),
    tooMany,
  };
}

/** The Tune it settings after applying a refinement. */
export function applyRefinement(tuning: Tuning, refinement: Refinement): Tuning {
  const base = refinement.reset ? NO_TUNING : tuning;
  const blocked = [...base.blockedArtists];
  for (const name of refinement.blockArtists) {
    if (!blocked.some((existing) => existing.toLowerCase() === name.toLowerCase())) blocked.push(name);
  }
  return {
    decade: refinement.decade !== undefined ? refinement.decade : base.decade,
    skipGenreIds: [...new Set([...base.skipGenreIds, ...refinement.skipGenreIds])],
    blockedArtists: blocked.slice(0, MAX_BLOCKED_ARTISTS),
    cleanOnly: refinement.cleanOnly ?? base.cleanOnly,
    originalsOnly: refinement.originalsOnly ?? base.originalsOnly,
    onlyGenreId: refinement.onlyGenreId !== undefined ? refinement.onlyGenreId : base.onlyGenreId,
    mix: refinement.mix !== undefined ? refinement.mix : base.mix,
    feeling: refinement.feeling !== undefined ? refinement.feeling : base.feeling,
  };
}
