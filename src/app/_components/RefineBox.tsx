"use client";

import { useState, type FormEvent } from "react";
import { MAX_REFINE_LENGTH } from "@/lib/refine";
import styles from "../ui.module.css";

/** "Refine it": plain words under a playlist, like "no rap, only 2000s, clean". */
export default function RefineBox({ onRefine, note }: { onRefine: (text: string) => void; note: string }) {
  const [text, setText] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onRefine(text);
    setText("");
  }

  return (
    <form className={styles.refine} onSubmit={handleSubmit} data-tour="refine">
      <label htmlFor="refine" className={styles.label}>
        Refine it
      </label>
      <div className={styles.inputRow}>
        <input
          id="refine"
          className={styles.input}
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={MAX_REFINE_LENGTH}
          placeholder="more upbeat, no rap, only 2000s, no Drake…"
          autoComplete="off"
        />
        <button type="submit" className={styles.secondaryButton}>
          Refine
        </button>
      </div>
      {note && (
        <p className={styles.tuneNote} aria-live="polite">
          {note}
        </p>
      )}
    </form>
  );
}
