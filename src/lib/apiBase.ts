// Where the server sends Deezer and ReccoBeats requests. Normally their real
// addresses; the end-to-end tests point both at a fake server on this computer
// (see e2e/fakeApis.mjs) so they don't depend on either service being up.

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * The override if it's a valid HTTPS address, or plain HTTP on this computer;
 * otherwise the real address. A typo can't send requests somewhere unexpected.
 */
export function apiBase(override: string | undefined, real: string): string {
  if (!override) return real;
  let url: URL;
  try {
    url = new URL(override);
  } catch {
    return real;
  }
  const allowed = url.protocol === "https:" || (url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname));
  return allowed ? url.origin + url.pathname.replace(/\/$/, "") : real;
}
