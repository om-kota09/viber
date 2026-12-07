"use client";

import { MAX_VIBE_LENGTH } from "@/lib/recommend";
import styles from "../ui.module.css";

/** "Like these, but make it summer": an optional vibe for the Songs and Artists pages. */
export default function LeanVibeInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className={styles.leanVibe}>
      <label htmlFor="lean-vibe" className={styles.label}>
        …but make it <span className={styles.optional}>(optional)</span>
      </label>
      <input
        id="lean-vibe"
        className={styles.input}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={MAX_VIBE_LENGTH}
        placeholder="summer, rainy day, sad, gym…"
        autoComplete="off"
      />
    </div>
  );
}

/** Adds the optional vibe to a playlist request and its loading message. */
export function leanToward(query: string, label: string, vibe: string): [string, string] {
  const trimmed = vibe.trim();
  if (!trimmed) return [query, label];
  return [`${query}&vibe=${encodeURIComponent(trimmed)}`, `${label.replace(/…$/, "")}, leaning “${trimmed}”…`];
}
