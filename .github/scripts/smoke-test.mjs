// Decides whether a deployed copy of the site is healthy.
// Usage: node smoke-test.mjs <url> <expected-commit> <dist-folder>
//
// A 200 status proves very little here: Cloudflare answers unknown paths with
// index.html, so a missing script or image still "succeeds", and an old
// version looks as healthy as a new one. These checks compare what is served
// with what was built, then open every page in a real browser.
import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

// Each page and a heading that only that page shows.
const PAGES = {
  "/": "Core Skills",
  "/experience": "Experience",
  "/education": "Certifications",
  "/projects": "Projects",
  "/recognition": "Featured Videos",
  "/contact": "Contact",
};

const [url, expectedCommit, dist] = process.argv.slice(2);
if (!url || !expectedCommit || !dist) {
  console.error("Usage: smoke-test.mjs <url> <expected-commit> <dist-folder>");
  process.exit(2);
}
const base = url.replace(/\/$/, "");
const chrome = process.env.CHROME_PATH ?? "google-chrome";
const waitMs = Number(process.env.SMOKE_WAIT_MS ?? 90_000);

const get = (route) =>
  fetch(base + route, {
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });

// A new deployment takes a few seconds to reach every Cloudflare location.
// Until then, one request can get the new version and the next the old one,
// so each check is repeated until it passes or the time runs out.
async function retry(check) {
  const deadline = Date.now() + waitMs;
  for (;;) {
    try {
      return await check();
    } catch (error) {
      if (Date.now() >= deadline) throw error;
      await new Promise((resolve) =>
        setTimeout(resolve, Math.min(3_000, waitMs))
      );
    }
  }
}

async function checkCommit() {
  const response = await get(`/version.json?t=${Date.now()}`);
  const { commit } = await response.json().catch(() => ({}));
  if (commit !== expectedCommit) {
    throw new Error(
      `expected commit ${expectedCommit}, but found ${commit ?? "no readable version"}`
    );
  }
}

async function checkFiles() {
  const entries = await readdir(dist, { recursive: true, withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile() && !entry.name.endsWith(".html"))
    .map((entry) => path.join(entry.parentPath ?? entry.path, entry.name));

  await Promise.all(
    files.map(async (file) => {
      const route = `/${path.relative(dist, file).split(path.sep).map(encodeURIComponent).join("/")}`;
      const built = await readFile(file);
      await retry(async () => {
        const response = await get(route);
        const served = Buffer.from(await response.arrayBuffer());
        if (!response.ok || !served.equals(built)) {
          throw new Error(`${route} is missing or differs from the build`);
        }
      });
    })
  );
  return files.length;
}

async function checkPage(route, heading, name) {
  const profile = await mkdtemp(path.join(tmpdir(), "smoke-"));
  try {
    const { stdout } = await run(
      chrome,
      [
        "--headless",
        "--no-sandbox",
        "--disable-gpu",
        `--user-data-dir=${profile}`,
        "--virtual-time-budget=5000",
        "--dump-dom",
        base + route,
      ],
      { timeout: 45_000, maxBuffer: 20 * 1024 * 1024 }
    );
    const headings = [...stdout.matchAll(/<h[12][^>]*>([^<]*)<\/h[12]>/g)].map(
      (match) => match[1].trim()
    );
    if (!headings.includes(heading)) {
      throw new Error(`${route} did not show its "${heading}" heading`);
    }
    if (!stdout.includes(name)) {
      throw new Error(`${route} did not show the name "${name}"`);
    }
  } finally {
    await rm(profile, { recursive: true, force: true, maxRetries: 3 });
  }
}

try {
  await retry(checkCommit);
  console.log(`ok - serves commit ${expectedCommit}`);

  console.log(`ok - ${await checkFiles()} files match the build`);

  const profileUrl = new URL(
    "../../app/src/data/profile.json",
    import.meta.url
  );
  const { basics } = JSON.parse(await readFile(profileUrl, "utf8"));
  for (const [route, heading] of Object.entries(PAGES)) {
    await checkPage(route, heading, basics.name);
    console.log(`ok - ${route} renders`);
  }
} catch (error) {
  console.error(`::error::RED: ${base}: ${error.message}`);
  process.exit(1);
}
