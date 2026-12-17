// Refine it's answer from Claude, when the deployment has a key (see claudeRefine.ts): the
// settings Claude read from the words, in a fixed shape, checked here before anything uses them.
//
// Claude only picks from the same choices the rule-based parser in refine.ts can make (the same
// genres, decades, feelings and so on), and Viber writes the "Applied: …" note itself, in the
// parser's own words. Anything off (an unknown genre, an extra field, an artist that isn't in
// what was typed) throws the whole answer out, and the rule-based parser reads the words instead.
// This file runs in the browser too, so the page checks the answer again before using it.

import { FEELINGS, type Feeling } from "./feelings";
import { FEELING_SAID, GENRE_WORDS, MAX_REFINE_LENGTH, type Refinement } from "./refine";
import { DECADES, decadeLabel, MAX_BLOCKED_ARTISTS, MIXES, type Mix } from "./tune";

/** The genre words Claude may use, the same ones the rule-based parser knows. */
const GENRES = Object.keys(GENRE_WORDS);
const DECADE_CHOICES = DECADES.map(String);
const YES_NO = ["unchanged", "yes", "no"] as const;
/** At most this many genres or parts not understood: more than anyone types in 200 characters. */
const MAX_LIST = 12;
/** The same shape of name the rule-based parser accepts as an artist ("AC/DC", "$uicideboy$"). */
const ARTIST_NAME = /^[\p{L}\p{N}$][\p{L}\p{N} .,'&$!/+-]{0,60}$/u;

/** What Claude sends back. "unchanged" means the words didn't mention it; "any" clears it. */
export interface RefinePlan {
  reset: boolean;
  skipGenres: string[];
  onlyGenre: string;
  blockArtists: string[];
  decade: string;
  cleanOnly: (typeof YES_NO)[number];
  originalsOnly: (typeof YES_NO)[number];
  mix: string;
  feeling: string;
  notUnderstood: string[];
}

/**
 * The JSON schema Claude's answer must follow (structured outputs). Every field is required and
 * nothing else is allowed, so "not mentioned" is spelled "unchanged" rather than left out.
 */
export const REFINE_PLAN_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "reset",
    "skipGenres",
    "onlyGenre",
    "blockArtists",
    "decade",
    "cleanOnly",
    "originalsOnly",
    "mix",
    "feeling",
    "notUnderstood",
  ],
  properties: {
    reset: { type: "boolean", description: "True only for 'start over', 'reset' or 'clear all'." },
    skipGenres: {
      type: "array",
      items: { type: "string", enum: GENRES },
      description: "Genres to leave out ('no rap', 'less country').",
    },
    onlyGenre: {
      type: "string",
      enum: ["unchanged", "any", ...GENRES],
      description: "One genre to keep only ('only rock', 'more jazz'), 'any' to allow every genre.",
    },
    blockArtists: {
      type: "array",
      items: { type: "string" },
      description: "Artists to leave out ('no Drake'), copied exactly as typed.",
    },
    decade: {
      type: "string",
      enum: ["unchanged", "any", ...DECADE_CHOICES],
      description: "First year of the one decade to keep ('only 90s' is 1990), 'any' for every era.",
    },
    cleanOnly: { type: "string", enum: [...YES_NO], description: "'yes' to leave out explicit songs, 'no' to allow them." },
    originalsOnly: {
      type: "string",
      enum: [...YES_NO],
      description: "'yes' to leave out remixes, live, sped-up, slowed, nightcore, cover and acoustic versions; 'no' to allow them.",
    },
    mix: {
      type: "string",
      enum: ["unchanged", "any", ...MIXES],
      description: "'hits' for well-known songs, 'deep' for deep cuts, 'any' for both.",
    },
    feeling: {
      type: "string",
      enum: ["unchanged", "any", ...FEELINGS],
      description: "One feeling to lean toward ('less chill' means upbeat), 'any' for no lean.",
    },
    notUnderstood: {
      type: "array",
      items: { type: "string" },
      description: "Parts of the text that don't map to any field, copied exactly as typed.",
    },
  },
} as const;

const FIELDS = REFINE_PLAN_SCHEMA.required;

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.length <= MAX_LIST && value.every((item) => typeof item === "string");
}

function oneOf<T extends string>(value: unknown, choices: readonly T[]): value is T {
  return typeof value === "string" && (choices as readonly string[]).includes(value);
}

/**
 * Claude's answer if it fits the schema exactly and every value is one Viber offers, or null.
 * Artists and parts not understood must appear in `text` as typed (ignoring case), so nothing
 * Claude made up can be blocked or quoted back.
 */
