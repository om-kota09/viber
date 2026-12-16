"use client";

import { useRouter } from "next/navigation";
import { randomVibe } from "@/lib/moods";
import styles from "../ui.module.css";
import * as Icons from "./icons";

/**
 * Picks a random ready-made vibe and makes its playlist, for when you don't know what you want.
 * `secondary` draws it as a quieter button, for pages where something else is the main action.
 */
export default function SurpriseMe({ secondary = false }: { secondary?: boolean }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className={secondary ? styles.secondaryButton : styles.button}
      data-tour="surprise"
      onClick={() => {
        const current = new URLSearchParams(window.location.search).get("v");
        router.push(`/vibe?v=${encodeURIComponent(randomVibe(current))}`);
      }}
    >
      <Icons.Dice /> Surprise me
    </button>
  );
}
