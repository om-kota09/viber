import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  askClaudeToRefine,
  CLAUDE_TIMEOUT_MS,
  dailyCapFrom,
  DEFAULT_DAILY_CALL_CAP,
  DEFAULT_MODEL,
  memoryDailyCounter,
  redisDailyCounter,
  type ClaudeRefineSetup,
  type RefineAnswer,
} from "./claudeRefine";
import { memoryRateLimiter } from "./rateLimit";
import { parseRefinement, type Refinement } from "./refine";
import { refinementFromClaude } from "./refinePlan";

// The SDK, stood in for: `create` answers whatever each test says, and the error classes are
// the SDK's own so the code under test can tell a timeout from an HTTP error.
const sdk = vi.hoisted(() => ({ create: vi.fn(), clients: [] as unknown[] }));
vi.mock("@anthropic-ai/sdk", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@anthropic-ai/sdk")>();
  class FakeAnthropic {
    static APIError = actual.default.APIError;
    static APIConnectionTimeoutError = actual.default.APIConnectionTimeoutError;
    messages = { create: sdk.create };
    constructor(options: unknown) {
      sdk.clients.push(options);
    }
  }
  return { default: FakeAnthropic };
});
const { default: Anthropic } = await import("@anthropic-ai/sdk");

const TEXT = "no rap, something for a rainy drive, no Drake";

const GOOD_PLAN = {
  reset: false,
  skipGenres: ["rap"],
  onlyGenre: "unchanged",
  blockArtists: ["Drake"],
  decade: "unchanged",
  cleanOnly: "unchanged",
  originalsOnly: "unchanged",
  mix: "unchanged",
  feeling: "calm",
  notUnderstood: [],
};

/** A finished answer from Claude with this JSON as its text. */
function reply(json: unknown, stopReason = "end_turn") {
  return { content: [{ type: "text", text: JSON.stringify(json) }], stop_reason: stopReason };
}

function setup(changes: Partial<ClaudeRefineSetup> = {}): ClaudeRefineSetup {
  return {
    apiKey: "test-key",
    model: DEFAULT_MODEL,
    visitorLimiter: memoryRateLimiter(10),
    dailyCounter: memoryDailyCounter(DEFAULT_DAILY_CALL_CAP),
    ...changes,
  };
}

/** What the page ends up with: Claude's reading if it checks out, the rule-based one otherwise. */
function pageReading(answer: RefineAnswer, text: string): Refinement {
  return (answer.by === "claude" && refinementFromClaude(answer.plan, text)) || parseRefinement(text);
}

