"use client";

import { useEffect, useState } from "react";
import { coverTint } from "@/lib/coverTint";

const SAMPLE_SIZE = 16;

/** Loads a cover through VooBer's own image service, so the browser lets us read its pixels. */
function loadCover(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = `/_next/image?url=${encodeURIComponent(url)}&w=48&q=75`;
  });
}

/** The accent color ("hsl(…)") of a playlist's covers, or null while loading or for grey covers. */
export function useCoverTint(coverUrls: string[]): string | null {
  // One string, so a new array with the same covers doesn't start over.
  const key = coverUrls.join("\n");
  const [result, setResult] = useState<{ key: string; tint: string | null }>({ key: "", tint: null });

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    Promise.all(key.split("\n").map(loadCover)).then((covers) => {
      const canvas = document.createElement("canvas");
      canvas.width = SAMPLE_SIZE;
      canvas.height = SAMPLE_SIZE;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context || cancelled) return;
      const pixels: number[] = [];
      for (const cover of covers) {
        if (!cover) continue;
        context.clearRect(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
        context.drawImage(cover, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
        pixels.push(...context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data);
      }
      const tint = coverTint(pixels);
      setResult({ key, tint });
    });
    return () => {
      cancelled = true;
    };
  }, [key]);

  return result.key === key ? result.tint : null;
}
