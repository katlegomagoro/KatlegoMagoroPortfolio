// Remembers which production deployment is live (blue) and puts it back.
// Usage: node pages-production.mjs current
//        node pages-production.mjs rollback <deployment-id>
//
// Wrangler can deploy but has no command to roll back a Pages project, so this
// calls the Cloudflare API directly. Cloudflare only allows this for production.
const {
  CLOUDFLARE_API_TOKEN: token,
  CLOUDFLARE_ACCOUNT_ID: account,
  PAGES_PROJECT: project,
  CLOUDFLARE_API_URL: api = "https://api.cloudflare.com/client/v4",
} = process.env;

async function call(route = "", method = "GET") {
  const response = await fetch(
    `${api}/accounts/${account}/pages/projects/${project}${route}`,
    {
      method,
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(30_000),
    }
  );
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.success) {
    const reason = body.errors
      ?.map((e) => `${e.message} [${e.code}]`)
      .join(", ");
    throw new Error(
      `Cloudflare API ${response.status}: ${reason || "no detail"}`
    );
  }
  return body.result;
}

const liveId = async () => (await call()).canonical_deployment?.id ?? "";

const [command, blue] = process.argv.slice(2);
try {
  if (command === "current") {
    const id = await liveId();
    if (!id) throw new Error("no live production deployment found");
    console.log(id);
  } else if (command === "rollback" && blue) {
    // The deploy may have failed before the switch, leaving blue live.
    if ((await liveId()) === blue) {
      console.log(`Blue (${blue}) is still live, so no rollback was needed.`);
    } else {
      await call(`/deployments/${blue}/rollback`, "POST");
      const now = await liveId();
      if (now !== blue) throw new Error(`rollback sent, but ${now} is live`);
      console.log(`Rolled back to blue (${blue}).`);
    }
  } else {
    throw new Error("usage: current | rollback <deployment-id>");
  }
} catch (error) {
  console.error(`::error::${error.message}`);
  process.exit(1);
}
