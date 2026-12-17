"use client";

import { useAccount } from "./accountSync";

/** Where saved playlists are kept: this browser, and the account too once signed in to sync. */
export default function KeptWhere() {
  const account = useAccount();
  return account.status === "signedIn"
    ? "They're kept in this browser and synced to your account."
    : "They're kept in this browser.";
}
