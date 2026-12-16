"use client";

import { useRouter } from "next/navigation";
import { randomVibe } from "@/lib/moods";
import styles from "../ui.module.css";
import * as Icons from "./icons";

/** Picks a random ready-made mood and makes its playlist, for when you don't know what you want. */
export default function SurpriseMe() {
  const router = useRouter();
  return (
    <button
      type="button"
      className={styles.button}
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
