// Starts the fake Deezer and ReccoBeats (fakeApis.mjs), then a production build
// of Viber that talks only to them. Playwright runs this before the tests.

import { spawn } from "node:child_process";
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
  NEXT_TELEMETRY_DISABLED: "1",
};

function run(args) {
  return new Promise((resolve, reject) => {
    const child = spawn("npx", ["next", ...args], { env, stdio: "inherit", shell: true });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`next ${args[0]} exited with ${code}`))));
  });
}

await run(["build"]);
await run(["start", "-p", String(APP_PORT)]);
