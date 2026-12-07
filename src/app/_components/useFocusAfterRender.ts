"use client";

import { useEffect, useRef } from "react";

/**
 * For buttons that remove themselves (Delete, Unlike, Undo…): after the next render, moves
 * keyboard focus to the element `choose` picks, so keyboard and screen-reader users aren't sent
 * back to the top of the page.
 */
export function useFocusAfterRender() {
  const choose = useRef<(() => HTMLElement | null | undefined) | null>(null);

  // After each render, so the element is on the page by then.
  useEffect(() => {
    const pick = choose.current;
    if (!pick) return;
    choose.current = null;
    pick()?.focus();
  });

  return (pick: () => HTMLElement | null | undefined) => {
    choose.current = pick;
  };
}

/** The element marked `data-focus="<key>"`, for useFocusAfterRender. */
export function focusTarget(key: string): HTMLElement | null {
  // Compared as text rather than put in a selector, so no key needs escaping.
  const marked = [...document.querySelectorAll<HTMLElement>("[data-focus]")];
  return marked.find((element) => element.dataset.focus === key) ?? null;
}
