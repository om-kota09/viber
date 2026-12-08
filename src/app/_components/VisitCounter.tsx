"use client";

import { useEffect } from "react";
import { trackVisit } from "./analytics";

/** Counts this tab's visit once, after the page has loaded. Shows nothing. */
export default function VisitCounter() {
  useEffect(() => trackVisit(), []);
  return null;
}
