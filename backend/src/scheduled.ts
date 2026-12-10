// Scheduled jobs (Cron Triggers in /wrangler.jsonc). Runs outside Express, so it uses the Worker's env directly.
import { env } from "cloudflare:workers";
import { deleteExpiredKeys } from "./http/idempotency";
import { publishDuePosts } from "./scheduled-publish";

/**
 * Every 5 minutes: scheduled posts that are due get published (#318). Idempotency-Key clean-up stays hourly — only on
 * the run at minute 0 — as it was before the cron went to every 5 minutes.
 */
export const scheduled: ExportedHandlerScheduledHandler = async (controller, _env, ctx) => {
  ctx.waitUntil(
    publishDuePosts(env.DB, new Date(controller.scheduledTime).toISOString()).then((published) => {
      console.log(`scheduled posts: published ${published}`);
    }),
  );
  if (new Date(controller.scheduledTime).getUTCMinutes() !== 0) return;
  ctx.waitUntil(
    deleteExpiredKeys(env.DB).then((deleted) => {
      console.log(`idempotency_keys: deleted ${deleted} expired rows`);
    }),
  );
};
