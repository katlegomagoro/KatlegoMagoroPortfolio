// The red paths almost never run for real, so they are proven here against
// local stand-ins for Cloudflare and the site.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = (name) => fileURLToPath(new URL(name, import.meta.url));

function runScript(name, args, env = {}) {
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      [script(name), ...args],
      { env: { ...process.env, ...env } },
      (error, stdout, stderr) =>
        resolve({ code: error?.code ?? 0, output: stdout + stderr })
    );
  });
}

async function serve(t, handler) {
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  return `http://127.0.0.1:${server.address().port}`;
}

async function fakeCloudflare(t, { live, rollbackWorks = true }) {
  const state = { live, rollbacks: 0 };
  const url = await serve(t, (request, response) => {
    const rollback = request.url.match(/\/deployments\/(.+)\/rollback$/);
    if (rollback && request.method === "POST") {
      state.rollbacks += 1;
      if (rollbackWorks) state.live = rollback[1];
    }
    response.setHeader("content-type", "application/json");
    response.end(
      JSON.stringify({
        success: true,
        result: { canonical_deployment: { id: state.live } },
      })
    );
  });
  const env = {
    CLOUDFLARE_API_URL: url,
    CLOUDFLARE_API_TOKEN: "test",
    CLOUDFLARE_ACCOUNT_ID: "account",
    PAGES_PROJECT: "project",
  };
  return { state, env };
}

test("remembers the live deployment", async (t) => {
  const { env } = await fakeCloudflare(t, { live: "blue" });
  const result = await runScript("pages-production.mjs", ["current"], env);
  assert.equal(result.code, 0);
  assert.equal(result.output.trim(), "blue");
});

test("rolls back to blue after a bad switch", async (t) => {
  const { state, env } = await fakeCloudflare(t, { live: "green" });
  const args = ["rollback", "blue"];
  const result = await runScript("pages-production.mjs", args, env);
  assert.equal(result.code, 0, result.output);
  assert.equal(state.live, "blue");
});

test("does not roll back when blue never stopped being live", async (t) => {
  const { state, env } = await fakeCloudflare(t, { live: "blue" });
  const args = ["rollback", "blue"];
  const result = await runScript("pages-production.mjs", args, env);
  assert.equal(result.code, 0, result.output);
  assert.equal(state.rollbacks, 0);
});

test("fails loudly when the rollback does not take effect", async (t) => {
  const options = { live: "green", rollbackWorks: false };
  const { env } = await fakeCloudflare(t, options);
  const args = ["rollback", "blue"];
  const result = await runScript("pages-production.mjs", args, env);
  assert.equal(result.code, 1);
});

async function fakeSite(t, { commit }) {
  const dist = await mkdtemp(path.join(tmpdir(), "dist-"));
  await writeFile(path.join(dist, "app.js"), "console.log('app')");
  // Like Cloudflare, answer every unknown path with a 200 and index.html.
  const url = await serve(t, (request, response) => {
    response.end(
      request.url.startsWith("/version.json")
        ? JSON.stringify({ commit })
        : "<!doctype html>"
    );
  });
  return { url, dist };
}

test("goes red when an older version is being served", async (t) => {
  const { url, dist } = await fakeSite(t, { commit: "old" });
  const env = { SMOKE_WAIT_MS: "100" };
  const result = await runScript("smoke-test.mjs", [url, "new", dist], env);
  assert.equal(result.code, 1);
  assert.match(result.output, /RED.*found old/);
});

test("goes red when a file is missing behind a 200", async (t) => {
  const { url, dist } = await fakeSite(t, { commit: "new" });
  const result = await runScript("smoke-test.mjs", [url, "new", dist]);
  assert.equal(result.code, 1);
  assert.match(result.output, /RED.*app\.js is missing/);
});
