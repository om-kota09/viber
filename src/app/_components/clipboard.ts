"use client";

/** Copies text to the clipboard; false when the browser won't allow it (some private windows). */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
