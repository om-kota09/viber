import { askClaudeToRefine, DEFAULT_MODEL, dailyCapFrom, memoryDailyCounter, redisDailyCounter } from "@/lib/claudeRefine";
import { MAX_REFINE_LENGTH } from "@/lib/refine";
import { addressOf, refineRateLimiter, visitorId } from "@/lib/rateLimit";
import { upstashFromEnvironment } from "@/lib/upstash";

const pipeline = upstashFromEnvironment();
const cap = dailyCapFrom(process.env.ANTHROPIC_DAILY_CALL_CAP);
const dailyCounter = pipeline ? redisDailyCounter(pipeline, cap) : memoryDailyCounter(cap);

/**
 * Refine it's words, read by Claude when this deployment has a key. Answers `{ by: "claude", plan }`
 * with settings already checked, or `{ by: "rules" }`, and then the page reads the words with the
 * rule-based parser itself, the same as before Claude was added.
 */
export async function POST(request: Request) {
  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch {
    return Response.json({ error: "Send the words as JSON." }, { status: 400 });
  }
  const text = typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>).text : undefined;
  if (typeof text !== "string" || text.trim() === "" || text.length > MAX_REFINE_LENGTH) {
    return Response.json({ error: `Type up to ${MAX_REFINE_LENGTH} characters about how to change the playlist.` }, { status: 400 });
  }

  const answer = await askClaudeToRefine(text, visitorId(addressOf(request)), {
    apiKey: process.env.ANTHROPIC_API_KEY,
    model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
    visitorLimiter: refineRateLimiter,
    dailyCounter,
  });
  return Response.json(answer, { headers: { "Cache-Control": "no-store" } });
}
