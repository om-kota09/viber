"use client";

import { useEffect } from "react";
import ActionToast, { useToast } from "./ActionToast";
import { syncSettings } from "@/lib/syncSettings";
import { onSyncProblem, startAccountSync } from "./accountSync";

/**
 * Keeps a signed-in listener's library in step with their account on every page, and says so
 * quietly when it couldn't. Renders nothing, and loads nothing, when sync isn't set up here.
 */
export default function LibrarySync() {
  const { toast, show, clear } = useToast();

  useEffect(() => {
    if (!syncSettings()) return;
    const stop = onSyncProblem((message) => show(message));
    startAccountSync();
    return stop;
  }, [show]);

  if (!syncSettings()) return null;
  return <ActionToast toast={toast} onDismiss={clear} name="sync" />;
}
