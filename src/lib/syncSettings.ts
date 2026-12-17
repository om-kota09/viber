/**
 * The public settings optional sign-in sync needs, or null when this deployment doesn't set them
 * (then sync is off: no sign-in shows and Supabase is never contacted). Both are safe to show in
 * the browser: the publishable key only allows what the tables' row level security allows.
 */
export function syncSettings(): { url: string; key: string } | null {
  // Written out in full so Next puts the values into the browser's code at build time.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  return url && key ? { url, key } : null;
}