export function validRefinePlan(raw: unknown, text: string): RefinePlan | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const answer = raw as Record<string, unknown>;
  const keys = Object.keys(answer);
  if (keys.length !== FIELDS.length || !FIELDS.every((field) => keys.includes(field))) return null;

  const typed = text.slice(0, MAX_REFINE_LENGTH).toLowerCase();
  const inText = (part: string) => part.trim() !== "" && typed.includes(part.trim().toLowerCase());

  if (typeof answer.reset !== "boolean") return null;
  if (!isStringList(answer.skipGenres) || !answer.skipGenres.every((genre) => oneOf(genre, GENRES))) return null;
  if (!oneOf(answer.onlyGenre, ["unchanged", "any", ...GENRES])) return null;
  if (
    !isStringList(answer.blockArtists) ||
    answer.blockArtists.length > MAX_BLOCKED_ARTISTS ||
    !answer.blockArtists.every(
      (name) => ARTIST_NAME.test(name.trim()) && inText(name) && !(name.trim().toLowerCase() in GENRE_WORDS),
    )
  ) {
    return null;
  }
  if (!oneOf(answer.decade, ["unchanged", "any", ...DECADE_CHOICES])) return null;
  if (!oneOf(answer.cleanOnly, YES_NO) || !oneOf(answer.originalsOnly, YES_NO)) return null;
  if (!oneOf(answer.mix, ["unchanged", "any", ...MIXES])) return null;
  if (!oneOf(answer.feeling, ["unchanged", "any", ...FEELINGS])) return null;
  if (!isStringList(answer.notUnderstood) || !answer.notUnderstood.every(inText)) return null;

  return {
    reset: answer.reset,
    skipGenres: answer.skipGenres,
    onlyGenre: answer.onlyGenre,
    blockArtists: answer.blockArtists.map((name) => name.trim()),
    decade: answer.decade,
    cleanOnly: answer.cleanOnly,
    originalsOnly: answer.originalsOnly,
    mix: answer.mix,
    feeling: answer.feeling,
    notUnderstood: answer.notUnderstood.map((part) => part.trim()),
  };
}

/**
 * The same Refinement the rule-based parser would make from these settings, with the note in
 * its words ("no rap", "only the 90s", "calmer songs"). Null when Claude's answer doesn't check
 * out or changes nothing, so the rule-based parser reads the words instead.
 */
export function refinementFromClaude(raw: unknown, text: string): Refinement | null {
  const plan = validRefinePlan(raw, text);
  if (!plan) return null;
  const refinement: Refinement = {
    skipGenreIds: [],
    blockArtists: [],
    reset: plan.reset,
    understood: [],
    notUnderstood: plan.notUnderstood,
    replaced: [],
  };
  const said = (phrase: string) => refinement.understood.push(phrase);

  if (plan.reset) said("started over");
  for (const genre of new Set(plan.skipGenres)) {
    if (!refinement.skipGenreIds.includes(GENRE_WORDS[genre])) {
      refinement.skipGenreIds.push(GENRE_WORDS[genre]);
      said(`no ${genre}`);
    }
  }
  if (plan.onlyGenre === "any") {
    refinement.onlyGenreId = null;
    said("any genre");
  } else if (plan.onlyGenre !== "unchanged") {
    refinement.onlyGenreId = GENRE_WORDS[plan.onlyGenre];
    said(`only ${plan.onlyGenre}`);
  }
  if (plan.decade === "any") {
    refinement.decade = null;
    said("any era");
  } else if (plan.decade !== "unchanged") {
    refinement.decade = Number(plan.decade);
    said(`only the ${decadeLabel(refinement.decade)}`);
  }
  if (plan.cleanOnly !== "unchanged") {
    refinement.cleanOnly = plan.cleanOnly === "yes";
    said(refinement.cleanOnly ? "no songs marked explicit" : "explicit songs allowed");
  }
  if (plan.originalsOnly !== "unchanged") {
    refinement.originalsOnly = plan.originalsOnly === "yes";
    said(refinement.originalsOnly ? "originals only" : "remixes and other versions allowed");
  }
  if (plan.mix === "any") {
    refinement.mix = null;
    said("hits and deep cuts");
  } else if (plan.mix !== "unchanged") {
    refinement.mix = plan.mix as Mix;
    said(plan.mix === "hits" ? "well-known hits" : "deep cuts");
  }
  if (plan.feeling === "any") {
    refinement.feeling = null;
    said("any feeling");
  } else if (plan.feeling !== "unchanged") {
    refinement.feeling = plan.feeling as Feeling;
    said(FEELING_SAID[refinement.feeling]);
  }
  for (const name of plan.blockArtists) {
    if (refinement.blockArtists.some((blocked) => blocked.toLowerCase() === name.toLowerCase())) continue;
    refinement.blockArtists.push(name);
    said(`no songs by “${name}”`);
  }

  return refinement.understood.length > 0 ? refinement : null;
}
