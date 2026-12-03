// Scheduled jobs (Cron Triggers in /wrangler.jsonc). Runs outside Express, so it uses the Worker's env directly.
import { env } from "cloudflare:workers";
import { deleteExpiredKeys } from "./http/idempotency";

export const scheduled: ExportedHandlerScheduledHandler = async (_controller, _env, ctx) => {
  ctx.waitUntil(
    deleteExpiredKeys(env.DB).then((deleted) => {
      console.log(`idempotency_keys: deleted ${deleted} expired rows`);
    }),
  );
};
