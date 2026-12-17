import { MAX_REFINE_LENGTH, parseRefinement, type Refinement } from "@/lib/refine";
import { refinementFromClaude } from "@/lib/refinePlan";

/** Longer than the server's own 4-second limit on Claude, for a slow start on the host. */
const ASK_TIMEOUT_MS = 8000;

/**
 * What Refine it's words mean: Claude's reading when the server has one that checks out (see
 * /api/refine), otherwise the rule-based parser's, exactly as before Claude was added. Never
 * throws: a failed request just means the rule-based reading.
 */
export async function understandRefinement(text: string): Promise<{ refinement: Refinement; byClaude: boolean }> {
  const words = text.slice(0, MAX_REFINE_LENGTH);
  if (words.trim()) {
    try {
      const response = await fetch("/api/refine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: words }),
        signal: typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(ASK_TIMEOUT_MS) : undefined,
      });
      const body: unknown = response.ok ? await response.json() : null;
      if (typeof body === "object" && body !== null && (body as { by?: unknown }).by === "claude") {
        // Checked again here: the page only uses settings it can show and apply.
        const refinement = refinementFromClaude((body as { plan?: unknown }).plan, words);
        if (refinement) return { refinement, byClaude: true };
      }
    } catch {
      // Offline, or an answer that isn't JSON: the rule-based reading below.
    }
  }
  return { refinement: parseRefinement(text), byClaude: false };
}
