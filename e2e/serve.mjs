// Starts the fake Deezer and ReccoBeats (fakeApis.mjs), then a production build
// of Viber that talks only to them. Playwright runs this before the tests.

import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { startFakeApis } from "./fakeApis.mjs";

const FAKE_PORT = 4010;
const APP_PORT = Number(process.env.E2E_PORT ?? 3200);

await startFakeApis(FAKE_PORT);

const env = {
  ...process.env,
  DEEZER_API_URL: `http://localhost:${FAKE_PORT}`,
  RECCOBEATS_API_URL: `http://localhost:${FAKE_PORT}`,
  // Shared votes go to the local file, never a hosted database.
  UPSTASH_REDIS_REST_URL: "",
  UPSTASH_REDIS_REST_TOKEN: "",
  KV_REST_API_URL: "",
  KV_REST_API_TOKEN: "",
  // No sign-in sync and no Claude: the build bakes NEXT_PUBLIC_* into the browser's code, and a
  // laptop's .env.local may hold the real Supabase project. Next reads variables already set (even
  // to "") ahead of .env files, so these empty values win and both features stay off.
  NEXT_PUBLIC_SUPABASE_URL: "",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
  ANTHROPIC_API_KEY: "",
  NEXT_TELEMETRY_DISABLED: "1",
  // Usage counts go to a fresh file per run, not the laptop's own data/analytics.json.
  ANALYTICS_FILE: path.join(tmpdir(), `viber-e2e-analytics-${process.pid}.json`),
  // A test-only key for /stats; stats.spec.ts types it in.
  STATS_KEY: "e2e-stats-key",
};

function run(args) {
  return new Promise((resolve, reject) => {
    const child = spawn("npx", ["next", ...args], { env, stdio: "inherit", shell: true });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`next ${args[0]} exited with ${code}`))));
  });
}

await run(["build"]);
await run(["start", "-p", String(APP_PORT)]);
