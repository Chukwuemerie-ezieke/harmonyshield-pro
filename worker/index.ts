import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import { openDb } from "./db";
import { api } from "./routes";
import { refreshFeeds } from "./feeds";
import { isRetentionWindow, purgeOldRecords } from "./retention";
import type { AppEnv, Env } from "./env";

const app = new Hono<AppEnv>();
const RETENTION_CRON = "0 2 * * *";

// ─── Host routing ──────────────────────────────────
// www.havonashield.tech → havonashield.tech; apex "/" serves the marketing page.
app.use("*", async (c, next) => {
  const url = new URL(c.req.url);
  const apex = c.env.MARKETING_HOST;
  if (apex && url.hostname === `www.${apex}`) {
    url.hostname = apex;
    return c.redirect(url.toString(), 301);
  }
  if (apex && url.hostname === apex && !url.pathname.startsWith("/api/")) {
    if (url.pathname === "/" || url.pathname === "/index.html") {
      return c.env.ASSETS.fetch(new Request(new URL("/landing", url), c.req.raw));
    }
  }
  await next();
});

// ─── API ───────────────────────────────────────────
app.use("/api/*", secureHeaders({ crossOriginResourcePolicy: "same-origin" }));
app.use("/api/*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  c.set("db", openDb(c.env.DB));
  await next();
});
app.route("/api", api);
app.all("/api/*", (c) => c.json({ message: "Not found" }, 404));

// Everything else: static assets / SPA (handled by the ASSETS binding).
app.all("*", (c) => c.env.ASSETS.fetch(c.req.raw));

app.onError((err, c) => {
  if (err instanceof HTTPException) {
    return c.json({ message: err.message }, err.status);
  }
  console.error(`[error] ${c.req.method} ${new URL(c.req.url).pathname}:`, err);
  return c.json({ message: "Internal server error" }, 500);
});

export default {
  fetch: app.fetch,

  async scheduled(event: ScheduledController, env: Env, ctx: ExecutionContext) {
    const db = openDb(env.DB);
    // Daily at 02:00 UTC: apply the retention limits in the privacy notice. Otherwise: refresh feeds.
    if (event.cron === RETENTION_CRON) {
      ctx.waitUntil(purgeOldRecords(db));
      return;
    }
    ctx.waitUntil(refreshFeeds(db, env));
    // The free-plan test version has one trigger only, so its 02:00 UTC feed run also applies retention.
    if (isRetentionWindow(event.scheduledTime)) ctx.waitUntil(purgeOldRecords(db));
  },
} satisfies ExportedHandler<Env>;
