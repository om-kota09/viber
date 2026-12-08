import { dayKey, isEventKind } from "@/lib/analytics";
import { analyticsStore, hashVisitor } from "@/lib/analyticsStore";
import { addressOf, eventRateLimiter, visitorId } from "@/lib/rateLimit";

/** The browser's random id: a UUID, or anything similar made of letters, digits and dashes. */
const BROWSER_ID = /^[A-Za-z0-9-]{8,64}$/;

/** Counts one anonymous event. Failures here never matter to the visitor, so the answers stay short. */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send the event as JSON." }, { status: 400 });
  }
  const { kind, visitor } = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  if (!isEventKind(kind) || typeof visitor !== "string" || !BROWSER_ID.test(visitor)) {
    return Response.json({ error: "That event didn't make sense." }, { status: 400 });
  }

  if (!(await eventRateLimiter.allow(visitorId(addressOf(request))))) {
    return Response.json({ error: "Too many events. Wait a minute." }, { status: 429 });
  }

  try {
    await analyticsStore.record(hashVisitor(visitor), kind, dayKey(new Date()));
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Counting an event failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Couldn't count that." }, { status: 500 });
  }
}
