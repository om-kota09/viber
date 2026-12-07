"use client";

import { useRouter } from "next/navigation";
import { forgetTutorialFinished, TUTORIAL_REPLAY_EVENT } from "@/lib/tutorial";
import styles from "../ui.module.css";

/** Starts the first-visit tutorial again from the home page, for anyone who skipped or forgot it. */
export default function ReplayTutorialButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      className={styles.linkButton}
      onClick={() => {
        forgetTutorialFinished(() => window.localStorage);
        router.push("/");
        window.dispatchEvent(new Event(TUTORIAL_REPLAY_EVENT));
      }}
    >
      Replay the tutorial
    </button>
  );
}