beforeEach(() => {
  sdk.create.mockReset();
  sdk.clients.length = 0;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("askClaudeToRefine", () => {
  it("uses Claude's answer when it checks out", async () => {
    sdk.create.mockResolvedValue(reply(GOOD_PLAN));
    const answer = await askClaudeToRefine(TEXT, "visitor", setup());
    expect(answer).toEqual({ by: "claude", plan: GOOD_PLAN });
    const reading = pageReading(answer, TEXT);
    expect(reading.feeling).toBe("calm");
    expect(reading.understood).toEqual(["no rap", "calmer songs", "no songs by “Drake”"]);
  });

  it("asks for structured output at low effort, with a short timeout and no thinking setting", async () => {
    sdk.create.mockResolvedValue(reply(GOOD_PLAN));
    await askClaudeToRefine(TEXT, "visitor", setup({ model: "claude-test-model" }));
    expect(sdk.clients).toEqual([{ apiKey: "test-key" }]);
    const [body, options] = sdk.create.mock.calls[0];
    expect(body.model).toBe("claude-test-model");
    expect(body.max_tokens).toBeLessThanOrEqual(1024);
    expect(body.output_config.effort).toBe("low");
    expect(body.output_config.format.type).toBe("json_schema");
    expect(body.output_config.format.schema.additionalProperties).toBe(false);
    expect(body).not.toHaveProperty("thinking");
    expect(options).toEqual({ timeout: CLAUDE_TIMEOUT_MS, maxRetries: 0 });
    // The words go as data, and nothing logs them.
    expect(body.messages[0].content).toBe(JSON.stringify({ request: TEXT }));
    expect(console.error).not.toHaveBeenCalled();
  });

  const fallbacks: [string, () => void, ClaudeRefineSetup?][] = [
    ["an option Viber doesn't offer", () => sdk.create.mockResolvedValue(reply({ ...GOOD_PLAN, decade: "1950" }))],
    ["a genre Viber doesn't know", () => sdk.create.mockResolvedValue(reply({ ...GOOD_PLAN, skipGenres: ["polka"] }))],
    ["extra fields", () => sdk.create.mockResolvedValue(reply({ ...GOOD_PLAN, tempo: 140 }))],
    ["an artist that wasn't typed", () => sdk.create.mockResolvedValue(reply({ ...GOOD_PLAN, blockArtists: ["Adele"] }))],
    ["text that isn't JSON", () => sdk.create.mockResolvedValue({ content: [{ type: "text", text: "Sure!" }], stop_reason: "end_turn" })],
    ["a refusal", () => sdk.create.mockResolvedValue(reply(GOOD_PLAN, "refusal"))],
    ["an answer cut off at max_tokens", () => sdk.create.mockResolvedValue(reply(GOOD_PLAN, "max_tokens"))],
    ["a timeout", () => sdk.create.mockRejectedValue(new Anthropic.APIConnectionTimeoutError())],
    ["an HTTP error", () => sdk.create.mockRejectedValue(new Anthropic.APIError(529, undefined, "Overloaded", new Headers()))],
    ["no key", () => sdk.create.mockResolvedValue(reply(GOOD_PLAN)), setup({ apiKey: undefined })],
    ["the day's calls used up", () => sdk.create.mockResolvedValue(reply(GOOD_PLAN)), setup({ dailyCounter: memoryDailyCounter(0) })],
    ["this visitor asking too often", () => sdk.create.mockResolvedValue(reply(GOOD_PLAN)), setup({ visitorLimiter: memoryRateLimiter(0) })],
  ];

  it.each(fallbacks)("falls back to the rule-based parser, with the same result, for %s", async (_, arrange, options) => {
    arrange();
    const answer = await askClaudeToRefine(TEXT, "visitor", options ?? setup());
    expect(answer.by).toBe("rules");
    expect(pageReading(answer, TEXT)).toEqual(parseRefinement(TEXT));
  });

  it("doesn't call Claude without a key or past a limit", async () => {
    sdk.create.mockResolvedValue(reply(GOOD_PLAN));
    expect(await askClaudeToRefine(TEXT, "v", setup({ apiKey: "" }))).toEqual({ by: "rules", reason: "no-key" });
    expect(await askClaudeToRefine(TEXT, "v", setup({ dailyCounter: memoryDailyCounter(0) }))).toEqual({
      by: "rules",
      reason: "daily-cap",
    });
    expect(await askClaudeToRefine(TEXT, "v", setup({ visitorLimiter: memoryRateLimiter(0) }))).toEqual({
      by: "rules",
      reason: "visitor-limit",
    });
    expect(sdk.create).not.toHaveBeenCalled();
  });

  it("stops calling Claude once the daily cap is reached, across visitors", async () => {
    sdk.create.mockResolvedValue(reply(GOOD_PLAN));
    const shared = setup({ dailyCounter: memoryDailyCounter(2) });
    const answers = [];
    for (const visitor of ["a", "b", "c"]) answers.push((await askClaudeToRefine(TEXT, visitor, shared)).by);
    expect(answers).toEqual(["claude", "claude", "rules"]);
    expect(sdk.create).toHaveBeenCalledTimes(2);
  });

  it("logs only the kind of failure, never the words or the key", async () => {
    sdk.create.mockRejectedValue(new Anthropic.APIError(500, undefined, `bad request: ${TEXT}`, new Headers()));
    await askClaudeToRefine(TEXT, "visitor", setup({ apiKey: "sk-secret" }));
    const logged = vi.mocked(console.error).mock.calls.flat().join(" ");
    expect(logged).toBe("Claude refine fell back: HTTP error 500");
  });
});

describe("daily call counting", () => {
  it("starts again each day", async () => {
    const counter = memoryDailyCounter(1);
    expect(await counter.take("2026-12-16")).toBe(true);
    expect(await counter.take("2026-12-16")).toBe(false);
    expect(await counter.take("2026-12-17")).toBe(true);
  });

  it("doesn't call Claude when the shared count can't be reached", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const counter = redisDailyCounter(async () => {
      throw new Error("down");
    }, 300);
    expect(await counter.take("2026-12-16")).toBe(false);
  });

  it("reads ANTHROPIC_DAILY_CALL_CAP, keeping the default for anything that isn't a whole number", () => {
    expect(dailyCapFrom(undefined)).toBe(300);
    expect(dailyCapFrom("50")).toBe(50);
    expect(dailyCapFrom("0")).toBe(0);
    expect(dailyCapFrom("lots")).toBe(300);
    expect(dailyCapFrom("-5")).toBe(300);
  });
});
