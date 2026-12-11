"use client";

import { useState, type FormEvent } from "react";
import { MAX_REFINE_LENGTH } from "@/lib/refine";
import styles from "../ui.module.css";

/**
 * "Refine it": plain words under a playlist, like "no rap, only 2000s, clean". `onUndo` adds an
 * Undo to the note, for changes that can be taken back.
 */
export default function RefineBox({
  onRefine,
  note,
  onUndo,
}: {
  onRefine: (text: string) => void;
  note: string;
  onUndo?: () => void;
}) {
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
          data-focus="refine"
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
      {/* Always there, so screen readers are listening before the first note arrives. */}
      <div aria-live="polite">
        {note && (
          <p className={styles.tuneNote}>
            {note}
            {onUndo && (
              <>
                {" "}
                <button type="button" className={styles.linkButton} onClick={onUndo}>
                  Undo
                </button>
              </>
            )}
          </p>
        )}
      </div>
    </form>
  );
}
