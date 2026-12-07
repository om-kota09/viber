"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Keeps a page's playlist request in its address bar, so the playlist can be
 * shared or bookmarked, and loads it when someone arrives from such a link.
 *
 * `keys` are the query parameters that describe the request (for example
 * "seeds" and "vibe"); they're sent to /api/playlist as they are.
 */
export function useLinkedQuery(keys: string[], load: (query: string) => void) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const lastLoaded = useRef<string | null>(null);

  const linked = new URLSearchParams();
  for (const key of keys) {
    const value = params.get(key)?.trim();
    if (value) linked.set(key, value);
  }
  const linkedQuery = linked.toString();

  // Arriving from a link (or going back to one) loads it; our own address-bar updates don't.
  useEffect(() => {
    if (!linkedQuery || linkedQuery === lastLoaded.current) return;
    lastLoaded.current = linkedQuery;
    load(linkedQuery);
  }, [linkedQuery, load]);

  /**
   * Call when the page makes a playlist itself: puts its request in the address bar, with the
   * page's Tune it settings added by `withSettings`, and returns that address.
   */
  function remember(query: string, withSettings: (path: string) => string = (path) => path) {
    lastLoaded.current = query;
    const link = withSettings(`${pathname}?${query}`);
    router.replace(link, { scroll: false });
    return link;
  }

  return { linkedQuery, remember };
}
