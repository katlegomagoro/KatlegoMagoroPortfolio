// The red paths almost never run for real, so they are proven here against
// local stand-ins for Cloudflare and the site.
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { chmod, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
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

async function fakeSite(t, { commit, oldAnswers = Infinity }) {
  const dist = await mkdtemp(path.join(tmpdir(), "dist-"));
  await writeFile(path.join(dist, "app.js"), "console.log('app')");
  // Like Cloudflare, answer every unknown path with a 200 and index.html.
  const url = await serve(t, (request, response) => {
    if (request.url.startsWith("/version.json")) {
      response.end(JSON.stringify({ commit }));
    } else if (request.url === "/app.js" && oldAnswers-- <= 0) {
      response.end("console.log('app')");
    } else {
      response.end("<!doctype html>");
    }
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
  const env = { SMOKE_WAIT_MS: "100" };
  const result = await runScript("smoke-test.mjs", [url, "new", dist], env);
  assert.equal(result.code, 1);
  assert.match(result.output, /RED.*app\.js is missing/);
});

// This turned a good Dev deploy red: the new version answered first, then
// another Cloudflare location still served an old file.
test("waits while an old file is still being served", async (t) => {
  const { url, dist } = await fakeSite(t, { commit: "new", oldAnswers: 1 });
  const env = { SMOKE_WAIT_MS: "2000" };
  const result = await runScript("smoke-test.mjs", [url, "new", dist], env);
  assert.match(result.output, /ok - 1 files match the build/);
});

// Runs the whole deploy with stand-ins for Wrangler, Chrome and Cloudflare.
// Every address is redirected to one local server that remembers which commit
// was last deployed to green and to live.
async function runDeploy(t, { broken, superseded = false }) {
  const dir = await mkdtemp(path.join(tmpdir(), "deploy-"));
  const git = (...args) =>
    execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim();
  const commit = (message) =>
    git(
      ...["-c", "user.name=Test", "-c", "user.email=test@example.com"],
      ...["commit", "-q", "--allow-empty", "-m", message]
    );
  git("init", "-q", "-b", "main");
  commit("this version");
  const head = git("rev-parse", "HEAD");
  git("remote", "add", "origin", dir);
  if (superseded) {
    commit("newer version");
    git("checkout", "-q", "--detach", head);
  }
  await mkdir(path.join(dir, "dist"));

  const state = { green: "none", live: "previous", id: "blue" };
  const url = await serve(t, (request, response) => {
    const { pathname, searchParams } = new URL(request.url, "http://local");
    if (pathname === "/deploy") {
      const slot = searchParams.get("branch") === "main" ? "live" : "green";
      state[slot] = slot === broken ? "broken" : head;
      if (slot === "live") state.id = "green";
    } else if (pathname.endsWith("/blue/rollback")) {
      Object.assign(state, { live: "previous", id: "blue" });
    }
    response.end(
      JSON.stringify({
        commit: state[pathname.split("/")[1]],
        success: true,
        result: { canonical_deployment: { id: state.id } },
      })
    );
  });

  const profile = new URL("../../app/src/data/profile.json", import.meta.url);
  const { basics } = JSON.parse(await readFile(profile, "utf8"));
  const headings = [
    ...["Core Skills", "Experience", "Certifications"],
    ...["Projects", "Featured Videos", "Contact", basics.name],
  ];
  const executables = {
    npx: `#!/usr/bin/env node
const branch = process.argv.find((a) => a.startsWith("--branch=")).slice(9);
await fetch("${url}/deploy?branch=" + branch);
console.log("Take a peek over at https://abc123.project.pages.dev");`,
    chrome: `#!/bin/sh\necho '${headings.map((h) => `<h2>${h}</h2>`).join("")}'`,
  };
  await writeFile(path.join(dir, "package.json"), '{"type":"module"}');
  for (const [name, content] of Object.entries(executables)) {
    await writeFile(path.join(dir, name), content);
    await chmod(path.join(dir, name), 0o755);
  }
  await writeFile(
    path.join(dir, "redirect.mjs"),
    `const real = fetch;
globalThis.fetch = (url, options) =>
  real(String(url)
    .replace("https://abc123.project.pages.dev", "${url}/green")
    .replace("https://live.test", "${url}/live"), options);`
  );

  const result = await new Promise((resolve) => {
    execFile(
      script("blue-green-deploy.sh"),
      ["green-main", "main", "https://live.test"],
      {
        cwd: dir,
        env: {
          ...process.env,
          PATH: `${dir}:${process.env.PATH}`,
          NODE_OPTIONS: `--import=${path.join(dir, "redirect.mjs")}`,
          CHROME_PATH: path.join(dir, "chrome"),
          SMOKE_WAIT_MS: "100",
          GITHUB_STEP_SUMMARY: path.join(dir, "summary.md"),
          CLOUDFLARE_API_URL: `${url}/api`,
          CLOUDFLARE_API_TOKEN: "test",
          CLOUDFLARE_ACCOUNT_ID: "account",
          PAGES_PROJECT: "project",
        },
      },
      (error, stdout, stderr) =>
        resolve({ code: error?.code ?? 0, output: stdout + stderr })
    );
  });
  return { ...result, state, head };
}

test("goes live when green passes", async (t) => {
  const { code, output, state, head } = await runDeploy(t, {});
  assert.equal(code, 0, output);
  assert.equal(state.live, head);
});

test("never touches the live site when green fails", async (t) => {
  const { code, output, state } = await runDeploy(t, { broken: "green" });
  assert.equal(code, 1, output);
  assert.equal(state.live, "previous");
  assert.match(output, /failed its tests\. The live site was not touched/);
});

test("puts production back when the live site fails", async (t) => {
  const { code, output, state } = await runDeploy(t, { broken: "live" });
  assert.equal(code, 1, output);
  assert.equal(state.live, "previous");
  assert.match(output, /back on the previous version/);
});

test("does not replace a newer version", async (t) => {
  const { code, output, state } = await runDeploy(t, { superseded: true });
  assert.equal(code, 0, output);
  assert.equal(state.live, "previous");
  assert.match(output, /Skipped/);
});
